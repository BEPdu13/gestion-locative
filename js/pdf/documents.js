// Quittances, avis d'échéance et courriers.

import { baseDoc, courrier, tableLayout, boxLayout, blocBailleur, blocLocataires, adresseBien, adresseLigne, signatureBloc, faitA, C } from './common.js';
import { bienDe, locatairesDe, nomsLocataires, irlLabel, bailleurDe } from '../calc.js';
import { categorie } from '../referentiel.js';
import { eur, euroEnLettres, fmtDate, periodLabel, today, num, sum, nomComplet } from '../util.js';

const ligne = (label, valeur, opts = {}) => [{ text: label, ...opts }, { text: valeur, alignment: 'right', ...opts }];

// Quittance / reçu --------------------------------------------------------------
function quittanceContent(data, bail, e) {
  const b = bailleurDe(data, bail), bien = bienDe(data, bail), locs = locatairesDe(data, bail);
  const complet = e.statut === 'paye';
  const date = e.datePaiement || today();
  const montant = complet ? e.total : e.paye;
  const noms = nomsLocataires(data, bail);
  const chargesLabel = bail.modeCharges === 'forfait' ? 'Charges (forfait)' : 'Provision sur charges';
  const corps = complet
    ? ['Je soussigné(e) ', { text: b.nom || '……', bold: true }, ', bailleur du logement désigné ci-dessus, déclare avoir reçu de ', { text: noms, bold: true },
      ' la somme de ', { text: `${euroEnLettres(montant)} (${eur(montant)})`, bold: true },
      ` au titre du loyer et des charges pour la période du ${fmtDate(e.du, 'long')} au ${fmtDate(e.au, 'long')}, et lui en donne quittance, sous réserve de tous mes droits.`]
    : ['Je soussigné(e) ', { text: b.nom || '……', bold: true }, ', bailleur du logement désigné ci-dessus, déclare avoir reçu de ', { text: noms, bold: true },
      ' la somme de ', { text: `${euroEnLettres(montant)} (${eur(montant)})`, bold: true },
      ` à valoir sur le loyer et les charges de la période du ${fmtDate(e.du, 'long')} au ${fmtDate(e.au, 'long')}. Ce reçu ne vaut pas quittance.`];
  const rows = [
    ligne('Loyer hors charges', eur(e.loyer)),
    ligne(chargesLabel, eur(e.charges)),
    ligne('Total de la période', eur(e.total), { bold: true }),
  ];
  if (!complet) {
    rows.push(ligne('Montant reçu', eur(e.paye)));
    rows.push(ligne('Reste dû', eur(e.reste), { bold: true }));
  }
  const paiements = e.paiements.map((p) => `${eur(p.montant)} reçu le ${fmtDate(p.date)}${p.mode ? ` (${p.mode.toLowerCase()})` : ''}`).join(' · ');
  return [
    { text: complet ? 'Quittance de loyer' : 'Reçu de paiement partiel', style: 'titre' },
    { text: `${periodLabel(e.periode, { cap: true })}${e.prorata ? ` · ${e.prorata.jours} jours d’occupation sur ${e.prorata.dim}` : ''}`, style: 'sousTitre' },
    { columns: [blocBailleur(b), blocLocataires(locs, bien)], columnGap: 28, margin: [0, 0, 0, 14] },
    { text: [{ text: 'Logement loué : ', color: C.gris }, adresseLigne(bien) || bien?.nom || ''], margin: [0, 0, 0, 14] },
    { text: corps, alignment: 'justify', margin: [0, 0, 0, 14] },
    { table: { widths: ['*', 110], body: rows }, layout: tableLayout, margin: [0, 0, 0, 6] },
    paiements ? { text: paiements, style: 'petit', margin: [0, 2, 0, 0] } : null,
    { text: faitA(b, date), margin: [0, 22, 0, 8] },
    signatureBloc('Le bailleur', b.signature, { nom: b.nom }),
    { text: complet
      ? 'Quittance délivrée gratuitement (article 21 de la loi n° 89-462 du 6 juillet 1989). Elle annule tout reçu remis pour un paiement partiel de la même période.'
      : 'Reçu délivré pour un paiement partiel. La quittance sera remise après le paiement de la totalité de la période.', style: 'petit', margin: [0, 28, 0, 0] },
  ].filter(Boolean);
}

