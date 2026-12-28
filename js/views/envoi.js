// Préparation d'un e-mail (quittance, reçu, dossier comptable) et réglages des envois.

import { html, useState, useEffect, useData, Page, Section, Btn, Text, Area, Select, Check, Sheet, toast, icon, useForm } from '../ui.js';
import { upsert, setObject, getData } from '../store.js';
import { modele, remplir, MODELES_DEFAUT, VARIABLES, gmailConfigure, chargerGoogle, demanderAccesGmail, creerBrouillonGmail, construireMime, lienBrouillon, ouvrirMessagerie, peutPartager, profilGmail } from '../mail.js';
import { buildPdf } from '../pdf/common.js';
import { docQuittance } from '../pdf/documents.js';
import { locatairesDe, nomsLocataires, bienDe, bailleurDe } from '../calc.js';
import { adresseLigne } from '../pdf/common.js';
import { eur, fmtDate, periodLabel, today, slug } from '../util.js';

// État global de la feuille d'envoi ------------------------------------------------
let spec = null;
const ecouteurs = new Set();
export function ouvrirEnvoi(s) { spec = { ...s, cle: Math.random() }; ecouteurs.forEach((f) => f(spec)); }
function fermer() { spec = null; ecouteurs.forEach((f) => f(null)); }

const taille = (n) => (n > 1e6 ? `${(n / 1e6).toFixed(1).replace('.', ',')} Mo` : `${Math.max(1, Math.round(n / 1000))} ko`);
const LIMITE_GMAIL = 20e6;

export function EnvoiSheet() {
  const [s, setS] = useState(spec);
  useEffect(() => { ecouteurs.add(setS); return () => ecouteurs.delete(setS); }, []);
  const [to, setTo] = useState('');
  const [objet, setObjet] = useState('');
  const [corps, setCorps] = useState('');
  const [pieces, setPieces] = useState(null);
  const [etat, setEtat] = useState('pret'); // pret | envoi | brouillon
  const [lien, setLien] = useState('');
  const [erreur, setErreur] = useState('');

  useEffect(() => {
    if (!s) return;
    const m = modele(s.modele);
    setTo(s.to || ''); setObjet(remplir(m.objet, s.vars)); setCorps(remplir(m.corps, s.vars));
    setPieces(null); setEtat('pret'); setLien(''); setErreur('');
    if (gmailConfigure()) chargerGoogle().catch(() => {});
    let ok = true;
    s.preparer().then((p) => ok && setPieces(p)).catch((e) => ok && setErreur(`Pièce jointe impossible à préparer : ${e.message}`));
    return () => { ok = false; };
  }, [s?.cle]);
  if (!s) return null;

  const poids = (pieces || []).reduce((t, p) => t + p.blob.size, 0);
  const gmail = gmailConfigure() && poids < LIMITE_GMAIL;
  const noter = (via) => s.onPrepare?.(via, to);

  const viaGmail = async () => {
    setErreur('');
    const acces = demanderAccesGmail(); // ouvre la fenêtre Google pendant le clic
    setEtat('envoi');
    try {
      const mime = await construireMime({ to, objet, corps, pieces });
      const r = await creerBrouillonGmail(acces, mime);
      setLien(lienBrouillon(r.messageId));
      setEtat('brouillon');
      noter('gmail');
    } catch (e) {
      setEtat('pret');
      setErreur(e.message);
    }
  };
  const viaMessagerie = async () => {
    setErreur('');
    try {
      const via = await ouvrirMessagerie({ to, objet, corps, pieces });
      noter(via);
      toast(via === 'partage' ? (to ? 'Adresse du destinataire copiée : collez-la dans « À »' : 'Choisissez votre application de messagerie') : 'Pièce jointe téléchargée : ajoutez-la au mail avant d’envoyer', { duration: 7000 });
      fermer();
    } catch (e) {
      if (e.name !== 'AbortError') setErreur(`Ouverture impossible : ${e.message}`);
    }
  };

  if (etat === 'brouillon') {
    return html`<${Sheet} open=${true} onClose=${fermer} title="Brouillon prêt dans Gmail">
      <p class="banner ok"><span>${icon('check')} Le mail est enregistré dans vos brouillons Gmail, avec la pièce jointe. Relisez-le puis cliquez sur <b>Envoyer</b> dans Gmail.</span></p>
      <div class="stack-btns">
        <a class="btn btn-primary" href=${lien} target="_blank" rel="noopener" onClick=${() => setTimeout(fermer, 300)}>Ouvrir le brouillon dans Gmail</a>
        <${Btn} onClick=${fermer}>Fermer<//>
      </div>
      <p class="hint">Sur téléphone, le brouillon apparaît aussi dans l’application Gmail, dossier Brouillons.</p>
    <//>`;
  }

  return html`<${Sheet} open=${true} onClose=${fermer} title=${s.titre}
    footer=${html`
      ${gmail && html`<${Btn} variant="primary" icon="file" onClick=${viaGmail} disabled=${!pieces || etat === 'envoi' || !to}>${etat === 'envoi' ? 'Création…' : 'Créer le brouillon Gmail'}<//>`}
      <${Btn} variant=${gmail ? 'secondary' : 'primary'} icon="share" onClick=${viaMessagerie} disabled=${!pieces}>${gmail ? 'Autre messagerie' : peutPartager(pieces || []) ? 'Ouvrir ma messagerie' : 'Préparer dans ma messagerie'}<//>`}>
    <${Text} label="À" type="email" value=${to} onValue=${setTo} placeholder=${s.placeholderTo || 'adresse@exemple.fr'} hint=${!to ? s.aideTo : null} />
    <${Text} label="Objet" value=${objet} onValue=${setObjet} />
    <${Area} label="Message" value=${corps} onValue=${setCorps} rows=${7} />
    <p class="piece-jointe">${icon('clip')} ${pieces ? pieces.map((p) => `${p.nom} (${taille(p.blob.size)})`).join(', ') : 'Préparation de la pièce jointe…'}</p>
    ${gmailConfigure() && poids >= LIMITE_GMAIL && html`<p class="banner">Pièce jointe trop lourde pour Gmail (${taille(poids)}) : téléchargez-la et transmettez-la par un service de transfert.</p>`}
    ${erreur && html`<p class="banner urgent">${erreur}</p>`}
    <p class="hint">${gmail
      ? 'Le brouillon est créé dans votre Gmail : rien ne part sans votre validation.'
      : html`Rien ne part sans votre validation. Pour obtenir directement un brouillon Gmail avec destinataire et pièce jointe, <a class="link" href="#/emails" onClick=${fermer}>connectez Gmail</a>.`}</p>
  <//>`;
}

