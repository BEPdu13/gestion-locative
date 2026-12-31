import { html, useState, useEffect, useRef, useData, Page, Section, Row, Btn, Empty, Select, Money, DateField, Text, Area, Check, Seg, Attach, Sheet, useForm, toast, go, makePdf, icon, useFileURL } from '../ui.js';
import { upsert, removeMany, uid, getData } from '../store.js';
import {
  nomsLocataires, bienDe, locatairesDe, loyerA, echeancier, prochaineEcheance, finInitiale, revisionAttendue, calculRevision,
  tableIRL, irlLabel, irlConnuA, irlValeur, dpeBloquant, anniversaires, publicationIRL, calculRegul, delaiRestitution, revisionsTriees, impayes, dateSortie, referenceIRL,
} from '../calc.js';
import { TYPES_BAIL, MODES_PAIEMENT } from '../referentiel.js';
import { today, eur, fmtDate, parseNum, round2, nomComplet, addDays, addYears, addMonths, num, sum, slug, periodOf, periodLabel, dePeriode, cls } from '../util.js';
import { docBail } from '../pdf/bail.js';
import { docRevision, docRegul, docRestitution, docRelance, docAvis } from '../pdf/documents.js';
import { categorie } from '../referentiel.js';

const LIEN_SIGNATURE_DEFAUT = 'https://youtrust.com/fr-fr';
const STATUTS = { actif: 'En cours', brouillon: 'À signer', termine: 'Terminé' };