export function docQuittance(data, bail, e) {
  const t = e.statut === 'paye' ? 'Quittance' : 'Reçu';
  return baseDoc(`${t} ${periodLabel(e.periode)}`, quittanceContent(data, bail, e), { info: { author: bailleurDe(data, bail).nom } });
}
export function docQuittances(data, bail, liste) {
  const content = [];
  liste.forEach((e, i) => {
    const c = quittanceContent(data, bail, e);
    if (i > 0) c[0] = { ...c[0], pageBreak: 'before' };
    content.push(...c);
  });
  return baseDoc(`Quittances ${nomsLocataires(data, bail)}`, content, { info: { author: bailleurDe(data, bail).nom } });
}

// Avis d'échéance ---------------------------------------------------------------
export function docAvis(data, bail, e) {
  const b = bailleurDe(data, bail), bien = bienDe(data, bail), locs = locatairesDe(data, bail);
  return baseDoc(`Avis d'échéance ${periodLabel(e.periode)}`, [
    { text: "Avis d'échéance", style: 'titre' },
    { text: periodLabel(e.periode, { cap: true }), style: 'sousTitre' },
    { columns: [blocBailleur(b), blocLocataires(locs, bien)], columnGap: 28, margin: [0, 0, 0, 16] },
    { table: { widths: ['*', 110], body: [
      ligne('Loyer hors charges', eur(e.loyer)),
      ligne(bail.modeCharges === 'forfait' ? 'Charges (forfait)' : 'Provision sur charges', eur(e.charges)),
      ligne('Montant à régler', eur(e.total), { bold: true }),
    ] }, layout: tableLayout },
    { text: [{ text: 'À régler au plus tard le ', color: C.gris }, { text: fmtDate(e.due, 'long'), bold: true }], margin: [0, 10, 0, 4] },
    b.iban ? { text: [{ text: 'Virement : ', color: C.gris }, `${b.iban}${b.bic ? ` · BIC ${b.bic}` : ''} · titulaire ${b.nom}`], margin: [0, 0, 0, 4] } : null,
    { text: 'Cet avis ne vaut pas quittance. La quittance vous sera adressée après réception du paiement.', style: 'petit', margin: [0, 20, 0, 0] },
  ].filter(Boolean), { info: { author: b.nom } });
}

// Relance amiable ---------------------------------------------------------------
export function docRelance(data, bail, retards) {
  const b = bailleurDe(data, bail), bien = bienDe(data, bail);
  const total = sum(retards, (e) => e.reste);
  const body = [
    ...retards.map((e) => ligne(`${periodLabel(e.periode, { cap: true })} (échéance du ${fmtDate(e.due)})`, eur(e.reste))),
    ligne('Total restant dû', eur(total), { bold: true }),
  ];
  return baseDoc('Relance loyer impayé', courrier({
    bailleur: b,
    destinataire: nomsLocataires(data, bail),
    adresseDest: adresseBien(bien),
    objet: 'Loyer impayé, relance amiable',
    corps: [
      'Madame, Monsieur,',
      `Sauf erreur de ma part, je n’ai pas reçu à ce jour le règlement des sommes suivantes, dues au titre de la location du logement situé ${adresseLigne(bien)} :`,
      { table: { widths: ['*', 110], body }, layout: tableLayout, margin: [0, 2, 0, 12] },
      `Je vous remercie de bien vouloir procéder à ce règlement dans un délai de huit jours à compter de la réception de ce courrier${b.iban ? `, par virement sur le compte ${b.iban}` : ''}. Si vous rencontrez une difficulté passagère, je vous invite à me contacter rapidement afin que nous trouvions ensemble une solution.`,
      'Si votre paiement a été effectué entre-temps, merci de ne pas tenir compte de ce courrier.',
      'Je vous prie d’agréer, Madame, Monsieur, l’expression de mes salutations distinguées.',
    ],
  }), { info: { author: b.nom } });
}

