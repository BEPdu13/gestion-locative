// Stockage des données : localStorage sur l'appareil + fusion pour la synchronisation.
// Chaque enregistrement porte un id et une date de mise à jour (maj) ; les suppressions
// sont gardées dans « supprimes » pour que la fusion entre appareils soit fiable.

const KEY = 'gl:data:v1';
export const COLLECTIONS = ['biens', 'locataires', 'baux', 'paiements', 'depenses', 'edls', 'regularisations', 'irl', 'documents'];
const OBJETS = ['bailleur', 'reglages'];

export function emptyData() {
  return {
    schema: 1, maj: 0,
    bailleur: { maj: 0 }, reglages: { maj: 0 },
    biens: [], locataires: [], baux: [], paiements: [], depenses: [], edls: [], regularisations: [], irl: [], documents: [],
    supprimes: {},
  };
}

function normalize(d) {
  const base = emptyData();
  const out = { ...base, ...(d || {}) };
  for (const c of COLLECTIONS) out[c] = Array.isArray(out[c]) ? out[c] : [];
  for (const o of OBJETS) out[o] = out[o] && typeof out[o] === 'object' ? out[o] : { maj: 0 };
  out.supprimes = out.supprimes || {};
  return out;
}

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    return normalize(raw ? JSON.parse(raw) : null);
  } catch (e) {
    console.error('Lecture des données impossible', e);
    return emptyData();
  }
}

let data = load();
const listeners = new Set();
const localChangeHooks = new Set();
let saveError = null;

export const getData = () => data;
export const getSaveError = () => saveError;
export function subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); }
export function onLocalChange(fn) { localChangeHooks.add(fn); return () => localChangeHooks.delete(fn); }

function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
    saveError = null;
  } catch (e) {
    saveError = e;
    console.error('Enregistrement impossible', e);
  }
}
function emit() { listeners.forEach((f) => f(data)); }
function commit() {
  persist();
  emit();
  localChangeHooks.forEach((f) => f());
}

export function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

export function upsert(coll, rec) {
  const now = Date.now();
  const r = { ...rec, id: rec.id || uid(), maj: now };
  const arr = data[coll];
  const i = arr.findIndex((x) => x.id === r.id);
  const next = i >= 0 ? arr.map((x) => (x.id === r.id ? r : x)) : [...arr, r];
  data = { ...data, [coll]: next, maj: now };
  commit();
  return r;
}

export function removeRec(coll, id) {
  const now = Date.now();
  data = {
    ...data,
    [coll]: data[coll].filter((x) => x.id !== id),
    supprimes: { ...data.supprimes, [id]: now },
    maj: now,
  };
  commit();
}

export function removeMany(pairs /* [[coll,id]] */) {
  const now = Date.now();
  const next = { ...data, supprimes: { ...data.supprimes }, maj: now };
  for (const [coll, id] of pairs) {
    next[coll] = next[coll].filter((x) => x.id !== id);
    next.supprimes[id] = now;
  }
  data = next;
  commit();
}

export function setObject(key, obj) {
  const now = Date.now();
  data = { ...data, [key]: { ...data[key], ...obj, maj: now }, maj: now };
  commit();
}

// Remplace toutes les données (import, fusion après synchronisation). silent = ne
// relance pas une synchronisation.
export function replaceAll(next, { silent = false } = {}) {
  data = normalize(next);
  persist();
  emit();
  if (!silent) localChangeHooks.forEach((f) => f());
}

export function resetLocal() {
  data = emptyData();
  persist();
  emit();
}

export function mergeData(a, b) {
  a = normalize(a); b = normalize(b);
  const out = emptyData();
  out.supprimes = { ...a.supprimes };
  for (const [id, ts] of Object.entries(b.supprimes)) out.supprimes[id] = Math.max(out.supprimes[id] || 0, ts);
  for (const c of COLLECTIONS) {
    const map = new Map();
    for (const r of a[c]) map.set(r.id, r);
    for (const r of b[c]) {
      const ex = map.get(r.id);
      if (!ex || (r.maj || 0) > (ex.maj || 0)) map.set(r.id, r);
    }
    out[c] = [...map.values()].filter((r) => !(out.supprimes[r.id] && out.supprimes[r.id] >= (r.maj || 0)));
  }
  for (const o of OBJETS) out[o] = (b[o].maj || 0) > (a[o].maj || 0) ? b[o] : a[o];
  out.maj = Math.max(a.maj || 0, b.maj || 0);
  out.schema = Math.max(a.schema || 1, b.schema || 1);
  return out;
}

// Empreinte légère pour savoir si deux jeux de données diffèrent.
export function signature(d) {
  d = normalize(d);
  const parts = COLLECTIONS.map((c) => d[c].map((r) => `${r.id}:${r.maj || 0}`).sort().join(','));
  parts.push(OBJETS.map((o) => d[o].maj || 0).join(','));
  parts.push(Object.keys(d.supprimes).sort().join(','));
  return parts.join('|');
}

// Lecture pratique
export const byId = (coll, id) => data[coll].find((x) => x.id === id);
