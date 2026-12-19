import { html, useState, useData, Page, Section, Row, Btn, Empty, Select, Money, DateField, Text, Area, Check, Seg, Attach, useForm, toast, go, makePdf, icon } from '../ui.js';
import { upsert, removeRec, uid, getData } from '../store.js';
import { bauxTries, nomsLocataires, bienDe, loyerA, rendementBrut } from '../calc.js';
import { DIAGNOSTICS, PERIODES_CONSTRUCTION, CLASSES_DPE, TYPES_BAIL } from '../referentiel.js';
import { today, eur, fmtDate, parseNum, nomComplet, addMonths, num } from '../util.js';
import { docDemandeAssurance } from '../pdf/documents.js';

export function Dossier() {
  const data = useData();
  const baux = bauxTries(data);
  const statut = { actif: 'En cours', brouillon: 'À signer', termine: 'Terminé' };
  const edls = [...data.edls].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  return html`<${Page} title="Dossier" sub="Logements, baux, locataires et états des lieux">
    <${Section} title="Baux" aside=${html`<${Btn} small variant="ghost" icon="add" href="#/bail-modifier/nouveau">Nouveau<//>`}>
      ${!baux.length ? html`<p class="muted">Aucun bail pour l’instant.</p>` : html`<div class="registre">
        ${baux.map((b) => html`<${Row} key=${b.id} href=${`#/bail/${b.id}`} title=${nomsLocataires(data, b)}
          sub=${`${TYPES_BAIL[b.type || 'meuble'].label} · ${bienDe(data, b)?.nom || 'Logement ?'} · depuis le ${fmtDate(b.debut)}`}
          right=${statut[b.statut] || ''} rightSub=${eur(loyerA(b, today()).total)} tone=${b.statut === 'brouillon' ? 'action' : ''} />`)}
      </div>`}
    <//>
    <${Section} title="Logements" aside=${html`<${Btn} small variant="ghost" icon="add" href="#/bien/nouveau">Ajouter<//>`}>
      ${!data.biens.length ? html`<p class="muted">Ajoutez votre logement pour commencer.</p>` : html`<div class="registre">
        ${data.biens.map((b) => {
          const r = rendementBrut(data, b);
          return html`<${Row} key=${b.id} href=${`#/bien/${b.id}`} title=${b.nom} sub=${[b.adresse, b.ville, b.surface && `${b.surface} m²`, b.dpeClasse && `DPE ${b.dpeClasse}`].filter(Boolean).join(' · ')} right=${r ? `${num(r, 1)} %` : ''} rightSub=${r ? 'rendement brut' : ''} />`;
        })}
      </div>`}
    <//>
    <${Section} title="Locataires" aside=${html`<${Btn} small variant="ghost" icon="add" href="#/locataire/nouveau">Ajouter<//>`}>
      ${!data.locataires.length ? html`<p class="muted">Aucun locataire enregistré.</p>` : html`<div class="registre">
        ${data.locataires.map((l) => html`<${Row} key=${l.id} href=${`#/locataire/${l.id}`} title=${nomComplet(l)} sub=${[l.email, l.tel].filter(Boolean).join(' · ')}
          right=${l.assurance?.echeance ? (l.assurance.echeance < today() ? 'Assurance expirée' : 'Assuré') : 'Assurance ?'} rightSub=${l.assurance?.echeance ? `jusqu’au ${fmtDate(l.assurance.echeance)}` : ''} tone=${!l.assurance?.echeance || l.assurance.echeance < today() ? 'action' : ''} />`)}
      </div>`}
    <//>
    <${Section} title="États des lieux">
      ${!edls.length ? html`<p class="muted">Ils se créent depuis la fiche du bail.</p>` : html`<div class="registre">
        ${edls.map((e) => {
          const b = data.baux.find((x) => x.id === e.bailId);
          return html`<${Row} key=${e.id} href=${`#/edl/${e.id}`} title=${`${e.type === 'sortie' ? 'Sortie' : 'Entrée'} · ${b ? nomsLocataires(data, b) : ''}`} sub=${fmtDate(e.date, 'long')} right=${e.signeLe ? 'Signé' : 'Brouillon'} />`;
        })}
      </div>`}
    <//>
  <//>`;
}