// Révision du loyer --------------------------------------------------------------
export function docRevision(data, bail, rev) {
  const b = bailleurDe(data, bail), bien = bienDe(data, bail);
  const anciensTotal = rev.ancienLoyer + rev.anciennesCharges;
  const nouveauTotal = rev.loyer + rev.charges;
  return baseDoc('Révision du loyer', courrier({
    bailleur: b,
    destinataire: nomsLocataires(data, bail),
    adresseDest: adresseBien(bien),
    date: rev.dateCourrier || today(),
    objet: 'Révision annuelle du loyer',
    corps: [
      'Madame, Monsieur,',
      `Conformément à la clause de révision de votre contrat de location du ${fmtDate(bail.debut, 'long')} et à l’article 17-1 de la loi n° 89-462 du 6 juillet 1989, le loyer est révisé chaque année selon la variation de l’indice de référence des loyers (IRL) publié par l’INSEE.`,
      { table: { widths: ['*', 110], body: [
        ligne(`IRL de référence (${irlLabel(rev.irlAncienId)})`, num(rev.irlAncien)),
        ligne(`Nouvel IRL (${irlLabel(rev.irlNouveauId)})`, num(rev.irlNouveau)),
        ligne('Loyer hors charges actuel', eur(rev.ancienLoyer)),
        ligne(`Nouveau loyer : ${num(rev.ancienLoyer)} × ${num(rev.irlNouveau)} / ${num(rev.irlAncien)}`, eur(rev.loyer), { bold: true }),
      ] }, layout: tableLayout, margin: [0, 2, 0, 12] },
      `À compter du ${fmtDate(rev.dateEffet, 'long')}, votre loyer hors charges sera donc de ${eur(rev.loyer)}${rev.charges !== rev.anciennesCharges ? ` et les charges de ${eur(rev.charges)}` : ''}, soit un montant mensuel total de ${eur(nouveauTotal)} (au lieu de ${eur(anciensTotal)}).`,
      'Je vous remercie d’ajuster votre règlement à partir de cette échéance, et reste à votre disposition pour toute question.',
      'Je vous prie d’agréer, Madame, Monsieur, l’expression de mes salutations distinguées.',
    ],
  }), { info: { author: b.nom } });
}

