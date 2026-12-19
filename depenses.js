import { html, useState, useData, Page, Section, Row, Btn, Empty, Select, Money, DateField, Text, Area, Check, Attach, useForm, toast, go } from '../ui.js';
import { upsert, removeRec, uid, getData, replaceAll } from '../store.js';
import { CATEGORIES, categorie } from '../referentiel.js';
import { today, eur, fmtDate, periodLabel, parseNum, round2, sum, addMonths } from '../util.js';
import { deleteFile } from '../files.js';

export function Depenses() {
  const data = useData();
  const annees = [...new Set([today().slice(0, 4), ...data.depenses.map((d) => (d.date || '').slice(0, 4))])].filter(Boolean).sort().reverse();
  const [annee, setAnnee] = useState(annees[0]);
  const [cat, setCat] = useState('');
  const [bien, setBien] = useState('');
  const liste = data.depenses
    .filter((d) => (d.date || '').startsWith(annee) && (!cat || d.categorie === cat) && (!bien || d.bienId === bien))
    .sort((a, b) => b.date.localeCompare(a.date));
  const parMois = {};
  for (const d of liste) (parMois[d.date.slice(0, 7)] ||= []).push(d);
  const nomBien = (id) => data.biens.find((b) => b.id === id)?.nom || '';

  return html`<${Page} title="Dépenses" sub=${`${eur(sum(liste, (d) => d.montant))} en ${annee}${cat ? ` · ${categorie(cat).label}` : ''}`}
    actions=${html`<${Btn} variant="primary" small icon="add" href="#/depense/nouvelle">Ajouter<//>`}>
    <div class="filters">
      <${Select} label="Année" value=${annee} onValue=${setAnnee} options=${annees} />
      <${Select} label="Catégorie" value=${cat} onValue=${setCat} placeholder="Toutes" options=${CATEGORIES.map((c) => ({ value: c.id, label: c.label }))} />
      ${data.biens.length > 1 && html`<${Select} label="Logement" value=${bien} onValue=${setBien} placeholder="Tous" options=${data.biens.map((b) => ({ value: b.id, label: b.nom }))} />`}
    </div>
    ${!liste.length && html`<${Empty} title="Aucune dépense sur cette période" text="Taxe foncière, copropriété, assurance, travaux : notez-les ici avec la photo du justificatif. Elles alimentent le bilan fiscal et la régularisation des charges.">
      <${Btn} variant="primary" icon="add" href="#/depense/nouvelle">Ajouter une dépense<//>
    <//>`}
    ${Object.entries(parMois).map(([p, ds]) => html`<${Section} key=${p} title=${periodLabel(p, { cap: true })} aside=${html`<span class="num muted">${eur(sum(ds, (d) => d.montant))}</span>`}>
      <div class="registre">
        ${ds.map((d) => html`<${Row} key=${d.id} href=${`#/depense/${d.id}`}
          title=${d.libelle || categorie(d.categorie).label}
          sub=${[fmtDate(d.date, 'jm'), d.libelle ? categorie(d.categorie).label : '', d.recuperable ? 'récupérable' : '', data.biens.length > 1 ? nomBien(d.bienId) : '', d.fichierId ? 'justificatif' : ''].filter(Boolean).join(' · ')}
          right=${eur(d.montant)} />`)}
      </div>
    <//>`)}
  <//>`;
}

export function DepenseForm({ id }) {
  const data = useData();
  const existant = id !== 'nouvelle' ? data.depenses.find((d) => d.id === id) : null;
  const defBien = data.biens.length === 1 ? data.biens[0].id : '';
  const [f, set, bind] = useForm(existant ? { ...existant, montant: String(existant.montant).replace('.', ',') } : { date: today(), categorie: 'taxe_fonciere', recuperable: false, bienId: defBien, montant: '', libelle: '', repeter: '' });
  if (id !== 'nouvelle' && !existant) return html`<${Page} title="Dépense" backTo="/depenses"><${Empty} title="Dépense introuvable" /><//>`;

  const save = () => {
    const montant = round2(parseNum(f.montant));
    if (!f.bienId) { toast('Choisissez le logement concerné', { tone: 'err' }); return; }
    if (montant <= 0) { toast('Indiquez le montant', { tone: 'err' }); return; }
    const { repeter, ...rec } = f;
    upsert('depenses', { ...rec, montant });
    if (!existant && repeter) {
      const [pas, fois] = repeter === 'mois' ? [1, 11] : [3, 3];
      const d = structuredClone(getData());
      const now = Date.now();
      for (let k = 1; k <= fois; k++) d.depenses.push({ ...rec, id: uid(), maj: now, montant, fichierId: null, date: addMonths(f.date, k * pas) });
      d.maj = now;
      replaceAll(d);
    }
    toast(existant ? 'Dépense modifiée' : 'Dépense ajoutée');
    go('/depenses');
  };
  const supprimer = () => {
    if (!confirm('Supprimer cette dépense ?')) return;
    if (existant.fichierId) deleteFile(existant.fichierId);
    removeRec('depenses', existant.id);
    go('/depenses');
  };
  const cat = categorie(f.categorie);

  return html`<${Page} title=${existant ? 'Modifier la dépense' : 'Nouvelle dépense'} backTo="/depenses">
    <div class="form">
      ${data.biens.length > 1 && html`<${Select} label="Logement" ...${bind('bienId')} placeholder="Choisir" options=${data.biens.map((b) => ({ value: b.id, label: b.nom }))} />`}
      ${!data.biens.length && html`<p class="banner">Ajoutez d’abord votre logement dans <a class="link" href="#/bien/nouveau">Dossier</a>.</p>`}
      <div class="grid2">
        <${Money} label="Montant" ...${bind('montant')} />
        <${DateField} label="Payée le" ...${bind('date')} />
      </div>
      <${Select} label="Catégorie" value=${f.categorie} onValue=${(v) => { set('categorie', v); set('recuperable', categorie(v).recup); }}
        options=${CATEGORIES.map((c) => ({ value: c.id, label: c.label }))}
        hint=${cat.fisc === 'amortissable' ? 'Au régime réel, cette dépense s’amortit (sauf petit équipement de moins de 500 € HT).' : cat.fisc === 'non' ? 'Non déductible : utile pour suivre votre trésorerie.' : null} />
      <${Text} label="Libellé" ...${bind('libelle')} placeholder="Ex. taxe foncière 2026" />
      <${Text} label="Fournisseur (facultatif)" ...${bind('fournisseur')} />
      <${Check} label="Charge récupérable sur le locataire" hint="Comptée dans la régularisation annuelle des charges (TEOM, eau, entretien des parties communes…)" checked=${f.recuperable} onValue=${(v) => set('recuperable', v)} />
      ${!existant && html`<${Select} label="Répéter" ...${bind('repeter')} options=${[{ value: '', label: 'Non' }, { value: 'mois', label: 'Chaque mois pendant un an (12 fois)' }, { value: 'trimestre', label: 'Chaque trimestre pendant un an (4 fois)' }]} />`}
      <div class="field"><span class="label">Justificatif</span><${Attach} id=${f.fichierId} onChange=${(v) => set('fichierId', v)} label="Photographier ou joindre la facture" /></div>
      <${Area} label="Note" ...${bind('note')} rows=${2} />
      <div class="form-actions">
        <${Btn} variant="primary" onClick=${save}>${existant ? 'Enregistrer' : 'Ajouter la dépense'}<//>
        ${existant && html`<${Btn} variant="danger" onClick=${supprimer}>Supprimer<//>`}
      </div>
    </div>
  <//>`;
}
