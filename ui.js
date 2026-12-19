// Composants d'interface partagés.

import { html, useState, useEffect, useRef, useMemo, useCallback } from './lib/preact-htm.js';
import { getData, subscribe } from './store.js';
import { getSyncState, onSyncState } from './sync.js';
import { getURL, saveBlob, compressImage, deleteFile } from './files.js';
import { buildPdf } from './pdf/common.js';
import { cls, eur, fmtDate, downloadBlob } from './util.js';

export { html, useState, useEffect, useRef, useMemo, useCallback };

// Données ---------------------------------------------------------------------
export function useData() {
  const [d, setD] = useState(getData());
  useEffect(() => subscribe(setD), []);
  return d;
}
export function useSync() {
  const [s, setS] = useState(getSyncState());
  useEffect(() => onSyncState(setS), []);
  return s;
}

export function go(path) { location.hash = path; }
export function back(fallback = '/') {
  if (history.length > 1 && document.referrer !== undefined && sessionStorage.getItem('gl:nav') === '1') history.back();
  else go(fallback);
}

// Formulaires -------------------------------------------------------------------
function getPath(obj, path) { return path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj); }
function setPath(obj, path, value) {
  const keys = path.split('.');
  const out = Array.isArray(obj) ? [...obj] : { ...obj };
  let cur = out;
  keys.forEach((k, i) => {
    if (i === keys.length - 1) cur[k] = value;
    else { cur[k] = Array.isArray(cur[k]) ? [...cur[k]] : { ...(cur[k] || {}) }; cur = cur[k]; }
  });
  return out;
}
export function useForm(initial) {
  const [form, setForm] = useState(initial);
  const set = useCallback((path, value) => setForm((f) => setPath(f, path, value)), []);
  const bind = (path) => ({ value: getPath(form, path) ?? '', onValue: (v) => set(path, v) });
  return [form, set, bind, setForm];
}

let fieldSeq = 0;
const useId = () => useMemo(() => `f${++fieldSeq}`, []);

export function Field({ label, hint, children, id, className }) {
  return html`<div class=${cls('field', className)}>
    ${label && html`<label for=${id}>${label}</label>`}
    ${children}
    ${hint && html`<p class="hint">${hint}</p>`}
  </div>`;
}

export function Text({ label, hint, value, onValue, type = 'text', placeholder, required, inputmode, autocomplete, className, suffix, ...rest }) {
  const id = useId();
  return html`<${Field} label=${label} hint=${hint} id=${id} className=${className}>
    <div class=${cls('input-wrap', suffix && 'has-suffix')}>
      <input id=${id} type=${type} value=${value ?? ''} placeholder=${placeholder} required=${required} inputmode=${inputmode} autocomplete=${autocomplete || 'off'}
        onInput=${(e) => onValue(e.currentTarget.value)} ...${rest} />
      ${suffix && html`<span class="suffix">${suffix}</span>`}
    </div>
  <//>`;
}
export const Money = (p) => html`<${Text} inputmode="decimal" suffix="€" ...${p} />`;
export const DateField = (p) => html`<${Text} type="date" ...${p} />`;

export function Area({ label, hint, value, onValue, rows = 3, placeholder }) {
  const id = useId();
  return html`<${Field} label=${label} hint=${hint} id=${id}>
    <textarea id=${id} rows=${rows} placeholder=${placeholder} value=${value ?? ''} onInput=${(e) => onValue(e.currentTarget.value)}></textarea>
  <//>`;
}

export function Select({ label, hint, value, onValue, options, placeholder }) {
  const id = useId();
  return html`<${Field} label=${label} hint=${hint} id=${id}>
    <select id=${id} value=${value ?? ''} onChange=${(e) => onValue(e.currentTarget.value)}>
      ${placeholder && html`<option value="">${placeholder}</option>`}
      ${options.map((o) => (typeof o === 'string' ? html`<option value=${o}>${o}</option>` : html`<option value=${o.value}>${o.label}</option>`))}
    </select>
  <//>`;
}

export function Check({ label, hint, checked, onValue }) {
  const id = useId();
  return html`<div class="check">
    <input type="checkbox" id=${id} checked=${!!checked} onChange=${(e) => onValue(e.currentTarget.checked)} />
    <label for=${id}>${label}${hint && html`<span class="hint">${hint}</span>`}</label>
  </div>`;
}

