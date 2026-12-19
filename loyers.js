import { html, useState, useEffect, useData, Page, Section, Row, Stamp, Btn, Empty, Sheet, Money, DateField, Select, Text, makePdf, toast, go, icon } from '../ui.js';
import { upsert, removeRec, uid, getData, replaceAll } from '../store.js';
import { echeancier, nomsLocataires, bienDe, loyerA, bauxTries, impayes } from '../calc.js';
import { MODES_PAIEMENT } from '../referentiel.js';
import { today, periodOf, periodLabel, dePeriode, eur, fmtDate, parseNum, round2, slug, sum, cls, nextPeriod } from '../util.js';
import { docQuittance, docQuittances, docRelance, docAvis } from '../pdf/documents.js';
import { envoyerQuittance, envoiDe } from './envoi.js';

export function LoyersIndex() {
  const data = useData();
  const baux = bauxTries(data).filter((b) => b.statut !== 'brouillon');
  useEffect(() => {
    const actifs = baux.filter((b) => b.statut === 'actif');
    if (actifs.length === 1 && baux.length === 1) location.replace(`#/loyers/${actifs[0].id}`);
  }, []);
  return html`<${Page} title="Loyers">
    ${!baux.length && html`<${Empty} title="Pas encore de bail" text="Créez le bail pour générer l’échéancier des loyers."><${Btn} variant="primary" href="#/bail-modifier/nouveau" icon="add">Nouveau bail<//><//>`}
    <div class="registre">
      ${baux.map((b) => {
        const imp = impayes(data, b);
        return html`<${Row} key=${b.id} href=${`#/loyers/${b.id}`} title=${nomsLocataires(data, b)}
          sub=${`${bienDe(data, b)?.nom || ''} · ${b.statut === 'termine' ? 'bail terminé' : `depuis le ${fmtDate(b.debut)}`}`}
          right=${eur(loyerA(b, today()).total)} rightSub=${imp.length ? `${imp.length} impayé${imp.length > 1 ? 's' : ''}` : 'à jour'} tone=${imp.length ? 'urgent' : ''} />`;
      })}
    </div>
  <//>`;
}

export function Loyers({ id }) {
  const data = useData();
  const bail = data.baux.find((b) => b.id === id);
  const [sel, setSel] = useState(null);
  const [fresh, setFresh] = useState(null);
  const [bulk, setBulk] = useState(false);
  const [annee, setAnnee] = useState(null);
  if (!bail) return html`<${Page} title="Loyers" backTo="/loyers"><${Empty} title="Bail introuvable" /><//>`;

  const ech = echeancier(data, bail).slice().reverse();
  const noms = nomsLocataires(data, bail);
  const retards = ech.filter((e) => e.enRetard).reverse();
  const annees = [...new Set(ech.map((e) => e.periode.slice(0, 4)))];
  const an = annee || (annees.includes(today().slice(0, 4)) ? today().slice(0, 4) : annees[0]);
  const visibles = ech.filter((e) => e.periode.startsWith(an));
  const payeesAnnee = visibles.filter((e) => e.statut === 'paye').reverse();
  const enCours = loyerA(bail, today());
  const prochain = ech.find((e) => e.statut === 'a_venir');

  const quittance = (e) => makePdf(() => docQuittance(data, bail, e), `${e.statut === 'paye' ? 'quittance' : 'recu'}-${e.periode}-${slug(noms)}.pdf`, { shareText: `Quittance de loyer, ${periodLabel(e.periode)}` });

  return html`<${Page} title=${noms} sub=${`${bienDe(data, bail)?.nom || ''} · ${eur(enCours.loyer)} + ${eur(enCours.charges)} de charges`} backTo="/loyers"
    actions=${html`<${Btn} small variant="ghost" href=${`#/bail/${bail.id}`}>Bail<//>`}>

    ${retards.length > 0 && html`<div class="banner urgent">
      <p><b>${eur(sum(retards, (e) => e.reste))} en retard</b> sur ${retards.length} mois.</p>
      <div class="row-btns">
        <${Btn} small onClick=${() => makePdf(() => docRelance(data, bail, retards), `relance-${today()}-${slug(noms)}.pdf`)}>Lettre de relance<//>
        ${retards.length > 2 && html`<${Btn} small variant="ghost" onClick=${() => setBulk(true)}>Déjà payés ?<//>`}
      </div>
    </div>`}

    <div class="toolbar">
      ${annees.length > 1 && html`<div class="seg seg-small" role="tablist">
        ${annees.map((a) => html`<button role="tab" aria-selected=${a === an} class=${a === an ? 'on' : ''} onClick=${() => setAnnee(a)}>${a}</button>`)}
      </div>`}
      <div class="toolbar-end">
        ${prochain && html`<${Btn} small variant="ghost" icon="file" onClick=${() => makePdf(() => docAvis(data, bail, prochain), `avis-echeance-${prochain.periode}.pdf`)}>Avis d’échéance<//>`}
        ${payeesAnnee.length > 1 && html`<${Btn} small variant="ghost" icon="download" onClick=${() => makePdf(() => docQuittances(data, bail, payeesAnnee), `quittances-${an}-${slug(noms)}.pdf`)}>Quittances ${an}<//>`}
      </div>
    </div>

    <div class="souches">
      ${visibles.map((e) => html`<article key=${e.periode} class=${cls('souche', `st-${e.statut}`)}>
        <div class="souche-body">
          <p class="souche-label">${periodLabel(e.periode, { cap: true })}${e.prorata ? html` <span class="muted">· ${e.prorata.jours} j sur ${e.prorata.dim}</span>` : ''}</p>
          <p class="souche-amount num">${eur(e.total)}</p>
          <p class="souche-meta">
            ${e.statut === 'paye' ? `Reçu le ${fmtDate(e.datePaiement)}${e.paiements.length > 1 ? ` en ${e.paiements.length} fois` : ''}`
              : e.paye > 0 ? `${eur(e.paye)} reçus · reste ${eur(e.reste)}`
              : `Attendu le ${fmtDate(e.due)}`}
            ${envoiDe(data, bail.id, e.periode) && html`<span class="envoye">${icon('check')} Mail préparé le ${fmtDate(envoiDe(data, bail.id, e.periode).date, 'jm')}</span>`}
          </p>
        </div>
        <div class="souche-stamp"><${Stamp} statut=${e.statut} date=${e.statut === 'paye' ? e.datePaiement : null} fresh=${fresh === e.periode} /></div>
        <div class="souche-actions">
          ${e.statut !== 'paye' && html`<${Btn} small variant="primary" onClick=${() => setSel(e)}>Encaisser<//>`}
          ${e.paye > 0 && html`<${Btn} small variant=${e.statut === 'paye' && !envoiDe(data, bail.id, e.periode) && e.periode >= nextPeriod(periodOf(today()), -1) ? 'primary' : 'secondary'} icon="share" onClick=${() => envoyerQuittance(data, bail, e)}>${envoiDe(data, bail.id, e.periode) ? 'Renvoyer' : 'Envoyer'}<//>`}
          ${e.paye > 0 && html`<${Btn} small variant="ghost" icon="file" onClick=${() => quittance(e)}>PDF<//>`}
          ${e.statut === 'paye' && html`<${Btn} small variant="ghost" onClick=${() => setSel(e)}>Détail<//>`}
        </div>
      </article>`)}
    </div>

    <${EncaisserSheet} open=${!!sel} onClose=${() => setSel(null)} bail=${bail} e=${sel && ech.find((x) => x.periode === sel.periode)} data=${data}
      onSaved=${(complet, p) => { if (complet) setFresh(p); }} />
    <${BulkSheet} open=${bulk} onClose=${() => setBulk(false)} bail=${bail} retards=${retards} />
  <//>`;
}

export function EncaisserSheet({ open, onClose, bail, e, data, onSaved }) {
  const [montant, setMontant] = useState('');
  const [date, setDate] = useState(today());
  const [mode, setMode] = useState(bail.modePaiement || 'Virement');
  const [note, setNote] = useState('');
  useEffect(() => {
    if (open && e) { setMontant(e.reste > 0 ? String(e.reste).replace('.', ',') : ''); setDate(today()); setMode(bail.modePaiement || 'Virement'); setNote(''); }
  }, [open, e?.periode]);
  if (!open || !e) return null;

  const save = () => {
    const m = round2(parseNum(montant));
    if (m <= 0) { toast('Indiquez le montant reçu', { tone: 'err' }); return; }
    upsert('paiements', { id: uid(), bailId: bail.id, periode: e.periode, date, montant: m, mode, note });
    const complet = m >= e.reste - 0.004;
    onSaved?.(complet, e.periode);
    onClose();
    const d = getData();
    const maj = echeancier(d, d.baux.find((b) => b.id === bail.id)).find((x) => x.periode === e.periode);
    toast(complet ? `Loyer ${dePeriode(e.periode)} encaissé` : `Paiement partiel enregistré · reste ${eur(maj?.reste ?? 0)}`, {
      action: complet ? 'Envoyer la quittance' : 'Envoyer le reçu',
      onAction: () => envoyerQuittance(getData(), getData().baux.find((b) => b.id === bail.id), maj),
      duration: 7000,
    });
  };
  const supprimer = (p) => {
    if (!confirm(`Supprimer le paiement de ${eur(p.montant)} du ${fmtDate(p.date)} ?`)) return;
    removeRec('paiements', p.id);
  };

  return html`<${Sheet} open=${open} onClose=${onClose} title=${`Loyer ${dePeriode(e.periode)}`}
    footer=${e.reste > 0.004 && html`<${Btn} variant="primary" onClick=${save}>Enregistrer le paiement<//>`}>
    <dl class="mini-recap">
      <div><dt>Loyer</dt><dd class="num">${eur(e.loyer)}</dd></div>
      <div><dt>Charges</dt><dd class="num">${eur(e.charges)}</dd></div>
      <div><dt>Total</dt><dd class="num">${eur(e.total)}</dd></div>
      ${e.paye > 0 && html`<div><dt>Reste</dt><dd class="num">${eur(Math.max(0, e.reste))}</dd></div>`}
    </dl>
    ${e.paiements.length > 0 && html`<div class="registre compact">
      ${e.paiements.map((p) => html`<div class="row" key=${p.id}>
        <div class="row-main"><span class="row-title num">${eur(p.montant)}</span><span class="row-sub">${fmtDate(p.date)} · ${p.mode || ''}${p.note ? ` · ${p.note}` : ''}</span></div>
        <button class="icon-btn" onClick=${() => supprimer(p)} aria-label="Supprimer ce paiement">${icon('trash')}</button>
      </div>`)}
    </div>`}
    ${e.reste > 0.004 && html`<div class="grid2">
      <${Money} label="Montant reçu" value=${montant} onValue=${setMontant} />
      <${DateField} label="Reçu le" value=${date} onValue=${setDate} />
    </div>
    <${Select} label="Mode de paiement" value=${mode} onValue=${setMode} options=${MODES_PAIEMENT} />
    <${Text} label="Note (facultatif)" value=${note} onValue=${setNote} placeholder="Ex. virement reçu en deux fois" />`}
  <//>`;
}

// Pour un bail saisi après coup : marquer d'un coup les mois passés comme payés
function BulkSheet({ open, onClose, bail, retards }) {
  const [jusqua, setJusqua] = useState('');
  useEffect(() => { if (open) setJusqua(retards[retards.length - 1]?.periode || ''); }, [open]);
  if (!open) return null;
  const cibles = retards.filter((e) => e.periode <= jusqua);
  const go2 = () => {
    const d = structuredClone(getData());
    const now = Date.now();
    for (const e of cibles) d.paiements.push({ id: uid(), maj: now, bailId: bail.id, periode: e.periode, date: e.due, montant: e.reste, mode: bail.modePaiement || 'Virement', note: 'Saisie groupée' });
    d.maj = now;
    replaceAll(d);
    toast(`${cibles.length} loyers marqués comme payés`);
    onClose();
  };
  return html`<${Sheet} open=${open} onClose=${onClose} title="Marquer les mois passés comme payés"
    footer=${html`<${Btn} variant="primary" onClick=${go2} disabled=${!cibles.length}>Marquer ${cibles.length} mois payés<//>`}>
    <p>Pratique si vous saisissez un bail en cours : chaque mois est enregistré comme payé à sa date d’échéance, pour son montant restant.</p>
    <${Select} label="Jusqu’au mois de" value=${jusqua} onValue=${setJusqua} options=${retards.map((e) => ({ value: e.periode, label: periodLabel(e.periode, { cap: true }) }))} />
    <p class="muted">Total : ${eur(sum(cibles, (e) => e.reste))}</p>
  <//>`;
}
