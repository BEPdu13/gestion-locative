import { html, useState, useRef, useData, useSync, Page, Section, Row, Btn, Empty, Select, Money, DateField, Text, Area, Check, SignaturePad, useForm, toast, go, makePdf, icon } from '../ui.js';
import { upsert, removeRec, setObject, getData, replaceAll, mergeData, resetLocal, emptyData } from '../store.js';
import { bilan, tableIRL, irlLabel, irlAttendu } from '../calc.js';
import { IRL_SOURCE, categorie } from '../referentiel.js';
import { today, eur, fmtDate, num, parseNum, downloadBlob, periodLabel } from '../util.js';
import { docBilan } from '../pdf/documents.js';
import { getConfig, setConfig, testConnection, syncNow, isConfigured } from '../sync.js';
import { allRecs, putRec, blobToDataURL } from '../files.js';
import { chargerExemple, retirerExemple, aExemple } from '../demo.js';

export const VERSION = '1.3.3';

export function Plus() {
  const data = useData();
  const sync = useSync();
  return html`<${Page} title="Plus">
    <div class="registre">
      <${Row} href="#/bilan" title="Bilan annuel" sub="Recettes, dépenses, repères micro-BIC et réel" />
      <${Row} href="#/export-comptable" title="Export pour le comptable" sub="Journal, synthèse par compte, immobilisations, justificatifs" />
      <${Row} href="#/emails" title="E-mails et envoi des quittances" sub=${data.reglages?.gmailClientId ? 'Brouillons Gmail activés' : 'Mails types, comptable, connexion Gmail'} />
      <${Row} href="#/irl" title="Indices IRL" sub=${`Dernier enregistré : ${irlLabel(tableIRL(data)[0]?.id)}`} />
      <${Row} href="#/edl" title="États des lieux" />
      <${Row} href="#/parametres" title="Vos coordonnées et signature" sub=${data.bailleur?.nom || 'À compléter'} tone=${data.bailleur?.nom ? '' : 'action'} />
      <${Row} href="#/synchronisation" title="Synchronisation GitHub" sub=${isConfigured() ? (sync.status === 'error' ? 'Erreur : voir le détail' : sync.last ? `Synchronisé le ${new Date(sync.last).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}` : 'Configurée') : 'Données sur cet appareil uniquement'} tone=${sync.status === 'error' ? 'urgent' : isConfigured() ? '' : 'action'} />
      <${Row} href="#/sauvegarde" title="Sauvegarde, import et exemple" />
    </div>
    <p class="muted small about">Gestion locative ${VERSION} · données stockées sur votre appareil${isConfigured() ? ' et dans votre dépôt GitHub privé' : ''}.</p>
  <//>`;
}

