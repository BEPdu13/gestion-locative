import { html, useState, useEffect, useRef, useData, useSync, Page, Section, Row, Stamp, Btn, Empty, makePdf, icon, toast } from '../ui.js';
import { alertes, bilan, douzeMois, echeancier, nomsLocataires, bienDe, loyerA } from '../calc.js';
import { today, periodOf, periodLabel, dePeriode, eur, fmtDate, moisCourt, cls, slug } from '../util.js';
import { docQuittance } from '../pdf/documents.js';
import { EncaisserSheet } from './loyers.js';
import { envoyerQuittance, envoiDe } from './envoi.js';
import { chargerExemple } from '../demo.js';

export function Accueil() {
  const data = useData();
  const t = today();
  const actifs = data.baux.filter((b) => b.statut === 'actif');
  if (!data.biens.length && !data.baux.length) return html`<${Bienvenue} />`;

  const al = alertes(data);
  const annee = Number(t.slice(0, 4));
  const bl = bilan(data, annee);
  const titre = data.biens.length === 1 ? data.biens[0].nom : 'Mes locations';

  return html`<${Page} title=${titre} sub=${periodLabel(periodOf(t), { cap: true })}>
    ${actifs.map((b) => html`<${SoucheDuMois} key=${b.id} bail=${b} data=${data} />`)}
    ${!actifs.length && html`<${Empty} title="Aucun bail en cours" text="Créez le bail de votre locataire pour suivre les loyers.">
      <${Btn} variant="primary" href="#/bail-modifier/nouveau" icon="add">Nouveau bail<//>
    <//>`}

    <${Section} title="À faire" aside=${al.length ? html`<span class="count">${al.length}</span>` : null}>
      ${al.length
        ? html`<div class="registre">${al.map((a, i) => html`<${Row} key=${i} href=${a.lien} title=${a.titre} sub=${a.detail} tone=${a.niveau} />`)}</div>`
        : html`<p class="muted">Rien en attente. Tout est à jour.</p>`}
    <//>

    <${Section} title=${`Année ${annee}`} aside=${html`<a class="link" href="#/bilan">Bilan détaillé</a>`}>
      <dl class="chiffres">
        <div><dt>Encaissé</dt><dd class="num">${eur(bl.recettes, { decimals: false })}</dd></div>
        <div><dt>Dépenses</dt><dd class="num">${eur(bl.totalDepenses, { decimals: false })}</dd></div>
        <div><dt>Solde</dt><dd class=${cls('num', bl.cash < 0 && 'neg')}>${eur(bl.cash, { decimals: false })}</dd></div>
      </dl>
      <${Graph12} mois=${douzeMois(data)} />
    <//>
  <//>`;
}

