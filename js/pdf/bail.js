// Contrat de location meublée (résidence principale), selon la structure du contrat type
// du décret n° 2015-587 du 29 mai 2015, dans sa version modifiée par le décret
// n° 2026-596 du 6 juillet 2026 (baux conclus ou renouvelés depuis le 1er octobre 2026).

import { baseDoc, C } from './common.js';
import { bienDe, locatairesDe, irlLabel, finInitiale, bailleurDe } from '../calc.js';
import { docBailModele } from './bail-modele.js';
import { eur, euroEnLettres, fmtDate, nomComplet, round2 } from '../util.js';
import { TYPES_BAIL } from '../referentiel.js';

const kv = (label, valeur) => [{ text: label, color: C.gris }, { text: valeur || '—' }];
const kvLayout = {
  hLineWidth: () => 0, vLineWidth: () => 0,
  paddingLeft: (i) => (i === 0 ? 0 : 8), paddingRight: () => 0, paddingTop: () => 2, paddingBottom: () => 2,
};
const kvTable = (rows) => ({ table: { widths: [170, '*'], body: rows.filter(Boolean) }, layout: kvLayout, margin: [0, 0, 0, 6] });
const para = (text, opts = {}) => ({ text, alignment: 'justify', margin: [0, 0, 0, 6], ...opts });
const h2 = (text) => ({ text, style: 'h2', headlineLevel: 1 });
const h3 = (text) => ({ text, style: 'h3', headlineLevel: 1 });

// Clause résolutoire : cas de résiliation numérotés puis modalités (rédaction du bailleur)
function clauseResolutoire(bail, bien) {
  const assurance = bail.clauseAssurance !== false;
  const troubles = bail.clauseTroubles !== false;
  const rp = !!(bail.clauseRP && bien?.servitudeRP);
  const cas = [
    'défaut de paiement du loyer ou des charges (qu’il s’agisse des provisions ou de la régularisation annuelle) aux termes convenus, ou défaut de versement du dépôt de garantie',
    assurance && 'défaut d’assurance des risques locatifs par le locataire',
    troubles && 'non-respect de l’obligation d’user paisiblement des locaux loués, résultant de troubles de voisinage constatés par une décision de justice passée en force de chose jugée',
    rp && 'non-respect par le locataire de l’obligation d’occuper le logement à titre de résidence principale résultant de la servitude mentionnée au II',
  ].filter(Boolean);
  return [
    para(cas.length > 1 ? 'Il est prévu que le bail sera résilié de plein droit dans un seul des cas suivants :' : 'Il est prévu que le bail sera résilié de plein droit dans le cas suivant :'),
    ...cas.map((t, i) => para(`${i + 1}) ${t}${i === cas.length - 1 ? '.' : ','}`, { margin: [14, 0, 0, 4], alignment: 'left' })),
    para('Modalités de résiliation de plein droit du contrat :', { bold: true, margin: [0, 4, 0, 6] }),
    para('Il est expressément convenu qu’à défaut de paiement au terme convenu de tout ou partie du loyer, des charges, du dépôt de garantie, et DEUX MOIS après commandement de payer demeuré infructueux, la présente location sera résiliée de plein droit. A peine d’irrecevabilité de la demande, l’assignation aux fins de constat de la résiliation du bail est notifiée à la diligence de l’huissier de justice au représentant de l’État dans le département, par LRAR, au moins deux mois avant l’audience, afin qu’il saisisse en tant que besoin, les organismes dont relèvent les aides au logement, le Fonds de solidarité pour le logement (FSL) ou les services sociaux compétents. Le commandement de payer reproduit, à peine de nullité, les dispositions des cinq premiers alinéas de l’article 24 de la loi 89-462 du 6 juillet 1989 ainsi que celles du premier alinéa de l’article 6 de la loi n°90-449 du 31 mai 1990 visant la mise en œuvre du droit au logement, en mentionnant la faculté pour le locataire de saisir le FSL dont l’adresse est précisée.'),
    para('Lorsque les obligations résultant du bail sont garanties par un cautionnement, le commandement de payer est signifié à la caution dans un délai de quinze jours à compter de la signification du commandement au locataire. A défaut, la caution ne peut être tenue au paiement des pénalités et intérêts de retard.'),
    assurance ? para('Un commandement visant le défaut d’assurance des risques locatifs aura les mêmes effets passé le délai d’UN MOIS. Ce commandement devra reproduire, à peine de nullité, les dispositions du paragraphe 7g de la loi n°89-462 du 6 juillet 1989.') : null,
    troubles ? para('En cas de non-respect par le locataire de son obligation d’user paisiblement des locaux loués, résultant de troubles de voisinage constatés par une décision de justice passée en force de la chose jugée, il est prévu que le bail sera résilié de plein droit.') : null,
    rp ? para('En cas de non-respect par le locataire de l’obligation d’occuper le logement à titre de résidence principale résultant de la servitude mentionnée au II, le bail sera également résilié de plein droit.') : null,
    assurance ? para('Il est également expressément convenu qu’à défaut de présentation de l’attestation d’assurance «\u00a0habitation\u00a0» dans le délai de 2 mois à compter de la date de la remise des clés, la présente location sera résiliée de plein droit, après application du délai légal de préavis de 1 mois. Le bailleur pourra également faire application de la clause résolutoire, dans les mêmes conditions que précédemment, en cas de non délivrance de ladite attestation pour les années postérieures à celle d’entrée dans le logement.') : null,
  ];
}