// Quittance ou reçu d'une période ---------------------------------------------------------
export function envoyerQuittance(data, bail, e) {
  const locs = locatairesDe(data, bail);
  const complet = e.statut === 'paye';
  const premier = locs[0] || {};
  const to = locs.map((l) => l.email).filter(Boolean).join(', ');
  const nom = `${complet ? 'quittance' : 'recu'}-${e.periode}-${slug(nomsLocataires(data, bail))}.pdf`;
  ouvrirEnvoi({
    titre: complet ? `Envoyer la quittance de ${periodLabel(e.periode)}` : `Envoyer le reçu de ${periodLabel(e.periode)}`,
    modele: complet ? 'quittance' : 'recu',
    to,
    aideTo: html`Aucune adresse e-mail enregistrée pour ce locataire. <a class="link" href=${`#/locataire/${premier.id}`}>Compléter la fiche</a>`,
    vars: {
      prenom: locs.map((l) => l.prenom).filter(Boolean).join(' et ') || 'Madame, Monsieur',
      nom: nomsLocataires(data, bail), periode: periodLabel(e.periode), montant: eur(e.total), montant_recu: eur(e.paye), reste: eur(Math.max(0, e.reste)),
      date_paiement: fmtDate(e.datePaiement), adresse: adresseLigne(bienDe(data, bail)), bailleur: bailleurDe(data, bail).nom || '',
    },
    preparer: async () => [{ blob: await buildPdf(docQuittance(getData(), bail, e)), nom, type: 'application/pdf' }],
    onPrepare: (via, dest) => upsert('documents', { id: `envoi-${bail.id}-${e.periode}-${complet ? 'q' : 'r'}`, type: complet ? 'envoi-quittance' : 'envoi-recu', bailId: bail.id, periode: e.periode, date: today(), via, destinataires: dest }),
  });
}

export function envoiDe(data, bailId, periode) {
  return data.documents.find((d) => d.bailId === bailId && d.periode === periode && d.type === 'envoi-quittance')
    || data.documents.find((d) => d.bailId === bailId && d.periode === periode && d.type === 'envoi-recu');
}

