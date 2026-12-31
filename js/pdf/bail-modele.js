// Bail établi à partir d'un modèle propre au logement (texte importé, enregistré
// dans les données privées et jamais dans le code). Seuls les champs variables sont
// remplis : bailleur, locataires, date d'effet, loyer, charges, dépôt, première échéance,
// loyer du précédent locataire, lieu et date de signature.
//
// Format du modèle : { titreDocument, blocs: [[type, texte], …] }
// types : titre, sous, h2, h3, ss (sous-section), p, pi (paragraphe en retrait), li, sig, notes, saut
// Dans le texte : **gras**, [indication du contrat type] (en gris), {variable}

import { baseDoc, C } from './common.js';
import { bienDe, locatairesDe, bailleurDe, echeancier } from '../calc.js';
import { fmtDate, nomComplet, periodOf, round2 } from '../util.js';

export const VARIABLES_BAIL = ['bailleur_nom', 'bailleur_adresse', 'locataires', 'date_effet', 'loyer', 'charges', 'depot', 'premiere_echeance', 'dernier_loyer', 'date_signature', 'lieu_signature'];

const montant = (v) => {
  const n = round2(v);
  const s = Number.isInteger(n) ? n.toLocaleString('fr-FR') : n.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return s.replace(/\u202f/g, '\u00a0');
};

export function variablesBail(data, bail) {
  const b = bailleurDe(data, bail);
  const locs = locatairesDe(data, bail);
  const depot = Number(bail.depot) || 0;
  let premiere = '';
  if (bail.debut) {
    const e1 = echeancier(data, { ...bail, fin: null }, { jusqua: periodOf(bail.debut) })[0];
    if (e1) {
      const periode = e1.prorata
        ? `pour ${e1.prorata.jours} jours (du ${fmtDate(e1.du, 'long')} au ${fmtDate(e1.au, 'long')})`
        : `pour le mois de ${fmtDate(e1.du, 'long').replace(/^1er /, '')}`;
      const ch = e1.charges ? ` + provision sur charges ${montant(e1.charges)}\u00a0€, soit ${montant(e1.total)}\u00a0€` : '';
      premiere = `loyer ${montant(e1.loyer)}\u00a0€${ch} ${periode} + dépôt de garantie ${montant(depot)}\u00a0€, soit un montant total de ${montant(e1.total)} + ${montant(depot)} = ${montant(e1.total + depot)}\u00a0€`;
    }
  }
  return {
    bailleur_nom: b.nom || '[nom du bailleur]',
    bailleur_adresse: (b.adresse || '[adresse du bailleur]').replace(/\s*\n\s*/g, ', '),
    locataires: locs.map(nomComplet).join(', ') || '[nom et prénom du locataire]',
    date_effet: bail.debut ? fmtDate(bail.debut, 'long') : '[date]',
    loyer: montant(bail.loyer),
    charges: montant(bail.charges),
    depot: montant(depot),
    premiere_echeance: premiere || '[à compléter]',
    dernier_loyer: bail.dernierLoyer?.trim() || 'sans objet',
    date_signature: bail.dateSignaturePrevue ? fmtDate(bail.dateSignaturePrevue, 'long') : '[date]',
    lieu_signature: bail.lieuSignature?.trim() || '[lieu]',
  };
}

const remplir = (t, vars) => String(t || '').replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m));

// **gras** et [indications] en gris, comme dans le contrat type
function enrichi(t) {
  const out = [];
  for (const part of t.split(/(\*\*[^*]+\*\*|\[[^\]]*\])/g)) {
    if (!part) continue;
    if (part.startsWith('**')) out.push({ text: part.slice(2, -2), bold: true });
    else if (part.startsWith('[') && part.endsWith(']')) out.push({ text: part, color: C.gris, fontSize: 8, italics: true });
    else out.push({ text: part });
  }
  return out;
}

export function docBailModele(data, bail) {
  const bien = bienDe(data, bail);
  const m = bien.modeleBail;
  const vars = variablesBail(data, bail);
  const b = bailleurDe(data, bail);
  const locs = locatairesDe(data, bail);
  const content = [];
  for (const [type, texte] of m.blocs || []) {
    const t = remplir(texte, vars);
    if (type === 'titre') content.push({ text: enrichi(t), fontSize: 15, bold: true, alignment: 'center', margin: [0, 0, 0, 4] });
    else if (type === 'sous') content.push({ text: enrichi(t), fontSize: 8.5, color: C.gris, alignment: 'center', margin: [0, 0, 0, 14] });
    else if (type === 'h2') content.push({ text: enrichi(t), style: 'h2', headlineLevel: 1 });
    else if (type === 'h3') content.push({ text: enrichi(t), style: 'h3', headlineLevel: 1 });
    else if (type === 'ss') content.push({ text: enrichi(t), alignment: 'justify', margin: [0, 6, 0, 3], headlineLevel: 1 });
    else if (type === 'p') content.push({ text: enrichi(t), alignment: 'justify', margin: [0, 0, 0, 5] });
    else if (type === 'pi') content.push({ text: enrichi(t), alignment: 'justify', margin: [18, 0, 0, 4] });
    else if (type === 'li') content.push({ columns: [{ width: 12, text: '•' }, { width: '*', text: enrichi(t), alignment: 'justify' }], margin: [8, 0, 0, 3] });
    else if (type === 'notes') content.push({ text: enrichi(t), fontSize: 6.5, color: C.gris, alignment: 'justify', margin: [0, 16, 0, 0] });
    else if (type === 'saut') content.push({ text: '', pageBreak: 'after' });
    else if (type === 'sig') {
      content.push({
        unbreakable: true,
        margin: [0, 18, 0, 0],
        columns: [
          { stack: [{ text: 'Signature du bailleur', style: 'label' }, { text: b.nom || '', bold: true }, { text: ' ', margin: [0, 0, 0, 56] }] },
          { stack: [{ text: 'Signature(s) du (ou des) locataire(s)', style: 'label' }, ...locs.map((l) => ({ text: nomComplet(l), bold: true })), { text: ' ', margin: [0, 0, 0, 56] }] },
        ],
        columnGap: 24,
      });
    }
  }
  return baseDoc(m.titreDocument || 'Contrat de location', content, { info: { author: b.nom } });
}