// Logement ---------------------------------------------------------------------------
export function BienForm({ id }) {
  const data = useData();
  const existant = id !== 'nouveau' ? data.biens.find((b) => b.id === id) : null;
  const [f, set, bind] = useForm(existant ? { ...existant } : {
    nom: '', habitat: 'collectif', regime: 'copropriete', chauffage: 'individuel', eauChaude: 'individuelle', diagnostics: [], ville: data.bailleur?.ville || '',
  });
  if (id !== 'nouveau' && !existant) return html`<${Page} title="Logement" backTo="/dossier"><${Empty} title="Logement introuvable" /><//>`;

  const save = () => {
    if (!f.nom?.trim()) { toast('Donnez un nom au logement (ex. « T2 Castellane »)', { tone: 'err' }); return; }
    const rec = upsert('biens', { ...f, surface: f.surface ? parseNum(f.surface) : '', prixAchat: f.prixAchat ? parseNum(f.prixAchat) : '', fraisAchat: f.fraisAchat ? parseNum(f.fraisAchat) : '' });
    toast(existant ? 'Logement enregistré' : 'Logement ajouté');
    if (!existant && !getData().baux.length) go('/bail-modifier/nouveau?bien=' + rec.id);
    else go('/dossier');
  };
  const supprimer = () => {
    if (data.baux.some((b) => b.bienId === existant.id)) { toast('Ce logement a des baux : supprimez-les d’abord.', { tone: 'err' }); return; }
    if (!confirm(`Supprimer « ${existant.nom} » ?`)) return;
    removeRec('biens', existant.id); go('/dossier');
  };
  const setDiag = (i, patch) => set('diagnostics', f.diagnostics.map((d, k) => (k === i ? { ...d, ...patch } : d)));
  const addDiag = () => set('diagnostics', [...(f.diagnostics || []), { id: uid(), type: 'dpe', date: '', expire: '' }]);

  return html`<${Page} title=${existant ? existant.nom : 'Nouveau logement'} backTo="/dossier">
    <div class="form">
      <fieldset><legend>Identification</legend>
        <${Text} label="Nom court" ...${bind('nom')} placeholder="Ex. T2 Castellane" />
        <${Text} label="Adresse" ...${bind('adresse')} autocomplete="street-address" />
        <${Text} label="Bâtiment, étage, porte" ...${bind('complement')} />
        <div class="grid2"><${Text} label="Code postal" ...${bind('cp')} inputmode="numeric" /><${Text} label="Ville" ...${bind('ville')} /></div>
        <${Text} label="Identifiant fiscal du logement (facultatif)" ...${bind('identifiantFiscal')} hint="Visible dans votre espace impots.gouv.fr, rubrique « Biens immobiliers »." />
      </fieldset>
      <fieldset><legend>Description (reprise dans le bail)</legend>
        <${Seg} label="Type d’habitat" ...${bind('habitat')} options=${[{ value: 'collectif', label: 'Immeuble collectif' }, { value: 'individuel', label: 'Maison' }]} />
        <${Seg} label="Régime juridique" ...${bind('regime')} options=${[{ value: 'copropriete', label: 'Copropriété' }, { value: 'monopropriete', label: 'Monopropriété' }]} />
        <${Select} label="Période de construction" ...${bind('periodeConstruction')} placeholder="Choisir" options=${PERIODES_CONSTRUCTION} />
        <div class="grid2"><${Text} label="Surface habitable" ...${bind('surface')} inputmode="decimal" suffix="m²" /><${Text} label="Pièces principales" ...${bind('pieces')} inputmode="numeric" /></div>
        <${Text} label="Autres parties du logement" ...${bind('autresParties')} placeholder="Balcon, terrasse, jardin…" />
        <${Area} label="Éléments d’équipement" ...${bind('equipements')} placeholder="Cuisine équipée, salle de douche, lave-linge…" />
        <div class="grid2">
          <${Select} label="Chauffage" ...${bind('chauffage')} options=${[{ value: 'individuel', label: 'Individuel' }, { value: 'collectif', label: 'Collectif' }]} />
          <${Select} label="Eau chaude" ...${bind('eauChaude')} options=${[{ value: 'individuelle', label: 'Individuelle' }, { value: 'collective', label: 'Collective' }]} />
        </div>
        <${Text} label="Locaux privatifs (cave, parking…)" ...${bind('accessoiresPrivatifs')} />
        <${Text} label="Parties communes" ...${bind('communs')} placeholder="Ascenseur, local vélos…" />
        <${Text} label="Télévision et internet" ...${bind('tic')} placeholder="Fibre optique, antenne collective…" />
      </fieldset>
      <fieldset><legend>Énergie et réglementation</legend>
        <${Seg} label="Classe DPE" ...${bind('dpeClasse')} options=${CLASSES_DPE.map((c) => ({ value: c, label: c }))} />
        ${f.dpeClasse === 'G' && html`<p class="banner urgent">Classé G : le logement est considéré comme non décent pour tout nouveau bail ou renouvellement depuis le 1er janvier 2025.</p>`}
        ${f.dpeClasse === 'F' && html`<p class="banner">Classé F : loyer gelé (pas de révision ni de hausse à la relocation) ; location interdite aux nouveaux baux à partir de 2028.</p>`}
        <${Check} label="Commune en zone tendue" hint="Le loyer à la relocation est alors encadré par le décret annuel d’évolution des loyers." checked=${f.zoneTendue} onValue=${(v) => set('zoneTendue', v)} />
        ${f.zoneTendue && html`<${Check} label="Encadrement des loyers par arrêté préfectoral" checked=${f.encadrement} onValue=${(v) => set('encadrement', v)} />`}
        ${f.zoneTendue && f.encadrement && html`<div class="grid2"><${Text} label="Loyer de référence" ...${bind('loyerReference')} suffix="€/m²" inputmode="decimal" /><${Text} label="Loyer de référence majoré" ...${bind('loyerReferenceMajore')} suffix="€/m²" inputmode="decimal" /></div>`}
        <${Check} label="Servitude de résidence principale (PLU)" hint="Mention obligatoire dans les baux signés depuis le 1er octobre 2026 si la commune l’a instituée." checked=${f.servitudeRP} onValue=${(v) => set('servitudeRP', v)} />
      </fieldset>
      <fieldset><legend>Diagnostics</legend>
        ${(f.diagnostics || []).map((d, i) => html`<div class="sub-card" key=${d.id}>
          <${Select} label="Diagnostic" value=${d.type} onValue=${(v) => setDiag(i, { type: v })} options=${DIAGNOSTICS.map((x) => ({ value: x.id, label: x.label }))} />
          <div class="grid2">
            <${DateField} label="Réalisé le" value=${d.date} onValue=${(v) => { const def = DIAGNOSTICS.find((x) => x.id === d.type); setDiag(i, { date: v, expire: def?.validite && v ? addMonths(v, def.validite) : d.expire }); }} />
            <${DateField} label="Valable jusqu’au" value=${d.expire} onValue=${(v) => setDiag(i, { expire: v })} />
          </div>
          <div class="row-btns"><${Attach} id=${d.fichierId} onChange=${(v) => setDiag(i, { fichierId: v })} label="Joindre le rapport" accept="application/pdf,image/*" />
            <${Btn} small variant="ghost" onClick=${() => set('diagnostics', f.diagnostics.filter((_, k) => k !== i))}>Retirer<//></div>
        </div>`)}
        <${Btn} small icon="add" onClick=${addDiag}>Ajouter un diagnostic<//>
      </fieldset>
      <fieldset><legend>Investissement (pour le rendement)</legend>
        <div class="grid2"><${Money} label="Prix d’achat" ...${bind('prixAchat')} /><${Money} label="Frais (notaire, agence)" ...${bind('fraisAchat')} /></div>
        <${DateField} label="Date d’achat" ...${bind('dateAchat')} />
      </fieldset>
      <div class="form-actions">
        <${Btn} variant="primary" onClick=${save}>${existant ? 'Enregistrer' : 'Ajouter le logement'}<//>
        ${existant && html`<${Btn} variant="danger" onClick=${supprimer}>Supprimer<//>`}
      </div>
    </div>
  <//>`;
}

