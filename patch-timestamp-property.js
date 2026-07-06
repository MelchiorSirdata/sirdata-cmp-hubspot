#!/usr/bin/env node
/**
 * Convertit sirdata_consent_timestamp de datetime → date (compatible formulaires).
 * L'heure exacte reste tracée via sirdata_consent_proof_id (timestamp ms) et
 * l'historique de propriété HubSpot.
 * Usage : CLIENT_ID=xxx CLIENT_SECRET=yyy node patch-timestamp-property.js
 */
const API = "https://api.hubapi.com";
const { CLIENT_ID, CLIENT_SECRET } = process.env;

(async () => {
  const saved = JSON.parse(require("fs").readFileSync(__dirname + "/.tokens.json", "utf8"));
  const res = await fetch(`${API}/oauth/v1/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "refresh_token",
      client_id: CLIENT_ID,
      client_secret: CLIENT_SECRET,
      refresh_token: saved.refresh_token,
    }),
  });
  if (!res.ok) throw new Error(`Refresh: HTTP ${res.status} ${await res.text()}`);
  const token = (await res.json()).access_token;

  const r = await fetch(`${API}/crm/v3/properties/contacts/sirdata_consent_timestamp`, {
    method: "PATCH",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ type: "date", fieldType: "date", formField: true }),
  });
  console.log(r.ok ? "✅ sirdata_consent_timestamp → type date (compatible formulaires)"
                   : `❌ HTTP ${r.status} ${await r.text()}`);
})();
