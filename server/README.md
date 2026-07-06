# Backend de production — Sirdata CMP pour HubSpot

Serveur Node minimal (1 dépendance : `pg`) qui gère l'installation OAuth multi-portail,
le provisioning des propriétés et les statistiques de l'app page. Signature HubSpot v3
vérifiée sur `/stats`, tokens chiffrés au repos (AES-256-GCM) si `ENCRYPTION_KEY` est définie.

## Déploiement sur Clever Cloud (~10 min)

1. **Créer l'application** : [console.clever-cloud.com](https://console.clever-cloud.com) →
   Create → Application → *Node.js* (region **Paris**). Lier le repo git (dossier `server/`
   comme racine via `CC_NODE_START_GOAL` par défaut, ou pousser ce dossier dans un repo dédié).
2. **Ajouter Postgres** : Create → Add-on → *PostgreSQL* (plan DEV suffit) → le lier à l'app.
   La variable `POSTGRESQL_ADDON_URI` est injectée automatiquement.
3. **Variables d'environnement** (onglet Environment) :

   | Variable | Valeur |
   |---|---|
   | `CLIENT_ID` | Client ID de l'app (onglet Authentification) |
   | `CLIENT_SECRET` | Client secret (⚠️ régénéré au préalable) |
   | `BASE_URL` | `https://hubspot.sirdata.io` |
   | `ENCRYPTION_KEY` | `openssl rand -hex 32` (recommandé) |

4. **Déployer** : `git push clever main` (ou lien GitHub). Vérifier `GET /health` → `{"ok":true}`.
5. **Domaine** : onglet Domain names → ajouter `hubspot.sirdata.io`, puis créer le CNAME
   indiqué dans votre zone DNS `sirdata.io`. Le TLS est automatique.

## Côté HubSpot, après déploiement

1. `src/app/app-hsmeta.json` → `redirectUrls` : ajouter `https://hubspot.sirdata.io/oauth-callback`
   (déjà fait si vous lisez ceci depuis le repo à jour) → `hs project upload`.
2. Dans la listing Marketplace : champ « URL du bouton Installer » → choisir la nouvelle URL.
3. Tester une installation réelle depuis l'URL d'installation → la page « ✅ connectée » doit
   s'afficher et les propriétés apparaître dans le portail installé.
4. L'app page (stats) fonctionne alors sans le proxy local.

## Notes

- **Rotation du secret** : le `CLIENT_SECRET` ayant circulé pendant le développement,
  le régénérer dans HubSpot avant la mise en production et le mettre à jour ici.
- `server.js` est autonome : utilisable tel quel sur Scaleway/OVH/infra interne via le `Dockerfile`.
- Le tag site (`sirdata-hubspot-connector.js`) reste 100 % client-side et n'utilise pas ce backend.
