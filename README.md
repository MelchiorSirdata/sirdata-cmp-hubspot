# Sirdata CMP — App HubSpot (developer projects, platform 2025.2)

Projet HubSpot pour l'app publique « Sirdata CMP » (voir `../hubspot-integration-spec.md`).

## Déployer (3 commandes, ~5 min)

À lancer dans ton terminal, dans ce dossier (`hubspot-app/`) :

```bash
# 1. Installer le CLI HubSpot (une seule fois)
npm install -g @hubspot/cli@latest

# 2. Authentifier le CLI sur le compte Sirdata (148805449, EU1)
#    → ouvre le navigateur, génère une "personal access key", colle-la dans le terminal
hs account auth

# 3. Uploader le projet → crée l'app dans HubSpot et déclenche le build
hs project upload
```

Puis `hs project open` pour voir le projet dans HubSpot. L'app apparaît sous **Développement → Projets** ; le Client ID / Client secret sont dans l'onglet **Auth** de l'app.

## Après l'upload

1. **Compte de test** : Développement → Test en cours → « Create developer test account », puis onglet Distribution de l'app → « Add test install(s) ».
2. **Redirect URL de prod** : remplacer `http://localhost:3000/oauth-callback` dans `src/app/app-hsmeta.json` par l'URL du backend OAuth Sirdata quand il existe, puis re-`hs project upload`.
3. **Support** : compléter `support` (documentationUrl, supportUrl) avant la soumission Marketplace.
4. **Listing Marketplace** : Développement → « Listing des applications » → créer la listing (nécessite l'app buildée + vidéo démo + guide d'installation, cf. exigences P0 de la spec).

## Config actuelle

- **Nom** : Sirdata CMP (pas de « Hub »/« HubSpot » dans le nom — exigence Marketplace)
- **Distribution** : `marketplace` · **Auth** : OAuth
- **Scopes** (minimaux, spec P0-5) : `crm.objects.contacts.read`, `crm.objects.contacts.write`, `crm.schemas.contacts.write`
- Les 3 propriétés custom (`sirdata_tracking_consent`, `sirdata_consent_source`, `sirdata_consent_proof_id`) sont créées par le backend à l'installation via `POST /crm/v3/properties/contacts` — pas dans ce projet.