// Régularisation des charges ---------------------------------------------------
export function docRegul(data, bail, r, { du, au }) {
  const b = bailleurDe(data, bail), bien = bienDe(data, bail);
  const rows = [[{ text: 'Date', style: 'th' }, { text: 'Nature', style: 'th' }, { text: 'Montant', style: 'th', alignment: 'right' }]];
  for (const d of r.retenues) rows.push([fmtDate(d.date), `${categorie(d.categorie).label}${d.libelle ? ` · ${d.libelle}` : ''}`, { text: eur(d.montant), alignment: 'right' }]);
  rows.push([{ text: '' }, { text: 'Total des charges récupérables', bold: true }, { text: eur(r.brut), alignment: 'right', bold: true }]);
  const solde = r.solde;
  return baseDoc('Régularisation des charges', [
    ...courrier({
      bailleur: b,
      destinataire: nomsLocataires(data, bail),
      adresseDest: adresseBien(bien),
      objet: `Régularisation des charges du ${fmtDate(du)} au ${fmtDate(au)}`,
      signature: false,
      corps: [
        'Madame, Monsieur,',
        'Vous versez chaque mois une provision sur charges. Comme le prévoit votre contrat de location, je procède à la régularisation annuelle en comparant les provisions versées aux charges récupérables réellement payées sur la période.',
      ],
    }),
    { text: 'Charges récupérables de la période', style: 'h2', headlineLevel: 1 },
    { table: { widths: [62, '*', 90], body: rows }, layout: tableLayout },
    { text: 'Décompte', style: 'h2', headlineLevel: 1 },
    { table: { widths: ['*', 110], body: [
      ligne('Charges récupérables', eur(r.brut)),
      r.quotePart !== 100 ? ligne(`Quote-part du locataire (${num(r.quotePart, 0)} %)`, eur(r.reel)) : null,
      ligne('Provisions versées sur la période', `− ${eur(r.provisions)}`),
      ligne(solde >= 0 ? 'Solde dû par le locataire' : 'Trop-perçu à vous rembourser', eur(Math.abs(solde)), { bold: true }),
    ].filter(Boolean) }, layout: tableLayout },
    { text: solde >= 0
      ? `Je vous remercie de bien vouloir régler ce solde de ${eur(solde)}, en même temps que votre prochain loyer ou par virement séparé.`
      : `Ce trop-perçu de ${eur(-solde)} vous sera remboursé par virement ou déduit de votre prochain loyer, à votre convenance.`, margin: [0, 12, 0, 8] },
    { text: 'Les pièces justificatives sont tenues à votre disposition pendant six mois à compter de l’envoi de ce décompte (article 23 de la loi du 6 juillet 1989).', margin: [0, 0, 0, 8] },
    { text: 'Je vous prie d’agréer, Madame, Monsieur, l’expression de mes salutations distinguées.' },
    { margin: [260, 14, 0, 0], ...signatureBloc('', b.signature, { nom: b.nom }) },
  ], { info: { author: b.nom } });
}

// Restitution du dépôt de garantie ----------------------------------------------
export function docRestitution(data, bail) {
  const b = bailleurDe(data, bail), bien = bienDe(data, bail);
  const r = bail.depotRestitution || {};
  const retenues = r.retenues || [];
  const totalRet = sum(retenues, (x) => x.montant);
  const restitue = Math.max(0, Number(bail.depot || 0) - totalRet);
  const body = [ligne('Dépôt de garantie versé', eur(bail.depot))];
  for (const x of retenues) body.push(ligne(`Retenue : ${x.libelle}`, `− ${eur(x.montant)}`));
  body.push(ligne('Montant restitué', eur(restitue), { bold: true }));
  return baseDoc('Restitution du dépôt de garantie', courrier({
    bailleur: b,
    destinataire: nomsLocataires(data, bail),
    adresseDest: bail.fin?.nouvelleAdresse || adresseBien(bien),
    date: r.date || today(),
    objet: 'Restitution du dépôt de garantie',
    corps: [
      'Madame, Monsieur,',
      `Suite à votre départ du logement situé ${adresseLigne(bien)} le ${fmtDate(bail.fin?.dateSortie, 'long')} et à l’état des lieux de sortie, voici le décompte de votre dépôt de garantie :`,
      { table: { widths: ['*', 110], body }, layout: tableLayout, margin: [0, 2, 0, 12] },
      retenues.length
        ? 'Les retenues ci-dessus correspondent aux sommes restant dues et aux dégradations constatées lors de l’état des lieux de sortie par comparaison avec l’état des lieux d’entrée, compte tenu de la vétusté. Les justificatifs (devis, factures) sont à votre disposition.'
        : 'Aucune retenue n’est opérée.',
      restitue > 0 ? `La somme de ${eur(restitue)} vous est restituée ${r.mode ? `par ${r.mode.toLowerCase()}` : 'par virement'}${r.date ? ` le ${fmtDate(r.date, 'long')}` : ''}.` : null,
      'Je vous prie d’agréer, Madame, Monsieur, l’expression de mes salutations distinguées.',
    ].filter(Boolean),
  }), { info: { author: b.nom } });
}

