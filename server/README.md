# Backend de production — Sirdata CMP pour HubSpot

Serveur Node minimal (1 dépendance : `pg`) qui gère l'installation OAuth multi-portail,
le provisioning des propriétés et les statistiques de l'app page. Signature HubSpot v3
vérifiée sur `/stats`, tokens chiffrés au repos (AES-256-GCM) si `ENCRYPTION_KEY` est définie.

## Déploiement sur Render (~10 min)

Option A — **Blueprint** : le fichier `render.yaml` de ce dossier décrit tout (web service
Node région **Frankfurt** + Postgres). Dashboard Render → New → Blueprint → sélectionner le repo.

Option B — manuel :

1. **New → PostgreSQL** (région Frankfurt, plan de base). Copier l'*Internal Database URL*.
2. **New → Web Service** → repo `sirdata-cmp-hubspot` → Root Directory `server`,
   Build `npm install --omit=dev`, Start `node server.js`, Health check `/health`.
3. **Variables d'environnement** :

   | Variable | Valeur |
   |---|---|
   | `CLIENT_ID` | Client ID de l'app (onglet Authentification) |
   | `CLIENT_SECRET` | Client secret (⚠️ régénéré au préalable) |
   | `BASE_URL` | `https://hubspot.sirdata.io` |
   | `ENCRYPTION_KEY` | `openssl rand -hex 32` (recommandé) |
   | `DATABASE_URL` | l'URL interne du Postgres (auto si Blueprint) |

4. Déployer, puis vérifier `GET /health` → `{"ok":true}`.
5. **Domaine** : Settings → Custom Domains → `hubspot.sirdata.io`, créer le CNAME indiqué
   dans la zone DNS `sirdata.io`. TLS automatique.

## Côté HubSpot, après déploiement

1. `src/app/app-hsmeta.json` contient déjà `https://hubspot.sirdata.io/oauth-callback`
   dans `redirectUrls` → `hs project upload`.
2. Dans la listing Marketplace : champ « URL du bouton Installer » → choisir la nouvelle URL.
3. Tester une installation réelle : la page « ✅ connectée » doit s'afficher et les
   propriétés apparaître dans le portail installé.
4. L'app page (stats) fonctionne alors sans le proxy local (`src/app/local.json` à supprimer
   ou renommer pour tester le trafic réel en dev).

## Notes

- **Rotation du secret** : le `CLIENT_SECRET` ayant circulé pendant le développement,
  le régénérer dans HubSpot avant la mise en production et le mettre à jour ici.
- Région **Frankfurt** = données en UE (cohérent avec le positionnement Sirdata).
- `server.js` est autonome : utilisable tel quel sur toute autre infra via le `Dockerfile`.
- Le tag site (`sirdata-hubspot-connector.js`) reste 100 % client-side et n'utilise pas ce backend.
