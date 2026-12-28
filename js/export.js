// Dossier pour le comptable : un ZIP avec le journal des recettes et dépenses,
// la synthèse par compte, le registre des immobilisations, l'état des loyers,
// les justificatifs renommés, le bilan et les quittances de l'année.

import { zipSync, strToU8 } from './lib/fflate.js';
import { bilan, echeancier, nomsLocataires, bienDe, bailleurDe } from './calc.js';
import { CATEGORIES, categorie, COMPTES_RECETTES } from './referentiel.js';
import { fmtDate, periodLabel, round2, sum, slug } from './util.js';
import { getBlob, extOf } from './files.js';
import { buildPdf } from './pdf/common.js';
import { docBilan, docQuittances } from './pdf/documents.js';

const montant = (v) => (Math.round((Number(v) || 0) * 100) / 100).toFixed(2).replace('.', ',');
const TRAIT = { deductible: 'Déductible', amortissable: 'À amortir', non: 'Non déductible' };

function csv(lignes) {
  return '\ufeff' + lignes.map((l) => l.map((c) => {
    const s = String(c ?? '');
    return /[";\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }).join(';')).join('\r\n') + '\r\n';
}

export function perimetre(data, annee, bienId) {
  const y = String(annee);
  const baux = data.baux.filter((b) => !bienId || b.bienId === bienId);
  const idsBaux = new Set(baux.map((b) => b.id));
  const paiements = data.paiements.filter((p) => idsBaux.has(p.bailId) && (p.date || '').startsWith(y)).sort((a, b) => a.date.localeCompare(b.date));
  const depenses = data.depenses.filter((d) => (d.date || '').startsWith(y) && (!bienId || d.bienId === bienId)).sort((a, b) => a.date.localeCompare(b.date));
  const regs = data.regularisations.filter((r) => idsBaux.has(r.bailId) && (r.reglement?.date || '').startsWith(y));
  const retenues = baux.filter((b) => (b.depotRestitution?.date || '').startsWith(y) && (b.depotRestitution.retenues || []).length);
  return { baux, paiements, depenses, regs, retenues, sansJustificatif: depenses.filter((d) => !d.fichierId) };
}

export async function construireExport(data, annee, { bienId = null, justificatifs = true, quittances = true, onProgress = () => {} } = {}) {
  const y = String(annee);
  const p = perimetre(data, annee, bienId);
  const nomBien = (id) => data.biens.find((b) => b.id === id)?.nom || '';
  const fichiers = {};
  const manquants = [];

  // Journal ---------------------------------------------------------------------
  const journal = [['Date', 'Pièce', 'Sens', 'Compte', 'Intitulé du compte', 'Libellé', 'Tiers', 'Montant', 'Mode de paiement', 'Catégorie', 'Récupérable', 'Traitement au réel', 'Justificatif', 'Logement']];
  const ech = new Map();
  const echeancierDe = (bail) => {
    if (!ech.has(bail.id)) {
      const max = data.paiements.filter((x) => x.bailId === bail.id).reduce((m, x) => (x.periode > m ? x.periode : m), `${y}-12`);
      ech.set(bail.id, echeancier(data, bail, { jusqua: max }));
    }
    return ech.get(bail.id);
  };
  let nR = 0;
  for (const pay of p.paiements) {
    const bail = data.baux.find((b) => b.id === pay.bailId);
    const e = echeancierDe(bail).find((x) => x.periode === pay.periode);
    const ratio = e && e.total > 0 ? e.loyer / e.total : 1;
    const loyer = round2(pay.montant * ratio);
    const charges = round2(pay.montant - loyer);
    const piece = `R-${y}-${String(++nR).padStart(3, '0')}`;
    const tiers = nomsLocataires(data, bail);
    const per = periodLabel(pay.periode);
    if (loyer) journal.push([fmtDate(pay.date), piece, 'Recette', COMPTES_RECETTES.loyer.compte, COMPTES_RECETTES.loyer.label, `Loyer ${per}`, tiers, montant(loyer), pay.mode || '', 'Loyer', '', 'Recette', 'Quittance', nomBien(bail.bienId)]);
    if (charges) journal.push([fmtDate(pay.date), piece, 'Recette', COMPTES_RECETTES.charges.compte, COMPTES_RECETTES.charges.label, `${bail.modeCharges === 'forfait' ? 'Forfait' : 'Provision'} de charges ${per}`, tiers, montant(charges), pay.mode || '', 'Charges', '', 'Recette', 'Quittance', nomBien(bail.bienId)]);
  }
  for (const r of p.regs) {
    const bail = data.baux.find((b) => b.id === r.bailId);
    journal.push([fmtDate(r.reglement.date), `R-${y}-${String(++nR).padStart(3, '0')}`, 'Recette', COMPTES_RECETTES.regul.compte, COMPTES_RECETTES.regul.label, `Régularisation des charges du ${fmtDate(r.du)} au ${fmtDate(r.au)}${r.solde < 0 ? ' (trop-perçu remboursé)' : ''}`, nomsLocataires(data, bail), montant(r.solde), '', 'Charges', '', 'Recette', 'Décompte', nomBien(bail.bienId)]);
  }
  for (const b of p.retenues) {
    for (const x of b.depotRestitution.retenues) {
      journal.push([fmtDate(b.depotRestitution.date), `R-${y}-${String(++nR).padStart(3, '0')}`, 'Recette', COMPTES_RECETTES.retenue.compte, COMPTES_RECETTES.retenue.label, x.libelle || 'Retenue', nomsLocataires(data, b), montant(x.montant), '', 'Dépôt de garantie', '', 'Recette', 'Lettre de restitution', nomBien(b.bienId)]);
    }
  }
  let nD = 0, nJ = 0;
  const totalJ = p.depenses.filter((d) => d.fichierId).length;
  for (const d of p.depenses) {
    const c = categorie(d.categorie);
    const piece = `D-${y}-${String(++nD).padStart(3, '0')}`;
    let nomJ = '';
    if (d.fichierId) {
      nomJ = `${piece}_${d.date}_${slug(c.label)}_${montant(d.montant)}.${extOf(d.fichierId)}`;
      if (justificatifs) {
        try {
          const blob = await getBlob(d.fichierId);
          if (blob) fichiers[`justificatifs/${nomJ}`] = new Uint8Array(await blob.arrayBuffer());
          else { manquants.push(d); nomJ = `${nomJ} (introuvable)`; }
        } catch { manquants.push(d); nomJ = `${nomJ} (introuvable)`; }
        onProgress(`Justificatifs ${++nJ}/${totalJ}`);
      }
    }
    journal.push([fmtDate(d.date), piece, 'Dépense', c.compte, c.compteLabel, d.libelle || c.label, d.fournisseur || '', montant(d.montant), '', c.label, d.recuperable ? 'oui' : 'non', TRAIT[c.fisc], nomJ || 'manquant', nomBien(d.bienId)]);
  }
  fichiers[`journal-${y}.csv`] = strToU8(csv(journal));

  // Synthèse par compte -----------------------------------------------------------
  const bl = bilan(data, Number(annee), bienId);
  const synth = [['Sens', 'Compte', 'Intitulé', 'Total']];
  synth.push(['Recette', COMPTES_RECETTES.loyer.compte, COMPTES_RECETTES.loyer.label, montant(bl.loyers)]);
  synth.push(['Recette', COMPTES_RECETTES.charges.compte, COMPTES_RECETTES.charges.label, montant(bl.charges + bl.regul)]);
  if (bl.retenues) synth.push(['Recette', COMPTES_RECETTES.retenue.compte, COMPTES_RECETTES.retenue.label, montant(bl.retenues)]);
  synth.push(['', '', 'Total des recettes', montant(bl.recettes)]);
  const parCompte = new Map();
  for (const d of p.depenses) {
    const c = categorie(d.categorie);
    const k = `${c.compte}|${c.compteLabel}|${c.fisc}`;
    parCompte.set(k, (parCompte.get(k) || 0) + Number(d.montant || 0));
  }
  for (const [k, v] of [...parCompte.entries()].sort()) {
    const [compte, label, fisc] = k.split('|');
    synth.push([`Dépense (${TRAIT[fisc].toLowerCase()})`, compte, label, montant(v)]);
  }
  synth.push(['', '', 'Total des dépenses', montant(bl.totalDepenses)]);
  synth.push(['', '', 'dont charges déductibles', montant(bl.deductibles)]);
  synth.push(['', '', 'dont dépenses à amortir', montant(bl.amortissables)]);
  synth.push(['', '', 'dont charges récupérables sur le locataire', montant(sum(p.depenses.filter((d) => d.recuperable), (d) => d.montant))]);
  fichiers[`synthese-par-compte-${y}.csv`] = strToU8(csv(synth));

  // Registre des immobilisations (depuis l'acquisition) ----------------------------------
  const immo = [['Date', 'Année', 'Nature', 'Compte', 'Libellé', 'Montant', 'Logement']];
  for (const b of data.biens.filter((x) => !bienId || x.id === bienId)) {
    if (b.prixAchat) immo.push([fmtDate(b.dateAchat), (b.dateAchat || '').slice(0, 4), 'Acquisition du bien (terrain et construction)', '213', `Prix d’achat ${b.nom}`, montant(b.prixAchat), b.nom]);
    if (b.fraisAchat) immo.push([fmtDate(b.dateAchat), (b.dateAchat || '').slice(0, 4), 'Frais d’acquisition', '213', 'Notaire, agence', montant(b.fraisAchat), b.nom]);
  }
  for (const d of data.depenses.filter((x) => categorie(x.categorie).fisc === 'amortissable' && (x.date || '') <= `${y}-12-31` && (!bienId || x.bienId === bienId)).sort((a, b) => a.date.localeCompare(b.date))) {
    const c = categorie(d.categorie);
    immo.push([fmtDate(d.date), d.date.slice(0, 4), c.label, c.compte, d.libelle || c.label, montant(d.montant), nomBien(d.bienId)]);
  }
  fichiers[`immobilisations-${y}.csv`] = strToU8(csv(immo));

  // État des loyers -------------------------------------------------------------------
  const loy = [['Locataire', 'Logement', 'Période', 'Loyer hors charges', 'Charges', 'Total dû', 'Encaissé', 'Reste dû', 'Date(s) d’encaissement']];
  for (const bail of p.baux.filter((b) => b.statut !== 'brouillon')) {
    for (const e of echeancierDe(bail).filter((x) => x.periode.startsWith(y) && x.due <= `${y}-12-31`)) {
      loy.push([nomsLocataires(data, bail), nomBien(bail.bienId), periodLabel(e.periode), montant(e.loyer), montant(e.charges), montant(e.total), montant(e.paye), montant(Math.max(0, e.reste)), e.paiements.map((x) => fmtDate(x.date)).join(', ')]);
    }
  }
  fichiers[`etat-des-loyers-${y}.csv`] = strToU8(csv(loy));

  // PDF ---------------------------------------------------------------------------
  onProgress('Bilan PDF');
  const nomB = bienId ? nomBien(bienId) : data.biens.length === 1 ? data.biens[0].nom : 'Tous les logements';
  fichiers[`bilan-${y}.pdf`] = new Uint8Array(await (await buildPdf(docBilan(data, bl, nomB))).arrayBuffer());
  if (quittances) {
    for (const bail of p.baux) {
      const payees = echeancierDe(bail).filter((e) => e.periode.startsWith(y) && e.statut === 'paye');
      if (!payees.length) continue;
      onProgress(`Quittances ${nomsLocataires(data, bail)}`);
      fichiers[`quittances-${y}-${slug(nomsLocataires(data, bail))}.pdf`] = new Uint8Array(await (await buildPdf(docQuittances(data, bail, payees))).arrayBuffer());
    }
  }

  fichiers['LISEZMOI.txt'] = strToU8([
    `Éléments comptables ${y} · location meublée · ${nomB}`,
    `Bailleur : ${(bienId ? bailleurDe(data, data.biens.find((b) => b.id === bienId)) : data.bailleur)?.nom || ''}`,
    `Export du ${fmtDate(new Date().toISOString().slice(0, 10))}`,
    '',
    `journal-${y}.csv : une ligne par opération (recettes encaissées et dépenses payées sur l’année civile).`,
    '  Les loyers sont ventilés entre loyer (706) et charges (708). Les pièces R- sont les recettes, D- les dépenses.',
    `synthese-par-compte-${y}.csv : totaux par compte et par traitement fiscal.`,
    `immobilisations-${y}.csv : prix d’achat, frais et dépenses à amortir depuis l’acquisition.`,
    `etat-des-loyers-${y}.csv : loyers appelés, encaissés et restant dus au 31/12.`,
    'justificatifs/ : factures et avis, nommés « pièce_date_catégorie_montant ».',
    `bilan-${y}.pdf et quittances : récapitulatif et quittances délivrées.`,
    '',
    'Les comptes sont des suggestions à valider. Fichiers CSV : séparateur point-virgule, décimales avec virgule, encodage UTF-8.',
    p.sansJustificatif.length ? `Dépenses sans justificatif : ${p.sansJustificatif.length} (voir colonne « Justificatif » du journal).` : 'Toutes les dépenses ont un justificatif.',
  ].join('\r\n'));

  onProgress('Compression');
  const zip = zipSync(fichiers, { level: 6 });
  const blob = new Blob([zip], { type: 'application/zip' });
  return {
    blob,
    nom: `comptabilite-${y}-${slug(nomB)}.zip`,
    resume: { recettes: bl.recettes, depenses: bl.totalDepenses, operations: journal.length - 1, justificatifs: Object.keys(fichiers).filter((k) => k.startsWith('justificatifs/')).length, manquants, sansJustificatif: p.sansJustificatif.length },
  };
}
