import { html, useState, useEffect, useData, Page, Section, Row, Btn, Empty, Text, Area, DateField, Photos, SignaturePad, makePdf, toast, go, icon } from '../ui.js';
import { upsert, removeRec, uid, getData } from '../store.js';
import { nomsLocataires, bienDe, locatairesDe, bailleurDe } from '../calc.js';
import { ETATS, etatLabel, etatRang, MODELES_PIECES, PIECES_PAR_DEFAUT, MOBILIER_OBLIGATOIRE, COMPTEURS_DEFAUT, CLES_DEFAUT } from '../referentiel.js';
import { today, fmtDate, nomComplet, slug, cls } from '../util.js';
import { docEDL } from '../pdf/edl.js';
import { deleteFile } from '../files.js';

const COURT = { neuf: 'Neuf', bon: 'Bon', usage: 'Usage', mauvais: 'Mauvais', hs: 'HS' };

export function EdlIndex() {
  const data = useData();
  const edls = [...data.edls].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  const actifs = data.baux.filter((b) => b.statut !== 'brouillon');
  return html`<${Page} title="États des lieux" backTo="/plus">
    ${!edls.length && html`<${Empty} title="Aucun état des lieux" text="Créez-le depuis la fiche du bail, le jour de la remise des clés." />`}
    <div class="registre">
      ${edls.map((e) => {
        const b = data.baux.find((x) => x.id === e.bailId);
        return html`<${Row} key=${e.id} href=${`#/edl/${e.id}`} title=${`${e.type === 'sortie' ? 'Sortie' : 'Entrée'} · ${b ? nomsLocataires(data, b) : ''}`} sub=${fmtDate(e.date, 'long')} right=${e.signeLe ? 'Signé' : 'Brouillon'} />`;
      })}
    </div>
    ${actifs.length > 0 && html`<${Section} title="Nouveau">
      <div class="registre">
        ${actifs.map((b) => html`<${Row} key=${b.id} href=${`#/edl-nouveau/${b.id}/${data.edls.some((x) => x.bailId === b.id && x.type === 'entree') ? 'sortie' : 'entree'}`} title=${nomsLocataires(data, b)} sub=${data.edls.some((x) => x.bailId === b.id && x.type === 'entree') ? 'État des lieux de sortie' : "État des lieux d'entrée"} />`)}
      </div>
    <//>`}
  <//>`;
}

export function EdlNew({ bailId, type }) {
  useEffect(() => {
    const data = getData();
    const bail = data.baux.find((b) => b.id === bailId);
    if (!bail) { go('/dossier'); return; }
    const deja = data.edls.find((x) => x.bailId === bailId && x.type === type);
    if (deja) { location.replace(`#/edl/${deja.id}`); return; }
    const entree = data.edls.find((x) => x.bailId === bailId && x.type === 'entree');
    const vide = (nom) => ({ id: uid(), nom, etat: '', commentaire: '', photos: [] });
    let edl;
    if (type === 'sortie' && entree) {
      edl = {
        bailId, type, date: today(), ville: entree.ville || data.bailleur?.ville || '',
        pieces: entree.pieces.map((p) => ({ id: uid(), nom: p.nom, photos: [], elements: p.elements.map((e) => vide(e.nom)) })),
        compteurs: entree.compteurs.map((c) => ({ id: uid(), nom: c.nom, numero: c.numero, releve: '', photos: [] })),
        cles: entree.cles.map((c) => ({ id: uid(), nom: c.nom, nombre: c.nombre })),
        inventaire: entree.inventaire.map((i) => ({ ...vide(i.nom), quantite: i.quantite })),
        nouvelleAdresse: bail.fin?.nouvelleAdresse || '', signatures: {},
      };
    } else {
      edl = {
        bailId, type, date: type === 'entree' && bail.debut >= today() ? bail.debut : today(), ville: bienDe(data, bail)?.ville || data.bailleur?.ville || '',
        pieces: PIECES_PAR_DEFAUT.map((nom) => ({ id: uid(), nom, photos: [], elements: MODELES_PIECES[nom].map(vide) })),
        compteurs: COMPTEURS_DEFAUT.map((nom) => ({ id: uid(), nom, numero: '', releve: '', photos: [] })),
        cles: CLES_DEFAUT.map((nom) => ({ id: uid(), nom, nombre: '' })),
        inventaire: MOBILIER_OBLIGATOIRE.map((nom) => ({ ...vide(nom), quantite: 1 })),
        signatures: {},
      };
    }
    const rec = upsert('edls', edl);
    location.replace(`#/edl/${rec.id}`);
  }, [bailId, type]);
  return html`<main class="page"><p class="loading">Préparation de l’état des lieux…</p></main>`;
}

export function EdlEditor({ id }) {
  const data = useData();
  const edl = data.edls.find((x) => x.id === id);
  const [progress, setProgress] = useState(null);
  if (!edl) return html`<${Page} title="État des lieux" backTo="/dossier"><${Empty} title="État des lieux introuvable" /><//>`;
  const bail = data.baux.find((b) => b.id === edl.bailId) || {};
  const locs = locatairesDe(data, bail);
  const sortie = edl.type === 'sortie';
  const entree = sortie ? data.edls.find((x) => x.bailId === edl.bailId && x.type === 'entree') : null;
  const locked = !!edl.signeLe;
  const update = (patch) => upsert('edls', { ...getData().edls.find((x) => x.id === id), ...patch });

  const refElem = (piece, nom) => entree?.pieces.find((p) => p.nom === piece)?.elements.find((e) => e.nom === nom);
  const refInv = (nom) => entree?.inventaire.find((i) => i.nom === nom);

  const total = edl.pieces.reduce((s, p) => s + p.elements.length, 0) + edl.inventaire.length;
  const faits = edl.pieces.reduce((s, p) => s + p.elements.filter((e) => e.etat).length, 0) + edl.inventaire.filter((i) => i.etat).length;

  const setPiece = (pid, patch) => update({ pieces: edl.pieces.map((p) => (p.id === pid ? { ...p, ...patch } : p)) });
  const setElem = (pid, eid, patch) => update({ pieces: edl.pieces.map((p) => (p.id === pid ? { ...p, elements: p.elements.map((e) => (e.id === eid ? { ...e, ...patch } : e)) } : p)) });
  const setList = (key, rid, patch) => update({ [key]: edl[key].map((r) => (r.id === rid ? { ...r, ...patch } : r)) });
  const addList = (key, rec) => update({ [key]: [...edl[key], { id: uid(), ...rec }] });
  const delList = (key, rid) => update({ [key]: edl[key].filter((r) => r.id !== rid) });

  const ajouterPiece = () => {
    const dispo = Object.keys(MODELES_PIECES);
    const nom = prompt(`Nom de la pièce (modèles : ${dispo.join(', ')})`, 'Chambre 2');
    if (!nom) return;
    const modele = MODELES_PIECES[nom] || MODELES_PIECES[dispo.find((k) => nom.toLowerCase().startsWith(k.toLowerCase()))] || ['Sol', 'Murs', 'Plafond', 'Porte', 'Fenêtres et volets', 'Prises et interrupteurs', 'Éclairage'];
    update({ pieces: [...edl.pieces, { id: uid(), nom, photos: [], elements: modele.map((n) => ({ id: uid(), nom: n, etat: '', commentaire: '', photos: [] })) }] });
  };
  const sigKeys = ['bailleur', ...locs.map((l) => `loc_${l.id}`)];
  const signe = sigKeys.every((k) => edl.signatures?.[k]);
  const cloturer = () => {
    if (!signe) return toast('Il manque des signatures', { tone: 'err' });
    update({ signeLe: today() });
    toast('État des lieux signé et figé');
  };
  const rouvrir = () => {
    if (!confirm('Rouvrir l’état des lieux ? Les signatures seront effacées et devront être refaites.')) return;
    update({ signeLe: null, signatures: {} });
  };
  const supprimer = () => {
    if (!confirm('Supprimer cet état des lieux et ses photos ?')) return;
    for (const p of edl.pieces) { p.photos?.forEach(deleteFile); p.elements.forEach((e) => e.photos?.forEach(deleteFile)); }
    edl.inventaire.forEach((i) => i.photos?.forEach(deleteFile));
    edl.compteurs.forEach((c) => c.photos?.forEach(deleteFile));
    removeRec('edls', edl.id);
    go(`/bail/${edl.bailId}`);
  };
  const pdf = () => {
    setProgress(null);
    makePdf(() => docEDL(getData(), getData().edls.find((x) => x.id === id), { onProgress: (a, b) => setProgress(`${a}/${b}`) }), `etat-des-lieux-${edl.type}-${edl.date}-${slug(nomsLocataires(data, bail))}.pdf`);
  };

  return html`<${Page} title=${sortie ? 'État des lieux de sortie' : "État des lieux d'entrée"} sub=${`${nomsLocataires(data, bail)} · ${bienDe(data, bail)?.nom || ''}`} backTo=${`/bail/${edl.bailId}`}
    actions=${html`<${Btn} small icon="file" onClick=${pdf}>PDF<//>`}>
    ${locked ? html`<div class="banner ok"><p>${icon('check')} Signé le ${fmtDate(edl.signeLe)}. Le document est figé.</p><${Btn} small variant="ghost" onClick=${rouvrir}>Rouvrir<//></div>`
      : html`<div class="progress" aria-label="Avancement"><div class="bar" style=${`width:${total ? Math.round((faits / total) * 100) : 0}%`}></div><span>${faits} / ${total} éléments renseignés</span></div>`}
    ${sortie && !entree && html`<p class="banner">Aucun état des lieux d’entrée enregistré : la comparaison ne sera pas possible.</p>`}

    <fieldset class="edl" disabled=${locked}>
      <${Section} title="Rendez-vous">
        <div class="grid2"><${DateField} label="Date" value=${edl.date} onValue=${(v) => update({ date: v })} /><${Text} label="Heure" type="time" value=${edl.heure} onValue=${(v) => update({ heure: v })} /></div>
        <${Text} label="Lieu (ville)" value=${edl.ville} onValue=${(v) => update({ ville: v })} />
        ${sortie && html`<${Text} label="Nouvelle adresse du locataire" value=${edl.nouvelleAdresse} onValue=${(v) => update({ nouvelleAdresse: v })} />`}
      <//>

      <${Section} title="Compteurs">
        ${edl.compteurs.map((c) => html`<div class="sub-card" key=${c.id}>
          <div class="sub-head"><input class="inline-name" value=${c.nom} onInput=${(e) => setList('compteurs', c.id, { nom: e.currentTarget.value })} aria-label="Nom du compteur" />
            <button class="icon-btn" onClick=${() => delList('compteurs', c.id)} aria-label="Retirer ce compteur">${icon('trash')}</button></div>
          <div class="grid2"><${Text} label="N° / PDL" value=${c.numero} onValue=${(v) => setList('compteurs', c.id, { numero: v })} /><${Text} label="Relevé" value=${c.releve} onValue=${(v) => setList('compteurs', c.id, { releve: v })} inputmode="decimal" /></div>
          <${Photos} ids=${c.photos} onChange=${(ids) => setList('compteurs', c.id, { photos: ids })} label="Photo du compteur" />
        </div>`)}
        <${Btn} small icon="add" onClick=${() => addList('compteurs', { nom: 'Compteur', numero: '', releve: '', photos: [] })}>Ajouter un compteur<//>
      <//>

      <${Section} title=${sortie ? 'Clés restituées' : 'Clés remises'}>
        <div class="registre compact">
          ${edl.cles.map((c) => html`<div class="row" key=${c.id}>
            <input class="inline-name grow" value=${c.nom} onInput=${(e) => setList('cles', c.id, { nom: e.currentTarget.value })} aria-label="Type de clé" />
            <input class="qty" inputmode="numeric" value=${c.nombre} onInput=${(e) => setList('cles', c.id, { nombre: e.currentTarget.value })} aria-label=${`Nombre : ${c.nom}`} placeholder="0" />
            <button class="icon-btn" onClick=${() => delList('cles', c.id)} aria-label="Retirer">${icon('trash')}</button>
          </div>`)}
        </div>
        <${Btn} small icon="add" onClick=${() => addList('cles', { nom: 'Clé', nombre: 1 })}>Ajouter<//>
      <//>

      <${Section} title="Pièces">
        ${edl.pieces.map((p) => {
          const n = p.elements.filter((e) => e.etat).length;
          return html`<details class="piece" key=${p.id}>
            <summary><span class="piece-nom">${p.nom}</span><span class=${cls('piece-count', n === p.elements.length && 'ok')}>${n}/${p.elements.length}</span></summary>
            <div class="piece-body">
              ${p.elements.map((e) => html`<${Element} key=${e.id} e=${e} ref0=${refElem(p.nom, e.nom)} onChange=${(patch) => setElem(p.id, e.id, patch)}
                onDelete=${() => setPiece(p.id, { elements: p.elements.filter((x) => x.id !== e.id) })} />`)}
              <div class="row-btns">
                <${Btn} small icon="add" onClick=${() => { const nom = prompt('Élément à ajouter', ''); if (nom) setPiece(p.id, { elements: [...p.elements, { id: uid(), nom, etat: '', commentaire: '', photos: [] }] }); }}>Élément<//>
                <${Btn} small variant="ghost" onClick=${() => { const nom = prompt('Nouveau nom de la pièce', p.nom); if (nom) setPiece(p.id, { nom }); }}>Renommer<//>
                <${Btn} small variant="ghost" onClick=${() => { if (confirm(`Retirer la pièce « ${p.nom} » ?`)) update({ pieces: edl.pieces.filter((x) => x.id !== p.id) }); }}>Retirer la pièce<//>
              </div>
              <${Text} label="Commentaire sur la pièce" value=${p.commentaire} onValue=${(v) => setPiece(p.id, { commentaire: v })} />
              <${Photos} ids=${p.photos} onChange=${(ids) => setPiece(p.id, { photos: ids })} label="Vue d’ensemble" />
            </div>
          </details>`;
        })}
        <${Btn} small icon="add" onClick=${ajouterPiece}>Ajouter une pièce<//>
      <//>

      <${Section} title="Inventaire du mobilier" aside=${html`<span class="muted small">liste réglementaire pré-remplie</span>`}>
        <details class="piece">
          <summary><span class="piece-nom">Mobilier et équipements</span><span class=${cls('piece-count', edl.inventaire.every((i) => i.etat) && 'ok')}>${edl.inventaire.filter((i) => i.etat).length}/${edl.inventaire.length}</span></summary>
          <div class="piece-body">
            ${edl.inventaire.map((i) => html`<${Element} key=${i.id} e=${i} ref0=${refInv(i.nom)} quantite onChange=${(patch) => setList('inventaire', i.id, patch)} onDelete=${() => delList('inventaire', i.id)} />`)}
            <${Btn} small icon="add" onClick=${() => { const nom = prompt('Meuble ou équipement', ''); if (nom) addList('inventaire', { nom, quantite: 1, etat: '', commentaire: '', photos: [] }); }}>Ajouter<//>
          </div>
        </details>
      <//>

      <${Section} title="Observations générales">
        <${Area} value=${edl.observations} onValue=${(v) => update({ observations: v })} placeholder="Ex. logement propre, peintures refaites en 2025, petite rayure sur le parquet du séjour…" />
      <//>
    </fieldset>

    <${Section} title="Signatures">
      ${!locked && html`<p class="hint">Faites signer chaque partie directement sur l’écran, puis clôturez : le document est alors figé.</p>`}
      <div class="sig-grid">
        <${SignaturePad} label="Le bailleur" name=${bailleurDe(data, bail).nom} value=${edl.signatures?.bailleur} onValue=${(v) => update({ signatures: { ...edl.signatures, bailleur: v } })} />
        ${locs.map((l) => html`<${SignaturePad} key=${l.id} label="Le locataire" name=${nomComplet(l)} value=${edl.signatures?.[`loc_${l.id}`]} onValue=${(v) => update({ signatures: { ...edl.signatures, [`loc_${l.id}`]: v } })} />`)}
      </div>
      <div class="form-actions">
        ${!locked && html`<${Btn} variant="primary" onClick=${cloturer} disabled=${!signe}>Clôturer l’état des lieux<//>`}
        <${Btn} icon="file" onClick=${pdf}>PDF${progress ? ` (photos ${progress})` : ''}<//>
        ${!locked && html`<${Btn} variant="danger" onClick=${supprimer}>Supprimer<//>`}
      </div>
    <//>
  <//>`;
}

function Element({ e, ref0, onChange, onDelete, quantite }) {
  const [open, setOpen] = useState(!!(e.commentaire || e.photos?.length));
  const pire = ref0 && e.etat && etatRang(e.etat) > etatRang(ref0.etat);
  return html`<div class=${cls('elem', pire && 'pire')}>
    <div class="elem-head">
      <span class="elem-nom">${e.nom}${quantite && html` <input class="qty small" inputmode="numeric" value=${e.quantite} onInput=${(ev) => onChange({ quantite: ev.currentTarget.value })} aria-label=${`Quantité : ${e.nom}`} />`}</span>
      ${ref0 && html`<span class="elem-ref">Entrée : ${etatLabel(ref0.etat)}${ref0.commentaire ? ` · ${ref0.commentaire}` : ''}</span>`}
    </div>
    <div class="etats" role="radiogroup" aria-label=${`État : ${e.nom}`}>
      ${ETATS.map((x) => html`<button type="button" role="radio" aria-checked=${e.etat === x.id} class=${cls(e.etat === x.id && 'on', `e-${x.id}`)} onClick=${() => onChange({ etat: e.etat === x.id ? '' : x.id })}>${COURT[x.id]}</button>`)}
      <button type="button" class=${cls('more', open && 'on')} onClick=${() => setOpen(!open)} aria-label="Commentaire et photos" aria-expanded=${open}>${icon('camera')}${e.photos?.length ? html`<small>${e.photos.length}</small>` : ''}</button>
    </div>
    ${open && html`<div class="elem-more">
      <input class="elem-comment" value=${e.commentaire} onInput=${(ev) => onChange({ commentaire: ev.currentTarget.value })} placeholder="Observation (rayure, tache, fonctionne…)" aria-label=${`Observation : ${e.nom}`} />
      <${Photos} ids=${e.photos || []} onChange=${(ids) => onChange({ photos: ids })} label="Photo" />
      <button class="link small danger" onClick=${() => { if (confirm(`Retirer « ${e.nom} » ?`)) onDelete(); }}>Retirer cet élément</button>
    </div>`}
  </div>`;
}
