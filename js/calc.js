// Calculs métier : échéancier, révision IRL, régularisation, alertes, bilan.

import {
  today, addDays, addMonths, addYears, diffDays, periodOf, periodStart, periodEnd, nextPeriod,
  periodsBetween, periodLabel, dePeriode, daysInMonth, pad, round2, sum, fmtDate, eur, nomComplet,
} from './util.js';
import { IRL_DEFAUT, PLAFONDS_MICRO_BIC, ABATTEMENT_MICRO_BIC, CATEGORIES, categorie, DIAGNOSTICS } from './referentiel.js';

const n = (v) => Number(v) || 0;

// Accès ------------------------------------------------------------------
export const bienDe = (data, bail) => data.biens.find((b) => b.id === bail?.bienId);
// Bailleur d'un bail ou d'un logement : le propriétaire propre au logement s'il est
// renseigné, sinon vos coordonnées générales (Plus › Vos coordonnées).
export function bailleurDe(data, ref) {
  const bien = ref && 'bienId' in ref ? bienDe(data, ref) : ref;
  if (bien?.bailleurPropre && bien.bailleur?.nom) return { ville: data.bailleur?.ville || '', ...bien.bailleur };
  return data.bailleur || {};
}
export const locatairesDe = (data, bail) => (bail?.locataireIds || []).map((id) => data.locataires.find((l) => l.id === id)).filter(Boolean);
export function nomsLocataires(data, bail) {
  const noms = locatairesDe(data, bail).map(nomComplet);
  if (noms.length <= 1) return noms[0] || 'Locataire';
  return noms.slice(0, -1).join(', ') + ' et ' + noms[noms.length - 1];
}
export const bailActif = (b) => b.statut !== 'termine';
export function bauxTries(data) {
  const ordre = { actif: 0, brouillon: 1, termine: 2 };
  return [...data.baux].sort((a, b) => (ordre[a.statut] ?? 3) - (ordre[b.statut] ?? 3) || (b.debut || '').localeCompare(a.debut || ''));
}
export const dateSortie = (bail) => bail?.fin?.dateSortie || null;

// Durée du bail ------------------------------------------------------------
export function finInitiale(bail) {
  return addDays(addMonths(bail.debut, n(bail.dureeMois) || 12), -1);
}
export function prochaineEcheance(bail, ref = today()) {
  let fin = finInitiale(bail);
  if (bail.type && bail.type !== 'meuble') return fin;
  let guard = 0;
  while (fin < ref && guard++ < 100) fin = addDays(addYears(addDays(fin, 1), 1), -1);
  return fin;
}

// Loyer en vigueur ------------------------------------------------------------
export function revisionsTriees(bail) {
  return [...(bail.revisions || [])].sort((a, b) => (a.dateEffet || '').localeCompare(b.dateEffet || ''));
}
export function loyerA(bail, iso) {
  let loyer = n(bail.loyer), charges = n(bail.charges);
  for (const r of revisionsTriees(bail)) {
    if (r.dateEffet <= iso) {
      if (r.loyer != null && r.loyer !== '') loyer = n(r.loyer);
      if (r.charges != null && r.charges !== '') charges = n(r.charges);
    }
  }
  return { loyer, charges, total: round2(loyer + charges) };
}

// Échéancier mensuel ----------------------------------------------------------
// statut : paye | partiel | retard | a_venir | nul
export function echeancier(data, bail, { jusqua } = {}) {
  if (!bail?.debut) return [];
  const t = today();
  const sortie = dateSortie(bail);
  const paiementsBail = data.paiements.filter((p) => p.bailId === bail.id);
  let last = jusqua || nextPeriod(periodOf(t));
  const maxPaye = paiementsBail.reduce((m, p) => (p.periode > m ? p.periode : m), '');
  if (!jusqua && maxPaye > last) last = maxPaye;
  if (sortie && periodOf(sortie) < last) last = periodOf(sortie);
  const out = [];
  for (const p of periodsBetween(periodOf(bail.debut), last)) {
    const ps = periodStart(p), pe = periodEnd(p);
    const occStart = bail.debut > ps ? bail.debut : ps;
    const occEnd = sortie && sortie < pe ? sortie : pe;
    if (occEnd < occStart) continue;
    const [y, m] = p.split('-').map(Number);
    const dim = daysInMonth(y, m);
    const jours = diffDays(occStart, occEnd) + 1;
    const frac = jours / dim;
    const base = loyerA(bail, occStart);
    const loyer = round2(base.loyer * frac);
    const charges = round2(base.charges * frac);
    const total = round2(loyer + charges);
    const jour = Math.min(n(bail.jourPaiement) || 1, dim);
    let due = `${p}-${pad(jour)}`;
    if (bail.terme === 'echu') due = addMonths(due, 1);
    else if (due < occStart) due = occStart;
    const paiements = paiementsBail.filter((x) => x.periode === p).sort((a, b) => (a.date || '').localeCompare(b.date || ''));
    const paye = sum(paiements, (x) => x.montant);
    const reste = round2(total - paye);
    let statut;
    if (total <= 0) statut = 'nul';
    else if (reste <= 0.004) statut = 'paye';
    else if (due < t) statut = paye > 0 ? 'partiel' : 'retard';
    else statut = paye > 0 ? 'partiel' : 'a_venir';
    out.push({
      periode: p, du: occStart, au: occEnd, due, loyer, charges, total,
      prorata: frac < 0.9999 ? { jours, dim } : null,
      paiements, paye, reste, statut, enRetard: due < t && reste > 0.004,
      datePaiement: paiements.length ? paiements[paiements.length - 1].date : null,
    });
  }
  return out;
}

