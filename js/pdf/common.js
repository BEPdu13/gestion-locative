// Génération des PDF avec pdfmake (chargé à la demande, fonctionne hors ligne).

import { fmtDate, today, nomComplet } from '../util.js';

let loading = null;
function loadScript(src) {
  return new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = src;
    s.onload = res;
    s.onerror = () => rej(new Error(`Chargement impossible : ${src}`));
    document.head.append(s);
  });
}
export function loadPdfMake() {
  if (window.pdfMake?.vfs) return Promise.resolve(window.pdfMake);
  loading ||= loadScript('vendor/pdfmake/pdfmake.min.js')
    .then(() => loadScript('vendor/pdfmake/vfs_fonts.js'))
    .then(() => window.pdfMake);
  return loading;
}

export const C = {
  encre: '#1B2436', gris: '#5C6678', clair: '#8A93A3', ligne: '#C9D2DC', fond: '#F2F4F6', tampon: '#2A7350',
};

export function baseDoc(title, content, { info = {} } = {}) {
  return {
    pageSize: 'A4',
    pageMargins: [56, 56, 56, 60],
    info: { title, author: info.author || '', creator: 'Gestion locative' },
    defaultStyle: { font: 'Roboto', fontSize: 10, lineHeight: 1.28, color: C.encre },
    styles: {
      titre: { fontSize: 19, bold: true, margin: [0, 0, 0, 2] },
      sousTitre: { fontSize: 9.5, color: C.gris, margin: [0, 0, 0, 14] },
      h2: { fontSize: 11.5, bold: true, color: C.tampon, margin: [0, 14, 0, 5] },
      h3: { fontSize: 10, bold: true, margin: [0, 8, 0, 3] },
      petit: { fontSize: 8, color: C.gris },
      label: { fontSize: 8.5, color: C.gris },
      th: { bold: true, fontSize: 8.5, color: C.gris },
      montant: { alignment: 'right' },
    },
    footer: (page, count) => ({
      columns: [
        { text: title, fontSize: 7.5, color: C.clair },
        { text: `${page} / ${count}`, alignment: 'right', fontSize: 7.5, color: C.clair },
      ],
      margin: [56, 20, 56, 0],
    }),
    content,
    // Un titre ne reste jamais seul en bas de page
    pageBreakBefore: (node, suivants) => node.headlineLevel === 1 && suivants.length === 0,
  };
}

export const tableLayout = {
  hLineWidth: (i, node) => (i === 0 || i === node.table.body.length ? 0 : 0.5),
  vLineWidth: () => 0,
  hLineColor: () => C.ligne,
  paddingLeft: (i) => (i === 0 ? 0 : 6),
  paddingRight: (i, node) => (i === node.table.widths.length - 1 ? 0 : 6),
  paddingTop: () => 4,
  paddingBottom: () => 4,
};
export const boxLayout = {
  hLineWidth: () => 0.6, vLineWidth: () => 0.6,
  hLineColor: () => C.ligne, vLineColor: () => C.ligne,
  paddingLeft: () => 8, paddingRight: () => 8, paddingTop: () => 6, paddingBottom: () => 6,
};

export function adresseBien(bien) {
  if (!bien) return '';
  return [bien.adresse, [bien.cp, bien.ville].filter(Boolean).join(' ')].filter(Boolean).join('\n');
}
export function adresseLigne(bien) {
  if (!bien) return '';
  return [bien.adresse, [bien.cp, bien.ville].filter(Boolean).join(' ')].filter(Boolean).join(', ');
}

export function blocPartie(titre, lignes) {
  return {
    stack: [
      { text: titre, style: 'label', margin: [0, 0, 0, 2] },
      ...lignes.filter(Boolean).map((l, i) => (i === 0 ? { text: l, bold: true } : { text: l })),
    ],
  };
}

export function blocBailleur(b) {
  return blocPartie('Bailleur', [b.nom || 'Nom du bailleur', b.adresse, b.email, b.tel]);
}
export function blocLocataires(locs, bien) {
  return blocPartie(locs.length > 1 ? 'Locataires' : 'Locataire', [locs.map(nomComplet).join(', ') || 'Locataire', adresseBien(bien)]);
}

// Signature : image si disponible, sinon espace vide
export function signatureBloc(label, dataUrl, { nom = '', date = '' } = {}) {
  return {
    stack: [
      { text: label, style: 'label' },
      nom ? { text: nom, bold: true, margin: [0, 1, 0, 0] } : null,
      dataUrl ? { image: dataUrl, fit: [150, 60], margin: [0, 4, 0, 0] } : { text: ' ', margin: [0, 0, 0, 46] },
      date ? { text: date, style: 'petit' } : null,
    ].filter(Boolean),
  };
}

export function faitA(bailleur, date = today()) {
  return `Fait à ${bailleur.ville || '……………'}, le ${fmtDate(date, 'long')}`;
}

// Mise en page d'un courrier ---------------------------------------------------
export function courrier({ bailleur, destinataire, adresseDest, objet, corps, date = today(), signature = true, pj }) {
  const content = [
    {
      columns: [
        { width: '*', stack: [{ text: bailleur.nom || '', bold: true }, { text: bailleur.adresse || '' }, { text: [bailleur.email, bailleur.tel].filter(Boolean).join(' · '), style: 'petit' }] },
        { width: 220, margin: [0, 54, 0, 0], stack: [{ text: destinataire, bold: true }, { text: adresseDest || '' }] },
      ],
    },
    { text: `${bailleur.ville ? bailleur.ville + ', le ' : 'Le '}${fmtDate(date, 'long')}`, alignment: 'right', margin: [0, 28, 0, 22] },
    { text: [{ text: 'Objet : ', bold: true }, objet], margin: [0, 0, 0, 16] },
    ...corps.map((p) => (typeof p === 'string' ? { text: p, margin: [0, 0, 0, 9], alignment: 'justify' } : p)),
  ];
  if (signature) content.push({ margin: [260, 18, 0, 0], ...signatureBloc('', bailleur.signature, { nom: bailleur.nom }) });
  if (pj) content.push({ text: `Pièce(s) jointe(s) : ${pj}`, style: 'petit', margin: [0, 24, 0, 0] });
  return content;
}

export async function buildPdf(docDef) {
  const pm = await loadPdfMake();
  return new Promise((res, rej) => {
    try { pm.createPdf(docDef).getBlob((b) => res(b)); } catch (e) { rej(e); }
  });
}