// Bilan annuel ------------------------------------------------------------------------
export function Bilan() {
  const data = useData();
  const annees = [...new Set([today().slice(0, 4), ...data.paiements.map((p) => (p.date || '').slice(0, 4)), ...data.depenses.map((d) => (d.date || '').slice(0, 4))])].filter(Boolean).sort().reverse();
  const [annee, setAnnee] = useState(annees[annees[0] === today().slice(0, 4) && Number(today().slice(5, 7)) < 6 && annees[1] ? 1 : 0]);
  const [bien, setBien] = useState('');
  const bl = bilan(data, Number(annee), bien || null);
  const nomBien = bien ? data.biens.find((b) => b.id === bien)?.nom : data.biens.length === 1 ? data.biens[0].nom : 'Tous les logements';
  const csv = () => {
    const lignes = [['Type', 'Date', 'Période', 'Catégorie', 'Libellé', 'Montant', 'Récupérable', 'Logement']];
    const baux = new Map(data.baux.map((b) => [b.id, b]));
    for (const p of data.paiements.filter((x) => (x.date || '').startsWith(annee))) {
      const b = baux.get(p.bailId);
      if (bien && b?.bienId !== bien) continue;
      lignes.push(['Recette', p.date, p.periode, 'Loyer et charges', p.mode || '', String(p.montant).replace('.', ','), '', data.biens.find((x) => x.id === b?.bienId)?.nom || '']);
    }
    for (const d of bl.deps) lignes.push(['Dépense', d.date, '', categorie(d.categorie).label, d.libelle || '', String(d.montant).replace('.', ','), d.recuperable ? 'oui' : 'non', data.biens.find((x) => x.id === d.bienId)?.nom || '']);
    const txt = '\ufeff' + lignes.map((l) => l.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(';')).join('\r\n');
    downloadBlob(new Blob([txt], { type: 'text/csv;charset=utf-8' }), `gestion-locative-${annee}.csv`);
  };
  const maxMois = Math.max(1, ...bl.mois.map((m) => Math.max(m.encaisse, m.depenses)));
  return html`<${Page} title=${`Bilan ${annee}`} sub=${nomBien} backTo="/plus"
    actions=${html`<${Btn} small icon="file" onClick=${() => makePdf(() => docBilan(data, bl, nomBien), `bilan-${annee}.pdf`)}>PDF<//>`}>
    <div class="filters">
      <${Select} label="Année" value=${annee} onValue=${setAnnee} options=${annees} />
      ${data.biens.length > 1 && html`<${Select} label="Logement" value=${bien} onValue=${setBien} placeholder="Tous" options=${data.biens.map((b) => ({ value: b.id, label: b.nom }))} />`}
    </div>
    <dl class="chiffres">
      <div><dt>Recettes</dt><dd class="num">${eur(bl.recettes, { decimals: false })}</dd></div>
      <div><dt>Dépenses</dt><dd class="num">${eur(bl.totalDepenses, { decimals: false })}</dd></div>
      <div><dt>Solde</dt><dd class=${bl.cash < 0 ? 'num neg' : 'num'}>${eur(bl.cash, { decimals: false })}</dd></div>
    </dl>
    <${Section} title="Recettes encaissées">
      <div class="registre">
        <${Row} title="Loyers hors charges" right=${eur(bl.loyers)} />
        <${Row} title="Charges" right=${eur(bl.charges)} />
        ${bl.regul !== 0 && html`<${Row} title="Régularisation des charges" sub=${bl.regul < 0 ? 'Trop-perçu remboursé' : 'Solde réglé par le locataire'} right=${eur(bl.regul)} />`}
        ${bl.retenues !== 0 && html`<${Row} title="Retenues sur dépôt de garantie" right=${eur(bl.retenues)} />`}
        <${Row} title="Total" right=${html`<b>${eur(bl.recettes)}</b>`} />
      </div>
    <//>
    <${Section} title="Dépenses par catégorie">
      ${!bl.parCategorie.length ? html`<p class="muted">Aucune dépense enregistrée en ${annee}.</p>` : html`<div class="registre">
        ${bl.parCategorie.map((c) => html`<${Row} key=${c.id} title=${c.label} sub=${{ deductible: 'Déductible au réel', amortissable: 'À amortir au réel', non: 'Non déductible' }[c.fisc]} right=${eur(c.total)} />`)}
      </div>`}
    <//>
    <${Section} title="Repères fiscaux (LMNP)">
      <div class="registre">
        <${Row} title="Micro-BIC possible" sub=${`Recettes jusqu’à ${eur(bl.micro.plafond, { decimals: false })}`} right=${bl.micro.eligible ? 'Oui' : 'Non'} />
        <${Row} title="Micro-BIC : base imposable" sub="Après abattement forfaitaire de 50 %" right=${eur(bl.micro.imposable)} />
        <${Row} title="Réel : résultat avant amortissements" sub="Recettes moins charges déductibles" right=${eur(bl.reel.resultatAvantAmortissements)} />
        <${Row} title="Dépenses à amortir" sub="Mobilier, travaux d’amélioration" right=${eur(bl.amortissables)} />
      </div>
      <p class="hint">Repères de gestion calculés sur les sommes encaissées et payées dans l’année. Les amortissements et déficits reportables ne sont pas calculés ici.</p>
    <//>
    <${Section} title="Mois par mois">
      <table class="tbl">
        <thead><tr><th>Mois</th><th class="r">Encaissé</th><th class="r">Dépenses</th></tr></thead>
        <tbody>${bl.mois.map((m, i) => html`<tr><td>${periodLabel(`${annee}-${String(i + 1).padStart(2, '0')}`, { cap: true })}</td><td class="r num">${eur(m.encaisse)}</td><td class="r num">${eur(m.depenses)}</td></tr>`)}</tbody>
      </table>
      <div class="row-btns"><${Btn} small icon="download" onClick=${csv}>Liste simple (CSV)<//><${Btn} small variant="primary" href="#/export-comptable">Dossier complet pour le comptable<//></div>
    <//>
  <//>`;
}