function SoucheDuMois({ bail, data }) {
  const t = today();
  const ech = echeancier(data, bail);
  const e = ech.find((x) => x.periode === periodOf(t)) || ech.find((x) => x.statut === 'a_venir') || ech[ech.length - 1];
  const [open, setOpen] = useState(false);
  const [fresh, setFresh] = useState(false);
  if (!e) return null;
  const bien = bienDe(data, bail);
  const noms = nomsLocataires(data, bail);
  const quittance = () => makePdf(() => docQuittance(data, bail, e), `quittance-${e.periode}-${slug(noms)}.pdf`, { shareText: `Quittance de loyer, ${periodLabel(e.periode)}` });
  return html`<article class="souche souche-hero">
    <div class="souche-body">
      <p class="souche-label">Loyer ${dePeriode(e.periode)} · ${noms}</p>
      <p class="souche-amount num">${eur(e.total)}</p>
      <p class="souche-meta">
        ${e.statut === 'paye' ? `Reçu le ${fmtDate(e.datePaiement)}` : e.paye > 0 ? `${eur(e.paye)} reçus · reste ${eur(e.reste)}` : `Attendu le ${fmtDate(e.due)}`}
        ${data.biens.length > 1 && bien ? ` · ${bien.nom}` : ''}
        ${envoiDe(data, bail.id, e.periode) && html`<span class="envoye">${icon('check')} Mail préparé le ${fmtDate(envoiDe(data, bail.id, e.periode).date, 'jm')}</span>`}
      </p>
    </div>
    <div class="souche-stamp"><${Stamp} statut=${e.statut} date=${e.statut === 'paye' ? e.datePaiement : null} fresh=${fresh} /></div>
    <div class="souche-actions">
      ${e.statut !== 'paye' && html`<${Btn} variant="primary" onClick=${() => setOpen(true)}>Encaisser<//>`}
      ${e.paye > 0 && html`<${Btn} variant=${e.statut === 'paye' && !envoiDe(data, bail.id, e.periode) ? 'primary' : 'secondary'} icon="share" onClick=${() => envoyerQuittance(data, bail, e)}>${envoiDe(data, bail.id, e.periode) ? 'Renvoyer' : e.statut === 'paye' ? 'Envoyer la quittance' : 'Envoyer le reçu'}<//>`}
      ${e.paye > 0 && html`<${Btn} variant="ghost" icon="file" onClick=${quittance}>PDF<//>`}
      <${Btn} variant="ghost" href=${`#/loyers/${bail.id}`}>Tous les loyers<//>
    </div>
    <${EncaisserSheet} open=${open} onClose=${() => setOpen(false)} bail=${bail} e=${e} data=${data} onSaved=${(complet) => { if (complet) setFresh(true); }} />
  </article>`;
}

// Graphique : encaissé et dépenses sur 12 mois ----------------------------------------
function Graph12({ mois }) {
  const box = useRef();
  const [w, setW] = useState(340);
  const [hover, setHover] = useState(null);
  const [table, setTable] = useState(false);
  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setW(Math.max(260, Math.round(e.contentRect.width))));
    ro.observe(box.current);
    return () => ro.disconnect();
  }, []);
  const H = 168, padL = 40, padB = 22, padT = 8;
  const max = Math.max(100, ...mois.map((m) => Math.max(m.encaisse, m.depenses)));
  const step = niceStep(max / 3);
  const top = Math.ceil(max / step) * step;
  const plotW = w - padL, plotH = H - padB - padT;
  const gw = plotW / mois.length;
  const bw = Math.max(3, Math.min(12, (gw - 8) / 2));
  const y = (v) => padT + plotH - (v / top) * plotH;
  const bar = (x, v, cls2) => {
    if (v <= 0) return null;
    const h = Math.max(1.5, (v / top) * plotH), r = Math.min(4, bw / 2, h);
    const y0 = padT + plotH;
    return html`<path class=${cls2} d=${`M${x},${y0} V${y0 - h + r} Q${x},${y0 - h} ${x + r},${y0 - h} H${x + bw - r} Q${x + bw},${y0 - h} ${x + bw},${y0 - h + r} V${y0} Z`} />`;
  };
  const ticks = [];
  for (let v = 0; v <= top + 0.1; v += step) ticks.push(v);
  const hm = hover != null ? mois[hover] : null;
  return html`<figure class="graph" ref=${box}>
    <div class="legend"><span><i class="sw sw-enc"></i>Encaissé</span><span><i class="sw sw-dep"></i>Dépenses</span></div>
    <svg width=${w} height=${H} role="img" aria-label="Encaissements et dépenses des douze derniers mois" onMouseLeave=${() => setHover(null)}>
      ${ticks.map((v) => html`<g><line class="grid" x1=${padL} x2=${w} y1=${y(v)} y2=${y(v)} /><text class="tick" x=${padL - 6} y=${y(v) + 3.5} text-anchor="end">${v >= 1000 ? `${(v / 1000).toLocaleString('fr-FR')} k` : v}</text></g>`)}
      ${mois.map((m, i) => {
        const gx = padL + i * gw;
        const x1 = gx + (gw - (2 * bw + 2)) / 2;
        return html`<g class=${cls('grp', hover === i && 'on')}>
          ${hover === i && html`<rect class="hl" x=${gx + 1} y=${padT} width=${gw - 2} height=${plotH} rx="3" />`}
          ${bar(x1, m.encaisse, 'b-enc')}${bar(x1 + bw + 2, m.depenses, 'b-dep')}
          <text class="tick" x=${gx + gw / 2} y=${H - 6} text-anchor="middle">${i % 2 === (mois.length - 1) % 2 || w > 480 ? moisCourt(Number(m.periode.slice(5))).replace('.', '') : ''}</text>
          <rect class="hit" x=${gx} y=${padT} width=${gw} height=${plotH + padB} onMouseEnter=${() => setHover(i)} onClick=${() => setHover(hover === i ? null : i)} />
        </g>`;
      })}
    </svg>
    ${hm && html`<div class="tip" style=${`left:${Math.min(w - 150, Math.max(0, padL + hover * gw + gw / 2 - 75))}px`}>
      <b>${periodLabel(hm.periode, { cap: true })}</b>
      <span><i class="sw sw-enc"></i>Encaissé <span class="num">${eur(hm.encaisse)}</span></span>
      <span><i class="sw sw-dep"></i>Dépenses <span class="num">${eur(hm.depenses)}</span></span>
    </div>`}
    <button class="link small" onClick=${() => setTable(!table)}>${table ? 'Masquer le tableau' : 'Voir en tableau'}</button>
    ${table && html`<table class="tbl">
      <thead><tr><th>Mois</th><th class="r">Encaissé</th><th class="r">Dépenses</th></tr></thead>
      <tbody>${mois.map((m) => html`<tr><td>${periodLabel(m.periode, { cap: true })}</td><td class="r num">${eur(m.encaisse)}</td><td class="r num">${eur(m.depenses)}</td></tr>`)}</tbody>
    </table>`}
  </figure>`;
}
function niceStep(raw) {
  const p = Math.pow(10, Math.floor(Math.log10(raw)));
  const n = raw / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
}

// Premier lancement ------------------------------------------------------------------
function Bienvenue() {
  const data = useData();
  const etapes = [
    { fait: !!data.bailleur?.nom, titre: 'Vos coordonnées', texte: 'Elles figurent sur les quittances, le bail et les courriers.', lien: '#/parametres' },
    { fait: data.biens.length > 0, titre: 'Le logement', texte: 'Adresse, surface, équipements, DPE et diagnostics.', lien: '#/bien/nouveau' },
    { fait: data.baux.length > 0, titre: 'Le locataire et le bail', texte: 'Loyer, charges, date d’entrée : l’échéancier se crée tout seul.', lien: '#/bail-modifier/nouveau' },
  ];
  return html`<main class="page bienvenue">
    <div class="bienvenue-head">
      <span class="tampon paye big" aria-hidden="true"><b>Payé</b><small>${fmtDate(today(), 'jm')}</small></span>
      <h1>Votre carnet de location</h1>
      <p class="sub">Loyers, quittances, charges, bail, états des lieux : tout tient dans votre téléphone.</p>
    </div>
    <ol class="etapes">
      ${etapes.map((e, i) => html`<li class=${e.fait ? 'fait' : ''}>
        <a href=${e.lien}>
          <span class="etape-num">${e.fait ? icon('check') : i + 1}</span>
          <span class="etape-txt"><b>${e.titre}</b><span>${e.texte}</span></span>
          ${icon('chev')}
        </a>
      </li>`)}
    </ol>
    <div class="bienvenue-alt">
      <p>Pour découvrir l’application avant de saisir vos données :</p>
      <${Btn} onClick=${() => { chargerExemple(); toast('Exemple chargé. Vous pourrez le retirer depuis Plus › Sauvegarde.'); }}>Charger un exemple<//>
      <p class="muted small">Vous avez déjà utilisé l’application sur un autre appareil ? <a class="link" href="#/synchronisation">Récupérez vos données depuis GitHub</a>.</p>
    </div>
  </main>`;
}