// Réglages : modèles, comptable, Gmail ----------------------------------------------------
export function Emails() {
  const data = useData();
  const r = data.reglages || {};
  const [mods, setMods] = useState(() => ({
    quittance: modele('quittance'), recu: modele('recu'), comptable: modele('comptable'),
  }));
  const [comptable, setComptable] = useState(r.emailComptable || '');
  const [clientId, setClientId] = useState(r.gmailClientId || '');
  const [adresse, setAdresse] = useState(r.gmailAdresse || '');
  const [test, setTest] = useState(null);
  const origine = location.origin;

  const enregistrer = () => {
    setObject('reglages', { modeles: mods, emailComptable: comptable.trim(), gmailClientId: clientId.trim(), gmailAdresse: adresse.trim() });
    toast('Réglages des e-mails enregistrés');
  };
  const setM = (type, champ, v) => setMods((m) => ({ ...m, [type]: { ...m[type], [champ]: v } }));
  const tester = async () => {
    setObject('reglages', { gmailClientId: clientId.trim(), gmailAdresse: adresse.trim() });
    setTest({ ok: null, message: 'Connexion…' });
    try {
      await chargerGoogle();
      const p = await profilGmail(demanderAccesGmail());
      setTest({ ok: true, message: `Connecté à ${p.emailAddress}. Les brouillons seront créés dans cette boîte.` });
      if (!adresse) setAdresse(p.emailAddress);
    } catch (e) { setTest({ ok: false, message: e.message }); }
  };
  useEffect(() => { if (clientId) chargerGoogle().catch(() => {}); }, []);

  const bloc = (type, titre) => html`<fieldset><legend>${titre}</legend>
    <${Text} label="Objet" value=${mods[type].objet} onValue=${(v) => setM(type, 'objet', v)} />
    <${Area} label="Message" value=${mods[type].corps} onValue=${(v) => setM(type, 'corps', v)} rows=${7} />
    <p class="hint">Variables : ${VARIABLES[type].map((v) => `{${v}}`).join(' ')}</p>
    <button class="link small" onClick=${() => setMods((m) => ({ ...m, [type]: { ...MODELES_DEFAUT[type] } }))}>Rétablir le texte par défaut</button>
  </fieldset>`;

  return html`<${Page} title="E-mails" sub="Mails types pour les quittances et le comptable" backTo="/plus">
    <div class="form">
      <p class="hint">Le bouton « Envoyer » d’une quittance prépare un mail à partir de ces modèles, pièce jointe comprise. Vous relisez et validez l’envoi vous-même.</p>
      ${bloc('quittance', 'Mail type : quittance')}
      ${bloc('recu', 'Mail type : reçu de paiement partiel')}
      <fieldset><legend>Comptable</legend>
        <${Text} label="E-mail du comptable" type="email" value=${comptable} onValue=${setComptable} />
      </fieldset>
      ${bloc('comptable', 'Mail type : envoi au comptable')}
      <fieldset><legend>Brouillons Gmail (facultatif)</legend>
        <p>Avec Gmail connecté, « Envoyer » crée directement un <b>brouillon</b> complet (destinataire, objet, message, PDF) dans votre boîte : il ne reste qu’à l’ouvrir et cliquer sur Envoyer. Sans Gmail, l’application ouvre la messagerie du téléphone avec le PDF joint.</p>
        <details class="guide">
          <summary>Configurer la connexion Gmail (une seule fois, 10 minutes)</summary>
          <ol class="steps">
            <li>Ouvrez <a class="link" href="https://console.cloud.google.com/projectcreate" target="_blank" rel="noopener">Google Cloud</a> avec votre compte Gmail et créez un projet « Carnet de location ».</li>
            <li>Activez l’<a class="link" href="https://console.cloud.google.com/apis/library/gmail.googleapis.com" target="_blank" rel="noopener">API Gmail</a> pour ce projet.</li>
            <li>Dans <b>Google Auth Platform</b> (écran de consentement OAuth) : type <b>Externe</b>, nom de l’application, votre e-mail. Dans <b>Audience</b>, laissez le statut « En test » et ajoutez votre adresse Gmail comme <b>utilisateur test</b>.</li>
            <li>Dans <b>Clients</b>, créez un client OAuth de type <b>Application Web</b>. Dans « Origines JavaScript autorisées », ajoutez <code>${origine}</code>.</li>
            <li>Copiez l’<b>ID client</b> (il se termine par <code>.apps.googleusercontent.com</code>) et collez-le ci-dessous.</li>
            <li>À la première connexion, Google affiche « Google n’a pas validé cette application » : c’est normal pour votre propre application en test. Cliquez sur <b>Continuer</b>.</li>
          </ol>
        </details>
        <${Text} label="ID client OAuth" value=${clientId} onValue=${setClientId} placeholder="123456789-abc.apps.googleusercontent.com" autocapitalize="off" />
        <${Text} label="Adresse Gmail (facultatif)" type="email" value=${adresse} onValue=${setAdresse} hint="Utile si vous avez plusieurs comptes Google : la bonne boîte s’ouvre directement." />
        ${test && html`<p class=${`banner ${test.ok ? 'ok' : test.ok === false ? 'urgent' : ''}`}>${test.message}</p>`}
        <div class="row-btns"><${Btn} onClick=${tester} disabled=${!clientId.trim()}>Tester la connexion<//>
          ${r.gmailClientId && html`<${Btn} variant="ghost" onClick=${() => { setClientId(''); setObject('reglages', { gmailClientId: '' }); setTest(null); }}>Retirer<//>`}</div>
        <p class="hint">Autorisation demandée : créer des brouillons (« gmail.compose »). L’application ne lit pas vos mails et n’envoie rien elle-même. L’autorisation dure une heure, puis Google la redemande d’un clic.</p>
      </fieldset>
      <div class="form-actions"><${Btn} variant="primary" onClick=${enregistrer}>Enregistrer<//></div>
    </div>
  <//>`;
}