// Indices IRL ---------------------------------------------------------------------------
export function IRL() {
  const data = useData();
  const table = tableIRL(data);
  const att = irlAttendu();
  const [annee, setAnnee] = useState(att ? att.slice(0, 4) : today().slice(0, 4));
  const [trim, setTrim] = useState(att ? att.slice(-1) : '1');
  const [valeur, setValeur] = useState('');
  const ajouter = () => {
    const v = parseNum(valeur);
    if (!(v > 100 && v < 400)) return toast('Valeur improbable : vérifiez sur le site de l’INSEE', { tone: 'err' });
    upsert('irl', { id: `${annee}-T${trim}`, valeur: v });
    setValeur('');
    toast(`IRL du ${irlLabel(`${annee}-T${trim}`)} enregistré`);
  };
  const manque = att && !table.some((r) => r.id === att);
  return html`<${Page} title="Indices de référence des loyers" sub="France métropolitaine, source INSEE" backTo="/plus">
    ${manque && html`<p class="banner">L’IRL du ${irlLabel(att)} est normalement publié : ajoutez-le ci-dessous.</p>`}
    <${Section} title="Ajouter un indice">
      <div class="grid3">
        <${Text} label="Année" value=${annee} onValue=${setAnnee} inputmode="numeric" />
        <${Select} label="Trimestre" value=${trim} onValue=${setTrim} options=${[{ value: '1', label: '1er' }, { value: '2', label: '2e' }, { value: '3', label: '3e' }, { value: '4', label: '4e' }]} />
        <${Text} label="Valeur" value=${valeur} onValue=${setValeur} inputmode="decimal" placeholder="148,06" />
      </div>
      <div class="row-btns"><${Btn} variant="primary" onClick=${ajouter}>Enregistrer l’indice<//><a class="link" href=${IRL_SOURCE} target="_blank" rel="noopener">Voir la série sur insee.fr</a></div>
      <p class="hint">Publications : mi-janvier (4e trimestre), mi-avril (1er), mi-juillet (2e), mi-octobre (3e).</p>
    <//>
    <${Section} title="Valeurs">
      <table class="tbl">
        <thead><tr><th>Trimestre</th><th class="r">IRL</th><th class="r">Sur un an</th><th></th></tr></thead>
        <tbody>${table.map((r) => {
          const [y, t] = r.id.split('-T');
          const prev = table.find((x) => x.id === `${Number(y) - 1}-T${t}`);
          return html`<tr key=${r.id}><td>${irlLabel(r.id)}</td><td class="r num">${num(r.valeur)}</td><td class="r num">${prev ? `${r.valeur >= prev.valeur ? '+' : ''}${num((r.valeur / prev.valeur - 1) * 100)} %` : ''}</td>
            <td class="r">${!r.defaut && html`<button class="icon-btn" onClick=${() => removeRec('irl', r.id)} aria-label="Supprimer">${icon('trash')}</button>`}</td></tr>`;
        })}</tbody>
      </table>
    <//>
  <//>`;
}

