#!/usr/bin/env node
/**
 * Sirdata CMP pour HubSpot — backend de production
 *
 * Endpoints :
 *   GET  /health          — healthcheck
 *   GET  /oauth-callback  — installation : échange du code, stockage du refresh
 *                           token par portail, création des propriétés de contact
 *   GET  /stats           — statistiques de consentement pour l'app page
 *                           (signature HubSpot v3 vérifiée, portalId signé)
 *
 * Variables d'environnement :
 *   CLIENT_ID, CLIENT_SECRET   — credentials de l'app HubSpot (onglet Auth)
 *   BASE_URL                   — ex. https://hubspot.sirdata.io
 *   DATABASE_URL               — URI Postgres (convention Render ; POSTGRESQL_ADDON_URI accepté)
 *   ENCRYPTION_KEY (optionnel) — 32 octets hex : chiffre les tokens au repos
 *   PORT                       — injecté par Render (défaut 8080)
 */

const http = require("http");
const crypto = require("crypto");
const { URL } = require("url");
const { Pool } = require("pg");

const {
  CLIENT_ID,
  CLIENT_SECRET,
  BASE_URL = "https://hubspot.sirdata.io",
  ENCRYPTION_KEY,
  PORT = 8080,
} = process.env;

const DB_URL = process.env.DATABASE_URL || process.env.POSTGRESQL_ADDON_URI;

if (!CLIENT_ID || !CLIENT_SECRET || !DB_URL) {
  console.error("❌ CLIENT_ID, CLIENT_SECRET et DATABASE_URL sont requis.");
  process.exit(1);
}

const API = "https://api.hubapi.com";
const REDIRECT_URI = `${BASE_URL}/oauth-callback`;
const pool = new Pool({
  connectionString: DB_URL,
  // Render (et la plupart des Postgres managés) exigent TLS ; on le coupe en local.
  ssl: /localhost|127\.0\.0\.1/.test(DB_URL) ? false : { rejectUnauthorized: false },
});

/* ─────────────────────────── Chiffrement au repos ─────────────────────────── */

const keyBuf = ENCRYPTION_KEY ? Buffer.from(ENCRYPTION_KEY, "hex") : null;

function seal(plain) {
  if (!keyBuf) return plain;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", keyBuf, iv);
  const enc = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return `enc:${iv.toString("hex")}:${cipher.getAuthTag().toString("hex")}:${enc.toString("hex")}`;
}

function open(stored) {
  if (!stored.startsWith("enc:")) return stored;
  const [, ivHex, tagHex, dataHex] = stored.split(":");
  const decipher = crypto.createDecipheriv("aes-256-gcm", keyBuf, Buffer.from(ivHex, "hex"));
  decipher.setAuthTag(Buffer.from(tagHex, "hex"));
  return Buffer.concat([decipher.update(Buffer.from(dataHex, "hex")), decipher.final()]).toString("utf8");
}

/* ─────────────────────────────── Stockage ─────────────────────────────────── */

async function initDb() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS portal_tokens (
      portal_id     BIGINT PRIMARY KEY,
      refresh_token TEXT NOT NULL,
      installed_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
    )`);
}

async function saveToken(portalId, refreshToken) {
  await pool.query(
    `INSERT INTO portal_tokens (portal_id, refresh_token)
     VALUES ($1, $2)
     ON CONFLICT (portal_id)
     DO UPDATE SET refresh_token = $2, updated_at = now()`,
    [portalId, seal(refreshToken)]
  );
}

async function getToken(portalId) {
  const r = await pool.query("SELECT refresh_token FROM portal_tokens WHERE portal_id = $1", [portalId]);
  return r.rows[0] ? open(r.rows[0].refresh_token) : null;
}

/* ─────────────────────────────── HubSpot API ──────────────────────────────── */

async function hubspot(path, method, token, body) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, body: await res.json().catch(() => ({})) };
}

async function tokenRequest(params) {
  const res = await fetch(`${API}/oauth/v1/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: CLIENT_ID, client_secret: CLIENT_SECRET, ...params }),
  });
  if (!res.ok) throw new Error(`oauth/token: HTTP ${res.status} ${await res.text()}`);
  return res.json();
}

const accessTokenFromRefresh = async (refreshToken) =>
  (await tokenRequest({ grant_type: "refresh_token", refresh_token: refreshToken })).access_token;

/* ─────────────── Provisioning des propriétés (à l'installation) ───────────── */