// Demande d'attestation d'assurance ------------------------------------------------
export function docDemandeAssurance(data, bail, loc) {
  const b = bailleurDe(data, bail), bien = bienDe(data, bail);
  return baseDoc("Demande d'attestation d'assurance", courrier({
    bailleur: b,
    destinataire: nomComplet(loc),
    adresseDest: adresseBien(bien),
    objet: 'Attestation d’assurance habitation',
    corps: [
      'Madame, Monsieur,',
      'Le locataire est tenu d’assurer le logement contre les risques locatifs et d’en justifier lors de la remise des clés puis chaque année à la demande du bailleur (article 7 g de la loi n° 89-462 du 6 juillet 1989).',
      `Je vous remercie de bien vouloir me transmettre votre attestation d’assurance habitation en cours de validité pour le logement situé ${adresseLigne(bien)}, par retour de courrier ou par e-mail${b.email ? ` à ${b.email}` : ''}.`,
      'Je vous prie d’agréer, Madame, Monsieur, l’expression de mes salutations distinguées.',
    ],
  }), { info: { author: b.nom } });
}

// Bilan annuel ------------------------------------------------------------------
export function docBilan(data, bl, nomBien) {
  const rowsCat = [[{ text: 'Catégorie', style: 'th' }, { text: 'Traitement au réel', style: 'th' }, { text: 'Montant', style: 'th', alignment: 'right' }]];
  const trait = { deductible: 'Déductible', amortissable: 'À amortir', non: 'Non déductible' };
  for (const c of bl.parCategorie) rowsCat.push([c.label, trait[c.fisc], { text: eur(c.total), alignment: 'right' }]);
  rowsCat.push([{ text: 'Total', bold: true }, '', { text: eur(bl.totalDepenses), alignment: 'right', bold: true }]);
  return baseDoc(`Bilan ${bl.annee}`, [
    { text: `Bilan locatif ${bl.annee}`, style: 'titre' },
    { text: `${nomBien} · établi le ${fmtDate(today(), 'long')} · données encaissées sur l’année civile`, style: 'sousTitre' },
    { text: 'Recettes encaissées', style: 'h2' },
    { table: { widths: ['*', 110], body: [
      ligne('Loyers hors charges', eur(bl.loyers)),
      ligne('Charges encaissées', eur(bl.charges)),
      bl.regul ? ligne('Régularisation des charges', eur(bl.regul)) : null,
      bl.retenues ? ligne('Retenues sur dépôt de garantie', eur(bl.retenues)) : null,
      ligne('Total des recettes', eur(bl.recettes), { bold: true }),
    ].filter(Boolean) }, layout: tableLayout },
    { text: 'Dépenses payées', style: 'h2' },
    { table: { widths: ['*', 110, 90], body: rowsCat }, layout: tableLayout },
    { text: 'Repères fiscaux (location meublée non professionnelle)', style: 'h2' },
    { table: { widths: ['*', 110], body: [
      ligne(`Micro-BIC : recettes ≤ ${eur(bl.micro.plafond, { decimals: false })}`, bl.micro.eligible ? 'Oui' : 'Non'),
      ligne('Micro-BIC : revenu imposable après abattement de 50 %', eur(bl.micro.imposable)),
      ligne('Réel : recettes − charges déductibles (avant amortissements)', eur(bl.reel.resultatAvantAmortissements)),
      ligne('Dépenses à amortir (mobilier, travaux d’amélioration)', eur(bl.amortissables)),
    ] }, layout: tableLayout },
    { text: 'Ces montants sont des repères de gestion calculés à partir des données saisies. Ils ne tiennent pas compte des amortissements ni des déficits reportables, et ne remplacent pas la liasse fiscale.', style: 'petit', margin: [0, 14, 0, 0] },
  ]);
}