export function Seg({ label, value, onValue, options }) {
  return html`<div class="field">
    ${label && html`<span class="label">${label}</span>`}
    <div class="seg" role="radiogroup" aria-label=${label}>
      ${options.map((o) => html`<button type="button" role="radio" aria-checked=${value === o.value} class=${value === o.value ? 'on' : ''} onClick=${() => onValue(o.value)}>${o.label}</button>`)}
    </div>
  </div>`;
}

// Mise en page ------------------------------------------------------------------
export function Page({ title, sub, backTo, actions, children, wide }) {
  return html`<main class=${cls('page', wide && 'wide')}>
    <header class="page-head">
      ${backTo && html`<a class="back" href=${'#' + backTo} aria-label="Retour">${icon('back')}</a>`}
      <div class="titles">
        <h1>${title}</h1>
        ${sub && html`<p class="sub">${sub}</p>`}
      </div>
      ${actions && html`<div class="head-actions">${actions}</div>`}
    </header>
    ${children}
  </main>`;
}

export function Section({ title, aside, children, id }) {
  return html`<section class="section" id=${id}>
    ${title && html`<div class="section-head"><h2>${title}</h2>${aside}</div>`}
    ${children}
  </section>`;
}

export function Empty({ title, text, children }) {
  return html`<div class="empty"><p class="empty-title">${title}</p>${text && html`<p>${text}</p>`}${children}</div>`;
}

export function Btn({ children, onClick, variant = 'secondary', href, type = 'button', disabled, small, icon: ic, title, className }) {
  const c = cls('btn', `btn-${variant}`, small && 'btn-small', className);
  const inner = html`${ic && icon(ic)}${children && html`<span>${children}</span>`}`;
  if (href) return html`<a class=${c} href=${href} title=${title}>${inner}</a>`;
  return html`<button class=${c} type=${type} onClick=${onClick} disabled=${disabled} title=${title}>${inner}</button>`;
}

// Tampon « Payé » ------------------------------------------------------------------
const STAMP = {
  paye: { t: 'Payé', c: 'paye' },
  partiel: { t: 'Partiel', c: 'partiel' },
  retard: { t: 'Impayé', c: 'retard' },
  a_venir: { t: 'À venir', c: 'avenir' },
};
export function Stamp({ statut, date, fresh }) {
  const s = STAMP[statut];
  if (!s) return null;
  return html`<span class=${cls('tampon', s.c, fresh && 'fresh')}>
    <b>${s.t}</b>${date && html`<small>${fmtDate(date, 'jm')}</small>`}
  </span>`;
}

// Toasts -----------------------------------------------------------------------
let toasts = [];
const toastListeners = new Set();
export function toast(message, { action, onAction, tone = 'ok', duration = 4200 } = {}) {
  const id = Math.random();
  toasts = [...toasts, { id, message, action, onAction, tone }];
  toastListeners.forEach((f) => f(toasts));
  setTimeout(() => { toasts = toasts.filter((t) => t.id !== id); toastListeners.forEach((f) => f(toasts)); }, duration);
}
export function Toasts() {
  const [list, setList] = useState(toasts);
  useEffect(() => { toastListeners.add(setList); return () => toastListeners.delete(setList); }, []);
  return html`<div class="toasts" role="status" aria-live="polite">
    ${list.map((t) => html`<div class=${cls('toast', t.tone)} key=${t.id}>
      <span>${t.message}</span>
      ${t.action && html`<button onClick=${() => { t.onAction?.(); }}>${t.action}</button>`}
    </div>`)}
  </div>`;
}