export function impayes(data, bail) {
  return echeancier(data, bail).filter((e) => e.enRetard);
}

// IRL ----------------------------------------------------------------------
export function tableIRL(data) {
  const map = new Map(IRL_DEFAUT.map(([id, valeur]) => [id, { id, valeur, defaut: true }]));
  for (const r of data.irl || []) if (r.id && r.valeur) map.set(r.id, { id: r.id, valeur: n(r.valeur), defaut: false });
  return [...map.values()].sort((a, b) => b.id.localeCompare(a.id));
}
export const irlValeur = (data, id) => tableIRL(data).find((r) => r.id === id)?.valeur ?? null;
export function irlLabel(id) {
  if (!id) return '';
  const [y, t] = id.split('-T');
  return `${t === '1' ? '1er' : t + 'e'} trimestre ${y}`;
}
// Date de publication approximative d'un IRL (mi-avril, mi-juillet, mi-octobre, mi-janvier)
export function publicationIRL(id) {
  const [y, t] = id.split('-T').map(Number);
  return t === 4 ? `${y + 1}-01-15` : `${y}-${pad(t * 3 + 1)}-15`;
}
// Dernier IRL publié à une date donnée (celui du bail lors de la signature)
export function irlConnuA(data, iso) {
  return tableIRL(data).find((r) => publicationIRL(r.id) <= iso) || null;
}
// IRL le plus récent attendu à une date (pour signaler qu'il manque dans la table)
export function irlAttendu(iso = today()) {
  const [y] = iso.split('-').map(Number);
  for (const id of [`${y}-T3`, `${y}-T2`, `${y}-T1`, `${y - 1}-T4`, `${y - 1}-T3`]) if (publicationIRL(id) <= iso) return id;
  return null;
}

export function dateBaseRevision(bail) { return bail.dateRevision || bail.debut; }
export function anniversaires(bail, jusqua) {
  const out = [];
  const base = dateBaseRevision(bail);
  for (let k = 1; k < 60; k++) {
    const a = addYears(base, k);
    if (a > jusqua) break;
    out.push(a);
  }
  return out;
}

export function referenceIRL(bail) {
  const revs = revisionsTriees(bail).filter((r) => r.irlNouveauId);
  const last = revs[revs.length - 1];
  if (last) return { id: last.irlNouveauId, valeur: n(last.irlNouveau) };
  return { id: bail.irlRefId || '', valeur: n(bail.irlRefValeur) };
}

export function calculRevision(data, bail, dateEffet) {
  const ref = referenceIRL(bail);
  const actuel = loyerA(bail, addDays(dateEffet, -1));
  let nouveau = { id: '', valeur: null };
  if (ref.id) {
    const [ry, rt] = ref.id.split('-T').map(Number);
    // Même trimestre, l'année suivante ; à défaut, le plus récent publié pour ce trimestre
    const cible = `${ry + 1}-T${rt}`;
    const v = irlValeur(data, cible);
    if (v) nouveau = { id: cible, valeur: v };
    else {
      const dernier = tableIRL(data).find((r) => r.id.endsWith(`-T${rt}`) && r.id > ref.id);
      if (dernier) nouveau = { id: dernier.id, valeur: dernier.valeur };
      else nouveau = { id: cible, valeur: null };
    }
  }
  const coef = ref.valeur && nouveau.valeur ? nouveau.valeur / ref.valeur : null;
  return {
    ref, nouveau, coef, actuel,
    nouveauLoyer: coef ? round2(actuel.loyer * coef) : null,
    nouvellesCharges: coef && bail.modeCharges === 'forfait' && bail.reviserForfait ? round2(actuel.charges * coef) : actuel.charges,
  };
}

