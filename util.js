// Utilitaires : dates (chaînes ISO AAAA-MM-JJ, sans fuseau), montants, textes.

export const pad = (n) => String(n).padStart(2, '0');

export function isoDate(d = new Date()) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
export const today = () => isoDate(new Date());

export function parseISO(s) {
  if (!s) return null;
  const [y, m, d] = String(s).slice(0, 10).split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function daysInMonth(y, m /* 1-12 */) {
  return new Date(y, m, 0).getDate();
}

export function addDays(iso, n) {
  const d = parseISO(iso);
  d.setDate(d.getDate() + n);
  return isoDate(d);
}

export function addMonths(iso, n) {
  const [y, m, d] = iso.split('-').map(Number);
  const total = (y * 12 + (m - 1)) + n;
  const ny = Math.floor(total / 12), nm = (total % 12) + 1;
  const nd = Math.min(d, daysInMonth(ny, nm));
  return `${ny}-${pad(nm)}-${pad(nd)}`;
}

export const addYears = (iso, n) => addMonths(iso, n * 12);

export function diffDays(a, b) { // b - a, en jours
  return Math.round((parseISO(b) - parseISO(a)) / 86400000);
}

export const periodOf = (iso) => iso.slice(0, 7);

export function periodStart(p) { return `${p}-01`; }
export function periodEnd(p) {
  const [y, m] = p.split('-').map(Number);
  return `${p}-${pad(daysInMonth(y, m))}`;
}
export function nextPeriod(p, n = 1) { return addMonths(`${p}-01`, n).slice(0, 7); }

export function periodsBetween(p1, p2) {
  const out = [];
  let p = p1;
  while (p <= p2 && out.length < 1200) { out.push(p); p = nextPeriod(p); }
  return out;
}

const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const MOIS_COURT = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

export function periodLabel(p, { cap = false } = {}) {
  const [y, m] = p.split('-').map(Number);
  const s = `${MOIS[m - 1]} ${y}`;
  return cap ? s[0].toUpperCase() + s.slice(1) : s;
}
export const moisLabel = (m) => MOIS[m - 1];
// « de décembre 2026 » / « d’octobre 2026 »
export function dePeriode(p) {
  const l = periodLabel(p);
  return /^[aeiouéâ]/i.test(l) ? `d’${l}` : `de ${l}`;
}
export const moisCourt = (m) => MOIS_COURT[m - 1];

export function fmtDate(iso, style = 'court') {
  if (!iso) return '';
  const d = parseISO(iso);
  if (style === 'long') return `${d.getDate() === 1 ? '1er' : d.getDate()} ${MOIS[d.getMonth()]} ${d.getFullYear()}`;
  if (style === 'jm') return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}`;
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
}

// Montants -------------------------------------------------------------
const nf = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const nf0 = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 });
export const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

// Espaces fines insécables remplacées par des insécables classiques (police PDF)
export function eur(n, { decimals = true } = {}) {
  const v = Number(n) || 0;
  return (decimals ? nf.format(v) : nf0.format(v)).replace(/\u202f/g, '\u00a0') + '\u00a0€';
}
export function num(n, d = 2) {
  return new Intl.NumberFormat('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d }).format(Number(n) || 0).replace(/\u202f/g, '\u00a0');
}
export function parseNum(v) {
  if (typeof v === 'number') return v;
  if (v == null) return 0;
  const s = String(v).replace(/\s|\u00a0|\u202f|€/g, '').replace(',', '.');
  const n = parseFloat(s);
  return isNaN(n) ? 0 : n;
}

// Montant en toutes lettres (règles de 1990 simplifiées, traits d'union) -----
const UNITES = ['zéro', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix', 'onze', 'douze', 'treize', 'quatorze', 'quinze', 'seize'];
const DIZAINES = { 2: 'vingt', 3: 'trente', 4: 'quarante', 5: 'cinquante', 6: 'soixante' };

function moinsDeCent(n) {
  if (n <= 16) return UNITES[n];
  if (n < 20) return 'dix-' + UNITES[n - 10];
  const d = Math.floor(n / 10), u = n % 10;
  if (d === 7 || d === 9) {
    const base = d === 7 ? 'soixante' : 'quatre-vingt';
    const reste = n - (d === 7 ? 60 : 80);
    if (d === 7 && reste === 11) return 'soixante-et-onze';
    return base + '-' + moinsDeCent(reste);
  }
  if (d === 8) return u === 0 ? 'quatre-vingts' : 'quatre-vingt-' + UNITES[u];
  if (u === 0) return DIZAINES[d];
  if (u === 1) return DIZAINES[d] + '-et-un';
  return DIZAINES[d] + '-' + UNITES[u];
}
function moinsDeMille(n) {
  const c = Math.floor(n / 100), r = n % 100;
  let s = '';
  if (c === 1) s = 'cent';
  else if (c > 1) s = UNITES[c] + '-cent' + (r === 0 ? 's' : '');
  if (r) s += (s ? '-' : '') + moinsDeCent(r);
  return s || 'zéro';
}
export function enLettres(n) {
  n = Math.floor(n);
  if (n === 0) return 'zéro';
  const parts = [];
  const millions = Math.floor(n / 1e6), milliers = Math.floor((n % 1e6) / 1000), reste = n % 1000;
  if (millions) parts.push(moinsDeMille(millions) + '-million' + (millions > 1 ? 's' : ''));
  if (milliers) parts.push(milliers === 1 ? 'mille' : moinsDeMille(milliers).replace(/(cent|vingt)s$/, '$1') + '-mille');
  if (reste) parts.push(moinsDeMille(reste));
  return parts.join('-');
}
export function euroEnLettres(montant) {
  const v = round2(montant);
  const e = Math.floor(v), c = Math.round((v - e) * 100);
  let s = `${enLettres(e)} euro${e > 1 ? 's' : ''}`;
  if (/(million|millions)$/.test(enLettres(e))) s = `${enLettres(e)} d'euros`;
  if (c) s += ` et ${enLettres(c)} centime${c > 1 ? 's' : ''}`;
  return s;
}

// Divers ---------------------------------------------------------------
export const cls = (...a) => a.filter(Boolean).join(' ');
export const sum = (arr, f = (x) => x) => round2(arr.reduce((s, x) => s + (Number(f(x)) || 0), 0));
export function nomComplet(p) {
  if (!p) return '';
  return [p.civilite, p.prenom, p.nom].filter(Boolean).join(' ');
}
export function slug(s) {
  return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase();
}
export function debounce(fn, ms) {
  let t;
  return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}
export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