// Coordonnées du bailleur ----------------------------------------------------------------------
export function Parametres() {
  const data = useData();
  const [f, set, bind] = useForm({ ...data.bailleur });
  const [lien, setLien] = useState(data.reglages?.lienSignature || '');
  const save = () => {
    const { maj, ...rest } = f;
    setObject('bailleur', { ...rest, demo: false });
    setObject('reglages', { lienSignature: lien.trim() });
    toast('Coordonnées enregistrées');
    if (!data.biens.length) go('/');
  };
  return html`<${Page} title="Vos coordonnées" sub="Reprises sur les quittances, le bail et les courriers" backTo="/plus">
    <div class="form">
      <fieldset><legend>Bailleur</legend>
        <${Text} label="Nom et prénom" ...${bind('nom')} autocomplete="name" />
        <${Area} label="Adresse" ...${bind('adresse')} rows=${2} />
        <${Text} label="Ville (pour « Fait à… »)" ...${bind('ville')} />
        <div class="grid2"><${Text} label="E-mail" type="email" ...${bind('email')} /><${Text} label="Téléphone" type="tel" ...${bind('tel')} /></div>
      </fieldset>
      <fieldset><legend>Paiement par virement (facultatif)</legend>
        <${Text} label="IBAN" ...${bind('iban')} hint="Affiché sur les avis d’échéance, les relances et le bail." />
        <${Text} label="BIC" ...${bind('bic')} />
      </fieldset>
      <fieldset><legend>Signature manuscrite</legend>
        <p class="hint">Apposée sur vos quittances et courriers. Tracez-la une fois, au doigt.</p>
        <${SignaturePad} label="Votre signature" value=${f.signature} onValue=${(v) => set('signature', v)} />
      </fieldset>
      <fieldset><legend>Signature électronique du bail</legend>
        <${Text} label="Lien vers votre compte Yousign / Youtrust" value=${lien} onValue=${setLien} placeholder="https://youtrust.com/fr-fr" />
      </fieldset>
      <div class="form-actions"><${Btn} variant="primary" onClick=${save}>Enregistrer<//></div>
    </div>
  <//>`;
}