export function revisionAttendue(data, bail, t = today()) {
  if (!bail.debut || bail.statut !== 'actif' || bail.clauseRevision === false) return null;
  const liste = anniversaires(bail, addDays(t, 30));
  const a = liste[liste.length - 1];
  if (!a || a < addDays(t, -365)) return null;
  const faite = (bail.revisions || []).some((r) => r.anniversaire === a || (r.dateEffet >= a && r.irlNouveauId));
  const ignoree = (bail.revisionsIgnorees || []).includes(a);
  if (faite || ignoree) return null;
  return a;
}

export function dpeBloquant(bien) {
  return bien && ['F', 'G'].includes(bien.dpeClasse);
}

// Régularisation des charges --------------------------------------------------------
export function calculRegul(data, bail, du, au, { exclus = [], quotePart = 100 } = {}) {
  const ech = echeancier(data, bail, { jusqua: periodOf(au) })
    .filter((e) => e.periode >= periodOf(du) && e.periode <= periodOf(au));
  const provisions = round2(sum(ech, (e) => (e.total > 0 ? e.charges * Math.min(1, e.paye / e.total) : 0)));
  const provisionsDues = round2(sum(ech, (e) => e.charges));
  const depenses = data.depenses
    .filter((d) => d.bienId === bail.bienId && d.recuperable && d.date >= du && d.date <= au)
    .sort((a, b) => a.date.localeCompare(b.date));
  const retenues = depenses.filter((d) => !exclus.includes(d.id));
  const brut = sum(retenues, (d) => d.montant);
  const reel = round2(brut * n(quotePart) / 100);
  return { ech, provisions, provisionsDues, depenses, retenues, brut, reel, quotePart: n(quotePart), solde: round2(reel - provisions) };
}

// Bilan annuel -----------------------------------------------------------------
export function bilan(data, annee, bienId = null) {
  const y = String(annee);
  const baux = data.baux.filter((b) => !bienId || b.bienId === bienId);
  let loyers = 0, charges = 0;
  const mois = Array.from({ length: 12 }, () => ({ encaisse: 0, depenses: 0 }));
  for (const bail of baux) {
    const pays = data.paiements.filter((p) => p.bailId === bail.id && (p.date || '').startsWith(y));
    if (!pays.length) continue;
    const ech = echeancier(data, bail, { jusqua: pays.reduce((m, p) => (p.periode > m ? p.periode : m), periodOf(bail.debut)) });
    for (const p of pays) {
      const e = ech.find((x) => x.periode === p.periode);
      const ratio = e && e.total > 0 ? e.loyer / e.total : 1;
      loyers += n(p.montant) * ratio;
      charges += n(p.montant) * (1 - ratio);
      mois[Number(p.date.slice(5, 7)) - 1].encaisse += n(p.montant);
    }
  }
  let regul = 0, retenues = 0;
  const idsBaux = new Set(baux.map((b) => b.id));
  for (const r of data.regularisations) {
    if (idsBaux.has(r.bailId) && (r.reglement?.date || '').startsWith(y)) {
      regul += n(r.solde);
      mois[Number(r.reglement.date.slice(5, 7)) - 1].encaisse += n(r.solde);
    }
  }
  for (const b of baux) {
    const dr = b.depotRestitution;
    if ((dr?.date || '').startsWith(y)) {
      const t = sum(dr.retenues || [], (x) => x.montant);
      retenues += t;
      mois[Number(dr.date.slice(5, 7)) - 1].encaisse += t;
    }
  }
  const deps = data.depenses.filter((d) => (d.date || '').startsWith(y) && (!bienId || d.bienId === bienId));
  for (const d of deps) mois[Number(d.date.slice(5, 7)) - 1].depenses += n(d.montant);
  const parCategorie = CATEGORIES.map((c) => ({ ...c, total: sum(deps.filter((d) => (d.categorie || 'autre') === c.id), (d) => d.montant) })).filter((c) => c.total);
  const recettes = round2(loyers + charges + regul + retenues);
  const deductibles = sum(parCategorie.filter((c) => c.fisc === 'deductible'), (c) => c.total);
  const amortissables = sum(parCategorie.filter((c) => c.fisc === 'amortissable'), (c) => c.total);
  const totalDepenses = sum(deps, (d) => d.montant);
  const plafond = PLAFONDS_MICRO_BIC[annee] ?? PLAFONDS_MICRO_BIC[Math.max(...Object.keys(PLAFONDS_MICRO_BIC).map(Number))];
  return {
    annee, loyers: round2(loyers), charges: round2(charges), regul: round2(regul), retenues: round2(retenues), recettes, deps, parCategorie, totalDepenses,
    deductibles, amortissables, mois: mois.map((m) => ({ encaisse: round2(m.encaisse), depenses: round2(m.depenses) })),
    micro: { plafond, eligible: recettes <= plafond, abattement: ABATTEMENT_MICRO_BIC, imposable: round2(recettes * (1 - ABATTEMENT_MICRO_BIC)) },
    reel: { resultatAvantAmortissements: round2(recettes - deductibles) },
    cash: round2(recettes - totalDepenses),
  };
}

