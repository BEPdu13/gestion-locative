// État des lieux (entrée / sortie) avec inventaire du mobilier, photos et signatures.
// Mentions prévues par le décret n° 2016-382 du 30 mars 2016.

import { baseDoc, tableLayout, blocBailleur, blocLocataires, adresseLigne, signatureBloc, C } from './common.js';
import { bienDe, locatairesDe, bailleurDe } from '../calc.js';
import { etatLabel, etatRang } from '../referentiel.js';
import { fmtDate, nomComplet } from '../util.js';
import { imageDataURLForPdf } from '../files.js';

const th = (t, o = {}) => ({ text: t, style: 'th', ...o });
const h2 = (text, o = {}) => ({ text, style: 'h2', headlineLevel: 1, ...o });

function cleElem(piece, elem) { return `${piece}||${elem}`; }

export async function docEDL(data, edl, { photos = true, onProgress } = {}) {
  const bail = data.baux.find((x) => x.id === edl.bailId) || {};
  const bien = bienDe(data, bail), locs = locatairesDe(data, bail), b = bailleurDe(data, bail);
  const sortie = edl.type === 'sortie';
  const entree = sortie ? data.edls.find((x) => x.bailId === edl.bailId && x.type === 'entree') : null;
  const ref = new Map();
  if (entree) {
    for (const p of entree.pieces || []) for (const e of p.elements || []) ref.set(cleElem(p.nom, e.nom), e);
    for (const i of entree.inventaire || []) ref.set(cleElem('__inv', i.nom), i);
  }
  const titre = sortie ? 'État des lieux de sortie' : "État des lieux d'entrée";

  const content = [
    { text: titre, style: 'titre' },
    { text: `Établi contradictoirement le ${fmtDate(edl.date, 'long')}${edl.heure ? ` à ${edl.heure}` : ''} · décret n° 2016-382 du 30 mars 2016`, style: 'sousTitre' },
    { columns: [blocBailleur(b), blocLocataires(locs, bien)], columnGap: 28, margin: [0, 0, 0, 10] },
    { text: [{ text: 'Logement : ', color: C.gris }, `${bien?.nom ? bien.nom + ' · ' : ''}${adresseLigne(bien)}`], margin: [0, 0, 0, 4] },
    sortie && entree ? { text: [{ text: "État des lieux d'entrée : ", color: C.gris }, fmtDate(entree.date, 'long')], margin: [0, 0, 0, 4] } : null,
    sortie ? { text: [{ text: 'Nouvelle adresse du locataire : ', color: C.gris }, edl.nouvelleAdresse || '……………………………………'], margin: [0, 0, 0, 4] } : null,
  ].filter(Boolean);

  const annexes = [];
  // Compteurs
  const compteurs = (edl.compteurs || []).filter((c) => c.nom);
  if (compteurs.length) {
    content.push(h2('Relevés des compteurs'));
    content.push({ table: { headerRows: 1, widths: ['*', 120, 100], body: [
      [th('Compteur'), th('N° / PDL'), th('Relevé', { alignment: 'right' })],
      ...compteurs.map((c) => [c.nom, c.numero || '', { text: c.releve || '—', alignment: 'right' }]),
    ] }, layout: tableLayout });
    for (const c of compteurs) if (c.photos?.length) annexes.push({ titre: `Compteur · ${c.nom}`, ids: c.photos });
  }

  // Clés
  const cles = (edl.cles || []).filter((c) => c.nom);
  if (cles.length) {
    content.push(h2(sortie ? 'Clés restituées' : 'Clés remises'));
    content.push({ table: { headerRows: 1, widths: ['*', 70], body: [
      [th('Clé, badge ou télécommande'), th('Nombre', { alignment: 'right' })],
      ...cles.map((c) => [c.nom, { text: String(c.nombre ?? ''), alignment: 'right' }]),
    ] }, layout: tableLayout });
  }

  // Pièces
  for (const p of edl.pieces || []) {
    const body = [sortie && entree
      ? [th('Élément'), th('À l’entrée'), th('À la sortie'), th('Observations')]
      : [th('Élément'), th('État'), th('Observations')]];
    for (const e of p.elements || []) {
      const avant = ref.get(cleElem(p.nom, e.nom));
      const degrade = avant && e.etat && etatRang(e.etat) > etatRang(avant.etat);
      const obs = [e.commentaire, e.photos?.length ? `${e.photos.length} photo${e.photos.length > 1 ? 's' : ''} en annexe` : ''].filter(Boolean).join(' · ');
      if (sortie && entree) body.push([e.nom, avant ? etatLabel(avant.etat) : '—', { text: etatLabel(e.etat), bold: degrade, color: degrade ? '#B3372A' : C.encre }, obs]);
      else body.push([e.nom, etatLabel(e.etat), obs]);
      if (e.photos?.length) annexes.push({ titre: `${p.nom} · ${e.nom}`, ids: e.photos });
    }
    if (p.photos?.length) annexes.push({ titre: `${p.nom} · vue d’ensemble`, ids: p.photos });
    // Le titre de la pièce reste avec son tableau (une pièce tient toujours sur une page)
    content.push({
      unbreakable: body.length <= 30,
      stack: [
        h2(p.nom),
        p.commentaire ? { text: p.commentaire, margin: [0, 0, 0, 4] } : null,
        { table: { headerRows: 1, dontBreakRows: true, widths: sortie && entree ? [120, 62, 62, '*'] : [130, 70, '*'], body }, layout: tableLayout },
      ].filter(Boolean),
    });
  }

  // Inventaire
  const inv = (edl.inventaire || []).filter((i) => i.nom);
  if (inv.length) {
    const body = [sortie && entree
      ? [th('Élément'), th('Qté', { alignment: 'right' }), th('À l’entrée'), th('À la sortie'), th('Observations')]
      : [th('Élément'), th('Qté', { alignment: 'right' }), th('État'), th('Observations')]];
    for (const i of inv) {
      const avant = ref.get(cleElem('__inv', i.nom));
      const degrade = avant && i.etat && etatRang(i.etat) > etatRang(avant.etat);
      if (sortie && entree) body.push([i.nom, { text: String(i.quantite ?? ''), alignment: 'right' }, avant ? etatLabel(avant.etat) : '—', { text: etatLabel(i.etat), bold: degrade, color: degrade ? '#B3372A' : C.encre }, i.commentaire || '']);
      else body.push([i.nom, { text: String(i.quantite ?? ''), alignment: 'right' }, etatLabel(i.etat), i.commentaire || '']);
      if (i.photos?.length) annexes.push({ titre: `Mobilier · ${i.nom}`, ids: i.photos });
    }
    content.push({ unbreakable: body.length <= 30, stack: [h2('Inventaire et état détaillé du mobilier'), { table: { headerRows: 1, dontBreakRows: true, widths: sortie && entree ? [130, 26, 58, 58, '*'] : [150, 30, 70, '*'], body }, layout: tableLayout }] });
  }

  if (edl.observations) {
    content.push(h2('Observations générales'));
    content.push({ text: edl.observations, alignment: 'justify' });
  }

  // Signatures
  const sig = edl.signatures || {};
  content.push({
    unbreakable: true,
    stack: [
      h2('Signatures'),
      { text: `Les parties reconnaissent l’exactitude du présent état des lieux, établi contradictoirement${edl.ville ? ` à ${edl.ville}` : ''} le ${fmtDate(edl.date, 'long')}, dont chacune reçoit un exemplaire.`, margin: [0, 0, 0, 10] },
      {
        columns: [
          signatureBloc('Le bailleur', sig.bailleur, { nom: b.nom }),
          ...locs.map((l) => signatureBloc('Le locataire', sig[`loc_${l.id}`] || (locs.length === 1 ? sig.locataire : null), { nom: nomComplet(l) })),
        ],
        columnGap: 18,
      },
    ],
  });
  if (!sortie) content.push({ text: 'Le locataire peut demander au bailleur de compléter le présent état des lieux dans un délai de dix jours à compter de sa date, pour tout élément concernant l’état des éléments de chauffage pendant le premier mois de la période de chauffe.', style: 'petit', margin: [0, 16, 0, 0] });

  // Annexe photos
  if (photos && annexes.length) {
    const total = annexes.reduce((s, a) => s + a.ids.length, 0);
    let done = 0;
    content.push(h2('Annexe photographique', { pageBreak: 'before' }));
    for (const a of annexes) {
      const imgs = [];
      for (const id of a.ids) {
        try {
          const url = await imageDataURLForPdf(id, 900);
          if (url) imgs.push(url);
        } catch (e) { console.warn('Photo illisible', id, e); }
        onProgress?.(++done, total);
      }
      if (!imgs.length) continue;
      content.push({ text: a.titre, style: 'h3', headlineLevel: 1 });
      for (let i = 0; i < imgs.length; i += 2) {
        content.push({
          columns: [0, 1].map((k) => (imgs[i + k] ? { image: imgs[i + k], fit: [235, 200] } : { text: '' })),
          columnGap: 12, margin: [0, 0, 0, 8], unbreakable: true,
        });
      }
    }
  }

  return baseDoc(titre, content, { info: { author: b.nom } });
}