// Feuille modale ----------------------------------------------------------------
export function Sheet({ open, onClose, title, children, footer }) {
  const ref = useRef();
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement;
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    document.body.classList.add('locked');
    setTimeout(() => ref.current?.querySelector('input,select,textarea,button:not(.sheet-close)')?.focus(), 60);
    return () => { document.removeEventListener('keydown', onKey); document.body.classList.remove('locked'); prev?.focus?.(); };
  }, [open]);
  if (!open) return null;
  return html`<div class="sheet-backdrop" onClick=${(e) => { if (e.target === e.currentTarget) onClose(); }}>
    <div class="sheet" role="dialog" aria-modal="true" aria-label=${title} ref=${ref}>
      <div class="sheet-head"><h2>${title}</h2><button class="sheet-close" onClick=${onClose} aria-label="Fermer">${icon('close')}</button></div>
      <div class="sheet-body">${children}</div>
      ${footer && html`<div class="sheet-foot">${footer}</div>`}
    </div>
  </div>`;
}

// PDF : génération puis choix Ouvrir / Partager / Télécharger ---------------------
let pdfState = null;
const pdfListeners = new Set();
function setPdfState(s) { pdfState = s; pdfListeners.forEach((f) => f(s)); }

export async function makePdf(build, filename, { shareText } = {}) {
  setPdfState({ loading: true, filename });
  try {
    const def = await build();
    const blob = await buildPdf(def);
    setPdfState({ blob, filename, shareText });
    return blob;
  } catch (e) {
    console.error(e);
    setPdfState(null);
    toast(`Le PDF n'a pas pu être créé : ${e.message}`, { tone: 'err' });
    return null;
  }
}

export function PdfSheet() {
  const [s, setS] = useState(pdfState);
  useEffect(() => { pdfListeners.add(setS); return () => pdfListeners.delete(setS); }, []);
  if (!s) return null;
  const close = () => setPdfState(null);
  if (s.loading) return html`<div class="sheet-backdrop"><div class="sheet sheet-mini"><p class="loading">Préparation du PDF…</p></div></div>`;
  const file = new File([s.blob], s.filename, { type: 'application/pdf' });
  const canShare = !!(navigator.canShare && navigator.canShare({ files: [file] }));
  const open = () => { const url = URL.createObjectURL(s.blob); window.open(url, '_blank'); setTimeout(() => URL.revokeObjectURL(url), 60000); };
  const share = async () => {
    try { await navigator.share({ files: [file], title: s.filename, text: s.shareText || '' }); close(); }
    catch (e) { if (e.name !== 'AbortError') toast('Partage impossible sur cet appareil', { tone: 'err' }); }
  };
  return html`<${Sheet} open=${true} onClose=${close} title="PDF prêt">
    <p class="pdf-name">${icon('file')} ${s.filename}</p>
    <div class="stack-btns">
      ${canShare && html`<${Btn} variant="primary" icon="share" onClick=${share}>Envoyer (mail, WhatsApp…)<//>`}
      <${Btn} icon="eye" onClick=${open}>Ouvrir<//>
      <${Btn} icon="download" onClick=${() => { downloadBlob(s.blob, s.filename); close(); }}>Télécharger<//>
    </div>
  <//>`;
}

