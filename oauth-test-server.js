#!/usr/bin/env node
/**
 * Serveur OAuth de test — app HubSpot « Sirdata CMP »
 *
 * Simule le comportement du futur backend Sirdata à l'installation :
 *   1. échange le code OAuth contre des tokens,
 *   2. crée le groupe de propriétés + les 4 propriétés custom de la spec
 *      (sirdata_tracking_consent, sirdata_consent_timestamp,
 *       sirdata_consent_source, sirdata_consent_proof_id),
 *   3. affiche un rapport.
 *
 * Usage :
 *   CLIENT_ID=xxx CLIENT_SECRET=yyy node oauth-test-server.js
 * puis ouvrir http://localhost:3000 et cliquer « Installer ».
 *
 * Node 18+ requis (fetch natif). Aucune dépendance.
 */

const http = require("http");
const { URL } = require("url");

const CLIENT_ID = process.env.CLIENT_ID;
const CLIENT_SECRET = process.env.CLIENT_SECRET;
const PORT = 3000;
const REDIRECT_URI = `http://localhost:${PORT}/oauth-callback`;
const SCOPES = [
  "crm.objects.contacts.read",
  "crm.objects.contacts.write",
  "crm.schemas.contacts.write",
];
const API = "https://api.hubapi.com";

if (!CLIENT_ID || !CLIENT_SECRET) {
  console.error("❌ CLIENT_ID et CLIENT_SECRET requis (onglet Authentification de l'app).");
  console.error("   CLIENT_ID=xxx CLIENT_SECRET=yyy node oauth-test-server.js");
  process.exit(1);
}

const installUrl =
  "https://app-eu1.hubspot.com/oauth/authorize" +
  `?client_id=${encodeURIComponent(CLIENT_ID)}` +
  `&redirect_uri=${encodeURIComponent(REDIRECT_URI)}` +
  `&scope=${encodeURIComponent(SCOPES.join(" "))}`;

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
  {
    name: "sirdata_consent_timestamp",
    label: "Horodatage du consentement (Sirdata)",
    type: "datetime",
    fieldType: "date",
    groupName: PROPERTY_GROUP.name,
    formField: true,
  },
  {
    name: "sirdata_consent_source",
    label: "Source du consentement (Sirdata)",
    type: "string",
    fieldType: "text",
    groupName: PROPERTY_GROUP.name,
    formField: true,
  },
  {
    name: "sirdata_consent_proof_id",
    label: "Référence de preuve (Sirdata)",
    type: "string",
    fieldType: "text",
    groupName: PROPERTY_GROUP.name,
    formField: true,
  },
];

async function hubspot(path, method, token, body) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, body: await res.json().catch(() => ({})) };
}

async function exchangeCode(code) {
  const params = new URLSearchParams({
    grant_type: "authorization_code",
    client_id: CLIENT_ID,
    client_secret: CLIENT_SECRET,
    redirect_uri: REDIRECT_URI,
    code,
  });
  const res = await fetch(`${API}/oauth/v1/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: params,
  });
  if (!res.ok) throw new Error(`Échange token: HTTP ${res.status} ${await res.text()}`);
  return res.json();
}

async function provision(token) {
  const report = [];

  const g = await hubspot("/crm/v3/properties/contacts/groups", "POST", token, PROPERTY_GROUP);
  report.push(
    g.status === 201 ? "✅ Groupe de propriétés créé"
    : g.status === 409 ? "ℹ️ Groupe déjà existant (idempotence OK)"
    : `❌ Groupe : HTTP ${g.status} ${JSON.stringify(g.body)}`
  );

  for (const p of PROPERTIES) {
    const r = await hubspot("/crm/v3/properties/contacts", "POST", token, p);
    report.push(
      r.status === 201 ? `✅ Propriété ${p.name} créée`
      : r.status === 409 ? `ℹ️ Propriété ${p.name} déjà existante (idempotence OK)`
      : `❌ ${p.name} : HTTP ${r.status} ${JSON.stringify(r.body)}`
    );
  }

  const check = await hubspot("/crm/v3/properties/contacts/sirdata_tracking_consent", "GET", token);
  report.push(
    check.status === 200
      ? "✅ Relecture propriété OK (scope read vérifié)"
      : `❌ Relecture : HTTP ${check.status}`
  );
  return report;
}

const page = (title, body) =>
  `<!doctype html><meta charset="utf-8"><title>${title}</title>
   <body style="font-family:sans-serif;max-width:640px;margin:40px auto;line-height:1.6">
   <h2>${title}</h2>${body}</body>`;

http
  .createServer(async (req, res) => {
    const url = new URL(req.url, `http://localhost:${PORT}`);

    if (url.pathname === "/") {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      return res.end(
        page(
          "Sirdata CMP — test d'installation",
          `<p>Scopes demandés : <code>${SCOPES.join("</code>, <code>")}</code></p>
           <p><a href="${installUrl}" style="font-size:1.2em">👉 Installer l'app (choisir le compte <b>Sirdata CMP - Test</b>)</a></p>`
        )
      );
    }

    if (url.pathname === "/oauth-callback") {
      const code = url.searchParams.get("code");
      if (!code) {
        res.writeHead(400, { "Content-Type": "text/html; charset=utf-8" });
        return res.end(page("Erreur", "<p>Pas de code OAuth dans l'URL.</p>"));
      }
      try {
        console.log("🔑 Code reçu, échange en cours…");
        const tokens = await exchangeCode(code);
        require("fs").writeFileSync(
          __dirname + "/.tokens.json",
          JSON.stringify({ refresh_token: tokens.refresh_token }, null, 2)
        );
        console.log("✅ Tokens obtenus. Refresh token sauvé dans .tokens.json (gitignoré). Provisioning…");
        const report = await provision(tokens.access_token);
        report.forEach((l) => console.log("   " + l));
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        return res.end(
          page(
            "Installation réussie 🎉",
            `<ul><li>${report.join("</li><li>")}</li></ul>
             <p>Vérifie dans le compte de test : <b>Paramètres → Propriétés</b> (groupe « ${PROPERTY_GROUP.label} »)
             et <b>Applications connectées</b>.</p>`
          )
        );
      } catch (e) {
        console.error("❌", e.message);
        res.writeHead(500, { "Content-Type": "text/html; charset=utf-8" });
        return res.end(page("Échec de l'installation", `<pre>${e.message}</pre>`));
      }
    }

    res.writeHead(404);
    res.end();
  })
  .listen(PORT, () => {
    console.log(`🚀 Serveur de test : http://localhost:${PORT}`);
    console.log("   Ouvre cette URL puis clique « Installer ».");
  });
