// Synchronisation avec un dépôt GitHub PRIVÉ via l'API Contents.
// - data.json contient toutes les données (sans les photos)
// - fichiers/<id> contient les photos, justificatifs et PDF signés
// Le jeton d'accès reste sur l'appareil (localStorage) et n'est jamais synchronisé.

import { getData, replaceAll, mergeData, signature, onLocalChange } from './store.js';
import { onFileAdded, onFileDeleted, pendingUploads, markUploaded, setRemoteFetcher, mimeOf } from './files.js';
import { debounce } from './util.js';

const CFG_KEY = 'gl:sync';
const STATE_KEY = 'gl:sync:etat';

export function getConfig() {
  try { return { branch: 'main', path: 'data.json', auto: true, ...JSON.parse(localStorage.getItem(CFG_KEY) || '{}') }; }
  catch { return { branch: 'main', path: 'data.json', auto: true }; }
}
export function setConfig(cfg) {
  localStorage.setItem(CFG_KEY, JSON.stringify(cfg));
  emit({ status: isConfigured() ? 'idle' : 'off', message: '' });
}
export function isConfigured() {
  const c = getConfig();
  return !!(c.owner && c.repo && c.token);
}

let state = (() => {
  try { return { status: 'off', message: '', last: null, ...JSON.parse(localStorage.getItem(STATE_KEY) || '{}'), busy: false }; }
  catch { return { status: 'off', message: '', last: null }; }
})();
if (!isConfigured()) state.status = 'off';
const listeners = new Set();
export const getSyncState = () => state;
export function onSyncState(fn) { listeners.add(fn); return () => listeners.delete(fn); }
function emit(patch) {
  state = { ...state, ...patch };
  localStorage.setItem(STATE_KEY, JSON.stringify({ last: state.last, status: state.status, message: state.message }));
  listeners.forEach((f) => f(state));
}

