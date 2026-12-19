import { html, render, useState, useEffect } from './lib/preact-htm.js';
import { Toasts, PdfSheet, icon, useSync } from './ui.js';
import { initSync, isConfigured } from './sync.js';
import { Accueil } from './views/accueil.js';
import { LoyersIndex, Loyers } from './views/loyers.js';
import { Depenses, DepenseForm } from './views/depenses.js';
import { Dossier, BienForm, LocataireForm } from './views/dossier.js';
import { BailDetail, BailForm, Revision, Regularisation, FinDeBail } from './views/bail.js';
import { EdlIndex, EdlNew, EdlEditor } from './views/edl.js';
import { Plus, Bilan, IRL, Parametres, Synchronisation, Sauvegarde } from './views/outils.js';
import { Emails, EnvoiSheet } from './views/envoi.js';
import { ExportComptable } from './views/comptable.js';

const ROUTES = [
  ['/', Accueil],
  ['/loyers', LoyersIndex],
  ['/loyers/:id', Loyers],
  ['/depenses', Depenses],
  ['/depense/:id', DepenseForm],
  ['/dossier', Dossier],
  ['/bien/:id', BienForm],
  ['/locataire/:id', LocataireForm],
  ['/bail/:id', BailDetail],
  ['/bail-modifier/:id', BailForm],
  ['/revision/:id', Revision],
  ['/regularisation/:id', Regularisation],
  ['/fin/:id', FinDeBail],
  ['/edl', EdlIndex],
  ['/edl/:id', EdlEditor],
  ['/edl-nouveau/:bailId/:type', EdlNew],
  ['/plus', Plus],
  ['/bilan', Bilan],
  ['/irl', IRL],
  ['/parametres', Parametres],
  ['/synchronisation', Synchronisation],
  ['/sauvegarde', Sauvegarde],
  ['/emails', Emails],
  ['/export-comptable', ExportComptable],
];

function match(path) {
  const parts = path.split('/').filter(Boolean);
  for (const [pattern, View] of ROUTES) {
    const pp = pattern.split('/').filter(Boolean);
    if (pp.length !== parts.length) continue;
    const params = {};
    if (pp.every((p, i) => (p.startsWith(':') ? ((params[p.slice(1)] = decodeURIComponent(parts[i])), true) : p === parts[i]))) return [View, params];
  }
  return [Accueil, {}];
}

const currentPath = () => (location.hash.slice(1) || '/').split('?')[0];

const TABS = [
  { href: '/', label: 'Accueil', ic: 'home', match: (p) => p === '/' },
  { href: '/loyers', label: 'Loyers', ic: 'loyers', match: (p) => p.startsWith('/loyers') },
  { href: '/depenses', label: 'Dépenses', ic: 'depenses', match: (p) => p.startsWith('/depense') },
  { href: '/dossier', label: 'Dossier', ic: 'dossier', match: (p) => /^\/(dossier|bien|locataire|bail|revision|regularisation|fin|edl)/.test(p) },
  { href: '/plus', label: 'Plus', ic: 'plus', match: (p) => /^\/(plus|bilan|irl|parametres|synchronisation|sauvegarde|emails|export-comptable)/.test(p) },
];

function SyncDot() {
  const s = useSync();
  if (!isConfigured()) return null;
  const label = { syncing: 'Synchronisation en cours', ok: 'Synchronisé', error: 'Erreur de synchronisation', idle: 'Synchronisation prête' }[s.status] || '';
  return html`<a href="#/synchronisation" class=${`syncdot s-${s.status}`} title=${label} aria-label=${label}>${icon('sync')}</a>`;
}

function App() {
  const [path, setPath] = useState(currentPath());
  useEffect(() => {
    const f = () => {
      setPath(currentPath());
      window.scrollTo(0, 0);
      document.querySelector('main h1')?.focus?.();
    };
    addEventListener('hashchange', f);
    return () => removeEventListener('hashchange', f);
  }, []);
  const [View, params] = match(path);
  return html`
    <a class="skip" href="#contenu" onClick=${(e) => { e.preventDefault(); document.getElementById('contenu')?.focus(); }}>Aller au contenu</a>
    <div class="shell">
      <nav class="tabs" aria-label="Navigation principale">
        <span class="brand" aria-hidden="true">Carnet de location</span>
        ${TABS.map((t) => html`<a href=${'#' + t.href} class=${t.match(path) ? 'on' : ''} aria-current=${t.match(path) ? 'page' : null}>${icon(t.ic)}<span>${t.label}</span></a>`)}
      </nav>
      <div class="content" id="contenu" tabindex="-1">
        <${SyncDot} />
        <${View} key=${path} ...${params} />
      </div>
    </div>
    <${PdfSheet} />
    <${EnvoiSheet} />
    <${Toasts} />`;
}

initSync();
render(html`<${App} />`, document.getElementById('app'));

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch((e) => console.warn('Service worker non installé', e));
}
