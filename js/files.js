// Fichiers (photos d'état des lieux, justificatifs, baux signés) : stockés dans
// IndexedDB sur l'appareil, puis envoyés dans le dépôt GitHub privé si la
// synchronisation est active. L'identifiant contient l'extension (ex. « k3f9a2.jpg »).

import { uid } from './store.js';

const DB = 'gl-fichiers', STORE = 'fichiers';
let dbp;
const urlCache = new Map();
const hooks = { added: new Set(), deleted: new Set() };
let remoteFetcher = null; // fourni par sync.js

export function onFileAdded(fn) { hooks.added.add(fn); }
export function onFileDeleted(fn) { hooks.deleted.add(fn); }
export function setRemoteFetcher(fn) { remoteFetcher = fn; }

function db() {
  dbp ||= new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'id' });
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  return dbp;
}
function req(r) {
  return new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
}
async function store(mode = 'readonly') {
  const d = await db();
  return d.transaction(STORE, mode).objectStore(STORE);
}

export async function putRec(rec) { return req((await store('readwrite')).put(rec)); }
export async function getRec(id) { return req((await store()).get(id)); }
export async function allRecs() { return req((await store()).getAll()); }
export async function delRec(id) { return req((await store('readwrite')).delete(id)); }

const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'application/pdf': 'pdf' };
export const extOf = (id) => (id || '').split('.').pop().toLowerCase();
export const mimeOf = (id) => ({ jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', pdf: 'application/pdf' }[extOf(id)] || 'application/octet-stream');

export async function saveBlob(blob, { name = '' } = {}) {
  const ext = EXT[blob.type] || (name.split('.').pop() || 'bin').toLowerCase();
  const id = `${uid()}.${ext}`;
  await putRec({ id, blob, type: blob.type || mimeOf(id), name, created: Date.now(), uploaded: false });
  hooks.added.forEach((f) => f(id));
  return id;
}

export async function getBlob(id) {
  if (!id) return null;
  const rec = await getRec(id);
  if (rec) return rec.blob;
  if (remoteFetcher) {
    const blob = await remoteFetcher(id);
    if (blob) {
      await putRec({ id, blob, type: blob.type || mimeOf(id), name: '', created: Date.now(), uploaded: true });
      return blob;
    }
  }
  return null;
}

export async function getURL(id) {
  if (urlCache.has(id)) return urlCache.get(id);
  const blob = await getBlob(id);
  if (!blob) return null;
  const url = URL.createObjectURL(blob);
  urlCache.set(id, url);
  return url;
}

export async function deleteFile(id) {
  if (!id) return;
  await delRec(id);
  if (urlCache.has(id)) { URL.revokeObjectURL(urlCache.get(id)); urlCache.delete(id); }
  hooks.deleted.forEach((f) => f(id));
}

export async function pendingUploads() {
  return (await allRecs()).filter((r) => !r.uploaded);
}
export async function markUploaded(id) {
  const rec = await getRec(id);
  if (rec) await putRec({ ...rec, uploaded: true });
}

// Images -----------------------------------------------------------------
async function decode(file) {
  if ('createImageBitmap' in window) {
    try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch (e) { /* repli ci-dessous */ }
  }
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = rej;
    img.src = URL.createObjectURL(file);
  });
}

export async function compressImage(file, max = 1600, quality = 0.72) {
  const img = await decode(file);
  const w = img.width, h = img.height;
  const k = Math.min(1, max / Math.max(w, h));
  const c = document.createElement('canvas');
  c.width = Math.round(w * k); c.height = Math.round(h * k);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(img, 0, 0, c.width, c.height);
  return new Promise((res) => c.toBlob(res, 'image/jpeg', quality));
}

export function blobToDataURL(blob) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result);
    r.onerror = rej;
    r.readAsDataURL(blob);
  });
}

// Image réduite pour l'insérer dans un PDF (taille du fichier maîtrisée)
export async function imageDataURLForPdf(id, max = 900) {
  const blob = await getBlob(id);
  if (!blob) return null;
  const small = await compressImage(blob, max, 0.7);
  return blobToDataURL(small);
}