// Synchronisation GitHub -------------------------------------------------------------------------
export function Synchronisation() {
  const sync = useSync();
  const [f, set, bind] = useForm({ owner: '', repo: '', branch: 'main', token: '', auto: true, ...getConfig() });
  const [test, setTest] = useState(null);
  const [busy, setBusy] = useState(false);
  const tester = async () => {
    setBusy(true);
    const r = await testConnection({ ...f, owner: f.owner.trim(), repo: f.repo.trim(), token: f.token.trim() });
    setTest(r); setBusy(false);
  };
  const enregistrer = async () => {
    const cfg = { ...f, owner: f.owner.trim(), repo: f.repo.trim(), token: f.token.trim(), branch: f.branch.trim() || 'main' };
    setBusy(true);
    const r = await testConnection(cfg);
    setTest(r);
    if (!r.ok) { setBusy(false); return; }
    setConfig(cfg);
    await syncNow();
    setBusy(false);
    toast('Synchronisation activée');
  };
  const deconnecter = () => {
    if (!confirm('Retirer le jeton de cet appareil ? Vos données restent sur l’appareil et dans GitHub.')) return;
    setConfig({ ...getConfig(), token: '' });
    set('token', '');
    setTest(null);
  };
  const etat = { off: 'Désactivée', idle: 'Prête', syncing: 'Synchronisation…', ok: 'À jour', error: 'Erreur' }[sync.status] || '';
  return html`<${Page} title="Synchronisation GitHub" sub="Pour retrouver vos données sur le téléphone et l’ordinateur" backTo="/plus">
    ${isConfigured() && html`<div class=${`banner ${sync.status === 'error' ? 'urgent' : 'ok'}`}>
      <p><b>${etat}</b>${sync.last ? ` · dernière synchronisation le ${new Date(sync.last).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}` : ''}${sync.message ? html`<br />${sync.message}` : ''}</p>
      <${Btn} small icon="sync" onClick=${() => syncNow()} disabled=${sync.busy}>Synchroniser<//>
    </div>`}
    <div class="form">
      <ol class="steps">
        <li>Créez sur GitHub un dépôt <b>privé</b> pour les données (par exemple <code>gestion-locative-donnees</code>). Il doit rester distinct du dépôt public qui héberge l’application.</li>
        <li>Créez un jeton d’accès « fine-grained » limité à ce seul dépôt, avec la permission <b>Contents : Read and write</b>. <a class="link" href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">Créer le jeton</a></li>
        <li>Saisissez les informations ci-dessous sur chaque appareil (téléphone, ordinateur).</li>
      </ol>
      <div class="grid2"><${Text} label="Compte GitHub (propriétaire)" ...${bind('owner')} placeholder="mon-compte" autocapitalize="off" /><${Text} label="Dépôt des données" ...${bind('repo')} placeholder="gestion-locative-donnees" autocapitalize="off" /></div>
      <${Text} label="Jeton d’accès" type="password" ...${bind('token')} placeholder="github_pat_…" hint="Il reste sur cet appareil et n’est jamais envoyé ailleurs qu’à GitHub." autocapitalize="off" />
      <${Text} label="Branche" ...${bind('branch')} />
      <${Check} label="Synchroniser automatiquement à chaque modification" checked=${f.auto} onValue=${(v) => set('auto', v)} />
      ${test && html`<p class=${`banner ${test.ok ? (test.warning ? 'urgent' : 'ok') : 'urgent'}`}>${test.ok ? (test.warning || 'Connexion réussie : le dépôt est privé et accessible en écriture.') : test.message}</p>`}
      <div class="form-actions">
        <${Btn} variant="primary" onClick=${enregistrer} disabled=${busy || !f.owner || !f.repo || !f.token}>${busy ? 'Vérification…' : 'Enregistrer et synchroniser'}<//>
        <${Btn} onClick=${tester} disabled=${busy || !f.owner || !f.repo || !f.token}>Tester<//>
        ${isConfigured() && html`<${Btn} variant="ghost" onClick=${deconnecter}>Déconnecter cet appareil<//>`}
      </div>
    </div>
  <//>`;
}

// Sauvegarde, import, exemple --------------------------------------------------------------------
// Ajout d'un logement avec son modèle de bail (fichier « ajout-logement »).
// L'import est une action explicite : il passe toujours, même si ce logement a déjà été
// importé puis supprimé. Un logement du même nom déjà saisi à la main reçoit le modèle
// (ses baux sont conservés) plutôt que d'être doublé.
const CHAMPS_MODELE = ['modeleBail', 'modeleReglages', 'bailleurPropre', 'bailleur'];
const memeNom = (a, b) => (a || '').trim().toLowerCase() === (b || '').trim().toLowerCase();
function importerLogement(imp) {
  const d = getData();
  const now = Date.now();
  const supprimes = { ...d.supprimes };
  delete supprimes[imp.id];
  let cible = d.biens.find((x) => x.id === imp.id);
  if (!cible) {
    const homonyme = d.biens.find((x) => !x.modeleBail?.blocs?.length && (memeNom(x.nom, imp.nom) || (imp.adresse && memeNom(x.adresse, imp.adresse))));
    if (homonyme && confirm(`Le logement « ${homonyme.nom} » existe déjà sur cet appareil.\n\nOK : lui appliquer ce modèle de bail et ce bailleur (ses baux, loyers et dépenses sont conservés)\nAnnuler : ajouter un second logement`)) cible = homonyme;
  }
  let rec;
  if (cible && cible.id !== imp.id) {
    rec = { ...cible, maj: now };
    for (const k of CHAMPS_MODELE) if (k in imp) rec[k] = imp[k];
  } else {
    rec = { ...(cible || {}), ...imp, maj: now };
  }
  replaceAll({ ...d, supprimes, biens: [...d.biens.filter((x) => x.id !== rec.id), rec], maj: now });
  toast(cible && cible.id !== imp.id ? `Modèle de bail appliqué à « ${rec.nom} »` : `Logement « ${rec.nom} » ${cible ? 'mis à jour' : 'ajouté'}${rec.modeleBail ? ' avec son modèle de bail' : ''}`);
  return rec;
}