// API GitHub -------------------------------------------------------------
function api(path, { method = 'GET', body, accept = 'application/vnd.github+json' } = {}) {
  const c = getConfig();
  return fetch(`https://api.github.com/repos/${encodeURIComponent(c.owner)}/${encodeURIComponent(c.repo)}/${path}`, {
    method,
    cache: 'no-store',
    headers: {
      Authorization: `Bearer ${c.token}`,
      Accept: accept,
      'X-GitHub-Api-Version': '2022-11-28',
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
}

function utf8ToB64(str) {
  const bytes = new TextEncoder().encode(str);
  return bytesToB64(bytes);
}
function bytesToB64(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
function b64ToUtf8(b64) {
  const bin = atob(b64.replace(/\s/g, ''));
  const bytes = Uint8Array.from(bin, (ch) => ch.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

async function explain(res) {
  let detail = '';
  try { detail = (await res.json()).message || ''; } catch { /* */ }
  if (res.status === 401) return 'Jeton refusé par GitHub (expiré ou mal copié).';
  if (res.status === 403) return `Accès refusé : vérifiez que le jeton a le droit « Contents : Read and write » sur ce dépôt. ${detail}`;
  if (res.status === 404) return 'Dépôt introuvable : vérifiez le propriétaire, le nom du dépôt et que le jeton y a accès.';
  return `Erreur GitHub ${res.status} ${detail}`;
}

function contentPath(p) { return `contents/${p.split('/').map(encodeURIComponent).join('/')}`; }

async function getRemote() {
  const c = getConfig();
  const res = await api(`${contentPath(c.path)}?ref=${encodeURIComponent(c.branch)}`);
  if (res.status === 404) {
    // Le fichier n'existe pas encore ; on vérifie que le dépôt, lui, existe.
    const repo = await api('');
    if (!repo.ok) throw new Error(await explain(repo));
    return null;
  }
  if (!res.ok) throw new Error(await explain(res));
  const j = await res.json();
  let text;
  if (j.content) text = b64ToUtf8(j.content);
  else {
    const raw = await api(`${contentPath(c.path)}?ref=${encodeURIComponent(c.branch)}`, { accept: 'application/vnd.github.raw+json' });
    if (!raw.ok) throw new Error(await explain(raw));
    text = await raw.text();
  }
  return { data: JSON.parse(text), sha: j.sha };
}

async function putRemote(d, sha) {
  const c = getConfig();
  const res = await api(contentPath(c.path), {
    method: 'PUT',
    body: {
      message: `Mise à jour ${new Date().toLocaleString('fr-FR')}`,
      content: utf8ToB64(JSON.stringify(d, null, 1)),
      branch: c.branch,
      ...(sha ? { sha } : {}),
    },
  });
  if (res.status === 409 || res.status === 422) { const e = new Error('conflit'); e.conflict = true; throw e; }
  if (!res.ok) throw new Error(await explain(res));
  return (await res.json()).content.sha;
}

export async function testConnection(cfg) {
  const prev = localStorage.getItem(CFG_KEY);
  localStorage.setItem(CFG_KEY, JSON.stringify(cfg));
  try {
    const res = await api('');
    if (!res.ok) throw new Error(await explain(res));
    const repo = await res.json();
    if (!repo.private) return { ok: true, warning: 'Ce dépôt est PUBLIC : vos données (locataires, loyers) seraient visibles par tous. Utilisez un dépôt privé.' };
    if (repo.permissions && !repo.permissions.push) return { ok: false, message: 'Le jeton peut lire ce dépôt mais pas y écrire.' };
    return { ok: true };
  } catch (e) {
    return { ok: false, message: e.message === 'Failed to fetch' ? 'Pas de connexion à GitHub (réseau ?).' : e.message };
  } finally {
    if (prev === null) localStorage.removeItem(CFG_KEY); else localStorage.setItem(CFG_KEY, prev);
  }
}

// Fichiers ---------------------------------------------------------------
async function uploadFile(rec) {
  const buf = new Uint8Array(await rec.blob.arrayBuffer());
  const c = getConfig();
  const res = await api(contentPath(`fichiers/${rec.id}`), {
    method: 'PUT',
    body: { message: `Fichier ${rec.id}`, content: bytesToB64(buf), branch: c.branch },
  });
  if (res.ok || res.status === 422) { await markUploaded(rec.id); return; } // 422 : déjà présent
  throw new Error(await explain(res));
}

async function uploadPending() {
  const list = await pendingUploads();
  for (const rec of list) await uploadFile(rec);
  return list.length;
}

async function fetchRemoteFile(id) {
  if (!isConfigured()) return null;
  const c = getConfig();
  const res = await api(`${contentPath(`fichiers/${id}`)}?ref=${encodeURIComponent(c.branch)}`, { accept: 'application/vnd.github.raw+json' });
  if (!res.ok) return null;
  const buf = await res.arrayBuffer();
  return new Blob([buf], { type: mimeOf(id) });
}
setRemoteFetcher(fetchRemoteFile);

async function deleteRemoteFile(id) {
  if (!isConfigured()) return;
  try {
    const c = getConfig();
    const res = await api(`${contentPath(`fichiers/${id}`)}?ref=${encodeURIComponent(c.branch)}`);
    if (!res.ok) return;
    const { sha } = await res.json();
    await api(contentPath(`fichiers/${id}`), { method: 'DELETE', body: { message: `Suppression ${id}`, sha, branch: c.branch } });
  } catch (e) { console.warn('Suppression distante impossible', e); }
}

// Synchronisation --------------------------------------------------------
let running = null;
let again = false;

export function syncNow() {
  if (!isConfigured()) return Promise.resolve();
  if (running) { again = true; return running; }
  running = (async () => {
    emit({ status: 'syncing', busy: true, message: '' });
    try {
      for (let attempt = 0; attempt < 3; attempt++) {
        const remote = await getRemote();
        const local = getData();
        const merged = remote ? mergeData(local, remote.data) : local;
        if (signature(merged) !== signature(local)) replaceAll(merged, { silent: true });
        if (!remote || signature(merged) !== signature(remote.data)) {
          try { await putRemote(merged, remote?.sha); }
          catch (e) { if (e.conflict && attempt < 2) continue; throw e; }
        }
        break;
      }
      await uploadPending();
      emit({ status: 'ok', busy: false, last: Date.now(), message: '' });
    } catch (e) {
      const msg = e.message === 'Failed to fetch' ? 'Hors ligne : les modifications restent sur cet appareil et partiront à la prochaine connexion.' : e.message;
      emit({ status: 'error', busy: false, message: msg });
    } finally {
      running = null;
      if (again) { again = false; setTimeout(syncNow, 500); }
    }
  })();
  return running;
}

const schedule = debounce(() => { if (isConfigured() && getConfig().auto) syncNow(); }, 2500);

export function initSync() {
  onLocalChange(schedule);
  onFileAdded(schedule);
  onFileDeleted((id) => deleteRemoteFile(id));
  const auto = () => isConfigured() && getConfig().auto;
  if (auto()) syncNow();
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && auto()) syncNow(); });
  window.addEventListener('online', () => { if (auto()) syncNow(); });
}