// Locataire -----------------------------------------------------------------------------
export function LocataireForm({ id }) {
  const data = useData();
  const existant = id !== 'nouveau' ? data.locataires.find((l) => l.id === id) : null;
  const [f, set, bind] = useForm(existant ? { garants: [], assurance: {}, ...existant } : { civilite: '', prenom: '', nom: '', garants: [], assurance: {} });
  if (id !== 'nouveau' && !existant) return html`<${Page} title="Locataire" backTo="/dossier"><${Empty} title="Locataire introuvable" /><//>`;
  const bail = existant && data.baux.find((b) => (b.locataireIds || []).includes(existant.id) && b.statut !== 'termine');
  const retour = new URLSearchParams(location.hash.split('?')[1] || '').get('retour');

  const save = () => {
    if (!f.nom?.trim()) { toast('Indiquez au moins le nom', { tone: 'err' }); return; }
    const rec = upsert('locataires', f);
    toast(existant ? 'Locataire enregistré' : 'Locataire ajouté');
    if (retour) go(`${retour}${retour.includes('?') ? '&' : '?'}locataire=${rec.id}`);
    else go('/dossier');
  };
  const supprimer = () => {
    if (data.baux.some((b) => (b.locataireIds || []).includes(existant.id))) { toast('Ce locataire figure sur un bail : retirez-le du bail d’abord.', { tone: 'err' }); return; }
    if (!confirm(`Supprimer ${nomComplet(existant)} ?`)) return;
    removeRec('locataires', existant.id); go('/dossier');
  };
  const setG = (i, patch) => set('garants', f.garants.map((g, k) => (k === i ? { ...g, ...patch } : g)));

  return html`<${Page} title=${existant ? nomComplet(existant) : 'Nouveau locataire'} backTo=${retour || '/dossier'}>
    <div class="form">
      <fieldset><legend>Identité et contact</legend>
        <${Seg} label="Civilité" ...${bind('civilite')} options=${[{ value: 'Mme', label: 'Mme' }, { value: 'M.', label: 'M.' }, { value: '', label: 'Aucune' }]} />
        <div class="grid2"><${Text} label="Prénom" ...${bind('prenom')} autocomplete="given-name" /><${Text} label="Nom" ...${bind('nom')} autocomplete="family-name" /></div>
        <${Text} label="E-mail" type="email" ...${bind('email')} autocomplete="email" />
        <${Text} label="Téléphone portable" type="tel" ...${bind('tel')} autocomplete="tel" />
        <${Text} label="Adresse précédente" ...${bind('adresseAvant')} />
      </fieldset>
      <fieldset><legend>Assurance habitation</legend>
        <p class="hint">Obligatoire pour le locataire, à justifier à l’entrée puis chaque année.</p>
        <div class="grid2"><${Text} label="Assureur" ...${bind('assurance.compagnie')} /><${Text} label="N° de contrat" ...${bind('assurance.contrat')} /></div>
        <${DateField} label="Échéance de l’attestation" ...${bind('assurance.echeance')} />
        <div class="field"><span class="label">Attestation</span><${Attach} id=${f.assurance?.fichierId} onChange=${(v) => set('assurance.fichierId', v)} label="Joindre l’attestation" /></div>
        ${bail && html`<${Btn} small icon="file" onClick=${() => makePdf(() => docDemandeAssurance(data, bail, f), 'demande-attestation-assurance.pdf')}>Courrier de demande d’attestation<//>`}
      </fieldset>
      <fieldset><legend>Garants</legend>
        ${f.garants.map((g, i) => html`<div class="sub-card" key=${g.id}>
          <${Text} label="Nom complet" value=${g.nom} onValue=${(v) => setG(i, { nom: v })} />
          <${Text} label="Adresse" value=${g.adresse} onValue=${(v) => setG(i, { adresse: v })} />
          <div class="grid2"><${Text} label="E-mail" value=${g.email} onValue=${(v) => setG(i, { email: v })} /><${Text} label="Téléphone" value=${g.tel} onValue=${(v) => setG(i, { tel: v })} /></div>
          <div class="row-btns"><${Attach} id=${g.fichierId} onChange=${(v) => setG(i, { fichierId: v })} label="Joindre l’acte de caution" />
            <${Btn} small variant="ghost" onClick=${() => set('garants', f.garants.filter((_, k) => k !== i))}>Retirer<//></div>
        </div>`)}
        <${Btn} small icon="add" onClick=${() => set('garants', [...f.garants, { id: uid(), nom: '' }])}>Ajouter un garant<//>
      </fieldset>
      <${Area} label="Notes" ...${bind('notes')} />
      <div class="form-actions">
        <${Btn} variant="primary" onClick=${save}>${existant ? 'Enregistrer' : 'Ajouter le locataire'}<//>
        ${existant && html`<${Btn} variant="danger" onClick=${supprimer}>Supprimer<//>`}
      </div>
    </div>
  <//>`;
}
