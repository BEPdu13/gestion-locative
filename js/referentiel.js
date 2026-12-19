// Données de référence : IRL, catégories de dépenses, modèles d'état des lieux,
// mobilier obligatoire, diagnostics, plafonds micro-BIC.

// IRL France métropolitaine (hors Corse et DROM), source INSEE, base 100 au T4 1998.
// Ajoutez les nouvelles valeurs depuis l'écran « Indices IRL » à chaque publication.
export const IRL_DEFAUT = [
  ['2022-T1', 133.93], ['2022-T2', 135.84], ['2022-T3', 136.27], ['2022-T4', 137.26],
  ['2023-T1', 138.61], ['2023-T2', 140.59], ['2023-T3', 141.03], ['2023-T4', 142.06],
  ['2024-T1', 143.46], ['2024-T2', 145.17], ['2024-T3', 144.51], ['2024-T4', 144.64],
  ['2025-T1', 145.47], ['2025-T2', 146.68], ['2025-T3', 145.77], ['2025-T4', 145.78],
  ['2026-T1', 146.60], ['2026-T2', 148.37], ['2026-T3', 148.06],
];
export const IRL_SOURCE = 'https://www.insee.fr/fr/statistiques/serie/001515333';

// Régime micro-BIC, location meublée de longue durée : abattement de 50 %.
// Plafond de recettes : 77 700 € (revenus 2025), 83 600 € (revenus 2026 à 2028).
export const PLAFONDS_MICRO_BIC = { 2023: 77700, 2024: 77700, 2025: 77700, 2026: 83600, 2027: 83600, 2028: 83600 };
export const ABATTEMENT_MICRO_BIC = 0.5;

// compte : compte du plan comptable général suggéré pour l'export comptable (à valider par le comptable)
export const CATEGORIES = [
  { id: 'taxe_fonciere', label: 'Taxe foncière', recup: false, fisc: 'deductible', compte: '63512', compteLabel: 'Taxes foncières' },
  { id: 'teom', label: 'Ordures ménagères (TEOM)', recup: true, fisc: 'deductible', compte: '63512', compteLabel: 'Taxes foncières (TEOM)' },
  { id: 'copro', label: 'Charges de copropriété', recup: false, fisc: 'deductible', compte: '614', compteLabel: 'Charges locatives et de copropriété' },
  { id: 'assurance', label: 'Assurance propriétaire (PNO)', recup: false, fisc: 'deductible', compte: '616', compteLabel: "Primes d'assurance" },
  { id: 'interets', label: "Intérêts et assurance d'emprunt", recup: false, fisc: 'deductible', compte: '661', compteLabel: "Charges d'intérêts" },
  { id: 'capital', label: "Capital d'emprunt remboursé", recup: false, fisc: 'non', compte: '164', compteLabel: 'Emprunts (capital remboursé)' },
  { id: 'entretien', label: 'Entretien et réparations', recup: false, fisc: 'deductible', compte: '615', compteLabel: 'Entretien et réparations' },
  { id: 'travaux', label: "Travaux d'amélioration", recup: false, fisc: 'amortissable', compte: '213', compteLabel: 'Constructions (travaux immobilisés)' },
  { id: 'mobilier', label: 'Mobilier et équipement', recup: false, fisc: 'amortissable', compte: '2184', compteLabel: 'Mobilier' },
  { id: 'energie', label: 'Eau, énergie, internet', recup: true, fisc: 'deductible', compte: '6061', compteLabel: 'Fournitures non stockables (eau, énergie)' },
  { id: 'gestion', label: 'Gestion, comptable, frais bancaires', recup: false, fisc: 'deductible', compte: '622', compteLabel: 'Honoraires et frais de gestion' },
  { id: 'cfe', label: 'CFE', recup: false, fisc: 'deductible', compte: '63511', compteLabel: 'Contribution économique territoriale (CFE)' },
  { id: 'autre', label: 'Autre', recup: false, fisc: 'deductible', compte: '628', compteLabel: 'Charges diverses' },
];
export const COMPTES_RECETTES = {
  loyer: { compte: '706', label: 'Loyers' },
  charges: { compte: '708', label: 'Charges refacturées au locataire' },
  regul: { compte: '708', label: 'Régularisation des charges' },
  retenue: { compte: '758', label: 'Retenues sur dépôt de garantie' },
};
export const categorie = (id) => CATEGORIES.find((c) => c.id === id) || CATEGORIES[CATEGORIES.length - 1];

export const MODES_PAIEMENT = ['Virement', 'Prélèvement', 'Chèque', 'Espèces', 'CAF (APL versée au bailleur)', 'Autre'];

