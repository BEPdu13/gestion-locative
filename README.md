# Carnet de location

Application web de suivi de gestion locative pour un ou plusieurs logements meublés. Elle s'utilise sur le téléphone comme une application, fonctionne hors ligne, et s'héberge gratuitement sur GitHub Pages.

## Ce qu'elle fait

- **Loyers** : échéancier mensuel automatique (avec prorata à l'entrée et à la sortie), encaissement en deux touches, paiements partiels, impayés signalés.
- **Quittances** : PDF signé de votre main. Le bouton **Envoyer** prépare le mail type (destinataire, objet, message, PDF joint) : vous le relisez et validez l'envoi vous-même. Reçu pour un paiement partiel, quittances de l'année en un seul PDF, avis d'échéance.
- **Dépenses** : taxe foncière, copropriété, assurance, prêt, travaux…, avec photo du justificatif et charges récupérables.
- **Bail meublé** : PDF établi selon le contrat type en vigueur depuis le 1er octobre 2026 (décret n° 2026-596). Les baux étudiant (9 mois) et mobilité sont aussi possibles. Signature électronique avec Yousign, ou sur papier. Un logement peut aussi avoir **son propre modèle de bail** (votre texte repris tel quel) : seuls le locataire, la date d'entrée, le loyer, les charges et le dépôt changent d'un bail à l'autre.
- **Plusieurs propriétaires** : chaque logement peut avoir son propre bailleur (nom, adresse, signature), repris sur son bail, ses quittances et ses courriers.
- **États des lieux** : entrée et sortie pièce par pièce, avec photos, relevés de compteurs, clés et inventaire du mobilier obligatoire pré-rempli. Les deux parties signent sur l'écran du téléphone. La sortie est comparée automatiquement à l'entrée.
- **Révision IRL** : calcul, lettre au locataire, blocage pour les logements classés F ou G.
- **Régularisation des charges** (si provisions) avec décompte PDF.
- **Fin de bail** : congé, préavis, délai de restitution du dépôt de garantie, retenues et lettre de restitution.
- **Alertes** : impayés, révision possible, échéance du bail, attestation d'assurance à demander, régularisation, dépôt à restituer, DPE.
- **Bilan annuel** : recettes, dépenses par catégorie, repères micro-BIC et réel, PDF.
- **Export pour le comptable** : un ZIP par année avec le journal des recettes et dépenses (comptes suggérés, numéros de pièce), la synthèse par compte, le registre des immobilisations, l'état des loyers, les justificatifs renommés, le bilan et les quittances. Il s'envoie au comptable avec un mail type.

## Mise en ligne sur GitHub Pages (10 minutes)

GitHub Pages est gratuit pour un dépôt **public**. Le code de l'application est public, mais **aucune donnée** n'y est jamais enregistrée : vos données restent sur votre appareil et, si vous le souhaitez, dans un second dépôt **privé** (voir plus bas).

1. Créez un compte sur [github.com](https://github.com) si vous n'en avez pas.
2. Cliquez sur **New repository**. Nom : `gestion-locative`. Visibilité : **Public**. Validez avec **Create repository**.
3. Sur la page du dépôt, cliquez sur **uploading an existing file** (ou **Add file › Upload files**). Glissez **le contenu** du dossier `gestion-locative` (les fichiers et sous-dossiers, pas le dossier lui-même), y compris le fichier `.nojekyll`. Cliquez sur **Commit changes**.
   - Sur Mac, les fichiers commençant par un point sont masqués : `Cmd + Maj + .` dans le Finder pour les afficher.
4. Ouvrez **Settings › Pages**. Dans **Build and deployment**, choisissez **Deploy from a branch**, branche **main**, dossier **/ (root)**, puis **Save**.
5. Après une à deux minutes, l'application est disponible à l'adresse `https://VOTRE-COMPTE.github.io/gestion-locative/`.

### L'installer sur le téléphone

- **iPhone** (Safari) : ouvrez l'adresse, touchez **Partager**, puis **Sur l'écran d'accueil**.
- **Android** (Chrome) : ouvrez l'adresse, menu **⋮**, puis **Installer l'application** ou **Ajouter à l'écran d'accueil**.

L'application s'ouvre ensuite en plein écran et fonctionne sans réseau.

## Retrouver ses données sur le téléphone ET l'ordinateur

Sans configuration, les données restent sur l'appareil où vous les saisissez. Pour les synchroniser entre plusieurs appareils, l'application les enregistre dans un dépôt GitHub **privé**.

1. Créez un second dépôt : **New repository**, nom `gestion-locative-donnees`, visibilité **Private**, et cochez **Add a README file** (indispensable pour initialiser le dépôt).
2. Créez un jeton d'accès limité à ce seul dépôt : [github.com/settings/personal-access-tokens/new](https://github.com/settings/personal-access-tokens/new)
   - **Token name** : `Carnet de location`
   - **Expiration** : par exemple 1 an (notez la date : il faudra le renouveler)
   - **Repository access** : **Only select repositories** › `gestion-locative-donnees`
   - **Permissions › Repository permissions › Contents** : **Read and write**
   - **Generate token**, puis copiez le jeton (`github_pat_…`). Il ne s'affiche qu'une fois.
3. Dans l'application : **Plus › Synchronisation GitHub**. Saisissez votre nom de compte, `gestion-locative-donnees` et le jeton, puis **Enregistrer et synchroniser**.
4. Faites de même sur chaque appareil. Les modifications partent automatiquement quelques secondes après chaque saisie, et sont récupérées à l'ouverture de l'application.

Le dépôt de données contient `data.json` (toutes les informations) et un dossier `fichiers/` (photos, justificatifs, baux signés). L'historique Git garde chaque version : c'est aussi une sauvegarde.

## Envoyer les quittances par e-mail

Après un encaissement, ou depuis chaque mois de l'écran Loyers, le bouton **Envoyer** ouvre un mail pré-rempli à partir de votre modèle (**Plus › E-mails**). Rien ne part automatiquement :

- **Sans configuration** : sur le téléphone, la feuille de partage s'ouvre avec le PDF joint et le message. Choisissez Mail ou Gmail ; l'adresse du locataire est copiée, collez-la dans « À ». Sur ordinateur, le PDF est téléchargé et la messagerie s'ouvre avec le destinataire, l'objet et le message : ajoutez la pièce jointe.
- **Avec Gmail connecté** (recommandé) : l'application crée un **brouillon complet** dans votre Gmail (destinataire, objet, message, PDF). Vous l'ouvrez, le relisez et cliquez sur Envoyer.

Chaque mois indique « Mail préparé le … » une fois le mail créé.

### Connecter Gmail (une fois, environ 10 minutes)

1. Sur [console.cloud.google.com](https://console.cloud.google.com/projectcreate), connecté avec votre compte Gmail, créez un projet « Carnet de location ».
2. Activez l'[API Gmail](https://console.cloud.google.com/apis/library/gmail.googleapis.com) pour ce projet.
3. **Google Auth Platform** (écran de consentement OAuth) : type **Externe**, nom de l'application, votre e-mail. Dans **Audience**, laissez le statut « En test » et ajoutez votre adresse Gmail comme **utilisateur test**.
4. **Clients › Créer un client** : type **Application Web**. Dans « Origines JavaScript autorisées », ajoutez `https://VOTRE-COMPTE.github.io` (l'adresse exacte est affichée dans l'écran E-mails de l'application).
5. Copiez l'**ID client** (`….apps.googleusercontent.com`) dans **Plus › E-mails**, puis **Tester la connexion**.

À la première connexion, Google affiche « Google n'a pas validé cette application » : c'est normal pour une application personnelle en test, cliquez sur **Continuer**. L'application demande uniquement le droit de créer des brouillons (`gmail.compose`) : elle ne lit pas vos mails et n'envoie rien elle-même. L'autorisation dure une heure ; au-delà, Google la redemande d'un clic.

## Export pour le comptable

**Plus › Export pour le comptable** (ou depuis le bilan) : choisissez l'année, puis **Créer le dossier**. Le ZIP contient :

| Fichier | Contenu |
|---|---|
| `journal-AAAA.csv` | Une ligne par opération : date, pièce (R- recettes, D- dépenses), compte suggéré, libellé, tiers, montant, catégorie, charge récupérable, traitement au réel, nom du justificatif |
| `synthese-par-compte-AAAA.csv` | Totaux par compte : loyers (706), charges refacturées et régularisations (708), retenues sur dépôt de garantie (758), dépenses par compte |
| `immobilisations-AAAA.csv` | Prix d'achat, frais d'acquisition, mobilier et travaux d'amélioration depuis l'achat, pour les amortissements |
| `etat-des-loyers-AAAA.csv` | Loyers appelés, encaissés et restant dus au 31 décembre |
| `justificatifs/` | Photos et PDF des factures, renommés `pièce_date_catégorie_montant` |
| `bilan-AAAA.pdf`, `quittances-AAAA-….pdf` | Récapitulatif et quittances de l'année |

Les CSV s'ouvrent dans Excel (séparateur point-virgule, décimales avec virgule). Les comptes sont des suggestions à faire valider par votre comptable. Le bouton **Envoyer au comptable** prépare le mail type avec le ZIP joint (adresse du comptable dans **Plus › E-mails**).

Pour un export complet, photographiez les justificatifs au fil de l'eau et enregistrez la date de règlement des régularisations de charges (fiche du bail › Régularisation des charges).

## Logement avec son propre modèle de bail

Un modèle de bail contient des noms et des adresses : il n'est jamais placé dans le code public. Il arrive sous forme d'un fichier d'import :

1. **Plus › Sauvegarde › Importer** et choisissez le fichier. Le logement est ajouté à vos données sans rien effacer.
2. Le logement apparaît dans **Dossier**, avec son bailleur et son modèle de bail. Les loyer, charges et dépôt proposés se modifient dans sa fiche, rubrique **Modèle de bail**.
3. **Dossier › Baux › Nouveau** : choisissez ce logement. Le formulaire se réduit au locataire, à la date d'entrée, au loyer, aux charges, au dépôt et au loyer du précédent locataire. La première échéance (au prorata) est calculée automatiquement.

**Revenir au contrat type** (fiche du logement) retire le modèle importé ; le bail est alors généré selon le contrat type réglementaire. Les autres logements ne sont pas concernés.

## Signature électronique du bail

Avec un bail tous les deux ans environ, une intégration par API ne se justifie pas. L'offre API de Yousign est facturée à partir d'une centaine d'euros par mois. Elle exigerait aussi un serveur pour cacher la clé secrète, ce qu'une page publique ne permet pas. Le parcours retenu :

1. Dans la fiche du bail : **Faire signer le bail › Bail PDF**.
2. Sur [Yousign (devenu Youtrust)](https://youtrust.com/fr-fr), l'offre **Free** permet 2 demandes de signature par mois, avec jusqu'à 5 signataires chacune. C'est une signature électronique simple, juridiquement reconnue. Déposez le PDF et ajoutez-vous ainsi que chaque locataire comme signataires.
3. Une fois signé, téléchargez le PDF depuis Yousign et joignez-le dans l'application. Le bail passe alors au statut « En cours ».

DocuSign n'a pas d'offre gratuite (Personal à 9 € par mois pour 5 envois). Yousign est plus simple et gratuit pour cet usage.

À joindre au bail : diagnostics, notice d'information officielle (arrêté du 9 octobre 2026, disponible sur service-public.fr), état des lieux et inventaire.

## À faire régulièrement

- **IRL** : chaque trimestre, ajoutez le nouvel indice dans **Plus › Indices IRL** (publications mi-janvier, mi-avril, mi-juillet, mi-octobre). Les valeurs du 1er trimestre 2022 au 3e trimestre 2026 sont déjà incluses.
- **Assurance du locataire** : l'alerte apparaît à l'échéance de l'attestation.
- **Sauvegarde** : même avec GitHub, un export complet de temps en temps (**Plus › Sauvegarde**) ne coûte rien.

## Mettre à jour l'application

Remplacez les fichiers modifiés dans le dépôt `gestion-locative`, et augmentez la valeur `VERSION` en haut du fichier `sw.js` pour que les téléphones récupèrent la nouvelle version (elle s'applique à la deuxième ouverture).

## Confidentialité

- Le code (dépôt public) ne contient aucune donnée personnelle.
- Les données des locataires restent sur vos appareils et dans votre dépôt privé. Le jeton GitHub reste sur l'appareil et n'est envoyé qu'à GitHub.
- L'application refuse de considérer comme sûr un dépôt de données public et l'affiche lors du test de connexion.
- Pensez à supprimer les données d'un ancien locataire quand elles ne sont plus utiles (délais de prescription : 3 ans pour les loyers).

## Limites

- Le bail suit la structure du contrat type réglementaire. Relisez-le avant la première utilisation et adaptez les conditions particulières à votre situation.
- Les repères fiscaux du bilan (micro-BIC : abattement de 50 %, plafond de 83 600 € pour les revenus 2026 à 2028) sont des aides à la gestion. Ils ne calculent ni amortissements ni déficits reportables.
- Les quittances et courriers reprennent vos coordonnées et votre signature saisies dans **Plus › Vos coordonnées**, ou celles du bailleur indiqué dans la fiche du logement.
- Un modèle de bail importé est repris tel quel : sa conformité aux textes en vigueur reste à vérifier par le bailleur.

## Structure

```
index.html              page unique
manifest.webmanifest    installation sur l'écran d'accueil
sw.js                   fonctionnement hors ligne
css/app.css             styles
js/app.js               navigation
js/store.js             données (stockage local, fusion entre appareils)
js/sync.js              synchronisation avec le dépôt GitHub privé
js/mail.js              mails types, brouillons Gmail, messagerie du téléphone
js/export.js            dossier ZIP pour le comptable
js/files.js             photos et justificatifs (IndexedDB)
js/calc.js              échéancier, IRL, régularisation, alertes, bilan
js/referentiel.js       IRL, catégories, modèles d'état des lieux, mobilier obligatoire
js/pdf/                 quittances, bail (contrat type ou modèle propre au logement), état des lieux, courriers
js/views/               écrans
vendor/, js/lib/         Preact + htm (MIT), pdfmake (MIT), fflate (MIT), polices Schibsted Grotesk et Barlow Condensed (OFL)
```

Aucune étape de compilation : les fichiers sont servis tels quels.