// Encaissements et dépenses des 12 derniers mois (graphique d'accueil)
export function douzeMois(data, bienId = null) {
  const fin = periodOf(today());
  const debut = nextPeriod(fin, -11);
  const periodes = periodsBetween(debut, fin);
  const baux = new Set(data.baux.filter((b) => !bienId || b.bienId === bienId).map((b) => b.id));
  return periodes.map((p) => ({
    periode: p,
    encaisse: sum(data.paiements.filter((x) => baux.has(x.bailId) && (x.date || '').startsWith(p)), (x) => x.montant),
    depenses: sum(data.depenses.filter((d) => (d.date || '').startsWith(p) && (!bienId || d.bienId === bienId)), (d) => d.montant),
  }));
}

// Dépôt de garantie : délai légal de restitution (1 mois si EDL conforme, 2 mois sinon)
export function delaiRestitution(bail) {
  const s = dateSortie(bail);
  if (!s) return null;
  return addMonths(s, bail.fin?.edlConforme === false ? 2 : 1);
}

// Alertes ---------------------------------------------------------------------
// niveau : urgent | action | info
export function alertes(data, t = today()) {
  const out = [];
  const push = (a) => out.push(a);

  for (const bail of data.baux) {
    const bien = bienDe(data, bail);
    const nomBien = bien?.nom || 'Logement';
    const lien = `#/bail/${bail.id}`;

    if (bail.statut === 'brouillon') {
      push({ niveau: 'action', titre: 'Bail à faire signer', detail: `${nomBien} · ${nomsLocataires(data, bail)}`, lien });
      continue;
    }

    for (const e of impayes(data, bail)) {
      push({
        niveau: 'urgent',
        titre: e.paye > 0 ? `Loyer ${dePeriode(e.periode)} payé en partie` : `Loyer ${dePeriode(e.periode)} non reçu`,
        detail: `Reste ${eur(e.reste)} · attendu le ${fmtDate(e.due)}`,
        lien: `#/loyers/${bail.id}`,
      });
    }

    if (bail.statut === 'actif') {
      const ech = echeancier(data, bail);
      const prochain = ech.find((e) => e.statut === 'a_venir' && diffDays(t, e.due) <= 5 && diffDays(t, e.due) >= 0);
      if (prochain) push({ niveau: 'info', titre: `Loyer ${dePeriode(prochain.periode)} attendu le ${fmtDate(prochain.due)}`, detail: eur(prochain.total), lien: `#/loyers/${bail.id}` });

      if (!bail.signature?.date) push({ niveau: 'action', titre: 'Ajoutez le bail signé', detail: 'Importez le PDF signé ou indiquez la date de signature', lien });
      if (!data.edls.some((x) => x.bailId === bail.id && x.type === 'entree')) {
        push({ niveau: 'action', titre: "État des lieux d'entrée à faire", detail: nomBien, lien: `#/edl-nouveau/${bail.id}/entree` });
      }

      const anniv = revisionAttendue(data, bail, t);
      if (anniv) {
        if (dpeBloquant(bien)) {
          push({ niveau: 'info', titre: 'Pas de révision de loyer possible', detail: `Logement classé ${bien.dpeClasse} au DPE : loyer gelé`, lien });
        } else {
          push({
            niveau: 'action',
            titre: anniv > t ? `Révision du loyer possible le ${fmtDate(anniv)}` : `Révision du loyer possible depuis le ${fmtDate(anniv)}`,
            detail: 'Sans effet rétroactif : la hausse s’applique à partir de votre demande',
            lien: `#/revision/${bail.id}`,
          });
        }
      }

      const fin = prochaineEcheance(bail, t);
      if (bail.type === 'meuble' || !bail.type) {
        const limite = addMonths(fin, -3);
        if (t >= addMonths(fin, -4) && t <= fin) {
          push({ niveau: t > limite ? 'info' : 'action', titre: `Échéance du bail le ${fmtDate(fin)}`, detail: t > limite ? 'Reconduction tacite d’un an' : `Reconduction tacite d’un an. Pour donner congé : avant le ${fmtDate(limite)}`, lien });
        }
      } else if (t >= addMonths(fin, -2)) {
        push({ niveau: 'action', titre: `Le bail prend fin le ${fmtDate(fin)}`, detail: 'Pas de reconduction tacite', lien });
      }

      for (const loc of locatairesDe(data, bail)) {
        const ech2 = loc.assurance?.echeance;
        if (!ech2) push({ niveau: 'action', titre: `Attestation d'assurance de ${nomComplet(loc)}`, detail: 'Aucune date d’échéance enregistrée', lien: `#/locataire/${loc.id}` });
        else if (ech2 <= addDays(t, 15)) push({ niveau: ech2 < t ? 'action' : 'info', titre: `Assurance habitation de ${nomComplet(loc)} ${ech2 < t ? 'à renouveler' : 'arrive à échéance'}`, detail: `Échéance le ${fmtDate(ech2)} · demandez la nouvelle attestation`, lien: `#/locataire/${loc.id}` });
      }

      if (bail.modeCharges === 'provision') {
        const regs = data.regularisations.filter((r) => r.bailId === bail.id).sort((a, b) => b.au.localeCompare(a.au));
        const depuis = regs[0]?.au || bail.debut;
        if (diffDays(depuis, t) > 365) push({ niveau: 'action', titre: 'Régularisation annuelle des charges', detail: regs[0] ? `Dernière régularisation arrêtée au ${fmtDate(depuis)}` : `Aucune depuis l’entrée du locataire le ${fmtDate(depuis)}`, lien: `#/regularisation/${bail.id}` });
      }
    }

    if (bail.statut === 'termine' && dateSortie(bail) && !bail.depotRestitution?.date && n(bail.depot) > 0) {
      const lim = delaiRestitution(bail);
      push({ niveau: lim < t ? 'urgent' : 'action', titre: 'Dépôt de garantie à restituer', detail: `Avant le ${fmtDate(lim)} (${eur(bail.depot)})`, lien });
    }
  }

  for (const bien of data.biens) {
    if (bien.dpeClasse === 'G') push({ niveau: 'urgent', titre: `${bien.nom} : DPE classé G`, detail: 'Logement considéré comme non décent depuis le 1er janvier 2025 pour un nouveau bail ou un renouvellement', lien: `#/bien/${bien.id}` });
    else if (bien.dpeClasse === 'F') push({ niveau: 'info', titre: `${bien.nom} : DPE classé F`, detail: 'Loyer gelé ; location interdite pour les nouveaux baux à partir du 1er janvier 2028', lien: `#/bien/${bien.id}` });
    const nouveauBail = !data.baux.some((b) => b.bienId === bien.id && b.statut === 'actif') || data.baux.some((b) => b.bienId === bien.id && b.statut === 'brouillon');
    for (const d of nouveauBail ? bien.diagnostics || [] : []) {
      if (!d.expire) continue;
      const def = DIAGNOSTICS.find((x) => x.id === d.type);
      if (d.expire < t) push({ niveau: 'info', titre: `${def?.label || 'Diagnostic'} expiré`, detail: `${bien.nom} · à refaire avant la signature du bail`, lien: `#/bien/${bien.id}` });
      else if (d.expire <= addDays(t, 90)) push({ niveau: 'info', titre: `${def?.label || 'Diagnostic'} expire le ${fmtDate(d.expire)}`, detail: bien.nom, lien: `#/bien/${bien.id}` });
    }
  }

  const ordre = { urgent: 0, action: 1, info: 2 };
  return out.sort((a, b) => ordre[a.niveau] - ordre[b.niveau]);
}

export function rendementBrut(data, bien) {
  const prix = n(bien?.prixAchat) + n(bien?.fraisAchat);
  if (!prix) return null;
  const bail = data.baux.find((b) => b.bienId === bien.id && b.statut === 'actif');
  if (!bail) return null;
  return round2((loyerA(bail, today()).loyer * 12) / prix * 100);
}
