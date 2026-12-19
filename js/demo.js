// Données d'exemple pour découvrir l'application. Tous les enregistrements portent
// demo: true et peuvent être retirés d'un clic depuis « Plus › Sauvegarde ».

import { getData, replaceAll, uid } from './store.js';
import { today, addDays, addMonths, periodOf, periodsBetween, pad, round2 } from './util.js';
import { MOBILIER_OBLIGATOIRE, PIECES_PAR_DEFAUT, MODELES_PIECES, COMPTEURS_DEFAUT, CLES_DEFAUT } from './referentiel.js';
import { echeancier, irlConnuA, irlValeur } from './calc.js';

export function chargerExemple() {
  const d = structuredClone(getData());
  const now = Date.now();
  const t = today();
  const debut = addMonths(`${t.slice(0, 7)}-01`, -15);
  const anniv = addMonths(debut, 12);

  const bien = {
    id: uid(), demo: true, maj: now, nom: 'T2 de démonstration', adresse: "8 rue de l'Exemple", complement: '3e étage, porte gauche',
    cp: '13006', ville: 'Marseille', habitat: 'collectif', regime: 'copropriete', periodeConstruction: '1949 à 1974',
    surface: 41, pieces: 2, autresParties: 'Balcon', equipements: 'Cuisine équipée (plaques, four, réfrigérateur-congélateur, lave-linge), salle de douche, WC séparé',
    chauffage: 'individuel', eauChaude: 'individuelle', dpeClasse: 'D', accessoiresPrivatifs: 'Cave n° 12', communs: 'Ascenseur, local vélos, local poubelles',
    tic: 'Raccordement fibre optique', prixAchat: 168000, fraisAchat: 13000, dateAchat: addMonths(debut, -4),
    diagnostics: [
      { id: uid(), type: 'dpe', date: addMonths(debut, -2), expire: addMonths(debut, 118) },
      { id: uid(), type: 'erp', date: addMonths(debut, -1), expire: addMonths(debut, 5) },
      { id: uid(), type: 'elec', date: addMonths(debut, -2), expire: addMonths(debut, 70) },
    ],
  };
  const loc = {
    id: uid(), demo: true, maj: now, civilite: 'Mme', prenom: 'Camille', nom: 'Martin', email: 'camille.martin@example.com', tel: '06 00 00 00 00',
    adresseAvant: '3 avenue du Modèle, 69003 Lyon',
    garants: [{ id: uid(), nom: 'Pierre Martin', adresse: '3 avenue du Modèle, 69003 Lyon', email: 'pierre.martin@example.com' }],
    assurance: { compagnie: 'Assureur Exemple', contrat: 'MRH-000000', echeance: addMonths(debut, 12) },
  };
  const ref = irlConnuA(d, debut);
  const bail = {
    id: uid(), demo: true, maj: now, bienId: bien.id, locataireIds: [loc.id], type: 'meuble', debut, dureeMois: 12,
    loyer: 760, charges: 55, modeCharges: 'provision', depot: 1520, jourPaiement: 5, terme: 'echoir', modePaiement: 'Virement',
    irlRefId: ref?.id, irlRefValeur: ref?.valeur, statut: 'actif', destination: 'habitation', clauseAssurance: true,
    signature: { date: addDays(debut, -12), via: 'electronique' },
    revisions: [],
  };
  if (ref) {
    const [ry, rt] = ref.id.split('-T').map(Number);
    const nid = `${ry + 1}-T${rt}`, nv = irlValeur(d, nid);
    if (nv && anniv <= t) {
      bail.revisions.push({ id: uid(), anniversaire: anniv, dateEffet: anniv, dateCourrier: addMonths(anniv, 0), ancienLoyer: 760, loyer: round2(760 * nv / ref.valeur), anciennesCharges: 55, charges: 55, irlAncienId: ref.id, irlAncien: ref.valeur, irlNouveauId: nid, irlNouveau: nv });
    }
  }
  d.biens.push(bien); d.locataires.push(loc); d.baux.push(bail);

  for (const e of echeancier(d, bail)) {
    if (e.statut === 'a_venir' && e.due > t) continue;
    const jour = Math.min(28, Number(e.due.slice(8)) + ((e.periode.charCodeAt(6) % 3) - 1));
    d.paiements.push({ id: uid(), demo: true, maj: now, bailId: bail.id, periode: e.periode, date: `${e.due.slice(0, 8)}${pad(Math.max(1, jour))}`, montant: e.total, mode: 'Virement' });
  }

  const dep = (date, categorie, montant, libelle, recuperable = false) => d.depenses.push({ id: uid(), demo: true, maj: now, bienId: bien.id, date, categorie, montant, libelle, recuperable });
  for (const p of periodsBetween(periodOf(debut), periodOf(t))) {
    dep(`${p}-10`, 'interets', 214.5, 'Échéance de prêt (intérêts et assurance)');
    if (['01', '04', '07', '10'].includes(p.slice(5))) dep(`${p}-15`, 'copro', 186, 'Appel de fonds trimestriel');
    if (p.slice(5) === '10') { dep(`${p}-14`, 'taxe_fonciere', 812, 'Taxe foncière'); dep(`${p}-14`, 'teom', 168, 'TEOM (avec la taxe foncière)', true); }
    if (p.slice(5) === '11') dep(`${p}-30`, 'assurance', 118, 'Assurance PNO');
    if (p.slice(5) === '12') dep(`${p}-15`, 'cfe', 196, 'Cotisation foncière des entreprises');
    if (p.slice(5) === '03') dep(`${p}-21`, 'entretien', 95, 'Entretien chaudière');
  }
  dep(addMonths(debut, -1), 'mobilier', 1840, 'Ameublement initial');

  const pieces = PIECES_PAR_DEFAUT.map((nom) => ({
    id: uid(), nom, photos: [],
    elements: MODELES_PIECES[nom].map((e, i) => ({ id: uid(), nom: e, etat: i % 5 === 0 ? 'neuf' : 'bon', commentaire: e === 'Murs' ? 'Peinture refaite avant l’entrée' : '', photos: [] })),
  }));
  d.edls.push({
    id: uid(), demo: true, maj: now, bailId: bail.id, type: 'entree', date: debut, heure: '10:00', ville: 'Marseille', pieces,
    compteurs: COMPTEURS_DEFAUT.slice(0, 3).map((nom, i) => ({ id: uid(), nom, numero: i === 0 ? '09 000 000 000 000' : '', releve: ['12 480', '6 215', '0 412'][i], photos: [] })),
    cles: CLES_DEFAUT.map((nom, i) => ({ id: uid(), nom, nombre: i === 2 ? 1 : 2 })),
    inventaire: MOBILIER_OBLIGATOIRE.map((nom) => ({ id: uid(), nom, quantite: 1, etat: 'neuf', commentaire: '', photos: [] })),
    observations: '', signatures: {},
  });

  if (!d.bailleur?.nom) d.bailleur = { ...d.bailleur, demo: true, nom: 'Votre nom', adresse: 'Votre adresse', ville: 'Marseille', email: 'vous@example.com', maj: now };
  d.maj = now;
  replaceAll(d);
}

export function retirerExemple() {
  const d = structuredClone(getData());
  const now = Date.now();
  for (const c of ['biens', 'locataires', 'baux', 'paiements', 'depenses', 'edls', 'regularisations']) {
    for (const r of d[c].filter((x) => x.demo)) d.supprimes[r.id] = now;
    d[c] = d[c].filter((x) => !x.demo);
  }
  if (d.bailleur?.demo) d.bailleur = { maj: now };
  d.maj = now;
  replaceAll(d);
}

export const aExemple = (d) => ['biens', 'baux', 'paiements'].some((c) => d[c].some((x) => x.demo));
