// Dossier annuel pour le comptable : aperçu, création du ZIP, envoi.

import { html, useState, useData, Page, Section, Row, Btn, Select, Check, toast, icon } from '../ui.js';
import { construireExport, perimetre } from '../export.js';
import { bilan } from '../calc.js';
import { categorie } from '../referentiel.js';
import { eur, fmtDate, today, downloadBlob } from '../util.js';
import { ouvrirEnvoi } from './envoi.js';

export function ExportComptable() {
  const data = useData();
  const annees = [...new Set([today().slice(0, 4), ...data.paiements.map((p) => (p.date || '').slice(0, 4)), ...data.depenses.map((d) => (d.date || '').slice(0, 4))])].filter(Boolean).sort().reverse();
  // De janvier à mai, l'année à transmettre est en général l'année précédente
  const defaut = Number(today().slice(5, 7)) <= 5 && annees[1] ? annees[1] : annees[0];
  const [annee, setAnnee] = useState(defaut);
  const [bien, setBien] = useState('');
  const [justifs, setJustifs] = useState(true);
  const [quitt, setQuitt] = useState(true);
  const [etape, setEtape] = useState('');
  const [resultat, setResultat] = useState(null);
  const p = perimetre(data, annee, bien || null);
  const bl = bilan(data, Number(annee), bien || null);
  const nomBien = bien ? data.biens.find((b) => b.id === bien)?.nom : data.biens.length === 1 ? data.biens[0].nom : 'tous les logements';

  const creer = async () => {
    setResultat(null);
    setEtape('Préparation…');
    try {
      const r = await construireExport(data, annee, { bienId: bien || null, justificatifs: justifs, quittances: quitt, onProgress: setEtape });
      setResultat(r);
      if (r.resume.manquants.length) toast(`${r.resume.manquants.length} justificatif(s) introuvable(s) sur cet appareil`, { tone: 'err' });
    } catch (e) {
      console.error(e);
      toast(`Export impossible : ${e.message}`, { tone: 'err' });
    }
    setEtape('');
  };
  const envoyer = () => ouvrirEnvoi({
    titre: `Envoyer le dossier ${annee} au comptable`,
    modele: 'comptable',
    to: data.reglages?.emailComptable || '',
    aideTo: html`Enregistrez l’adresse de votre comptable dans <a class="link" href="#/emails">E-mails</a>.`,
    vars: { annee, bien: nomBien, recettes: eur(bl.recettes), depenses: eur(bl.totalDepenses), bailleur: data.bailleur?.nom || '' },
    preparer: async () => [{ blob: resultat.blob, nom: resultat.nom, type: 'application/zip' }],
  });

  return html`<${Page} title="Export pour le comptable" sub="Un dossier ZIP par année, prêt à transmettre" backTo="/plus">
    <div class="filters">
      <${Select} label="Année" value=${annee} onValue=${(v) => { setAnnee(v); setResultat(null); }} options=${annees} />
      ${data.biens.length > 1 && html`<${Select} label="Logement" value=${bien} onValue=${(v) => { setBien(v); setResultat(null); }} placeholder="Tous" options=${data.biens.map((b) => ({ value: b.id, label: b.nom }))} />`}
    </div>
    <dl class="chiffres">
      <div><dt>Recettes</dt><dd class="num">${eur(bl.recettes, { decimals: false })}</dd></div>
      <div><dt>Dépenses</dt><dd class="num">${eur(bl.totalDepenses, { decimals: false })}</dd></div>
      <div><dt>Opérations</dt><dd class="num">${p.paiements.length + p.depenses.length + p.regs.length}</dd></div>
    </dl>

    <${Section} title="Contenu du dossier">
      <div class="registre">
        <${Row} title="Journal des recettes et des dépenses" sub="Une ligne par opération, avec compte suggéré, pièce et justificatif (tableur CSV)" />
        <${Row} title="Synthèse par compte" sub="Loyers (706), charges refacturées (708), dépenses par compte et traitement fiscal" />
        <${Row} title="Registre des immobilisations" sub="Prix d’achat, frais, mobilier et travaux à amortir depuis l’acquisition" />
        <${Row} title="État des loyers" sub="Appelés, encaissés et restant dus au 31 décembre" />
        <${Row} title="Bilan de l’année (PDF)" />
      </div>
      <${Check} label=${`Joindre les justificatifs (${p.depenses.length - p.sansJustificatif.length} fichier${p.depenses.length - p.sansJustificatif.length > 1 ? 's' : ''})`} checked=${justifs} onValue=${(v) => { setJustifs(v); setResultat(null); }} />
      <${Check} label="Joindre les quittances de l’année (PDF)" checked=${quitt} onValue=${(v) => { setQuitt(v); setResultat(null); }} />
    <//>

    ${p.sansJustificatif.length > 0 && html`<${Section} title=${`Dépenses sans justificatif (${p.sansJustificatif.length})`}>
      <div class="registre">
        ${p.sansJustificatif.slice(0, 8).map((d) => html`<${Row} key=${d.id} href=${`#/depense/${d.id}`} title=${d.libelle || categorie(d.categorie).label} sub=${fmtDate(d.date)} right=${eur(d.montant)} tone="action" />`)}
      </div>
      ${p.sansJustificatif.length > 8 && html`<p class="hint">Et ${p.sansJustificatif.length - 8} autres : voir la colonne « Justificatif » du journal.</p>`}
    <//>`}

    <div class="form-actions">
      ${!resultat && html`<${Btn} variant="primary" icon="download" onClick=${creer} disabled=${!!etape}>${etape || `Créer le dossier ${annee}`}<//>`}
      ${resultat && html`
        <${Btn} variant="primary" icon="share" onClick=${envoyer}>Envoyer au comptable<//>
        <${Btn} icon="download" onClick=${() => downloadBlob(resultat.blob, resultat.nom)}>Télécharger le ZIP<//>`}
    </div>
    ${resultat && html`<p class="banner ok"><span>${icon('check')} ${resultat.nom} : ${resultat.resume.operations} lignes au journal, ${resultat.resume.justificatifs} justificatif${resultat.resume.justificatifs > 1 ? 's' : ''}, ${(resultat.blob.size / 1e6).toFixed(1).replace('.', ',')} Mo.</span></p>`}
    <p class="hint">Les comptes du plan comptable sont des suggestions pour faciliter la saisie : votre comptable reste juge de l’imputation. Les recettes et les dépenses sont comptées à leur date d’encaissement ou de paiement.</p>
  <//>`;
}