export function Sauvegarde() {
  const data = useData();
  const input = useRef();
  const [busy, setBusy] = useState(false);
  const exporter = async (avecFichiers) => {
    setBusy(true);
    const out = { application: 'gestion-locative', version: VERSION, exporteLe: new Date().toISOString(), data: getData() };
    if (avecFichiers) {
      out.fichiers = {};
      for (const r of await allRecs()) out.fichiers[r.id] = await blobToDataURL(r.blob);
    }
    downloadBlob(new Blob([JSON.stringify(out)], { type: 'application/json' }), `gestion-locative-${today()}${avecFichiers ? '-complet' : ''}.json`);
    setBusy(false);
  };
  const importer = async (e) => {
    const file = e.currentTarget.files[0];
    e.currentTarget.value = '';
    if (!file) return;
    try {
      const j = JSON.parse(await file.text());
      if (j.type === 'ajout-logement' && j.data?.biens?.length) {
        const b = importerLogement(j.data.biens[0]);
        if (b) go(`/bien/${b.id}`);
        return;
      }
      const d = j.data || j;
      if (!d.baux && !d.biens) throw new Error('Fichier non reconnu');
      const remplacer = confirm('Remplacer toutes les données de cet appareil par celles du fichier ?\n\nOK : remplacer\nAnnuler : fusionner avec les données actuelles');
      replaceAll(remplacer ? { ...emptyData(), ...d } : mergeData(getData(), d));
      if (j.fichiers) {
        for (const [id, url] of Object.entries(j.fichiers)) {
          const blob = await (await fetch(url)).blob();
          await putRec({ id, blob, type: blob.type, name: '', created: Date.now(), uploaded: false });
        }
      }
      toast('Import terminé');
    } catch (err) { toast(`Import impossible : ${err.message}`, { tone: 'err' }); }
  };
  const effacer = () => {
    if (!confirm('Effacer toutes les données de CET appareil ? Si la synchronisation GitHub est active, elles seront récupérées à la prochaine synchronisation.')) return;
    if (!confirm('Confirmez-vous l’effacement ?')) return;
    resetLocal();
    toast('Données de l’appareil effacées');
    go('/');
  };
  return html`<${Page} title="Sauvegarde et import" backTo="/plus">
    <${Section} title="Exporter">
      <p>Un fichier JSON avec toutes vos données. La version complète inclut les photos et justificatifs (plus lourde).</p>
      <div class="row-btns"><${Btn} icon="download" onClick=${() => exporter(false)} disabled=${busy}>Données seules<//><${Btn} icon="download" onClick=${() => exporter(true)} disabled=${busy}>${busy ? 'Préparation…' : 'Complet avec photos'}<//></div>
    <//>
    <${Section} title="Importer">
      <p>Restaurer une sauvegarde, fusionner les données d’un autre appareil, ou ajouter un logement fourni avec son modèle de bail.</p>
      <${Btn} icon="clip" onClick=${() => input.current.click()}>Choisir un fichier<//>
      <input ref=${input} type="file" accept="application/json,.json,text/plain,application/octet-stream" hidden onChange=${importer} />
    <//>
    <${Section} title="Données d’exemple">
      ${aExemple(data)
        ? html`<p>Un logement, un bail et des loyers d’exemple sont chargés.</p><${Btn} onClick=${() => { retirerExemple(); toast('Exemple retiré'); }}>Retirer l’exemple<//>`
        : html`<p>Chargez un logement fictif avec 15 mois de loyers et de dépenses pour explorer l’application.</p><${Btn} onClick=${() => { chargerExemple(); toast('Exemple chargé'); go('/'); }}>Charger l’exemple<//>`}
    <//>
    <${Section} title="Cet appareil">
      <${Btn} variant="danger" onClick=${effacer}>Effacer les données de cet appareil<//>
    <//>
  <//>`;
}