// Signature à l'écran -------------------------------------------------------------
export function SignaturePad({ label, value, onValue, name }) {
  const canvas = useRef();
  const drawing = useRef(false);
  const dirty = useRef(false);
  const [editing, setEditing] = useState(!value);

  useEffect(() => {
    if (!editing) return;
    const c = canvas.current;
    const ratio = window.devicePixelRatio || 1;
    const rect = c.getBoundingClientRect();
    c.width = rect.width * ratio; c.height = rect.height * ratio;
    const ctx = c.getContext('2d');
    ctx.scale(ratio, ratio);
    ctx.lineWidth = 2.2; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#1B2436';
    let last = null;
    const pos = (e) => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    const down = (e) => { e.preventDefault(); c.setPointerCapture(e.pointerId); drawing.current = true; last = pos(e); ctx.beginPath(); ctx.arc(last[0], last[1], 1, 0, Math.PI * 2); ctx.fillStyle = '#1B2436'; ctx.fill(); dirty.current = true; };
    const move = (e) => { if (!drawing.current) return; e.preventDefault(); const p = pos(e); ctx.beginPath(); ctx.moveTo(last[0], last[1]); ctx.lineTo(p[0], p[1]); ctx.stroke(); last = p; };
    const up = () => { drawing.current = false; };
    c.addEventListener('pointerdown', down); c.addEventListener('pointermove', move);
    c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
    return () => { c.removeEventListener('pointerdown', down); c.removeEventListener('pointermove', move); c.removeEventListener('pointerup', up); c.removeEventListener('pointercancel', up); };
  }, [editing]);

  const clear = () => { const c = canvas.current; c.getContext('2d').clearRect(0, 0, c.width, c.height); dirty.current = false; };
  const save = () => {
    if (!dirty.current) { toast('Signez dans le cadre avant de valider', { tone: 'err' }); return; }
    onValue(canvas.current.toDataURL('image/png'));
    setEditing(false);
  };

  return html`<div class="sigpad">
    <div class="sigpad-head"><span class="label">${label}</span>${name && html`<span class="muted">${name}</span>`}</div>
    ${editing
      ? html`<canvas ref=${canvas} class="sigpad-canvas" aria-label=${`Zone de signature : ${label}`}></canvas>
        <div class="row-btns"><${Btn} small onClick=${clear}>Effacer<//><${Btn} small variant="primary" onClick=${save}>Valider la signature<//></div>`
      : html`<img src=${value} alt=${`Signature : ${label}`} class="sigpad-img" />
        <div class="row-btns"><${Btn} small onClick=${() => { onValue(null); setEditing(true); dirty.current = false; }}>Refaire<//></div>`}
  </div>`;
}

// Fichiers et photos ---------------------------------------------------------------
export function useFileURL(id) {
  const [url, setUrl] = useState(null);
  const [err, setErr] = useState(false);
  useEffect(() => {
    let ok = true;
    setUrl(null); setErr(false);
    if (id) getURL(id).then((u) => { if (ok) { setUrl(u); setErr(!u); } }).catch(() => ok && setErr(true));
    return () => { ok = false; };
  }, [id]);
  return [url, err];
}

export function Thumb({ id, onOpen, onDelete }) {
  const [url, err] = useFileURL(id);
  return html`<div class="thumb">
    ${url ? html`<button class="thumb-img" onClick=${() => onOpen?.(url)} aria-label="Agrandir la photo"><img src=${url} alt="" loading="lazy" /></button>`
      : html`<span class="thumb-ph">${err ? 'Introuvable' : '…'}</span>`}
    ${onDelete && html`<button class="thumb-del" onClick=${onDelete} aria-label="Supprimer la photo">${icon('close')}</button>`}
  </div>`;
}

export function Photos({ ids = [], onChange, label = 'Photos' }) {
  const input = useRef();
  const [busy, setBusy] = useState(false);
  const [zoom, setZoom] = useState(null);
  const add = async (e) => {
    const files = [...e.currentTarget.files];
    e.currentTarget.value = '';
    if (!files.length) return;
    setBusy(true);
    try {
      const out = [];
      for (const f of files) out.push(await saveBlob(await compressImage(f), { name: f.name }));
      onChange([...ids, ...out]);
    } catch (err) { toast(`Photo non enregistrée : ${err.message}`, { tone: 'err' }); }
    setBusy(false);
  };
  const del = async (id) => {
    if (!confirm('Supprimer cette photo ?')) return;
    onChange(ids.filter((x) => x !== id));
    deleteFile(id);
  };
  return html`<div class="photos">
    ${ids.map((id) => html`<${Thumb} key=${id} id=${id} onOpen=${setZoom} onDelete=${() => del(id)} />`)}
    <button class="photo-add" onClick=${() => input.current.click()} disabled=${busy} aria-label=${`Ajouter : ${label}`}>
      ${icon('camera')}<span>${busy ? '…' : ids.length ? 'Ajouter' : label}</span>
    </button>
    <input ref=${input} type="file" accept="image/*" capture="environment" multiple hidden onChange=${add} />
    ${zoom && html`<div class="lightbox" onClick=${() => setZoom(null)}><img src=${zoom} alt="" /></div>`}
  </div>`;
}

// Joindre un fichier (PDF ou photo) : justificatifs, bail signé
export function Attach({ id, onChange, label = 'Joindre un justificatif', accept = 'image/*,application/pdf' }) {
  const input = useRef();
  const [url] = useFileURL(id);
  const [busy, setBusy] = useState(false);
  const pick = async (e) => {
    const f = e.currentTarget.files[0];
    e.currentTarget.value = '';
    if (!f) return;
    setBusy(true);
    try {
      const blob = f.type.startsWith('image/') ? await compressImage(f, 2000, 0.8) : f;
      const nid = await saveBlob(blob, { name: f.name });
      if (id) deleteFile(id);
      onChange(nid);
    } catch (err) { toast(`Fichier non enregistré : ${err.message}`, { tone: 'err' }); }
    setBusy(false);
  };
  return html`<div class="attach">
    ${id
      ? html`<a class="attach-file" href=${url || '#'} target="_blank" rel="noopener">${icon('file')}<span>${id.endsWith('.pdf') ? 'Document PDF' : 'Photo'} joint${id.endsWith('.pdf') ? '' : 'e'}</span></a>
        <${Btn} small onClick=${() => input.current.click()}>Remplacer<//>
        <${Btn} small variant="ghost" onClick=${() => { if (confirm('Retirer ce fichier ?')) { deleteFile(id); onChange(null); } }}>Retirer<//>`
      : html`<${Btn} icon="clip" onClick=${() => input.current.click()} disabled=${busy}>${busy ? 'Enregistrement…' : label}<//>`}
    <input ref=${input} type="file" accept=${accept} hidden onChange=${pick} />
  </div>`;
}

// Petites aides d'affichage -----------------------------------------------------------
export const M = ({ v, sign }) => html`<span class="num">${sign && v > 0 ? '+' : ''}${eur(v)}</span>`;

export function Row({ href, onClick, title, sub, right, rightSub, tone, children }) {
  const inner = html`
    <div class="row-main"><span class="row-title">${title}</span>${sub && html`<span class="row-sub">${sub}</span>`}${children}</div>
    ${(right || rightSub) && html`<div class="row-right">${right && html`<span class="row-value">${right}</span>`}${rightSub && html`<span class="row-sub">${rightSub}</span>`}</div>`}
    ${(href || onClick) && html`<span class="row-chev">${icon('chev')}</span>`}`;
  const c = cls('row', tone && `tone-${tone}`, (href || onClick) && 'row-link');
  if (href) return html`<a class=${c} href=${href}>${inner}</a>`;
  if (onClick) return html`<button class=${c} onClick=${onClick}>${inner}</button>`;
  return html`<div class=${c}>${inner}</div>`;
}

// Icônes (traits simples) -------------------------------------------------------------
const P = {
  home: 'M3 10.5 12 3l9 7.5M5.5 9v11h13V9',
  loyers: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6',
  depenses: 'M3 7h18v12H3zM3 11h18M7 15h3',
  dossier: 'M3 6h7l2 2h9v11H3z',
  plus: 'M5 12h.01M12 12h.01M19 12h.01',
  add: 'M12 5v14M5 12h14',
  back: 'M15 5l-7 7 7 7',
  chev: 'M9 6l6 6-6 6',
  close: 'M6 6l12 12M18 6 6 18',
  camera: 'M4 8h3l2-3h6l2 3h3v11H4zM12 17a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z',
  file: 'M7 3h7l4 4v14H7zM14 3v4h4',
  share: 'M12 15V4M8 8l4-4 4 4M5 13v7h14v-7',
  download: 'M12 4v11M8 11l4 4 4-4M5 20h14',
  eye: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  clip: 'M20 11.5 12 19.5a5 5 0 0 1-7-7l8.5-8.5a3.3 3.3 0 0 1 4.7 4.7L9.7 17.2a1.7 1.7 0 0 1-2.4-2.4L15 7',
  sync: 'M4 12a8 8 0 0 1 14-5.3M20 12a8 8 0 0 1-14 5.3M18 3v4h-4M6 21v-4h4',
  trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
  edit: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4',
  sign: 'M3 17c3 0 4-6 6-6s1 6 3 6 3-3 5-3 2 2 4 2M3 21h18',
  key: 'M14 10a4 4 0 1 0-3.5 4L4 20.5V22h3v-2h2v-2h2l1.5-1.5A4 4 0 0 0 14 10z',
  check: 'M5 12.5 10 17 19 7',
};
export function icon(name) {
  const d = P[name];
  if (!d) return null;
  return html`<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d=${d} /></svg>`;
}