// Fiche du bail -----------------------------------------------------------------------
export function BailDetail({ id }) {
  const data = useData();
  const bail = data.baux.find((b) => b.id === id);
  const [signSheet, setSignSheet] = useState(false);
  const [regSel, setRegSel] = useState(null);
  if (!bail) return html`<${Page} title="Bail" backTo="/dossier"><${Empty} title="Bail introuvable" /><//>`;
  const bien = bienDe(data, bail);
  const locs = locatairesDe(data, bail);
  const noms = nomsLocataires(data, bail);
  const t = today();
  const enCours = loyerA(bail, t);
  const anniv = revisionAttendue(data, bail);
  const edlE = data.edls.find((x) => x.bailId === bail.id && x.type === 'entree');
  const edlS = data.edls.find((x) => x.bailId === bail.id && x.type === 'sortie');
  const regs = data.regularisations.filter((r) => r.bailId === bail.id).sort((a, b) => b.au.localeCompare(a.au));
  const retards = impayes(data, bail);
  const prochain = echeancier(data, bail).find((e) => e.statut === 'a_venir');
  const pdfBail = () => makePdf(() => docBail(data, bail), `bail-${slug(bien?.nom || 'logement')}-${slug(noms)}.pdf`);

  return html`<${Page} title=${noms} sub=${`${TYPES_BAIL[bail.type || 'meuble'].label} · ${bien?.nom || ''}`} backTo="/dossier"
    actions=${html`<${Btn} small variant="ghost" icon="edit" href=${`#/bail-modifier/${bail.id}`}>Modifier<//>`}>
    <div class=${cls('statut-pill', bail.statut)}>${STATUTS[bail.statut]}</div>

    <div class="registre">
      <${Row} title="Loyer en vigueur" right=${eur(enCours.total)} rightSub=${`${eur(enCours.loyer)} + ${eur(enCours.charges)} ${bail.modeCharges === 'forfait' ? 'forfait' : 'provision'}`} href=${`#/loyers/${bail.id}`} />
      <${Row} title="Début du bail" right=${fmtDate(bail.debut)} rightSub=${bail.statut === 'termine' ? `sortie le ${fmtDate(dateSortie(bail))}` : `${bail.type === 'meuble' || !bail.type ? 'prochaine échéance' : 'fin'} le ${fmtDate(prochaineEcheance(bail))}`} />
      <${Row} title="Paiement" right=${`le ${bail.jourPaiement || 1} du mois`} rightSub=${`${bail.terme === 'echu' ? 'à terme échu' : 'à échoir'} · ${(bail.modePaiement || 'virement').toLowerCase()}`} />
      <${Row} title="Dépôt de garantie" right=${eur(bail.depot || 0)} rightSub=${bail.depotRestitution?.date ? `restitué le ${fmtDate(bail.depotRestitution.date)}` : ''} />
      <${Row} title="Indice de référence" right=${bail.irlRefId ? irlLabel(referenceIRL(bail).id) : '—'} rightSub=${bail.irlRefId ? num(referenceIRL(bail).valeur) : 'à renseigner'} />
    </div>

    <${Section} title="Contrat et signature">
      <div class="registre">
        <${Row} onClick=${pdfBail} title="Bail au format PDF" sub=${bien?.modeleBail?.blocs?.length ? 'Selon le modèle de bail propre à ce logement' : 'Généré selon le contrat type en vigueur depuis le 1er octobre 2026'} />
        ${bail.signature?.date
          ? html`<${SignedRow} bail=${bail} onEdit=${() => setSignSheet(true)} />`
          : html`<${Row} onClick=${() => setSignSheet(true)} title="Faire signer le bail" sub="Signature électronique avec Yousign, ou sur papier" tone="action" />`}
      </div>
      <p class="hint">À joindre au bail : diagnostics, notice d’information officielle, état des lieux et inventaire. <a class="link" href="https://www.service-public.gouv.fr/particuliers/actualites/A19067" target="_blank" rel="noopener">Notice sur service-public.fr</a></p>
    <//>

    ${bail.clauseRevision !== false && bail.type !== 'mobilite' && html`<${Section} title="Révision du loyer">
      <div class="registre">
        ${anniv && html`<${Row} href=${`#/revision/${bail.id}`} title=${anniv > t ? `Possible à partir du ${fmtDate(anniv)}` : `Possible depuis le ${fmtDate(anniv)}`} sub=${dpeBloquant(bien) ? `DPE ${bien.dpeClasse} : loyer gelé` : 'Calculer avec l’IRL et préparer la lettre'} tone=${dpeBloquant(bien) ? '' : 'action'} />`}
        ${!anniv && html`<${Row} href=${`#/revision/${bail.id}`} title="Calculer une révision" sub="Selon la variation de l’IRL" />`}
        ${revisionsTriees(bail).reverse().map((r) => html`<${Row} key=${r.id} title=${`Révision au ${fmtDate(r.dateEffet)}`} sub=${`${irlLabel(r.irlAncienId)} → ${irlLabel(r.irlNouveauId)}`}
          right=${eur(r.loyer)} rightSub=${`au lieu de ${eur(r.ancienLoyer)}`}
          onClick=${() => makePdf(() => docRevision(data, bail, r), `revision-loyer-${r.dateEffet}.pdf`)} />`)}
      </div>
    <//>`}

    ${bail.modeCharges === 'provision' && html`<${Section} title="Régularisation des charges">
      <div class="registre">
        <${Row} href=${`#/regularisation/${bail.id}`} title="Nouvelle régularisation" sub="Comparer les provisions versées aux charges réelles" />
        ${regs.map((r) => html`<${Row} key=${r.id} title=${`Du ${fmtDate(r.du)} au ${fmtDate(r.au)}`} sub=${`Provisions ${eur(r.provisions)} · charges ${eur(r.reel)}`}
          right=${eur(Math.abs(r.solde))} rightSub=${r.reglement?.date ? `réglé le ${fmtDate(r.reglement.date)}` : r.solde >= 0 ? 'dû par le locataire' : 'à rembourser'}
          tone=${r.reglement?.date || Math.abs(r.solde) < 0.01 ? '' : 'action'} onClick=${() => setRegSel(r)} />`)}
      </div>
    <//>`}

    <${Section} title="États des lieux">
      <div class="registre">
        ${edlE ? html`<${Row} href=${`#/edl/${edlE.id}`} title="Entrée" sub=${fmtDate(edlE.date, 'long')} right=${edlE.signeLe ? 'Signé' : 'Brouillon'} />`
          : html`<${Row} href=${`#/edl-nouveau/${bail.id}/entree`} title="Faire l’état des lieux d’entrée" sub="Pièce par pièce, avec photos, inventaire et signatures sur le téléphone" tone="action" />`}
        ${edlS ? html`<${Row} href=${`#/edl/${edlS.id}`} title="Sortie" sub=${fmtDate(edlS.date, 'long')} right=${edlS.signeLe ? 'Signé' : 'Brouillon'} />`
          : (bail.fin?.dateConge || bail.statut === 'termine') && html`<${Row} href=${`#/edl-nouveau/${bail.id}/sortie`} title="Faire l’état des lieux de sortie" sub="Comparé automatiquement à l’entrée" tone="action" />`}
      </div>
    <//>

    <${Section} title="Courriers">
      <div class="registre">
        ${prochain && html`<${Row} onClick=${() => makePdf(() => docAvis(data, bail, prochain), `avis-echeance-${prochain.periode}.pdf`)} title=${`Avis d’échéance ${dePeriode(prochain.periode)}`} />`}
        ${retards.length > 0 && html`<${Row} onClick=${() => makePdf(() => docRelance(data, bail, retards), `relance-${today()}.pdf`)} title="Relance pour loyer impayé" sub=${`${eur(sum(retards, (e) => e.reste))} en retard`} tone="urgent" />`}
        ${locs.map((l) => html`<${Row} key=${l.id} href=${`#/locataire/${l.id}`} title=${`Assurance de ${nomComplet(l)}`} sub=${l.assurance?.echeance ? `Attestation valable jusqu’au ${fmtDate(l.assurance.echeance)}` : 'Aucune attestation enregistrée'} />`)}
      </div>
    <//>

    <${Section} title="Fin du bail">
      <div class="registre">
        ${bail.statut !== 'termine' && !bail.fin?.dateConge && html`<${Row} href=${`#/fin/${bail.id}`} title="Enregistrer un congé" sub="Préavis d’un mois pour le locataire, trois mois avant l’échéance pour le bailleur" />`}
        ${(bail.fin?.dateConge || bail.statut === 'termine') && html`<${Row} href=${`#/fin/${bail.id}`} title=${bail.statut === 'termine' ? `Sortie le ${fmtDate(dateSortie(bail))}` : `Congé reçu le ${fmtDate(bail.fin.dateConge)}`}
          sub=${bail.depotRestitution?.date ? `Dépôt restitué le ${fmtDate(bail.depotRestitution.date)}` : dateSortie(bail) ? `Dépôt à restituer avant le ${fmtDate(delaiRestitution(bail))}` : 'Départ et dépôt de garantie'} tone=${bail.statut === 'termine' && !bail.depotRestitution?.date ? 'action' : ''} />`}
      </div>
    <//>

    <${SignatureSheet} open=${signSheet} onClose=${() => setSignSheet(false)} bail=${bail} data=${data} onPdf=${pdfBail} />
    <${RegulSheet} r=${regSel && data.regularisations.find((x) => x.id === regSel.id)} onClose=${() => setRegSel(null)} bail=${bail} data=${data} />
  <//>`;
}

function RegulSheet({ r, onClose, bail, data }) {
  const [date, setDate] = useState(today());
  useEffect(() => { if (r) setDate(r.reglement?.date || today()); }, [r?.id]);
  if (!r) return null;
  const rembourse = r.solde < 0;
  const pdf = () => makePdf(() => docRegul(data, bail, calculRegul(data, bail, r.du, r.au, { exclus: r.exclus || [], quotePart: r.quotePart ?? 100 }), r), `regularisation-charges-${r.au}.pdf`);
  return html`<${Sheet} open=${true} onClose=${onClose} title=${`Régularisation du ${fmtDate(r.du)} au ${fmtDate(r.au)}`}
    footer=${html`<${Btn} variant="primary" onClick=${() => { upsert('regularisations', { ...r, reglement: { date } }); toast('Règlement enregistré'); onClose(); }}>Enregistrer le règlement<//>`}>
    <div class="calcul">
      <div><span>Charges retenues</span><b class="num">${eur(r.reel)}</b></div>
      <div><span>Provisions encaissées</span><b class="num">− ${eur(r.provisions)}</b></div>
      <div class="total"><span>${rembourse ? 'Trop-perçu à rembourser' : 'Solde dû par le locataire'}</span><b class="num">${eur(Math.abs(r.solde))}</b></div>
    </div>
    <div class="row-btns"><${Btn} small icon="file" onClick=${pdf}>Décompte PDF<//></div>
    <${DateField} label=${rembourse ? 'Trop-perçu remboursé le' : 'Solde reçu le'} value=${date} onValue=${setDate} hint="Le montant est alors compté dans le bilan et l’export comptable de l’année." />
    ${r.reglement?.date && html`<button class="link small" onClick=${() => { upsert('regularisations', { ...r, reglement: null }); onClose(); }}>Annuler le règlement enregistré</button>`}
  <//>`;
}

function SignedRow({ bail, onEdit }) {
  const [url] = useFileURL(bail.signature.fichierId);
  return html`<div class="row">
    <div class="row-main"><span class="row-title">${icon('check')} Signé le ${fmtDate(bail.signature.date)}</span>
      <span class="row-sub">${bail.signature.via === 'papier' ? 'Sur papier' : 'Signature électronique'}${bail.signature.fichierId ? '' : ' · PDF signé non joint'}</span></div>
    <div class="row-right">
      ${url && html`<a class="btn btn-ghost btn-small" href=${url} target="_blank" rel="noopener">Ouvrir</a>`}
      <${Btn} small variant="ghost" onClick=${onEdit}>Modifier<//>
    </div>
  </div>`;
}

function SignatureSheet({ open, onClose, bail, data, onPdf }) {
  const [via, setVia] = useState('electronique');
  const [date, setDate] = useState(today());
  const [fichier, setFichier] = useState(null);
  useEffect(() => { if (open) { setVia(bail.signature?.via || 'electronique'); setDate(bail.signature?.date || today()); setFichier(bail.signature?.fichierId || null); } }, [open]);
  if (!open) return null;
  const lien = data.reglages?.lienSignature || LIEN_SIGNATURE_DEFAUT;
  const save = () => {
    upsert('baux', { ...bail, signature: { date, via, fichierId: fichier }, statut: bail.statut === 'brouillon' ? 'actif' : bail.statut });
    toast(bail.statut === 'brouillon' ? 'Bail signé : il est maintenant en cours' : 'Signature enregistrée');
    onClose();
  };
  return html`<${Sheet} open=${open} onClose=${onClose} title="Signature du bail" footer=${html`<${Btn} variant="primary" onClick=${save}>Enregistrer la signature<//>`}>
    <${Seg} value=${via} onValue=${setVia} options=${[{ value: 'electronique', label: 'Électronique' }, { value: 'papier', label: 'Papier' }]} />
    ${via === 'electronique' ? html`<ol class="steps">
      <li><b>Téléchargez le bail en PDF.</b> <${Btn} small icon="file" onClick=${onPdf}>Bail PDF<//></li>
      <li><b>Envoyez-le avec Yousign</b> (devenu Youtrust). L’offre gratuite permet 2 envois par mois avec jusqu’à 5 signataires : ajoutez-vous et chaque locataire. <a class="link" href=${lien} target="_blank" rel="noopener">Ouvrir Yousign</a></li>
      <li><b>Une fois signé</b>, téléchargez le PDF signé depuis Yousign et joignez-le ici.</li>
    </ol>` : html`<p>Imprimez le bail en autant d’exemplaires que de parties, faites parapher et signer, puis photographiez ou scannez l’exemplaire signé.</p>
      <${Btn} small icon="file" onClick=${onPdf}>Bail PDF<//>`}
    <${DateField} label="Date de signature" value=${date} onValue=${setDate} />
    <div class="field"><span class="label">Bail signé</span><${Attach} id=${fichier} onChange=${setFichier} label="Joindre le bail signé" accept="application/pdf,image/*" /></div>
  <//>`;
}

// Création et modification ---------------------------------------------------------------
export function BailForm({ id }) {
  const data = useData();
  const existant = id !== 'nouveau' ? data.baux.find((b) => b.id === id) : null;
  const q = new URLSearchParams(location.hash.split('?')[1] || '');
  const initial = () => {
    if (existant) return { ...existant, loyer: String(existant.loyer ?? '').replace('.', ','), charges: String(existant.charges ?? '').replace('.', ','), depot: String(existant.depot ?? '').replace('.', ',') };
    const debut = `${addMonths(today(), 1).slice(0, 7)}-01`;
    const ref = irlConnuA(data, debut);
    const saved = sessionStorage.getItem('gl:bail-brouillon');
    const base = saved ? JSON.parse(saved) : null;
    return base || {
      bienId: q.get('bien') || (data.biens.length === 1 ? data.biens[0].id : ''), locataireIds: [], type: 'meuble', debut, dureeMois: 12,
      loyer: '', charges: '', modeCharges: 'forfait', reviserForfait: true, depot: '', jourPaiement: 5, terme: 'echoir', modePaiement: 'Virement',
      irlRefId: ref?.id || '', irlRefValeur: ref?.valeur || '', clauseRevision: true, destination: 'habitation', statut: 'brouillon',
      clauseAssurance: true, clauseTroubles: true, signatureElectronique: true, lieuSignature: data.bailleur?.ville || '',
    };
  };
  const [f, set, bind, setF] = useForm(initial);
  useEffect(() => {
    const nl = q.get('locataire');
    if (nl && !f.locataireIds.includes(nl)) set('locataireIds', [...f.locataireIds, nl]);
    if (!existant) sessionStorage.removeItem('gl:bail-brouillon');
  }, []);
  const bienSel = data.biens.find((b) => b.id === f.bienId);
  const perso = !!bienSel?.modeleBail?.blocs?.length;
  const reg = bienSel?.modeleReglages || {};
  const bienPrecedent = useRef(null);
  useEffect(() => {
    const premier = bienPrecedent.current === null;
    bienPrecedent.current = f.bienId || '';
    if (existant || !perso) return;
    // Au premier affichage, on ne remplace pas une saisie en cours ; si l'on change de logement, on reprend ses valeurs
    const fr = (v) => (v || v === 0 ? String(v).replace('.', ',') : '');
    const val = (cur, d) => (premier && cur ? cur : fr(d) || cur);
    setF((x) => ({
      ...x, type: 'meuble', dureeMois: 12, modeCharges: reg.modeCharges || 'provision', jourPaiement: reg.jourPaiement || 5, terme: reg.terme || 'echoir',
      modePaiement: reg.modePaiement || x.modePaiement, loyer: val(x.loyer, reg.loyer), charges: val(x.charges, reg.charges), depot: val(x.depot, reg.depot),
    }));
  }, [f.bienId, perso]);
  if (id !== 'nouveau' && !existant) return html`<${Page} title="Bail" backTo="/dossier"><${Empty} title="Bail introuvable" /><//>`;

  const bien = bienSel;
  const loyer = parseNum(f.loyer), depot = parseNum(f.depot);
  const irls = tableIRL(data);
  const toggleLoc = (lid) => set('locataireIds', f.locataireIds.includes(lid) ? f.locataireIds.filter((x) => x !== lid) : [...f.locataireIds, lid]);
  const ajouterLocataire = () => {
    sessionStorage.setItem('gl:bail-brouillon', JSON.stringify(f));
    go(`/locataire/nouveau?retour=${encodeURIComponent(`/bail-modifier/${id}`)}`);
  };

  const save = () => {
    if (!f.bienId) return toast('Choisissez le logement', { tone: 'err' });
    if (!f.locataireIds.length) return toast('Ajoutez au moins un locataire', { tone: 'err' });
    if (!f.debut) return toast('Indiquez la date d’entrée', { tone: 'err' });
    if (loyer <= 0) return toast('Indiquez le loyer hors charges', { tone: 'err' });
    if (f.type !== 'mobilite' && depot > 2 * loyer + 0.01) return toast('Le dépôt de garantie d’un meublé ne peut dépasser deux mois de loyer hors charges', { tone: 'err' });
    let imposes = {};
    if (perso) {
      const tq = reg.irlTrimestre || 3;
      const ref = tableIRL(data).find((r) => r.id.endsWith(`-T${tq}`) && publicationIRL(r.id) <= f.debut);
      imposes = {
        type: 'meuble', dureeMois: 12, modeCharges: reg.modeCharges || 'provision', jourPaiement: reg.jourPaiement || 5, terme: reg.terme || 'echoir',
        clauseRevision: true, destination: 'habitation',
        ...(reg.revision === 'janvier' ? { dateRevision: `${f.debut.slice(0, 4)}-01-01` } : {}),
        ...(ref ? { irlRefId: ref.id, irlRefValeur: ref.valeur } : {}),
      };
    }
    const rec = upsert('baux', {
      ...f, loyer: round2(loyer), charges: round2(parseNum(f.charges)), depot: f.type === 'mobilite' ? 0 : round2(depot),
      jourPaiement: Math.min(28, Math.max(1, Number(f.jourPaiement) || 1)), dureeMois: Number(f.dureeMois) || 12,
      irlRefValeur: parseNum(f.irlRefValeur), revisions: f.revisions || [], ...imposes,
    });
    sessionStorage.removeItem('gl:bail-brouillon');
    toast(existant ? 'Bail enregistré' : 'Bail créé');
    go(`/bail/${rec.id}`);
  };
  const supprimer = () => {
    const pays = data.paiements.filter((p) => p.bailId === existant.id);
    if (!confirm(`Supprimer ce bail${pays.length ? ` et ses ${pays.length} paiements enregistrés` : ''} ? Cette action est définitive.`)) return;
    removeMany([['baux', existant.id], ...pays.map((p) => ['paiements', p.id]), ...data.edls.filter((e) => e.bailId === existant.id).map((e) => ['edls', e.id]), ...data.regularisations.filter((r) => r.bailId === existant.id).map((r) => ['regularisations', r.id])]);
    go('/dossier');
  };

  return html`<${Page} title=${existant ? 'Modifier le bail' : 'Nouveau bail'} backTo=${existant ? `/bail/${existant.id}` : '/dossier'}>
    <div class="form">
      <fieldset><legend>Logement et locataires</legend>
        ${data.biens.length ? html`<${Select} label="Logement" ...${bind('bienId')} placeholder="Choisir" options=${data.biens.map((b) => ({ value: b.id, label: b.modeleBail?.blocs?.length ? `${b.nom} (bail personnalisé)` : b.nom }))} />`
          : html`<p class="banner">Ajoutez d’abord le logement. <a class="link" href="#/bien/nouveau">Ajouter le logement</a></p>`}
        <div class="field"><span class="label">Locataires</span>
          ${data.locataires.map((l) => html`<${Check} key=${l.id} label=${nomComplet(l)} checked=${f.locataireIds.includes(l.id)} onValue=${() => toggleLoc(l.id)} />`)}
          <${Btn} small icon="add" onClick=${ajouterLocataire}>Nouveau locataire<//>
        </div>
      </fieldset>
      ${perso ? html`
      <p class="banner ok"><span>Ce logement a son propre modèle de bail : le texte est repris tel quel. Seuls le locataire, la date d’entrée, le loyer, les charges et le dépôt de garantie changent.</span></p>
      <fieldset><legend>Conditions du bail</legend>
        <${DateField} label="Date d’entrée (prise d’effet)" ...${bind('debut')} hint="La première échéance (au prorata si l’entrée n’est pas le 1er du mois) est calculée automatiquement." />
        <${Money} label="Loyer mensuel hors charges" ...${bind('loyer')} />
        <${Money} label=${(reg.modeCharges || 'provision') === 'forfait' ? 'Forfait mensuel de charges' : 'Provision mensuelle sur charges'} ...${bind('charges')} />
        <${Money} label="Dépôt de garantie" ...${bind('depot')} hint=${loyer ? `Maximum deux mois de loyer hors charges : ${eur(2 * loyer)}` : ''} />
        ${bien?.zoneTendue && html`<${Text} label="Loyer du précédent locataire" ...${bind('dernierLoyer')} placeholder="Ex. 690 € versé le 05/12/2026, dernière révision le 01/01/2026"
          hint="À indiquer si le précédent locataire est parti il y a moins de 18 mois (zone tendue). Sinon, le bail indique « sans objet »." />`}
      </fieldset>` : html`
      <fieldset><legend>Durée</legend>
        <${Seg} label="Type de bail" value=${f.type} onValue=${(v) => setF((x) => ({ ...x, type: v, dureeMois: TYPES_BAIL[v].duree }))} options=${Object.entries(TYPES_BAIL).map(([k, v]) => ({ value: k, label: v.label.replace('Bail meublé étudiant', 'Étudiant').replace('Bail meublé', 'Meublé').replace('Bail mobilité', 'Mobilité') }))} />
        <p class="hint">${TYPES_BAIL[f.type].detail}</p>
        <div class="grid2">
          <${DateField} label="Date d’entrée" ...${bind('debut')} />
          ${f.type === 'mobilite' ? html`<${Text} label="Durée" ...${bind('dureeMois')} inputmode="numeric" suffix="mois" />` : html`<div class="field"><span class="label">Fin de la 1re période</span><p class="static">${f.debut ? fmtDate(finInitiale({ ...f, dureeMois: TYPES_BAIL[f.type].duree })) : '—'}</p></div>`}
        </div>
        ${f.type === 'mobilite' && html`<${Select} label="Motif du bail mobilité" ...${bind('motifMobilite')} placeholder="Choisir" options=${['formation professionnelle', 'études supérieures', 'contrat d’apprentissage', 'stage', 'engagement de service civique', 'mutation professionnelle', 'mission temporaire']} />`}
      </fieldset>
      <fieldset><legend>Loyer et charges</legend>
        <${Money} label="Loyer mensuel hors charges" ...${bind('loyer')} />
        <${Seg} label="Charges" ...${bind('modeCharges')} options=${[{ value: 'forfait', label: 'Forfait' }, { value: 'provision', label: 'Provision + régularisation' }]} />
        <${Money} label=${f.modeCharges === 'forfait' ? 'Forfait mensuel de charges' : 'Provision mensuelle sur charges'} ...${bind('charges')} />
        ${f.modeCharges === 'forfait' && html`<${Check} label="Réviser le forfait chaque année comme le loyer" checked=${f.reviserForfait} onValue=${(v) => set('reviserForfait', v)} />`}
        ${f.type !== 'mobilite' && html`<${Money} label="Dépôt de garantie" ...${bind('depot')} hint=${loyer ? `Maximum deux mois de loyer hors charges : ${eur(2 * loyer)}` : 'Maximum deux mois de loyer hors charges'} />`}
        <div class="grid2">
          <${Text} label="Jour de paiement" ...${bind('jourPaiement')} inputmode="numeric" hint="Du 1 au 28" />
          <${Select} label="Mode de paiement" ...${bind('modePaiement')} options=${MODES_PAIEMENT} />
        </div>
        <${Seg} label="Paiement" ...${bind('terme')} options=${[{ value: 'echoir', label: 'À échoir (d’avance)' }, { value: 'echu', label: 'À terme échu' }]} />
        ${bien?.zoneTendue && html`<${Text} label="Loyer du précédent locataire (zone tendue)" ...${bind('dernierLoyer')} placeholder="Montant, date de versement, date de dernière révision" />
          <div class="grid2"><${Money} label="Complément de loyer" ...${bind('complementLoyer')} /><${Text} label="Justification du complément" ...${bind('complementMotif')} /></div>`}
      </fieldset>
      ${f.type !== 'mobilite' && html`<fieldset><legend>Révision annuelle</legend>
        <${Check} label="Clause de révision selon l’IRL" checked=${f.clauseRevision !== false} onValue=${(v) => set('clauseRevision', v)} />
        ${f.clauseRevision !== false && html`
          <${Select} label="IRL de référence" value=${f.irlRefId} onValue=${(v) => setF((x) => ({ ...x, irlRefId: v, irlRefValeur: irlValeur(data, v) }))}
            placeholder="Choisir le trimestre" options=${irls.map((r) => ({ value: r.id, label: `${irlLabel(r.id)} · ${num(r.valeur)}` }))}
            hint="En général, le dernier IRL publié à la date de signature." />
          <${DateField} label="Date de révision (facultatif)" ...${bind('dateRevision')} hint="Par défaut : chaque année à la date d’entrée." />`}
        ${dpeBloquant(bien) && html`<p class="banner">DPE ${bien.dpeClasse} : la révision et la hausse de loyer sont interdites.</p>`}
      </fieldset>`}
      <fieldset><legend>Clauses</legend>
        <${Seg} label="Destination" ...${bind('destination')} options=${[{ value: 'habitation', label: 'Habitation' }, { value: 'mixte', label: 'Mixte pro. et habitation' }]} />
        <p class="hint">La clause résolutoire pour impayés figure toujours dans le bail. Clauses facultatives :</p>
        <${Check} label="Résiliation pour défaut d’assurance" checked=${f.clauseAssurance !== false} onValue=${(v) => set('clauseAssurance', v)} />
        <${Check} label="Résiliation pour troubles de voisinage" hint="Constatés par une décision de justice définitive" checked=${f.clauseTroubles !== false} onValue=${(v) => set('clauseTroubles', v)} />
        ${bien?.servitudeRP && html`<${Check} label="Résiliation en cas de non-respect de la résidence principale" checked=${f.clauseRP} onValue=${(v) => set('clauseRP', v)} />`}
        <${Check} label="Lister les annexes dans le bail" hint="Diagnostics, notice d’information, état des lieux… Ces pièces restent à remettre au locataire." checked=${!!f.listeAnnexes} onValue=${(v) => set('listeAnnexes', v)} />
        <${Area} label="Travaux réalisés depuis le dernier bail" ...${bind('travaux')} rows=${2} />
        <${Area} label="Conditions particulières" ...${bind('clausesParticulieres')} placeholder="Ex. animaux, entretien de la chaudière, ramonage…" />
      </fieldset>`}
      <fieldset><legend>Signature</legend>
        <div class="grid2"><${Text} label="Lieu de signature" ...${bind('lieuSignature')} /><${DateField} label="Date prévue" ...${bind('dateSignaturePrevue')} /></div>
        <${Check} label="Signature électronique (Yousign)" checked=${f.signatureElectronique} onValue=${(v) => set('signatureElectronique', v)} />
        <${Seg} label="Statut" ...${bind('statut')} options=${[{ value: 'brouillon', label: 'À signer' }, { value: 'actif', label: 'En cours' }, { value: 'termine', label: 'Terminé' }]} />
        <p class="hint">Un bail « En cours » génère l’échéancier des loyers depuis la date d’entrée.</p>
      </fieldset>
      <div class="form-actions">
        <${Btn} variant="primary" onClick=${save}>${existant ? 'Enregistrer' : 'Créer le bail'}<//>
        ${existant && html`<${Btn} variant="danger" onClick=${supprimer}>Supprimer<//>`}
      </div>
    </div>
  <//>`;
}

// Révision IRL ------------------------------------------------------------------------
export function Revision({ id }) {
  const data = useData();
  const bail = data.baux.find((b) => b.id === id);
  const t = today();
  const enAttente = bail ? revisionAttendue(data, bail) : null;
  const prochaine = bail && !enAttente ? anniversaires(bail, addYears(t, 2)).find((a) => a > t) : null;
  const anniv = enAttente || prochaine || t;
  const [dateEffet, setDateEffet] = useState(anniv > t ? anniv : t);
  const calc0 = bail ? calculRevision(data, bail, dateEffet) : null;
  const [irlA, setIrlA] = useState(calc0?.ref.id || '');
  const [irlN, setIrlN] = useState(calc0?.nouveau.id || '');
  if (!bail) return html`<${Page} title="Révision" backTo="/dossier"><${Empty} title="Bail introuvable" /><//>`;
  const bien = bienDe(data, bail);
  const vA = irlValeur(data, irlA), vN = irlValeur(data, irlN);
  const actuel = loyerA(bail, addDays(dateEffet, -1));
  const coef = vA && vN ? vN / vA : null;
  const nouveauLoyer = coef ? round2(actuel.loyer * coef) : null;
  const nouvellesCharges = coef && bail.modeCharges === 'forfait' && bail.reviserForfait ? round2(actuel.charges * coef) : actuel.charges;
  const irls = tableIRL(data);
  const opts = irls.map((r) => ({ value: r.id, label: `${irlLabel(r.id)} · ${num(r.valeur)}` }));

  const appliquer = async () => {
    if (!nouveauLoyer) return toast('Choisissez les deux indices', { tone: 'err' });
    const rev = { id: uid(), anniversaire: anniv, dateEffet, dateCourrier: t, ancienLoyer: actuel.loyer, loyer: nouveauLoyer, anciennesCharges: actuel.charges, charges: nouvellesCharges, irlAncienId: irlA, irlAncien: vA, irlNouveauId: irlN, irlNouveau: vN };
    upsert('baux', { ...bail, revisions: [...(bail.revisions || []), rev] });
    toast('Révision enregistrée');
    await makePdf(() => docRevision(getData(), getData().baux.find((b) => b.id === bail.id), rev), `revision-loyer-${dateEffet}.pdf`);
    go(`/bail/${bail.id}`);
  };
  const ignorer = () => {
    upsert('baux', { ...bail, revisionsIgnorees: [...(bail.revisionsIgnorees || []), anniv] });
    toast('Révision ignorée pour cette année');
    go(`/bail/${bail.id}`);
  };

  return html`<${Page} title="Révision du loyer" sub=${nomsLocataires(data, bail)} backTo=${`/bail/${bail.id}`}>
    ${dpeBloquant(bien) && html`<p class="banner urgent">Le logement est classé ${bien.dpeClasse} au DPE : la révision du loyer est interdite (loi Climat et résilience).</p>`}
    ${!enAttente && prochaine && html`<p class="banner ok">Pas de révision en attente. La prochaine sera possible à partir du ${fmtDate(prochaine)}.</p>`}
    <div class="form">
      <${DateField} label="Date d’effet" value=${dateEffet} onValue=${setDateEffet} hint=${`Date anniversaire : ${fmtDate(anniv)}. La révision ne peut pas être rétroactive : si vous la demandez après cette date, elle s’applique à partir de votre demande.`} />
      <${Select} label="IRL de référence (dernière révision ou signature)" value=${irlA} onValue=${setIrlA} placeholder="Choisir" options=${opts} />
      <${Select} label="Nouvel IRL (même trimestre, un an plus tard)" value=${irlN} onValue=${setIrlN} placeholder="Choisir" options=${opts} />
      ${irlN && !vN && html`<p class="banner">${publicationIRL(irlN) > t
        ? `L’IRL du ${irlLabel(irlN)} sera publié vers le ${fmtDate(publicationIRL(irlN))}.`
        : html`L’IRL du ${irlLabel(irlN)} n’est pas encore dans la table. <a class="link" href="#/irl">Ajouter l’indice</a>`}</p>`}
      <div class="calcul">
        <div><span>Loyer actuel</span><b class="num">${eur(actuel.loyer)}</b></div>
        <div><span>Variation de l’IRL</span><b class="num">${coef ? `${coef >= 1 ? '+' : ''}${num((coef - 1) * 100)} %` : '—'}</b></div>
        <div class="total"><span>Nouveau loyer hors charges</span><b class="num">${nouveauLoyer ? eur(nouveauLoyer) : '—'}</b></div>
        ${nouvellesCharges !== actuel.charges && html`<div><span>Nouveau forfait de charges</span><b class="num">${eur(nouvellesCharges)}</b></div>`}
      </div>
      ${nouveauLoyer && html`<p class="hint">Calcul : ${num(actuel.loyer)} × ${num(vN)} / ${num(vA)} = ${num(nouveauLoyer)} €</p>`}
      <div class="form-actions">
        <${Btn} variant="primary" onClick=${appliquer} disabled=${!nouveauLoyer || dpeBloquant(bien)}>Appliquer et créer la lettre<//>
        <${Btn} variant="ghost" onClick=${ignorer}>Ne pas réviser cette année<//>
      </div>
    </div>
  <//>`;
}

// Régularisation des charges ----------------------------------------------------------------
export function Regularisation({ id }) {
  const data = useData();
  const bail = data.baux.find((b) => b.id === id);
  const regs = bail ? data.regularisations.filter((r) => r.bailId === bail.id).sort((a, b) => b.au.localeCompare(a.au)) : [];
  const du0 = regs[0] ? addDays(regs[0].au, 1) : bail?.debut || today();
  let au0 = addDays(addYears(du0, 1), -1);
  if (au0 > today()) au0 = today();
  const [du, setDu] = useState(du0);
  const [au, setAu] = useState(au0);
  const [exclus, setExclus] = useState([]);
  const [quote, setQuote] = useState('100');
  if (!bail) return html`<${Page} title="Régularisation" backTo="/dossier"><${Empty} title="Bail introuvable" /><//>`;
  const r = calculRegul(data, bail, du, au, { exclus, quotePart: parseNum(quote) || 100 });
  const enregistrer = async () => {
    const rec = upsert('regularisations', { bailId: bail.id, du, au, provisions: r.provisions, reel: r.reel, solde: r.solde, exclus, quotePart: r.quotePart, date: today() });
    toast('Régularisation enregistrée');
    await makePdf(() => docRegul(getData(), bail, r, rec), `regularisation-charges-${au}.pdf`);
    go(`/bail/${bail.id}`);
  };
  return html`<${Page} title="Régularisation des charges" sub=${nomsLocataires(data, bail)} backTo=${`/bail/${bail.id}`}>
    <div class="form">
      <div class="grid2"><${DateField} label="Du" value=${du} onValue=${setDu} /><${DateField} label="Au" value=${au} onValue=${setAu} /></div>
      <${Section} title="Charges récupérables payées">
        ${!r.depenses.length && html`<p class="muted">Aucune dépense marquée « récupérable » sur cette période. Ajoutez-les dans <a class="link" href="#/depenses">Dépenses</a> (TEOM, eau, part récupérable de la copropriété…).</p>`}
        ${r.depenses.map((d) => html`<${Check} key=${d.id} checked=${!exclus.includes(d.id)} onValue=${(v) => setExclus(v ? exclus.filter((x) => x !== d.id) : [...exclus, d.id])}
          label=${html`<span class="check-line"><span>${fmtDate(d.date)} · ${d.libelle || categorie(d.categorie).label}</span><span class="num">${eur(d.montant)}</span></span>`} />`)}
      <//>
      <${Text} label="Quote-part du locataire" value=${quote} onValue=${setQuote} inputmode="decimal" suffix="%" hint="Si le bail ne couvre qu’une partie de la période, ou si une facture concerne aussi d’autres lots." />
      <div class="calcul">
        <div><span>Charges réelles retenues</span><b class="num">${eur(r.reel)}</b></div>
        <div><span>Provisions encaissées</span><b class="num">− ${eur(r.provisions)}</b></div>
        ${r.provisionsDues !== r.provisions && html`<div><span class="muted">Provisions appelées</span><b class="num muted">${eur(r.provisionsDues)}</b></div>`}
        <div class="total"><span>${r.solde >= 0 ? 'Solde dû par le locataire' : 'Trop-perçu à rembourser'}</span><b class="num">${eur(Math.abs(r.solde))}</b></div>
      </div>
      <div class="form-actions"><${Btn} variant="primary" onClick=${enregistrer}>Enregistrer et créer le décompte<//></div>
    </div>
  <//>`;
}

// Congé, sortie et dépôt de garantie -----------------------------------------------------------
export function FinDeBail({ id }) {
  const data = useData();
  const bail = data.baux.find((b) => b.id === id);
  const [f, set, bind] = useForm(bail ? { fin: { auteur: 'locataire', edlConforme: true, ...(bail.fin || {}) }, depotRestitution: { retenues: [], mode: 'Virement', ...(bail.depotRestitution || {}) } } : {});
  if (!bail) return html`<${Page} title="Fin du bail" backTo="/dossier"><${Empty} title="Bail introuvable" /><//>`;
  const retenues = f.depotRestitution.retenues || [];
  const totalRet = sum(retenues, (x) => parseNum(x.montant));
  const preavis = f.fin.dateConge ? (f.fin.auteur === 'locataire' ? addMonths(f.fin.dateConge, 1) : prochaineEcheance(bail, addMonths(f.fin.dateConge, 3))) : null;
  const imp = impayes(data, bail);
  const delai = f.fin.dateSortie ? addMonths(f.fin.dateSortie, f.fin.edlConforme === false ? 2 : 1) : null;

  const save = (clore) => {
    const rec = { ...bail, fin: f.fin, depotRestitution: { ...f.depotRestitution, retenues: retenues.map((x) => ({ ...x, montant: round2(parseNum(x.montant)) })) } };
    if (clore) {
      if (!f.fin.dateSortie) return toast('Indiquez la date de sortie', { tone: 'err' });
      rec.statut = 'termine';
    }
    upsert('baux', rec);
    toast(clore ? 'Bail clos' : 'Enregistré');
    return rec;
  };
  const setR = (i, patch) => set('depotRestitution.retenues', retenues.map((x, k) => (k === i ? { ...x, ...patch } : x)));

  return html`<${Page} title="Fin du bail" sub=${nomsLocataires(data, bail)} backTo=${`/bail/${bail.id}`}>
    <div class="form">
      <fieldset><legend>Congé</legend>
        <${Seg} label="Donné par" ...${bind('fin.auteur')} options=${[{ value: 'locataire', label: 'Le locataire' }, { value: 'bailleur', label: 'Le bailleur' }]} />
        <${DateField} label="Date de réception du congé" ...${bind('fin.dateConge')} />
        ${preavis && html`<p class="hint">${f.fin.auteur === 'locataire'
          ? `Préavis d’un mois : le bail peut prendre fin le ${fmtDate(preavis)} (ou plus tôt si un autre locataire entre avec votre accord).`
          : `Le congé du bailleur prend effet à l’échéance du bail, soit le ${fmtDate(preavis)}, s’il a été délivré au moins trois mois avant (lettre recommandée, commissaire de justice ou remise en main propre), avec un motif : reprise, vente ou motif légitime et sérieux.`}</p>`}
        <${Text} label="Motif (facultatif)" ...${bind('fin.motif')} />
      </fieldset>
      <fieldset><legend>Sortie</legend>
        <${DateField} label="Date de sortie (remise des clés)" ...${bind('fin.dateSortie')} hint="Le dernier mois de loyer est calculé au prorata." />
        <${Text} label="Nouvelle adresse du locataire" ...${bind('fin.nouvelleAdresse')} />
        <${Seg} label="État des lieux de sortie conforme à l’entrée ?" value=${f.fin.edlConforme !== false} onValue=${(v) => set('fin.edlConforme', v)} options=${[{ value: true, label: 'Oui' }, { value: false, label: 'Non, dégradations' }]} />
        ${delai && html`<p class="hint">Dépôt de garantie à restituer au plus tard le <b>${fmtDate(delai)}</b>. Au-delà, une majoration de 10 % du loyer mensuel hors charges est due par mois de retard commencé.</p>`}
      </fieldset>
      ${Number(bail.depot) > 0 && html`<fieldset><legend>Dépôt de garantie (${eur(bail.depot)})</legend>
        ${imp.length > 0 && html`<p class="banner">Loyers impayés : ${eur(sum(imp, (e) => e.reste))}. <button class="link" onClick=${() => set('depotRestitution.retenues', [...retenues, { id: uid(), libelle: 'Loyers et charges impayés', montant: String(sum(imp, (e) => e.reste)).replace('.', ',') }])}>Ajouter en retenue</button></p>`}
        ${retenues.map((x, i) => html`<div class="grid2 retenue" key=${x.id}>
          <${Text} label="Retenue" value=${x.libelle} onValue=${(v) => setR(i, { libelle: v })} placeholder="Ex. remplacement du store (devis joint)" />
          <div class="with-del"><${Money} label="Montant" value=${x.montant} onValue=${(v) => setR(i, { montant: v })} />
            <button class="icon-btn" aria-label="Retirer la retenue" onClick=${() => set('depotRestitution.retenues', retenues.filter((_, k) => k !== i))}>${icon('trash')}</button></div>
        </div>`)}
        <${Btn} small icon="add" onClick=${() => set('depotRestitution.retenues', [...retenues, { id: uid(), libelle: '', montant: '' }])}>Ajouter une retenue<//>
        <p class="hint">Les retenues pour dégradations doivent être justifiées (devis, factures) et tenir compte de la vétusté.</p>
        <div class="calcul">
          <div><span>Dépôt versé</span><b class="num">${eur(bail.depot)}</b></div>
          <div><span>Retenues</span><b class="num">− ${eur(totalRet)}</b></div>
          <div class="total"><span>À restituer</span><b class="num">${eur(Math.max(0, bail.depot - totalRet))}</b></div>
        </div>
        <div class="grid2"><${DateField} label="Restitué le" ...${bind('depotRestitution.date')} /><${Select} label="Mode" ...${bind('depotRestitution.mode')} options=${['Virement', 'Chèque']} /></div>
        <${Btn} icon="file" onClick=${() => { const rec = save(false); makePdf(() => docRestitution(getData(), rec), 'restitution-depot-de-garantie.pdf'); }}>Lettre de restitution (PDF)<//>
      </fieldset>`}
      <div class="form-actions">
        <${Btn} variant="primary" onClick=${() => { save(false); go(`/bail/${bail.id}`); }}>Enregistrer<//>
        ${bail.statut !== 'termine' && html`<${Btn} onClick=${() => { if (save(true)) go(`/bail/${bail.id}`); }}>Clore le bail<//>`}
      </div>
    </div>
  <//>`;
}
