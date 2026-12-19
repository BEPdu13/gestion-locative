// Préparation des e-mails : modèles de message, brouillon Gmail avec pièce jointe,
// ou ouverture de la messagerie du téléphone. Rien n'est envoyé automatiquement :
// l'envoi se valide toujours à la main.

import { getData } from './store.js';
import { downloadBlob } from './util.js';

export const MODELES_DEFAUT = {
  quittance: {
    objet: 'Quittance de loyer – {periode}',
    corps: 'Bonjour {prenom},\n\nVous trouverez ci-joint la quittance de loyer de {periode} pour le logement situé {adresse}, d’un montant de {montant}.\n\nBien cordialement,\n{bailleur}',
  },
  recu: {
    objet: 'Reçu de paiement – {periode}',
    corps: 'Bonjour {prenom},\n\nJ’ai bien reçu votre paiement de {montant_recu} pour le loyer de {periode}. Il reste {reste} à régler. Vous trouverez ci-joint le reçu correspondant ; la quittance vous sera adressée après le règlement complet.\n\nBien cordialement,\n{bailleur}',
  },
  comptable: {
    objet: 'Location meublée – éléments comptables {annee}',
    corps: 'Bonjour,\n\nVous trouverez ci-joint les éléments de l’année {annee} pour la location meublée ({bien}) : journal des recettes et des dépenses, synthèse par compte, registre des immobilisations, état des loyers et justificatifs.\n\nRecettes encaissées : {recettes}\nDépenses payées : {depenses}\n\nBien cordialement,\n{bailleur}',
  },
};
export const VARIABLES = {
  quittance: ['prenom', 'nom', 'periode', 'montant', 'date_paiement', 'adresse', 'bailleur'],
  recu: ['prenom', 'nom', 'periode', 'montant_recu', 'reste', 'adresse', 'bailleur'],
  comptable: ['annee', 'bien', 'recettes', 'depenses', 'bailleur'],
};

export function modele(type) {
  const perso = getData().reglages?.modeles?.[type] || {};
  return { objet: perso.objet || MODELES_DEFAUT[type].objet, corps: perso.corps || MODELES_DEFAUT[type].corps };
}
export const remplir = (tpl, vars) => tpl.replace(/\{(\w+)\}/g, (m, k) => (vars[k] != null && vars[k] !== '' ? String(vars[k]) : m));

