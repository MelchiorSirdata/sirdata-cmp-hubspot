#!/usr/bin/env node
/**
 * Passe les 4 propriétés Sirdata en formField: true pour qu'elles soient
 * utilisables dans les formulaires HubSpot.
 * Usage : CLIENT_ID=xxx CLIENT_SECRET=yyy node set-form-field.js
 * (nécessite .tokens.json créé par oauth-test-server.js lors de l'installation)
 */
const API = "https://api.hubapi.com";
const { CLIENT_ID, CLIENT_SECRET } = process.env;
const PROPS = [
  "sirdata_tracking_consent",
  "sirdata_consent_timestamp",
  "sirdata_consent_source",
  "sirdata_consent_proof_id",
];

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

  for (const name of PROPS) {
    const r = await fetch(`${API}/crm/v3/properties/contacts/${name}`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ formField: true }),
    });
    console.log(r.ok ? `✅ ${name} → formField: true` : `❌ ${name}: HTTP ${r.status} ${await r.text()}`);
  }
})();