export const TYPES_BAIL = {
  meuble: { label: 'Bail meublé', duree: 12, detail: '1 an, reconduit tacitement' },
  etudiant: { label: 'Bail meublé étudiant', duree: 9, detail: '9 mois, sans reconduction' },
  mobilite: { label: 'Bail mobilité', duree: 10, detail: '1 à 10 mois, sans reconduction ni dépôt de garantie' },
};

export const ETATS = [
  { id: 'neuf', label: 'Neuf' },
  { id: 'bon', label: 'Bon état' },
  { id: 'usage', label: "État d'usage" },
  { id: 'mauvais', label: 'Mauvais état' },
  { id: 'hs', label: 'Hors service' },
];
export const etatLabel = (id) => ETATS.find((e) => e.id === id)?.label || '—';
// Pour comparer entrée et sortie : « neuf » et « bon » sont au même niveau (usure normale)
export const etatRang = (id) => ({ neuf: 0, bon: 0, usage: 1, mauvais: 2, hs: 3 }[id] ?? -1);

const BASE = ['Sol', 'Murs', 'Plafond', 'Porte', 'Fenêtres et volets', 'Prises et interrupteurs', 'Éclairage', 'Chauffage'];
export const MODELES_PIECES = {
  'Entrée': ['Sol', 'Murs', 'Plafond', "Porte d'entrée et serrure", 'Interphone / sonnette', 'Placard', 'Prises et interrupteurs', 'Éclairage'],
  'Séjour': BASE,
  'Cuisine': [...BASE, 'Plan de travail', 'Évier et robinetterie', 'Placards', 'Plaques de cuisson', 'Four / micro-ondes', 'Hotte', 'Réfrigérateur'],
  'Chambre': [...BASE, 'Placard / penderie', 'Occultation (rideaux, stores)'],
  'Salle de bain': [...BASE.filter((x) => x !== 'Fenêtres et volets'), 'Lavabo et robinetterie', 'Douche / baignoire', 'Faïence', 'Ventilation', 'Miroir et rangements'],
  'WC': ['Sol', 'Murs', 'Plafond', 'Porte', 'Cuvette et abattant', "Chasse d'eau", 'Éclairage', 'Ventilation'],
  'Balcon / terrasse': ['Sol', 'Garde-corps', 'Éclairage'],
  'Cave / parking': ['Porte et serrure', 'Sol', 'Murs', 'Éclairage'],
};
export const PIECES_PAR_DEFAUT = ['Entrée', 'Séjour', 'Cuisine', 'Chambre', 'Salle de bain', 'WC'];

// Décret n° 2015-981 du 31 juillet 2015 : liste des éléments de mobilier d'un logement meublé
export const MOBILIER_OBLIGATOIRE = [
  'Literie comprenant couette ou couverture',
  "Occultation des fenêtres dans les chambres",
  'Plaques de cuisson',
  'Four ou four à micro-ondes',
  'Réfrigérateur avec compartiment à -6 °C ou moins, ou congélateur',
  'Vaisselle pour la prise des repas',
  'Ustensiles de cuisine',
  'Table',
  'Sièges',
  'Étagères de rangement',
  'Luminaires',
  "Matériel d'entretien ménager",
];

export const COMPTEURS_DEFAUT = ['Électricité (heures pleines)', 'Électricité (heures creuses)', 'Eau froide', 'Eau chaude', 'Gaz'];
export const CLES_DEFAUT = ["Porte d'entrée", 'Boîte aux lettres', 'Badge / bip immeuble'];

// Diagnostics à annexer au bail ; validité en mois (null = illimitée si résultat négatif)
export const DIAGNOSTICS = [
  { id: 'dpe', label: 'Diagnostic de performance énergétique (DPE)', validite: 120 },
  { id: 'erp', label: 'État des risques et pollutions (ERP)', validite: 6 },
  { id: 'elec', label: "État de l'installation électrique", validite: 72 },
  { id: 'gaz', label: "État de l'installation de gaz", validite: 72 },
  { id: 'crep', label: 'Constat de risque d’exposition au plomb (avant 1949)', validite: null },
  { id: 'amiante', label: 'Amiante (parties privatives, permis avant juillet 1997)', validite: null },
  { id: 'surface', label: 'Surface habitable', validite: null },
  { id: 'bruit', label: 'Diagnostic bruit (zones aéroportuaires)', validite: null },
];

export const PERIODES_CONSTRUCTION = ['Avant 1949', '1949 à 1974', '1975 à 1989', '1990 à 2005', 'Depuis 2005'];
export const CLASSES_DPE = ['A', 'B', 'C', 'D', 'E', 'F', 'G'];