export function docBail(data, bail) {
  if (bienDe(data, bail)?.modeleBail?.blocs?.length) return docBailModele(data, bail);
  const b = bailleurDe(data, bail), bien = bienDe(data, bail) || {}, locs = locatairesDe(data, bail);
  const type = bail.type || 'meuble';
  const mobilite = type === 'mobilite';
  const etudiant = type === 'etudiant';
  const loyer = Number(bail.loyer) || 0, charges = Number(bail.charges) || 0;
  const garants = locs.flatMap((l) => (l.garants || []).filter((g) => g.nom));
  const titreDoc = mobilite ? 'Bail mobilité — logement meublé' : 'Contrat de location — logement meublé';

  const content = [
    { text: titreDoc, style: 'titre' },
    { text: mobilite
      ? 'Soumis au titre Ier ter de la loi n° 89-462 du 6 juillet 1989 (articles 25-12 à 25-18)'
      : 'Logement constituant la résidence principale du locataire, soumis au titre Ier bis de la loi n° 89-462 du 6 juillet 1989', style: 'sousTitre' },
    para('Contrat établi selon le contrat type défini par le décret n° 2015-587 du 29 mai 2015, dans sa rédaction issue du décret n° 2026-596 du 6 juillet 2026.', { style: 'petit', margin: [0, -8, 0, 10] }),

    h2('I. Désignation des parties'),
    para('Le présent contrat est conclu entre les soussignés :'),
    kvTable([
      kv('Bailleur', b.nom),
      kv('Qualité', 'Personne physique'),
      kv('Domicile', b.adresse),
      kv('Adresse électronique', b.email),
      b.tel ? kv('Téléphone portable', b.tel) : null,
    ]),
    para('désigné ci-après « le bailleur » ;', { margin: [0, 0, 0, 8] }),
    ...locs.map((l, i) => kvTable([
      kv(locs.length > 1 ? `Locataire ${i + 1}` : 'Locataire', nomComplet(l)),
      kv('Adresse électronique', l.email),
      l.tel ? kv('Téléphone portable', l.tel) : null,
    ])),
    para(locs.length > 1 ? 'désignés ci-après « les locataires ».' : 'désigné ci-après « le locataire ».'),
    para('Il a été convenu ce qui suit :', { margin: [0, 4, 0, 6] }),

    h2('II. Objet du contrat'),
    para('Le présent contrat a pour objet la location d’un logement meublé ainsi déterminé :'),
    h3('A. Consistance du logement'),
    kvTable([
      kv('Localisation', [bien.adresse, bien.complement, [bien.cp, bien.ville].filter(Boolean).join(' ')].filter(Boolean).join(', ')),
      bien.identifiantFiscal ? kv('Identifiant fiscal du logement', bien.identifiantFiscal) : null,
      kv("Type d'habitat", bien.habitat === 'individuel' ? 'Immeuble individuel' : 'Immeuble collectif'),
      kv("Régime juridique de l'immeuble", bien.regime === 'monopropriete' ? 'Monopropriété' : 'Copropriété'),
      kv('Période de construction', bien.periodeConstruction),
      kv('Surface habitable', bien.surface ? `${bien.surface} m²` : ''),
      kv('Nombre de pièces principales', bien.pieces ? String(bien.pieces) : ''),
      kv('Autres parties du logement', bien.autresParties || 'Néant'),
      kv("Éléments d'équipement", bien.equipements),
      kv('Production de chauffage', bien.chauffage === 'collectif' ? 'Collective' : 'Individuelle'),
      kv("Production d'eau chaude sanitaire", bien.eauChaude === 'collective' ? 'Collective' : 'Individuelle'),
      kv('Performance énergétique (DPE)', bien.dpeClasse ? `Classe ${bien.dpeClasse}` : ''),
    ]),
    bien.servitudeRP
      ? para('Le logement est soumis à une servitude de résidence principale instituée par le plan local d’urbanisme (article L. 151-14-1 du code de l’urbanisme). Il doit être occupé à titre de résidence principale.', { bold: true })
      : null,
    h3('B. Destination des locaux'),
    para(bail.destination === 'mixte' ? 'Usage mixte professionnel et d’habitation.' : 'Usage d’habitation.'),
    h3('C. Locaux et équipements accessoires à usage privatif'),
    para(bien.accessoiresPrivatifs || 'Néant.'),
    h3('D. Locaux, parties, équipements et accessoires à usage commun'),
    para(bien.communs || 'Néant.'),
    h3('E. Accès aux technologies de l’information et de la communication'),
    para(bien.tic || 'Néant.'),

    h2('III. Date de prise d’effet et durée du contrat'),
    kvTable([
      kv('Date de prise d’effet', fmtDate(bail.debut, 'long')),
      kv('Durée du contrat', mobilite ? `${bail.dureeMois} mois, jusqu’au ${fmtDate(finInitiale(bail), 'long')}` : etudiant ? 'Neuf mois' : 'Un an'),
    ]),
    mobilite
      ? para('Le bail mobilité est conclu pour une durée de un à dix mois, non renouvelable et non reconductible. Sa durée peut être modifiée une fois par avenant, sans que la durée totale du contrat dépasse dix mois. Le locataire peut résilier le contrat à tout moment, sous réserve d’un préavis d’un mois.')
      : etudiant
        ? para('Le locataire étant étudiant, le contrat est conclu pour une durée de neuf mois. Il n’est pas reconduit tacitement et prend fin à son terme. Le locataire peut mettre fin au bail à tout moment, après avoir donné congé avec un préavis d’un mois.')
        : para('En l’absence de proposition de renouvellement du contrat, celui-ci est, à son terme, reconduit tacitement pour une durée d’un an et dans les mêmes conditions. Le locataire peut mettre fin au bail à tout moment, après avoir donné congé avec un préavis d’un mois. Le bailleur peut mettre fin au bail à son terme, en respectant un préavis de trois mois et en motivant son congé par sa décision de reprendre ou de vendre le logement, ou par un motif légitime et sérieux.'),

    h2('IV. Conditions financières'),
    h3('A. Loyer'),
    kvTable([
      kv('Montant du loyer mensuel', `${eur(loyer)} (${euroEnLettres(loyer)})`),
    ]),
    bien.zoneTendue ? kvTable([
      kv('Soumis au décret d’évolution des loyers à la relocation', bien.decretRelocation === false ? 'Non' : 'Oui'),
      kv('Soumis au loyer de référence majoré', bien.encadrement ? 'Oui' : 'Non'),
      bien.encadrement ? kv('Loyer de référence', bien.loyerReference ? `${bien.loyerReference} €/m²` : '') : null,
      bien.encadrement ? kv('Loyer de référence majoré', bien.loyerReferenceMajore ? `${bien.loyerReferenceMajore} €/m²` : '') : null,
      bail.complementLoyer ? kv('Complément de loyer', `${eur(bail.complementLoyer)} · ${bail.complementMotif || ''}`) : null,
      bail.dernierLoyer ? kv('Loyer du précédent locataire', bail.dernierLoyer) : null,
    ]) : null,
    !mobilite && bail.clauseRevision !== false ? kvTable([
      kv('Date de révision', bail.dateRevision ? `Le ${fmtDate(bail.dateRevision, 'long').replace(/ \d{4}$/, '')} de chaque année` : 'Chaque année à la date anniversaire du contrat'),
      kv('Trimestre de référence de l’IRL', bail.irlRefId ? `${irlLabel(bail.irlRefId)} (${String(bail.irlRefValeur || '').replace('.', ',')})` : ''),
    ]) : null,
    !mobilite && bail.clauseRevision !== false
      ? para('Le loyer est révisé chaque année selon la variation de l’indice de référence des loyers publié par l’INSEE, dans les conditions de l’article 17-1 de la loi du 6 juillet 1989. La révision ne peut prendre effet qu’à compter de la demande du bailleur, sans effet rétroactif.')
      : (mobilite ? null : para('Le loyer n’est pas révisable en cours de bail.')),
    h3('B. Charges récupérables'),
    kvTable([
      kv('Modalité de règlement', bail.modeCharges === 'forfait' ? 'Forfait de charges' : 'Provisions sur charges avec régularisation annuelle'),
      kv(bail.modeCharges === 'forfait' ? 'Montant du forfait mensuel' : 'Montant des provisions mensuelles', eur(charges)),
    ]),
    bail.modeCharges === 'forfait'
      ? para(`Le forfait de charges est fixé de manière définitive et ne donne lieu à aucune régularisation. ${bail.reviserForfait ? 'Il est révisé chaque année aux mêmes conditions que le loyer principal.' : ''}`)
      : para('Les provisions font l’objet d’une régularisation annuelle sur la base des charges récupérables réellement exposées, dans les conditions de l’article 23 de la loi du 6 juillet 1989.'),
    h3('C. Modalités de paiement'),
    kvTable([
      kv('Périodicité', 'Mensuelle'),
      kv('Paiement', bail.terme === 'echu' ? 'À terme échu' : 'À échoir (d’avance)'),
      kv('Date de paiement', `Le ${bail.jourPaiement || 1}${(bail.jourPaiement || 1) == 1 ? 'er' : ''} de chaque mois`),
      kv('Mode de paiement', bail.modePaiement || 'Virement'),
      b.iban && (bail.modePaiement || 'Virement') === 'Virement' ? kv('Compte du bailleur', `${b.iban}${b.bic ? ` · BIC ${b.bic}` : ''}`) : null,
      kv('Total dû pour une période complète', `${eur(round2(loyer + charges))} (loyer ${eur(loyer)} + charges ${eur(charges)})`),
    ]),

    h2('V. Travaux'),
    kvTable([
      kv('Travaux d’amélioration ou de mise en conformité depuis le dernier contrat', bail.travaux || 'Néant'),
      kv('Majoration du loyer consécutive à des travaux du bailleur', 'Néant'),
      kv('Diminution de loyer consécutive à des travaux du locataire', 'Néant'),
    ]),

    h2('VI. Garanties'),
    mobilite
      ? para('Aucun dépôt de garantie ne peut être exigé dans le cadre d’un bail mobilité.')
      : kvTable([kv('Dépôt de garantie', bail.depot ? `${eur(bail.depot)} (${euroEnLettres(bail.depot)})` : 'Néant')]),
    !mobilite && bail.depot ? para('Le dépôt de garantie ne peut excéder deux mois de loyer hors charges. Il est restitué dans un délai d’un mois à compter de la remise des clés lorsque l’état des lieux de sortie est conforme à l’état des lieux d’entrée, et de deux mois dans le cas contraire, déduction faite des sommes restant dues et dûment justifiées.') : null,
    garants.length ? para(`Cautionnement : ${garants.map((g) => g.nom).join(', ')} se porte${garants.length > 1 ? 'nt' : ''} caution par acte séparé, annexé au présent contrat.`) : null,

    locs.length > 1 ? h2('VII. Clause de solidarité') : null,
    locs.length > 1 ? para('Les locataires sont tenus solidairement et indivisiblement de l’exécution des obligations du présent contrat. Conformément à l’article 8-1 de la loi du 6 juillet 1989, la solidarité d’un colocataire qui a donné congé cesse lorsqu’un nouveau colocataire figure au bail ou, à défaut, à l’expiration d’un délai de six mois après la date d’effet du congé.') : null,

    h2(`${locs.length > 1 ? 'VIII' : 'VII'}. Clause résolutoire`),
    ...clauseResolutoire(bail, bien),

    h2(`${locs.length > 1 ? 'IX' : 'VIII'}. Honoraires de location`),
    para('Sans objet : le présent contrat est conclu directement entre les parties, sans intermédiaire.'),

    h2(`${locs.length > 1 ? 'X' : 'IX'}. Autres conditions particulières`),
    para(bail.clausesParticulieres || 'Néant.'),
    mobilite ? para(`Motif du bail mobilité : ${bail.motifMobilite || '……'} (formation professionnelle, études supérieures, contrat d’apprentissage, stage, engagement de service civique, mutation professionnelle ou mission temporaire). Le bail mobilité est régi par les dispositions du titre Ier ter de la loi du 6 juillet 1989.`) : null,

    bail.listeAnnexes ? h2(`${locs.length > 1 ? 'XI' : 'X'}. Annexes`) : null,
    bail.listeAnnexes ? para('Sont annexées et jointes au contrat de location les pièces suivantes :') : null,
    bail.listeAnnexes ? { ul: [
      bien.regime !== 'monopropriete' ? 'Un extrait du règlement de copropriété concernant la destination de l’immeuble, la jouissance et l’usage des parties privatives et communes, et la quote-part afférente au lot loué dans chacune des catégories de charges' : null,
      'Un dossier de diagnostic technique : diagnostic de performance énergétique, état des risques et pollutions, état des installations intérieures d’électricité et de gaz (installations de plus de 15 ans), constat de risque d’exposition au plomb (immeuble construit avant 1949), copie de l’état mentionnant la présence ou l’absence d’amiante (permis de construire antérieur au 1er juillet 1997), le cas échéant diagnostic bruit',
      'La notice d’information relative aux droits et obligations des locataires et des bailleurs (arrêté du 9 octobre 2026)',
      'L’état des lieux d’entrée, l’inventaire et l’état détaillé du mobilier',
      garants.length ? 'Le ou les actes de cautionnement' : null,
      bien.zoneTendue && bien.encadrement ? 'Le cas échéant, les références aux loyers habituellement constatés dans le voisinage pour des logements comparables' : null,
    ].filter(Boolean), margin: [10, 0, 0, 10] } : null,

    { text: `Fait à ${bail.lieuSignature || b.ville || '……'}, le ${bail.dateSignaturePrevue ? fmtDate(bail.dateSignaturePrevue, 'long') : '……………………'}, en ${bail.signatureElectronique ? 'un exemplaire original électronique' : `${locs.length + 1} exemplaires originaux, dont un remis à chaque partie`}.`, margin: [0, 14, 0, 16] },
    {
      columns: [
        { stack: [{ text: 'Le bailleur', style: 'label' }, { text: b.nom || '', bold: true }, { text: ' ', margin: [0, 0, 0, 60] }] },
        ...locs.map((l) => ({ stack: [{ text: 'Le locataire', style: 'label' }, { text: nomComplet(l), bold: true }, { text: ' ', margin: [0, 0, 0, 60] }] })),
      ],
      columnGap: 18,
      unbreakable: true,
    },
  ].filter(Boolean);

  return baseDoc(titreDoc, content, { info: { author: b.nom } });
}