const PROPERTY_GROUP = { name: "sirdata_consent", label: "Sirdata — Consentement tracking" };
const PROPERTIES = [
  {
    name: "sirdata_tracking_consent",
    label: "Consentement tracking email (Sirdata)",
    type: "enumeration",
    fieldType: "select",
    groupName: PROPERTY_GROUP.name,
    formField: true,
    options: [
      { label: "Consenti", value: "granted" },
      { label: "Refusé", value: "denied" },
      { label: "En attente", value: "pending" },
      { label: "Exemption délivrabilité", value: "exempt_deliverability" },
    ],
  },
  { name: "sirdata_consent_source", label: "Source du consentement (Sirdata)", type: "string", fieldType: "text", groupName: PROPERTY_GROUP.name, formField: true },
  { name: "sirdata_consent_proof_id", label: "Référence de preuve (Sirdata)", type: "string", fieldType: "text", groupName: PROPERTY_GROUP.name, formField: true },
];

async function provision(accessToken) {
  await hubspot("/crm/v3/properties/contacts/groups", "POST", accessToken, PROPERTY_GROUP); // 201 ou 409
  for (const p of PROPERTIES) await hubspot("/crm/v3/properties/contacts", "POST", accessToken, p);
}

/* ──────────────── Vérification de signature HubSpot (v3) ─────────────────── */

function isValidHubSpotSignature(req, rawBody) {
  const signature = req.headers["x-hubspot-signature-v3"];
  const timestamp = req.headers["x-hubspot-request-timestamp"];
  if (!signature || !timestamp) return false;
  if (parseInt(timestamp, 10) < Date.now() - 5 * 60 * 1000) return false; // > 5 min
  const url = `${BASE_URL}${req.url}`;
  const base = `${req.method}${url}${rawBody}${timestamp}`;
  const expected = crypto.createHmac("sha256", CLIENT_SECRET).update(base).digest("base64");
  try {
    return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature));
  } catch {
    return false;
  }
}

/* ────────────────────────────────── Stats ─────────────────────────────────── */

async function computeStats(accessToken) {
  const count = async (filters) => {
    const r = await hubspot("/crm/v3/objects/contacts/search", "POST", accessToken, {
      filterGroups: filters ? [{ filters }] : [],
      properties: ["email"],
      limit: 1,
    });
    return r.body.total || 0;
  };
  const eq = (v) => [{ propertyName: "sirdata_tracking_consent", operator: "EQ", value: v }];
  const [total, granted, denied, pending, exempt] = await Promise.all([
    count(null), count(eq("granted")), count(eq("denied")), count(eq("pending")), count(eq("exempt_deliverability")),
  ]);
  return { total, granted, denied, pending, exempt_deliverability: exempt, unknown: total - granted - denied - pending - exempt };
}

/* ────────────────────────────────── Serveur ───────────────────────────────── */

const json = (res, status, obj) => {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(obj));
};

http
  .createServer(async (req, res) => {
    const url = new URL(req.url, BASE_URL);

    try {
      if (url.pathname === "/health") return json(res, 200, { ok: true });

      if (url.pathname === "/oauth-callback") {
        const code = url.searchParams.get("code");
        if (!code) return json(res, 400, { error: "code manquant" });
        const tokens = await tokenRequest({ grant_type: "authorization_code", redirect_uri: REDIRECT_URI, code });
        // Identifier le portail installé
        const info = await fetch(`${API}/oauth/v1/access-tokens/${tokens.access_token}`).then((r) => r.json());
        const portalId = info.hub_id;
        await saveToken(portalId, tokens.refresh_token);
        await provision(tokens.access_token);
        console.log(`✅ Installation portail ${portalId} — propriétés provisionnées`);
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        return res.end(
          `<!doctype html><meta charset="utf-8"><body style="font-family:sans-serif;max-width:560px;margin:80px auto;text-align:center">
           <h2>✅ Sirdata CMP est connectée à HubSpot</h2>
           <p>Les propriétés de consentement ont été créées dans votre CRM.<br>
           Vous pouvez fermer cette fenêtre et suivre le guide d'installation pour poser le tag sur votre site.</p></body>`
        );
      }

      if (url.pathname === "/stats") {
        if (!isValidHubSpotSignature(req, "")) return json(res, 401, { error: "signature invalide" });
        const portalId = url.searchParams.get("portalId");
        if (!portalId) return json(res, 400, { error: "portalId manquant" });
        const refreshToken = await getToken(portalId);
        if (!refreshToken) return json(res, 404, { error: "app non installée pour ce portail" });
        const accessToken = await accessTokenFromRefresh(refreshToken);
        return json(res, 200, await computeStats(accessToken));
      }

      res.writeHead(404);
      res.end();
    } catch (e) {
      console.error("❌", url.pathname, e.message);
      json(res, 500, { error: "erreur interne" });
    }
  })
  .listen(PORT, async () => {
    await initDb();
    console.log(`🚀 Sirdata CMP backend sur :${PORT} (${BASE_URL})`);
  });
