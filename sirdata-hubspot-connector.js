/*!
 * Sirdata CMP → HubSpot Connector (v1.0)
 * Remonte automatiquement le consentement tracking email collecté par la CMP
 * Sirdata (ABconsent, TCF v2.2) vers les propriétés de contact HubSpot.
 * 100 % client-side — aucun serveur requis.
 *
 * Prérequis :
 *   1. L'app « Sirdata CMP » installée depuis le HubSpot App Marketplace
 *      (elle crée les propriétés de contact automatiquement).
 *   2. Le formulaire technique « Sirdata - Consentement tracking » publié
 *      (voir le guide d'installation, étape 2).
 *   3. Le tag CMP Sirdata présent sur la page.
 *
 * Usage :
 *   <script src="sirdata-hubspot-connector.js"></script>
 *   <script>
 *     SirdataHubSpot.init({
 *       portalId: "148843251",          // ID de votre portail HubSpot
 *       formGuid: "xxxx-xxxx-xxxx",     // GUID du formulaire technique
 *       region: "eu1",                   // "eu1" ou "na1" selon votre portail
 *       purposes: [1]                    // purposes TCF requis pour "granted"
 *     });
 *     // Dès que l'email du visiteur est connu (clic email, login, préférences) :
 *     SirdataHubSpot.identify("visiteur@exemple.com");
 *   </script>
 */
(function (window, document) {
  "use strict";

  var cfg = null;
  var lastSent = null;      // dernier statut envoyé (anti-doublon)
  var pending = null;       // consentement en attente d'un email
  var EMAIL_KEY = "sirdata_hs_email";

  function log(msg) { if (cfg && cfg.debug) console.log("[SirdataHubSpot] " + msg); }

  function getEmail() {
    try { return window.localStorage.getItem(EMAIL_KEY) || null; } catch (e) { return null; }
  }

  function submit(consent, tcString) {
    var email = getEmail();
    if (!email) { pending = { consent: consent, tcString: tcString }; log("choix CMP mémorisé, en attente d'un email (identify)"); return; }
    if (consent === lastSent) return;
    var proofId = "tcf_" + (tcString ? tcString.slice(0, 24) : "no-tcstring") + "_" + Date.now();
    var utk = (document.cookie.match(/(?:^|;\s*)hubspotutk=([^;]*)/) || [])[1];
    var url = "https://api-" + cfg.region + ".hsforms.com/submissions/v3/integration/submit/" +
              cfg.portalId + "/" + cfg.formGuid;
    fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fields: [
          { objectTypeId: "0-1", name: "email", value: email },
          { objectTypeId: "0-1", name: "sirdata_tracking_consent", value: consent },
          { objectTypeId: "0-1", name: "sirdata_consent_source", value: "CMP Sirdata ABconsent (TCF v2.2)" },
          { objectTypeId: "0-1", name: "sirdata_consent_proof_id", value: proofId }
        ],
        context: { pageUri: location.href, pageName: document.title, hutk: utk }
      })
    }).then(function (r) {
      if (r.ok) { lastSent = consent; log("consentement « " + consent + " » synchronisé pour " + email); }
      else { log("échec HTTP " + r.status); }
    }).catch(function (e) { log("erreur réseau : " + e); });
  }

  function onTcData(tcData, success) {
    if (!success || !tcData) return;
    if (tcData.eventStatus !== "useractioncomplete" && tcData.eventStatus !== "tcloaded") return;
    var granted = cfg.purposes.every(function (p) {
      return tcData.purpose && tcData.purpose.consents && tcData.purpose.consents[p];
    });
    submit(granted ? "granted" : "denied", tcData.tcString);
  }

  function waitForTcfApi() {
    if (typeof window.__tcfapi === "function") {
      window.__tcfapi("addEventListener", 2, onTcData);
    } else {
      setTimeout(waitForTcfApi, 200);
    }
  }

  window.SirdataHubSpot = {
    init: function (options) {
      cfg = {
        portalId: String(options.portalId),
        formGuid: String(options.formGuid),
        region: options.region || "eu1",
        purposes: options.purposes || [1],
        debug: !!options.debug
      };
      // Email passé en paramètre d'URL (ex. lien de page de préférences) ?
      var m = location.search.match(/[?&]sd_email=([^&]+)/);
      if (m) this.identify(decodeURIComponent(m[1]));
      waitForTcfApi();
      log("initialisé (portail " + cfg.portalId + ")");
    },
    identify: function (email) {
      if (!email || !/.+@.+\..+/.test(email)) return;
      try { window.localStorage.setItem(EMAIL_KEY, email); } catch (e) {}
      log("email identifié");
      if (pending) { var p = pending; pending = null; submit(p.consent, p.tcString); }
    }
  };
})(window, document);
