# Sirdata CMP pour HubSpot — Guide d'installation

**Mettez vos emails HubSpot en conformité CNIL en 15 minutes, sans développeur.**

Depuis la recommandation de la CNIL du 14 avril 2026, les pixels de suivi d'ouverture et de clic dans les emails nécessitent le consentement préalable du destinataire (comme les cookies). L'app Sirdata CMP synchronise automatiquement le consentement collecté par votre CMP Sirdata (ABconsent) vers vos contacts HubSpot, pour que vous ne trackiez que les contacts qui ont dit oui.

## Ce dont vous avez besoin

Un compte HubSpot (n'importe quel plan — les formulaires sont inclus partout), un compte Sirdata ABconsent avec la CMP installée sur votre site ([créer un compte](https://www.abconsent.com)), et 15 minutes. Aucun développement requis.

---

## Étape 1 — Installer l'app (1 minute)

1. Depuis le [HubSpot App Marketplace](https://ecosystem.hubspot.com/marketplace/apps), recherchez **Sirdata CMP** et cliquez sur **Installer l'application**.
2. Choisissez votre compte HubSpot et validez les autorisations.

✅ L'app crée automatiquement dans votre CRM le groupe de propriétés **« Sirdata — Consentement tracking »** avec 3 propriétés de contact :

| Propriété | Rôle |
|---|---|
| Consentement tracking email | `granted` / `denied` / `pending` / `exempt_deliverability` |
| Source du consentement | D'où vient le choix (bandeau CMP, page préférences…) |
| Référence de preuve | Identifiant de preuve horodaté (TC string + timestamp) |

## Étape 2 — Créer le formulaire technique (5 minutes, une seule fois)

Ce formulaire invisible sert de canal sécurisé entre votre site et HubSpot. Vos visiteurs ne le verront jamais.

1. Dans HubSpot : **Marketing → Formulaires → Créer un formulaire** → « Démarrer à partir d'une page blanche ».
2. Nommez-le `Sirdata - Consentement tracking (technique)`.
3. Ajoutez les champs (bouton **+** → onglet **Propriétés** → recherchez « Sirdata ») : **Consentement tracking email**, **Source du consentement**, **Référence de preuve**. Gardez le champ **E-mail**.
4. Au moment de publier, dans le panneau « Vérifier et mettre à jour » : activez **« Créez de nouveaux contacts pour les adresses e-mail »** et laissez reCAPTCHA **désactivé** (il bloquerait la synchronisation).
5. Publiez, puis copiez le **GUID du formulaire** : c'est la suite de caractères dans l'URL de l'éditeur (`.../new-editor/`**`6a2f856c-e4f4-...`**).

## Étape 3 — Ajouter le connecteur sur votre site (5 minutes)

Collez ce bloc sur vos pages, **après** votre tag CMP Sirdata habituel :

```html
<!-- Connecteur Sirdata CMP → HubSpot -->
<script src="https://VOTRE_CDN/sirdata-hubspot-connector.js"></script>
<script>
  SirdataHubSpot.init({
    portalId: "VOTRE_PORTAL_ID",   // Paramètres HubSpot → ID du compte
    formGuid: "VOTRE_FORM_GUID",   // copié à l'étape 2
    region:   "eu1"                // "eu1" (Europe) ou "na1" (US)
  });
</script>
```

Le connecteur écoute les choix faits dans votre bandeau CMP (standard IAB TCF v2.2) et les synchronise vers HubSpot dès que le visiteur est identifié. Pour identifier un visiteur dont vous connaissez l'email (clic depuis un email, connexion, page de préférences) :

```js
SirdataHubSpot.identify("visiteur@exemple.com");
```

Astuce : ajoutez `?sd_email={{contact.email}}` aux liens de vos emails HubSpot pointant vers votre page de préférences — l'identification est alors automatique.

## Étape 4 — N'envoyer tracké qu'aux contacts consentants (3 minutes)

1. **Contacts → Listes → Créer une liste active** nommée « Tracking consenti » avec le filtre : *Consentement tracking email (Sirdata)* **est égal à** *Consenti*.
2. Créez la liste miroir « Sans tracking » (valeur *différente de* Consenti).
3. Envoyez vos campagnes trackées à la première liste ; pour la seconde, désactivez le suivi des ouvertures/clics dans les options d'envoi de l'email.

💡 **Option avancée** : avec les [paramètres de confidentialité des données](https://knowledge.hubspot.com/privacy-and-consent/how-do-i-turn-on-gdpr-functionality-in-my-hubspot-account) activés, HubSpot ne tracke que les contacts ayant une base légale renseignée — vous pouvez alimenter cette propriété via un workflow déclenché par *Consentement tracking email = Consenti*.

## Étape 5 — Vérifier (1 minute)

Ouvrez votre site en navigation privée, répondez au bandeau CMP, puis identifiez-vous (ou utilisez un lien avec `?sd_email=votre@email.com`). Dans HubSpot, ouvrez le contact → **Afficher toutes les propriétés** → recherchez « sirdata » : le statut, la source et la preuve sont renseignés. Modifiez votre choix via le lien « modifier mes choix » de votre site : le contact se met à jour en quelques secondes.

---

## FAQ

**Où est la preuve du consentement ?** La Référence de preuve contient la TC string IAB (le choix encodé) et l'horodatage à la milliseconde. HubSpot conserve en plus l'historique horodaté de chaque changement de propriété et le journal des soumissions du formulaire technique (avec IP). En cas de contrôle CNIL, vous exportez l'historique du contact.

**Et les visiteurs anonymes ?** Un consentement ne peut être rattaché à un contact que si l'email est connu. C'est le cas là où ça compte : clics depuis vos emails, page de préférences, espace client. Le choix est mémorisé localement et synchronisé dès l'identification.

**Faut-il un plan HubSpot payant ?** Non. Les propriétés, formulaires et listes utilisés sont disponibles sur tous les plans, y compris gratuit.

**Quel délai de synchronisation ?** Quelques secondes.

**Le connecteur pose-t-il des cookies ?** Non. Il n'utilise que le stockage local pour mémoriser l'email identifié et lit le cookie HubSpot existant. Il ne fait aucun tracking lui-même.

**Besoin d'aide ?** [support](mailto:meb@sirdata.fr) · [documentation CMP Sirdata](https://cmp.docs.sirdata.net)