// MIME ------------------------------------------------------------------------
function b64(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
const wrap = (s) => s.replace(/.{1,76}/g, '$&\r\n');
const enc = (s) => new TextEncoder().encode(s);
const entete = (s) => (/^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${b64(enc(s))}?=`);
const nomFichier = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w.\- ]/g, '_');

export async function construireMime({ to, objet, corps, pieces = [] }) {
  const sep = `gl_${Math.random().toString(36).slice(2)}`;
  let m = '';
  if (to) m += `To: ${to}\r\n`;
  m += `Subject: ${entete(objet)}\r\nMIME-Version: 1.0\r\nContent-Type: multipart/mixed; boundary="${sep}"\r\n\r\n`;
  m += `--${sep}\r\nContent-Type: text/plain; charset="UTF-8"\r\nContent-Transfer-Encoding: base64\r\n\r\n${wrap(b64(enc(corps)))}`;
  for (const p of pieces) {
    const nom = nomFichier(p.nom);
    const bytes = new Uint8Array(await p.blob.arrayBuffer());
    m += `--${sep}\r\nContent-Type: ${p.type}; name="${nom}"\r\nContent-Disposition: attachment; filename="${nom}"\r\nContent-Transfer-Encoding: base64\r\n\r\n${wrap(b64(bytes))}`;
  }
  return `${m}--${sep}--\r\n`;
}

// Gmail ------------------------------------------------------------------------
const SCOPE = 'https://www.googleapis.com/auth/gmail.compose';
let gis = null;
let jeton = null;
try {
  const j = JSON.parse(sessionStorage.getItem('gl:gmail') || 'null');
  if (j && j.exp > Date.now()) jeton = j;
} catch { /* */ }

export const gmailConfigure = () => !!getData().reglages?.gmailClientId;

export function chargerGoogle() {
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  gis ||= new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.onload = res;
    s.onerror = () => { gis = null; rej(new Error('Connexion Google indisponible (réseau ?)')); };
    document.head.append(s);
  });
  return gis;
}

// À appeler directement dans le clic : la fenêtre de connexion Google doit s'ouvrir
// pendant le geste de l'utilisateur, sinon le navigateur la bloque.
export function demanderAccesGmail() {
  if (jeton && jeton.exp > Date.now() + 60000) return Promise.resolve(jeton.token);
  return new Promise((res, rej) => {
    if (!window.google?.accounts?.oauth2) { rej(new Error('La connexion Google se charge encore, réessayez dans un instant.')); chargerGoogle().catch(() => {}); return; }
    const r = getData().reglages || {};
    const client = window.google.accounts.oauth2.initTokenClient({
      client_id: r.gmailClientId,
      scope: SCOPE,
      login_hint: r.gmailAdresse || undefined,
      callback: (rep) => {
        if (rep.error) { rej(new Error(rep.error_description || rep.error)); return; }
        jeton = { token: rep.access_token, exp: Date.now() + (Number(rep.expires_in) || 3600) * 1000 };
        sessionStorage.setItem('gl:gmail', JSON.stringify(jeton));
        res(jeton.token);
      },
      error_callback: (e) => rej(new Error(e?.type === 'popup_closed' ? 'Fenêtre de connexion Google fermée.' : e?.type === 'popup_failed_to_open' ? 'Le navigateur a bloqué la fenêtre de connexion Google.' : (e?.message || 'Connexion Google refusée.'))),
    });
    client.requestAccessToken();
  });
}

function oublierJeton() { jeton = null; sessionStorage.removeItem('gl:gmail'); }

export async function creerBrouillonGmail(acces, mime) {
  const token = await acces;
  const res = await fetch('https://gmail.googleapis.com/upload/gmail/v1/users/me/drafts?uploadType=media', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'message/rfc822' },
    body: mime,
  });
  if (res.status === 401) { oublierJeton(); throw new Error('Session Google expirée : cliquez à nouveau.'); }
  if (!res.ok) {
    let msg = '';
    try { msg = (await res.json()).error?.message || ''; } catch { /* */ }
    if (res.status === 403) msg = `${msg} Vérifiez que l’API Gmail est activée dans votre projet Google Cloud.`;
    throw new Error(`Gmail a refusé le brouillon (${res.status}). ${msg}`.trim());
  }
  const d = await res.json();
  return { draftId: d.id, messageId: d.message?.id };
}

export async function profilGmail(acces) {
  const token = await acces;
  const res = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/profile', { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) { if (res.status === 401) oublierJeton(); throw new Error(`Accès Gmail refusé (${res.status})`); }
  return res.json();
}

export function lienBrouillon(messageId) {
  const a = getData().reglages?.gmailAdresse;
  const base = a ? `https://mail.google.com/mail/?authuser=${encodeURIComponent(a)}` : 'https://mail.google.com/mail/u/0/';
  return messageId ? `${base}#drafts?compose=${messageId}` : `${base}#drafts`;
}

// Messagerie de l'appareil (sans Gmail) --------------------------------------------
// Téléphone : feuille de partage avec la pièce jointe (l'adresse est copiée).
// Ordinateur : la pièce jointe est téléchargée et la messagerie s'ouvre pré-remplie.
export function peutPartager(pieces) {
  try {
    const files = pieces.map((p) => new File([p.blob], p.nom, { type: p.type }));
    return !!navigator.canShare?.({ files });
  } catch { return false; }
}

export async function ouvrirMessagerie({ to, objet, corps, pieces }) {
  if (peutPartager(pieces)) {
    if (to) navigator.clipboard?.writeText(to).catch(() => {});
    const files = pieces.map((p) => new File([p.blob], p.nom, { type: p.type }));
    await navigator.share({ files, title: objet, text: corps });
    return 'partage';
  }
  pieces.forEach((p) => downloadBlob(p.blob, p.nom));
  const dest = (to || '').split(/[,;]\s*/).filter(Boolean).map(encodeURIComponent).join(',');
  window.location.href = `mailto:${dest}?subject=${encodeURIComponent(objet)}&body=${encodeURIComponent(corps)}`;
  return 'mailto';
}
