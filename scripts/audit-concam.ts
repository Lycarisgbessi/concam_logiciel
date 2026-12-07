/**
 * AUDIT D'UTILISATION EN TEMPS RÉEL — CONCAM Gestion (production Vercel)
 * Simule le parcours réel de chaque profil : chaque action est jouée par le
 * profil qui la porte dans l'agence, avec vérification d'invariants à chaque étape.
 * Résultat : liste PASS/FAIL par objectif + anomalies détectées.
 */
import { computeHTFromTTC, computeDispatchedProjectFinance } from '../src/utils/businessRules.ts';

const BASE = 'https://concam-gestion.vercel.app';
const PASSCODE = 'CONCAM-83d4eb27';
const TEST_PWD = 'Concam-Test-2027!';

const results: { phase: string; label: string; ok: boolean; detail?: string }[] = [];
const findings: string[] = [];
const phaseStack: string[] = [];
function phase(name: string) { phaseStack.push(name); console.log(`\n━━━ ${name} ━━━`); }
function endPhase() { phaseStack.pop(); }
function check(label: string, ok: boolean, detail?: string) {
  results.push({ phase: phaseStack[phaseStack.length - 1] || '?', label, ok, detail });
  console.log(`${ok ? '✅' : '❌'} [${phaseStack[phaseStack.length - 1] || '?'}] ${label}${detail ? ` — ${detail}` : ''}`);
  return ok;
}
function finding(text: string) { findings.push(text); console.log(`⚠️  ANOMALIE: ${text}`); }

async function api(path: string, token?: string, init?: RequestInit) {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...init?.headers },
  });
  let body: any = null;
  try { body = await res.json(); } catch { body = null; }
  return { status: res.status, body };
}
async function login(email: string, password: string) {
  const r = await api('/api/auth/login', undefined, { method: 'POST', body: JSON.stringify({ email, password }) });
  return { status: r.status, token: r.body?.token as string | undefined, user: r.body?.user, error: r.body?.error };
}
async function act(token: string, action: string, payload: any = {}) {
  return api(`/api/actions/${action}`, token, { method: 'POST', body: JSON.stringify(payload) });
}

// ══════════════════ PHASE 0 — RÉINITIALISATION ══════════════════
phase('PHASE 0 · Réinitialisation des données');
const dir = await login('direction@concam.gn', PASSCODE);
check('Connexion Directrice (code maître)', dir.status === 200 && !!dir.token, `HTTP ${dir.status}`);

const before = await api('/api/state', dir.token);
check('Lecture état avant reset', before.status === 200);
const r0 = await act(dir.token!, 'resetAllData');
check('resetAllData accepté (Directrice)', r0.status === 200, r0.body?.toast?.text);
const after = await api('/api/state', dir.token);
const s0 = after.body?.state;
check('Clients vidés', s0?.clients?.length === 0, `${s0?.clients?.length} client(s)`);
check('Commandes vidées', s0?.orders?.length === 0, `${s0?.orders?.length} commande(s)`);
check('Comptes conservés', (s0?.users?.length ?? 0) === 8, `${s0?.users?.length} comptes`);
check('Gabarits services conservés', (s0?.serviceFamilies?.length ?? 0) === 9, `${s0?.serviceFamilies?.length} gabarits`);
endPhase();

// ══════════════════ PHASE 1 — SÉCURITÉ DES COMPTES (Admin) ══════════════════
phase('PHASE 1 · Sécurité des comptes / intégration de l\'équipe');
const admin = await login('admin@concam.gn', PASSCODE);
check('Connexion Administrateur (code maître)', admin.status === 200 && !!admin.token);

const users = s0.users as any[];
const byRole = (r: string) => users.find((u: any) => u.role === r)!;
const commerc = byRole('commercial');
const assist = byRole('assistante');
const chefPole = byRole('chef_pole');
const execut = byRole('executant');
const comptab = byRole('comptabilite');
const rhUser = byRole('rh');
const executantEmails = [commerc, assist, chefPole, execut, comptab, rhUser].map((u: any) => u.email);

let setOk = 0;
for (const u of [commerc, assist, chefPole, execut, comptab, rhUser]) {
  const r = await api(`/api/auth/users/${u.id}/password`, admin.token, { method: 'POST', body: JSON.stringify({ password: TEST_PWD }) });
  if (r.status === 200) setOk++;
  else console.log(`   échec pwd ${u.email}: ${r.status} ${JSON.stringify(r.body)}`);
}
check('Mots de passe posés par l\'Admin pour 6 profils', setOk === 6, `${setOk}/6`);

const selfPwd = await api(`/api/auth/users/${commerc.id}/password`, admin.token, { method: 'POST', body: JSON.stringify({ password: TEST_PWD }) });
check('Ré-IDEM mot de passe par Admin accepté (droit de gestion)', selfPwd.status === 200);

const logCom = await login(commerc.email, TEST_PWD);
check('Connexion Commercial avec son mot de passe', logCom.status === 200 && !!logCom.token);
const badLogin = await login(commerc.email, 'mauvais-mot');
check('Refus mot de passe erroné (401)', badLogin.status === 401);

const toggle = await act(admin.token!, 'toggleUserStatus', { userId: execut.id });
check('Admin désactive un compte', toggle.status === 200);
const execLoginOff = await login(execut.email, TEST_PWD);
check('Compte désactivé : connexion refusée', execLoginOff.status === 401, execLoginOff.error);
await act(admin.token!, 'toggleUserStatus', { userId: execut.id });
const execLoginOn = await login(execut.email, TEST_PWD);
check('Compte réactivé : connexion OK', execLoginOn.status === 200);

// RBAC : un commercial ne peut pas créer de compte
const rogueUser = await api('/api/auth/users', logCom.token, { method: 'POST', body: JSON.stringify({ nom: 'Pirate', email: 'pirate@concam.gn', role: 'rh', password: 'xxxxxxxx' }) });
check('Commercial bloqué sur création de compte (403)', rogueUser.status === 403);
const rhLogin = await login(rhUser.email, TEST_PWD);
check('Connexion profil RH', rhLogin.status === 200);
endPhase();

const tokens = { dir: dir.token!, admin: admin.token!, com: logCom.token!, com2: logCom.token, exec: execLoginOn.token!, compt: (await login(comptab.email, TEST_PWD)).token!, chef: (await login(chefPole.email, TEST_PWD)).token!, rh: rhLogin.token!, assist: (await login(assist.email, TEST_PWD)).token! };

// ══════════════════ PHASE 2 — CRM (Commercial) ══════════════════
phase('PHASE 2 · CRM — portefeuille clients');
const s2 = (await api('/api/state', tokens.com)).body.state;
const cliRes = await act(tokens.com, 'addClient', {
  raisonSociale: 'Distribution Moderne Guinée SA', sigle: 'DMG', secteur: 'Grande distribution',
  adresse: 'Kaloum, Rue du Commerce', nif: '1234567', rccm: 'GN.KAL.2026.B.0991',
  modePaiementHabituel: 'Virement bancaire', conditionsCommerciales: '50 % acompte, solde à la livraison',
  segment: 'recurrent', commercialReferent: logCom.user.nom, notesInternes: 'Client stratégique — dossier prioritaire.',
  contacts: [{ id: 'CT-1', nom: 'M. Fofana Ibrahim', fonction: 'Directeur marketing', telephone: '622557788', email: 'i.fofana@dmg.gn' }],
});
check('Création fiche client (Commercial)', cliRes.status === 200, cliRes.body?.toast?.text);
const client = cliRes.body?.result;
check('Dossier Drive généré automatiquement', !!client?.codeDrive && client.codeDrive.startsWith('CLIENT_'), client?.codeDrive);

const dupRes = await act(tokens.com, 'addClient', {
  raisonSociale: 'Distribution Moderne', secteur: 'Distribution', adresse: 'Kaloum',
  modePaiementHabituel: 'Espèces', conditionsCommerciales: '', segment: 'prospect',
  commercialReferent: logCom.user.nom, notesInternes: '',
  contacts: [{ id: 'CT-2', nom: 'Mme Barry', fonction: 'Achats', telephone: '622557788', email: 'b@dmg.gn' }],
});
check('Deuxième fiche créée (détection doublon = côté UI, acceptée ici)', dupRes.status === 200);
const fusion = await act(tokens.com, 'mergeClientDuplicate', { targetClientId: client.id, contact: { nom: 'Mme Barry Kadiatou', fonction: 'Achats DM', telephone: '622557788', email: 'b@dmg.gn' }, note: 'Fiche doublon fusionnée après vérification tél.' });
check('Fusion doublon sur fiche existante (CRM-06)', fusion.status === 200);

const s2b = (await api('/api/state', tokens.com)).body.state;
const cli = s2b.clients.find((c: any) => c.id === client.id);
check('Contact fusionné visible sur la fiche cible', cli.contacts.some((ct: any) => ct.nom.includes('Barry')));

const rel = await act(tokens.com, 'logClientRelance', { clientId: client.id, canal: 'WhatsApp', objet: 'Envoi proposition brochures 2027' });
check('Relance WhatsApp journalisée', rel.status === 200);

const prospectRes = await act(tokens.com, 'updateProspectStatus', { clientId: s2b.clients.find((c: any) => c.id !== client.id)?.id, statutProspect: 'Perdu', prochaineAction: 'Récontact T2 2027', motifPerte: 'Budget gelé (restriction)' });
check('Statut prospect « Perdu » avec motif', prospectRes.status === 200);

const rhAdd = await act(tokens.rh, 'addClient', { raisonSociale: 'X', secteur: 'X', adresse: 'X', modePaiementHabituel: 'Espèces', conditionsCommerciales: '', segment: 'prospect', commercialReferent: 'X', notesInternes: '', contacts: [] });
check('RBAC : profil RH refusé sur addClient (403)', rhAdd.status === 403);
endPhase();

// ══════════════════ PHASE 3 — COMMANDE (Commercial) + remise > 5 % ══════════════════
phase('PHASE 3 · Commande — Chemin Unique (entrée)');
const s3 = (await api('/api/state', tokens.com)).body.state;
const execPole = (s3.users.find((u: any) => u.role === 'executant') || {}).pole || 'impression';
const service = s3.serviceFamilies.find((s: any) => s.poleId === execPole) || s3.serviceFamilies.find((s: any) => s.id === 'SRV-02');
check(`Gabarit service retenu : ${service.nom} (pôle ${service.poleLabel}, acompte ${service.acomptePourcent} %)`, true);

const ordRes = await act(tokens.com, 'createOrder', {
  clientId: client.id, serviceId: service.id,
  titre: 'Campagne d\'affichage & brochures institutionnelles 2027',
  descriptionBesoin: '2000 brochures A5 + 50 panneaux 4x3 m, pose Kaloum',
  quantites: '2000 ex / 50 panneaux', delaiSouhaite: '28/02/2027',
  montantDevis: 25000000, remisePourcent: 10,
});
check('Création commande avec remise 10 %', ordRes.status === 200, ordRes.body?.toast?.text);
const order = ordRes.body?.result;
check('Numérotation séquentielle CMD-2026-…', /^CMD-2026-\d{4}$/.test(order?.id || ''), order?.id);
check('Statut initial EN VALIDATION, verrou jalons actif', order?.statut === 'EN VALIDATION' && order?.verrouJalons === true);
check('Jalons instanciés selon le gabarit', order?.jalons?.length === 5, order?.jalons?.filter((j: any) => j.obligatoire && !j.masque).map((j: any) => j.code).join(','));
check('Dossier Drive 10 sous-dossiers simulé (fiche commande archivée)', order?.fichiersDrive?.[0]?.sousDossier === '01_FICHE_COMMANDE');

const s3dir = (await api('/api/state', tokens.dir)).body.state;
const approval = s3dir.pendingApprovals.find((p: any) => p.type === 'Jalon / Remise' && p.commandeId === order.id && p.statut === 'En attente');
check('Remise > 5 % → validation Directrice en attente', !!approval, approval?.titre);

// Verrou V1 : lancer l'exécution maintenant doit échouer
const v1 = await act(tokens.chef, 'launchExecution', { orderId: order.id });
check('Verrou V1 : exécution refusée avant jalons', v1.status === 200 && v1.body?.result?.ok === false, v1.body?.result?.reason?.slice(0, 60));

// RBAC négatif : exécutant ne peut pas lancer l'exécution
const execTry = await act(tokens.exec, 'launchExecution', { orderId: order.id });
check('RBAC : Exécutant refusé sur launchExecution (403)', execTry.status === 403);
endPhase();

// ══════════════════ PHASE 4 — DOCUMENTS OHADA + VALIDATION REMISE ══════════════════
phase('PHASE 4 · Documents OHADA — Devis (J1) & validation remise');
const netTTC = Math.round(order.montantDevis * (1 - order.remisePourcent / 100));
const ht = computeHTFromTTC(netTTC, 18);
const devisRes = await act(tokens.com, 'createCommercialDoc', { type: 'DEVIS', commandeId: order.id, montantHT: ht, tvaPourcent: 18, designation: 'Campagne affichage + brochures 2027 (remise 10 %)' });
check('Génération DEVIS (TVA 18 %, HT exact anti-écart ±1 GNF)', devisRes.status === 200, `${devisRes.body?.result?.numero} · TTC ${netTTC}`);
const devis = devisRes.body?.result;
check('Devis routé vers 02_J1_PROPPOSITION/', devis?.drivePath?.startsWith('02_J1_PROPPOSITION/'), devis?.drivePath);
check('Numérotation DEV-2026-…', /^DEV-2026-\d{4}$/.test(devis?.numero || ''));

const apprRes = await act(tokens.dir, 'handleApprovalDecision', { approvalId: approval.id, decision: 'Validé', motif: 'Remise cadre annuel signé avec DMG' });
check('Directrice valide la remise (décision + journalisation)', apprRes.status === 200);
const s4 = (await api('/api/state', tokens.dir)).body.state;
const o4 = s4.orders.find((o: any) => o.id === order.id);
check('J1 validé automatiquement avec le devis existant', o4.jalons.find((j: any) => j.code === 'J1')?.statut === 'VALIDE');
check('Remise validée par la Directrice (flag V4)', o4.remiseValideeDirectrice === true);
check('Décision enregistrée sur l\'approbation', s4.pendingApprovals.find((p: any) => p.id === approval.id)?.statut === 'Validé');
endPhase();

// ══════════════════ PHASE 5 — FACTURE (J2), BC (J3), ENCAISSEMENT (J4) ══════════════════
phase('PHASE 5 · Facturation & encaissement acompte (Comptabilité)');
const facRes = await act(tokens.compt, 'createCommercialDoc', { type: 'FACTURE', commandeId: order.id, montantHT: ht, tvaPourcent: 18, designation: 'Facture acompte — campagne DMG 2027' });
check('FACTURE émise par la Comptabilité', facRes.status === 200, facRes.body?.result?.numero);
const facture = facRes.body?.result;
check('Montant facture = net TTC du devis (cohérence V4)', facture?.montantTTC === netTTC, `${facture?.montantTTC}`);
check('Facture routée vers 03_J2_FACTURES/', facture?.drivePath?.startsWith('03_J2_FACTURES/'));
const j2 = await act(tokens.compt, 'validateJalon', { orderId: order.id, code: 'J2', pieceRef: `${facture.numero} envoyée` });
check('Jalon J2 validé', j2.status === 200);

const j3Needed = (s4.orders.find((o: any) => o.id === order.id)).jalons.find((j: any) => j.code === 'J3')?.obligatoire && !((s4.orders.find((o: any) => o.id === order.id)).jalons.find((j: any) => j.code === 'J3'))?.masque;
if (j3Needed) {
  const j3 = await act(tokens.com, 'validateJalon', { orderId: order.id, code: 'J3', pieceRef: 'BC client DMG n° BC-4471 scanné' });
  check('Jalon J3 (bon de commande) validé par le Commercial', j3.status === 200);
} else {
  check('J3 masqué/non obligatoire pour ce gabarit — étape sautée', true);
}

const acompte = Math.round(netTTC * (service.acomptePourcent / 100));
const encRes = await act(tokens.compt, 'recordEncaissement', { commandeId: order.id, montant: acompte, mode: 'Virement bancaire', typeImputation: 'Acompte', justificatifNom: 'avis-virement-BCEAO-77812.pdf' });
check(`Encaissement acompte ${service.acomptePourcent} % (${acompte} GNF)`, encRes.status === 200, encRes.body?.result?.recuNumero);
check('Référence transaction auto-générée VIR-date-n°', /^VIR-\d{8}-\d{4}$/.test(encRes.body?.result?.referenceTransaction || ''), encRes.body?.result?.referenceTransaction);
const recu = encRes.body?.result?.recuNumero;
check('Reçu REC-2026-… généré et archivé', /^REC-2026-\d{4}$/.test(recu || ''));
const s5 = (await api('/api/state', tokens.dir)).body.state;
const o5 = s5.orders.find((o: any) => o.id === order.id);
check('J4 auto-validé par contrôle acompte (règle FIN-02)', o5.jalons.find((j: any) => j.code === 'J4')?.statut === 'VALIDE');
const requiredJ = o5.jalons.filter((j: any) => j.obligatoire && !j.masque);
const j5Needed = o5.jalons.find((j: any) => j.code === 'J5')?.obligatoire && !o5.jalons.find((j: any) => j.code === 'J5')?.masque;
if (j5Needed) {
  const j5 = await act(tokens.dir, 'validateJalon', { orderId: order.id, code: 'J5', pieceRef: 'Contrat cadre DMG signé scanné' });
  check('Jalon J5 (contrat) validé par la Directrice', j5.status === 200);
}
const o5b = (await api('/api/state', tokens.dir)).body.state.orders.find((o: any) => o.id === order.id);
const allValide = o5b.jalons.filter((j: any) => j.obligatoire && !j.masque).every((j: any) => j.statut === 'VALIDE');
check('Tous les jalons obligatoires validés', allValide);
check('Statut passé PRÊTE À EXÉCUTER + verrou levé', o5b.statut === 'PRÊTE À EXÉCUTER' && o5b.verrouJalons === false, o5b.statut);

const docs5 = (await api('/api/state', tokens.compt)).body.state.documents.filter((d: any) => d.commandeId === order.id);
check('Reçu du paiement archivé comme document type RECU/J4', docs5.some((d: any) => d.type === 'RECU' && d.jalonAssocie === 'J4'));

// Correctifs P1-b / V4 : tentatives d'intrusion financières → refus attendus
const overFac = await act(tokens.compt, 'createCommercialDoc', { type: 'FACTURE', commandeId: order.id, montantHT: ht + 5000000, tvaPourcent: 18, designation: 'Test intrusion V4 (facture > devis)' });
if (overFac.status === 200) finding('INTÉGRITÉ : createCommercialDoc accepte une FACTURE dépassant le net du devis (V4 non appliquée côté serveur).');
else check('V4 côté serveur : facture > net attendu REFUSÉE (correctif)', true, overFac.body?.error?.slice(0, 70));
const overEnc = await act(tokens.compt, 'recordEncaissement', { commandeId: order.id, montant: netTTC * 2, mode: 'Espèces', typeImputation: 'Solde' });
if (overEnc.status === 200) finding('INTÉGRITÉ : sur-encaissement au-delà du net accepté.');
else check('V4 côté serveur : sur-encaissement REFUSÉ (correctif)', true, overEnc.body?.error?.slice(0, 70));
endPhase();

// ══════════════════ PHASE 6 — EXÉCUTION (Chef de pôle + Exécutant) ══════════════════
phase('PHASE 6 · Exécution en atelier');
const assign = await act(tokens.chef, 'assignOrderExecution', { orderId: order.id, executantAssigne: execLoginOn.user.nom, deadlineInterne: '18/02/2027' });
check('Chef de pôle affecte l\'exécutant + deadline interne', assign.status === 200);
const launch = await act(tokens.chef, 'launchExecution', { orderId: order.id });
check('Lancement exécution (jalons complets)', launch.status === 200 && launch.body?.result?.ok !== false);
const s6 = (await api('/api/state', tokens.chef)).body.state;
check('Statut EN EXÉCUTION', s6.orders.find((o: any) => o.id === order.id)?.statut === 'EN EXÉCUTION');

const stExec = (await api('/api/state', tokens.exec)).body.state;
const oExec = stExec.orders.find((o: any) => o.id === order.id);
check('RLS : l\'exécutant voit la commande de son pôle', !!oExec, oExec ? oExec.titre : 'introuvable');
check('RLS financière : montants masqués pour l\'exécutant (0 GNF)', oExec && oExec.montantDevis === 0 && oExec.montantEncaisse === 0, `devis=${oExec?.montantDevis}`);
check('RLS modules : exécutant sans accès documents/finances', stExec.documents.length === 0 && stExec.encaissements.length === 0);

const steps = oExec.etapesExecution;
check('Checklist d\'exécution issue du gabarit', steps.length > 0, `${steps.length} étape(s)`);
for (const stp of steps) {
  await act(tokens.exec, 'toggleExecutionStep', { orderId: order.id, stepId: stp.id });
}
const s6b = (await api('/api/state', tokens.exec)).body.state;
const o6b = s6b.orders.find((o: any) => o.id === order.id);
const rate = Math.round(o6b.etapesExecution.filter((e: any) => e.confirme).length / o6b.etapesExecution.length * 100);
check(`Toutes étapes confirmées → taux ${rate} %`, rate === 100);
check('100 % → statut À CONFIRMER (contrôle qualité)', o6b.statut === 'À CONFIRMER', o6b.statut);

const auditExe = (await api('/api/audit', tokens.admin)).body;
check('Audit : confirmations d\'étapes tracées avec auteur/role', auditExe?.some?.((a: any) => a.action === 'ETAPE_CONFIRMEE' && a.auteur === execLoginOn.user.nom));
endPhase();

// ══════════════════ PHASE 7 — DÉPENSES & DISPATCHING (Finances) ══════════════════
phase('PHASE 7 · Dépenses projet — demande, validation, dispatching');
const depRes = await act(tokens.chef, 'createDepense', {
  categorie: 'Projet', sousCategorie: 'Achat matière spécifique commande', poste: 'Bâche vinyle 440g + encres (DMG)',
  commandeId: order.id, fournisseur: 'Guinée Sign Supply', montant: 6200000,
  modePaiement: 'Espèces', factureRef: 'GSS-2027-018',
});
check('Chef de pôle demande une dépense projet', depRes.status === 200, depRes.body?.toast?.text);
const depense = depRes.body?.result;
check('Dépense en attente → validation (statut Demandée, auto-approb réservée à la Directrice)', depense?.statut === 'Demandée');

const s7 = (await api('/api/state', tokens.dir)).body.state;
const depApproval = s7.pendingApprovals.find((p: any) => p.type === 'Dépense' && p.targetId === depense.id && p.statut === 'En attente');
check('Approbation dépense dans le puits Direction', !!depApproval);
const comAppr = await act(tokens.compt, 'approveDepense', { depenseId: depense.id, newStatut: 'Validée Comptabilité' });
check('Comptabilité valide la dépense (1er niveau)', comAppr.status === 200);
const dirAppr = await act(tokens.dir, 'handleApprovalDecision', { approvalId: depApproval.id, decision: 'Validé', motif: 'Conforme au devis fournisseur' });
check('Directrice approuve la dépense (via décision)', dirAppr.status === 200);
const s7b = (await api('/api/state', tokens.dir)).body.state;
check('Dépense Approuvée Directrice', s7b.depenses.find((d: any) => d.id === depense.id)?.statut === 'Approuvée Directrice');
const o7 = s7b.orders.find((o: any) => o.id === order.id);
check('Dépense imputée automatiquement au projet (depensesEngagees)', o7.depensesEngagees === 6200000, `${o7.depensesEngagees} GNF`);

const dep2Res = await act(tokens.compt, 'createDepense', {
  categorie: 'Générale ponctuelle', sousCategorie: 'Carburant & déplacements prospection',
  poste: 'Carburant prospection commerciale déc.', fournisseur: 'Station Total Kaloum',
  montant: 450000, modePaiement: 'Espèces', factureRef: 'TOT-9921',
});
const dep2 = dep2Res.body?.result;
await act(tokens.compt, 'approveDepense', { depenseId: dep2.id, newStatut: 'Approuvée Directrice' });
const disp = await act(tokens.compt, 'dispatchDepenseToProjects', { depenseId: dep2.id, allocations: [{ commandeId: order.id, montant: 300000 }] });
check('Ventilation partielle d\'une dépense agence vers le projet (dispatching)', disp.status === 200, '300 000 GNF sur projet');
const o7b = (await api('/api/state', tokens.dir)).body.state.orders.find((o: any) => o.id === order.id);
check('Imputation dispatching reflétée sur la commande', o7b.depensesEngagees === 6500000, `${o7b.depensesEngagees} GNF`);
endPhase();

// ══════════════════ PHASE 8 — STOCKS ══════════════════
phase('PHASE 8 · Stocks & inventaires');
const artRes = await act(tokens.chef, 'addStockArticle', {
  reference: 'PAP-COUCHE-250', designation: 'Papier couché 250g A3+ (rame)', categorie: 'Papier & Carton',
  unite: 'rame', quantiteActuelle: 40, seuilMini: 10, seuilMaxi: 120, consommationMoyenneMois: 15,
  emplacement: 'Atelier Kaloum — Étagère A2', fournisseurHabituel: 'Papeterie Guinea Press', prixUnitaireGNF: 185000, cycleInventaire: 'Hebdomadaire',
});
check('Article stock créé par le Chef de pôle', artRes.status === 200, artRes.body?.result?.reference);
const article = artRes.body?.result;
const outRes = await act(tokens.exec, 'recordStockMovement', { articleId: article.id, type: 'Sortie', quantite: 12, commandeId: order.id, motif: 'Impression brochures DMG (6000 pages A3+)' });
check('Exécutant enregistre une sortie stock imputée à la commande', outRes.status === 200);
const outFail = await act(tokens.exec, 'recordStockMovement', { articleId: article.id, type: 'Sortie', quantite: 999999, commandeId: order.id, motif: 'Test rupture' });
check('Refus sortie supérieure au stock disponible (STK-01)', outFail.status === 200 && outFail.body?.toast?.type === 'error', outFail.body?.toast?.text?.slice(0, 50));
const o8 = (await api('/api/state', tokens.dir)).body.state.orders.find((o: any) => o.id === order.id);
check('Coût matière alimenté par la sortie (12 × 185 000)', o8.coutMatiere === 12 * 185000, `${o8.coutMatiere} GNF`);

const invGen = await act(tokens.chef, 'generateInventorySession', { cycle: 'Hebdomadaire' });
check('Feuille d\'inventaire hebdomadaire générée', invGen.status === 200, invGen.body?.result?.id);
const inv = invGen.body?.result;
const counts: any = {};
for (const l of inv.lignes) counts[l.articleId] = { physique: l.quantiteTheorique, motif: '' };
counts[article.id] = { physique: 25, motif: '' };
const invSubmitNoMotif = await act(tokens.chef, 'submitInventoryCount', { sessionId: inv.id, counts });
check('STK-03 : écart sans motif refusé', invSubmitNoMotif.status === 200 && invSubmitNoMotif.body?.result?.ok === false, invSubmitNoMotif.body?.result?.error?.slice(0, 60));
counts[article.id] = { physique: 25, motif: '3 rames dégradées humidité (rebut)' };
const invSubmit = await act(tokens.chef, 'submitInventoryCount', { sessionId: inv.id, counts });
check('Comptage soumis avec écart motivé', invSubmit.status === 200 && invSubmit.body?.result?.ok === true);
const invVal = await act(tokens.compt, 'validateInventorySession', { sessionId: inv.id });
check('Validation inventaire par la Comptabilité + ajustement auto', invVal.status === 200);
const s8 = (await api('/api/state', tokens.compt)).body.state;
check('Stock article ajusté à la quantité physique (25)', s8.stockArticles.find((a: any) => a.id === article.id)?.quantiteActuelle === 25);
check('Mouvement type Ajustement créé', s8.stockMovements.some((m: any) => m.type === 'Ajustement' && m.articleId === article.id));
endPhase();

// ══════════════════ PHASE 9 — CONTRÔLE QUALITÉ, SOLDE, LIVRAISON, CLÔTURE ══════════════════
phase('PHASE 9 · Livraison & clôture (Chemin Unique fin)');
const qua = await act(tokens.chef, 'confirmQualityAndDelivery', { orderId: order.id });
check('Contrôle qualité validé → LIVRÉE', qua.status === 200);
const o9 = (await api('/api/state', tokens.dir)).body.state.orders.find((o: any) => o.id === order.id);
check('Statut LIVRÉE, phase 9', o9.statut === 'LIVRÉE' && o9.phase === 9);

const solde = netTTC - acompte;
const encSolde = await act(tokens.compt, 'recordEncaissement', { commandeId: order.id, montant: solde, mode: 'Orange Money', typeImputation: 'Solde' });
check(`Solde encaissé (${solde} GNF, Orange Money)`, encSolde.status === 200, encSolde.body?.result?.recuNumero);
const s9 = (await api('/api/state', tokens.compt)).body.state;
check('Factures de la commande passées PAYÉ après soldage', s9.documents.filter((d: any) => d.commandeId === order.id && (d.type === 'FACTURE')).every((d: any) => d.statut === 'PAYÉ'));

const blRes = await act(tokens.assist, 'createCommercialDoc', { type: 'BON_LIVRAISON', commandeId: order.id, montantHT: 0, tvaPourcent: 0, designation: 'BL émargé DMG — livraison brochures & panneaux' });
check('Bon de livraison généré par l\'Assistante', blRes.status === 200, blRes.body?.result?.numero);
check('BL routé vers 10_LIVRAISON_CLOTURE/', blRes.body?.result?.drivePath?.startsWith('10_LIVRAISON_CLOTURE/'), blRes.body?.result?.drivePath);

const s9b = (await api('/api/state', tokens.dir)).body.state;
const o9b = s9b.orders.find((o: any) => o.id === order.id);
const encaisseComplet = o9b.montantEncaisse >= Math.round(o9b.montantDevis * (1 - o9b.remisePourcent / 100));
check('Complétude clôture : solde 100 % encaissé', encaisseComplet, `${o9b.montantEncaisse}/${Math.round(o9b.montantDevis * 0.9)}`);
const surv = { noteGlobale: 5, respectDelai: 'En avance', commentaire: 'Très satisfait de la réactivité de l\'atelier.' };
const close = await act(tokens.assist, 'closeOrder', { orderId: order.id, survey: surv });
check('Clôture avec enquête de satisfaction (CMD-06)', close.status === 200);
const follow = await act(tokens.com, 'addPostClosureFollowup', { orderId: order.id, note: 'Renouvellement campagne T2 2027 confirmé par M. Fofana.' });
check('Suivi post-clôture consigné', follow.status === 200);
const o9c = (await api('/api/state', tokens.dir)).body.state.orders.find((o: any) => o.id === order.id);
check('Commande CLÔTURÉE avec enquête enregistrée', o9c.statut === 'CLÔTURÉE' && o9c.enqueteSatisfaction?.noteGlobale === 5);

// Test d'intrusion P1-a : clôturer une commande vierge → REFUS attendu (correctif CMD-06 serveur)
const cli3Res = await act(tokens.com, 'addClient', { raisonSociale: 'Coopérative Artisanale Kissos', secteur: 'Artisanat', adresse: 'Kissosso', modePaiementHabituel: 'Espèces', conditionsCommerciales: '', segment: 'ponctuel', commercialReferent: logCom.user.nom, notesInternes: '', contacts: [{ id: 'CT-9', nom: 'M. Sylla', fonction: 'Président', telephone: '620111222', email: 's@cak.gn' }] });
const cli3 = cli3Res.body?.result;
const ord3Res = await act(tokens.com, 'createOrder', { clientId: cli3.id, serviceId: service.id, titre: 'Test intrusion clôture', descriptionBesoin: '-', quantites: '1', delaiSouhaite: '30/06/2027', montantDevis: 1000000, remisePourcent: 0 });
const ord3 = ord3Res.body?.result;
const closeHack = await act(tokens.com, 'closeOrder', { orderId: ord3.id, survey: surv });
if (closeHack.status === 200) finding('INTÉGRITÉ : closeOrder clôture toujours une commande VIERGE via API (correctif P1-a non effectif).');
else check('P1-a corrigé : clôture d\'une commande incomplète REFUSÉE (CMD-06 serveur)', true, closeHack.body?.error?.slice(0, 70));
// Assainissement de la commande factice
await act(tokens.com, 'cancelOrLoseOrder', { orderId: ord3.id, statut: 'ANNULÉE', motifSortieAnticipee: 'Commande factice de test d\'intrusion (audit) — annulée.' });
endPhase();

// ══════════════════ PHASE 10 — VERROUS V2/V5 + SORTIES ANTICIPÉES ══════════════════
phase('PHASE 10 · Dérogation V2, révision V5, annulation/perte');
const ord2Res = await act(tokens.com, 'createOrder', { clientId: client.id, serviceId: 'SRV-07', titre: 'Abonnement magazine Réussite 2027 — DMG', descriptionBesoin: '12 numéros + 4 encarts', quantites: '12', delaiSouhaite: '31/12/2027', montantDevis: 9600000, remisePourcent: 0 });
const ord2 = ord2Res.body?.result;
const v1b = await act(tokens.chef, 'launchExecution', { orderId: ord2.id });
check('V1 sur 2e commande : exécution refusée (jalons vides)', v1b.body?.result?.ok === false);
const derog = await act(tokens.dir, 'grantDerogation', { orderId: ord2.id, motif: 'Urgence éditoriale — numéro spécial 60 ans, régularisation J1/J4 sous 15 j' });
check('V2 : dérogation accordée par la Directrice uniquement', derog.status === 200);
const derogChef = await act(tokens.chef, 'grantDerogation', { orderId: ord2.id, motif: 'tentative' });
check('RBAC : Chef de pôle refusé sur dérogation (403)', derogChef.status === 403);
const o10 = (await api('/api/state', tokens.dir)).body.state.orders.find((o: any) => o.id === ord2.id);
check('Dérogation active : statut EN EXÉCUTION + motif consigné', o10.derogationActive === true && o10.statut === 'EN EXÉCUTION', o10.motifDerogation?.slice(0, 40));

// V5 sur 3e commande : valider J1 puis modifier le montant
const ord3bRes = await act(tokens.com, 'createOrder', { clientId: cli3.id, serviceId: service.id, titre: 'Roll-ups salon agricole', descriptionBesoin: '5 roll-ups', quantites: '5', delaiSouhaite: '15/05/2027', montantDevis: 4000000, remisePourcent: 0 });
const ord3b = ord3bRes.body?.result;
await act(tokens.com, 'validateJalon', { orderId: ord3b.id, code: 'J1', pieceRef: 'Devis roll-ups accepté' });
const v5 = await act(tokens.compt, 'updateOrderAmountWithV5', { orderId: ord3b.id, newAmount: 4500000, motif: 'Ajout 6e roll-up' });
check('Modification montant appliquée (Comptabilité autorisée)', v5.status === 200);
const oV5 = (await api('/api/state', tokens.dir)).body.state.orders.find((o: any) => o.id === ord3b.id);
check('V5 : montant mis à jour (4 500 000)', oV5.montantDevis === 4500000);
check('V5 : statut revenu EN VALIDATION + verrou jalons réarmé', oV5.statut === 'EN VALIDATION' && oV5.verrouJalons === true);
check('V5 : J1 reste VALIDE (seuls J2/J4 sont réinitialisables)', oV5.jalons.find((j: any) => j.code === 'J1')?.statut === 'VALIDE');

const annul = await act(tokens.com, 'cancelOrLoseOrder', { orderId: ord2.id, statut: 'ANNULÉE', motifSortieAnticipee: 'Report de la campagne éditoriale par le client (numéro spécial annulé).' });
check('Annulation avec motif de sortie anticipée', annul.status === 200);
const perd = await act(tokens.com, 'cancelOrLoseOrder', { orderId: ord3b.id, statut: 'PERDUE', motifSortieAnticipee: 'Salon reporté — client hors budget 2027.' });
check('Perte avec motif journalisée', perd.status === 200);

// Test négatif P1-b : encaissement négatif sur commande sortie anticipée → REFUS attendu (correctif)
const negEnc = await act(tokens.compt, 'recordEncaissement', { commandeId: ord3b.id, montant: -1000000, mode: 'Espèces', typeImputation: 'À imputer' });
if (negEnc.status === 200) finding('SÉCURITÉ : encaissement NÉGATIF toujours accepté (correctif P1-b non effectif).');
else check('P1-b corrigé : encaissement négatif / commande sortie REFUSÉ', true, negEnc.body?.error?.slice(0, 70));
endPhase();

// ══════════════════ PHASE 11 — RH & PRESTATAIRES ══════════════════
phase('PHASE 11 · RH — personnel, contrats, missions prestataires');
const empRes = await act(tokens.rh, 'addEmployee', {
  nom: 'Bangoura Aïssatou', poste: 'Graphiste maquettiste', poleId: service.poleId, poleLabel: service.poleLabel,
  typeContrat: 'CDD', dateEntree: '05/01/2027', dateEcheance: '04/07/2027', joursAvantEcheance: 210,
  salaireBaseGNF: 4500000, primesMoisGNF: 300000, avancesMoisGNF: 0, presenceStatut: 'Présent', piecesDossier: ['Contrat CDD', 'CV', 'CNSS'],
});
check('Embauche enregistrée par le RH (dossier Drive EMPLOYE_…)', empRes.status === 200, empRes.body?.result?.codeDrive);
const emp = empRes.body?.result;
const contract = await act(tokens.rh, 'generateEmployeeContract', { employeeId: emp.id, contractType: 'CDI' });
check('Génération de contrat (CDD → CDI) archivée au dossier', contract.status === 200);
const oContract = (await api('/api/state', tokens.rh)).body.state.employees.find((e: any) => e.id === emp.id);
check('Échéance CDI levée + pièce ajoutée', oContract.typeContrat === 'CDI' && !oContract.dateEcheance);
const presence = await act(tokens.rh, 'updateEmployeePresence', { employeeId: emp.id, presenceStatut: 'Mission' });
check('Pointage présence (Mission)', presence.status === 200);
const rlsEmp = (await api('/api/state', tokens.com)).body.state;
check('RLS RH : salaires invisibles hors Direction/RH/Compta (employés)', rlsEmp.employees.length === 0, `${rlsEmp.employees.length} visible(s) pour commercial`);

const misRes = await act(tokens.chef, 'createProviderMission', { prestataireId: 'PRV-EXT', prestataireNom: 'Atelier Pose Conakry (APC)', commandeId: order.id, intitule: 'Pose 50 panneaux 4x3 + dépose', montantNegocie: 3800000, deadline: '20/02/2027' });
check('Mission prestataire créée par le Chef de pôle', misRes.status === 200);
const mission = misRes.body?.result;
const payBefore = await act(tokens.chef, 'advanceMissionStatus', { missionId: mission.id, nextStatus: 'PAYÉE' });
check('RH-04 : paiement d\'une mission non validée REFUSÉ', payBefore.status === 200 && payBefore.body?.toast?.type === 'error', payBefore.body?.toast?.text?.slice(0, 50));
const s11 = (await api('/api/state', tokens.dir)).body.state;
const misApproval = s11.pendingApprovals.find((p: any) => p.type === 'Mission prestataire' && p.targetId === mission.id);
await act(tokens.dir, 'handleApprovalDecision', { approvalId: misApproval.id, decision: 'Validé', motif: 'Devis APC conforme, acompte DMG encaissé' });
const afterVal = (await api('/api/state', tokens.dir)).body.state.missions.find((m: any) => m.id === mission.id);
check('Validation Directrice → mission VALIDÉE', afterVal.statut === 'VALIDÉE' && afterVal.valideeParDirectrice === true);
const payOk = await act(tokens.compt, 'advanceMissionStatus', { missionId: mission.id, nextStatus: 'PAYÉE' });
check('Paiement mission après validation (Comptabilité)', payOk.status === 200);

const payroll = await act(tokens.dir, 'payMonthlyPayroll');
check('Paie mensuelle versée par la Directrice (masse salariale)', payroll.status === 200, payroll.body?.toast?.text);
const sPay = (await api('/api/state', tokens.dir)).body.state;
const payDep = sPay.depenses.find((d: any) => d.nature === 'MASSE_SALARIALE');
check('Dépense de paie enregistrée et PAYÉE', payDep?.statut === 'Payée', `${payDep?.montantReel} GNF`);
const payroll2 = await act(tokens.dir, 'payMonthlyPayroll');
check('Anti-double paie : second versement du mois refusé', payroll2.status === 200 && payroll2.body?.toast?.type === 'warning', payroll2.body?.toast?.text?.slice(0, 50));

const rec1 = await act(tokens.compt, 'addRecurringCharge', { poste: 'Abonnement fibre Orange Pro', categorieCharge: 'Internet fibre & Téléphonie', periodicite: 'Mensuelle', montantPrevisionnel: 850000, fournisseur: 'Orange Guinée', modePaiement: 'Orange Money', pieceAttendue: 'Facture opérateur' });
const recPay = await act(tokens.compt, 'payRecurringCharge', { chargeId: rec1.body?.result?.id, montantReel: 850000 });
check('Charge récurrente créée puis réglée (850 000 GNF)', recPay.status === 200);
endPhase();

// ══════════════════ PHASE 12 — ASSISTANTE DE DIRECTION ══════════════════
phase('PHASE 12 · Assistante — agenda, courrier, tâches, réservations');
const agenda = await act(tokens.assist, 'addAgendaEvent', { titre: 'Remise des épreuves DMG', type: 'Rendez-vous client', date: '12/02/2027', heure: '10:30', lieu: 'Siège DMG Kaloum', participants: [logCom.user.nom, 'M. Fofana'], commandeId: order.id, clientNom: 'DMG', rappelMinutes: 45 });
check('Rendez-vous client ajouté à l\'agenda partagé', agenda.status === 200);
const mail = await act(tokens.assist, 'addMailRecord', { sens: 'Entrant', tiers: 'DMG — Direction', objet: 'Bon de commande BC-4471 original signé', destinataireInterne: logCom.user.nom, pieceScannee: 'scan-bc4471.pdf', statut: 'En cours', date: '08/02/2027' });
check('Courrier entrant enregistré avec scan', mail.status === 200);
const mailToggle = await act(tokens.assist, 'toggleMailStatus', { mailId: mail.body?.result?.id });
check('Courrier basculé « Traité »', mailToggle.status === 200);
const task = await act(tokens.assist, 'addDelegatedTask', { titre: 'Relancer imprimeur bâches (livraison GSS)', description: 'Vérifier réception bâche vinyle avant lancement pose', assigneA: execLoginOn.user.nom, priorite: 'Haute', echeance: '10/02/2027', commandeId: order.id, clientNom: 'DMG' });
check('Tâche déléguée haute priorité créée', task.status === 200);
const taskUpd = await act(tokens.exec, 'updateTaskStatus', { taskId: task.body?.result?.id, statut: 'En cours' });
check('Exécutant met à jour sa tâche', taskUpd.status === 200);
const res1 = await act(tokens.assist, 'addReservation', { ressource: 'Salle de réunion Kaloum', date: '12/02/2027', creneau: '09:00-10:00', reservePar: logCom.user.nom, motif: 'Brief interne avant remise épreuves' });
check('Réservation salle acceptée', res1.status === 200 && res1.body?.result?.ok === true);
const res2 = await act(tokens.com, 'addReservation', { ressource: 'Salle de réunion Kaloum', date: '12/02/2027', creneau: '09:00-10:00', reservePar: logCom.user.nom, motif: 'Conflit volontaire' });
check('Conflit de créneau REFUSÉ (doublon détecté)', res2.status === 200 && res2.body?.result?.ok === false, res2.body?.result?.error?.slice(0, 60));
endPhase();

// ══════════════════ PHASE 13 — ADMINISTRATION & TRAÇABILITÉ ══════════════════
phase('PHASE 13 · Administration, journal d\'audit, notifications');
const famRes = await act(tokens.admin, 'addServiceFamily', { nom: 'Podcast & Audio branding', prestationsTypiques: 'Jingles, habillage sonore, podcasts', unitesOeuvre: 'Forfait production audio', livrablesTypiques: 'Fichiers WAV master + stems', poleId: 'creation', poleLabel: 'Pôle création', jalonsObligatoires: ['J1', 'J4'], jalonsMasques: ['J3', 'J5'], acomptePourcent: 50, remarqueGabarit: 'BAT audio avant diffusion', checklistExecution: ['Brief audio', 'Maquette jingle', 'Validation client', 'Livraison WAV'] });
check('Ajout d\'une famille de services sans développeur (extensibilité)', famRes.status === 200, famRes.body?.result?.id);
const mfa = await act(tokens.admin, 'toggleUserMfa', { userId: commerc.id });
check('Bascule MFA d\'un compte (paramétrage)', mfa.status === 200);

const audit = (await api('/api/audit', tokens.dir)).body;
const auditCount = Array.isArray(audit) ? audit.length : 0;
check('Journal d\'audit alimenté (append-only)', auditCount >= 40, `${auditCount} entrées`);
const sampleActions = ['CLIENT_CREE', 'COMMANDE_CREEE', 'JALON_VALIDE', 'ENCAISSEMENT_ENREGISTRE', 'DEPENSE_STATUT', 'INVENTAIRE_VALIDE', 'COMMANDE_CLOTUREE', 'MISSION_STATUT', 'COMPTE_STATUT'];
const missingAudit = sampleActions.filter((a) => !audit.some((e: any) => e.action === a));
check('Couverture d\'audit des 9 actions clés', missingAudit.length === 0, missingAudit.length ? `manquantes: ${missingAudit.join(', ')}` : 'toutes présentes');
const phrase = audit.find((e: any) => e.action === 'ENCAISSEMENT_ENREGISTRE');
check('Traçabilité « phrase naturelle » qui fait quoi/comment', !!phrase?.phraseNaturelle && /a enregistré un encaissement/.test(phrase.phraseNaturelle), phrase?.phraseNaturelle?.slice(0, 70));

// P2 corrigé : les actions doivent désormais générer des notifications ciblées
const notifs = (await api('/api/state', tokens.dir)).body.state.notifications;
if (notifs.length === 0) finding('INERTIE : le centre de notifications est toujours vide (correctif P2 non effectif).');
else check(`P2 corrigé : notifications générées automatiquement (${notifs.length} pour la Direction)`, true, notifs.slice(0, 2).map((n: any) => n.titre).join(' · '));

const markRead = await act(tokens.dir, 'markAllNotificationsRead');
check('Marquage global des notifications lu (ne casse rien)', markRead.status === 200);

const auditRh = (await api('/api/audit', tokens.rh));
check('RBAC : journal d\'audit refusé au profil RH (403)', auditRh.status === 403);

// P3 corrigé : cycle complet corbeille (suppression → payload → restauration réelle)
const binRes = await act(tokens.assist, 'addClient', { raisonSociale: 'Boulangerie Test Corbeille', secteur: 'Boulangerie', adresse: 'Matam', modePaiementHabituel: 'Espèces', conditionsCommerciales: '', segment: 'ponctuel', commercialReferent: logCom.user.nom, notesInternes: '', contacts: [{ id: 'CT-BIN', nom: 'M. Camara', fonction: 'Gérant', telephone: '620999888', email: 'b@btc.gn' }] });
const binClient = binRes.body?.result;
const delCli = await act(tokens.assist, 'deleteClient', { clientId: binClient.id });
check('P3 corrigé : suppression client → corbeille 30 j', delCli.status === 200);
const s13b = (await api('/api/state', tokens.admin)).body.state;
const binItem = s13b.trash.find((t: any) => t.typeObjet === 'Client' && t.payloadJson?.id === binClient.id);
check('Corbeille alimentée avec payload complet', !!binItem, binItem?.libelle);
check('Client retiré du CRM après suppression', !s13b.clients.some((c: any) => c.id === binClient.id));
const rest = await act(tokens.admin, 'restoreTrashItem', { trashId: binItem.id });
check('Restauration réelle depuis la corbeille', rest.status === 200);
const s13c = (await api('/api/state', tokens.admin)).body.state;
check('Client restauré intégralement dans le CRM', s13c.clients.some((c: any) => c.id === binClient.id));

// Garde-fou suppression : client avec commandes actives → refus ; deleteOrder → corbeille
const binOrderRes = await act(tokens.com, 'createOrder', { clientId: binClient.id, serviceId: service.id, titre: 'Commande active de garde-fou', descriptionBesoin: '-', quantites: '1', delaiSouhaite: '31/12/2027', montantDevis: 500000, remisePourcent: 0 });
const binOrder = binOrderRes.body?.result;
const delGuard = await act(tokens.admin, 'deleteClient', { clientId: binClient.id });
check('Suppression client avec commandes actives REFUSÉE', delGuard.status === 403 && !!delGuard.body?.error, delGuard.body?.error?.slice(0, 60));
const delOrder = await act(tokens.admin, 'deleteOrder', { orderId: binOrder.id });
check('deleteOrder : commande vierge → corbeille', delOrder.status === 200);
const s13d = (await api('/api/state', tokens.admin)).body.state;
check('Commande en corbeille avec payload complet', s13d.trash.some((t: any) => t.typeObjet === 'Commande' && t.payloadJson?.id === binOrder.id));
check('Commande retirée du portefeuille après suppression', !s13d.orders.some((o: any) => o.id === binOrder.id));
endPhase();

// ══════════════════ PHASE 14 — COHÉRENCE FINALE & FINANCES ══════════════════
phase('PHASE 14 · Cohérence financière finale');
const fin = (await api('/api/state', tokens.compt)).body.state;
const o14 = fin.orders.find((o: any) => o.id === order.id);
const missions = fin.missions.filter((m: any) => m.commandeId === order.id && (m.statut === 'VALIDÉE' || m.statut === 'PAYÉE'));
const finance = computeDispatchedProjectFinance(o14, fin.depenses, missions);
check('Reste à encaisser = 0 GNF (commande soldée)', finance.resteAEncaisser === 0, `${finance.resteAEncaisser}`);
const coutAttendu = 6500000 + 3800000 + 12 * 185000;
check('Coût total projet cohérent (dépenses 6,5 M + mission 3,8 M + matière 2,22 M)', finance.coutTotal === coutAttendu, `${finance.coutTotal} vs attendu ${coutAttendu}`);
const margeAttendue = netTTC - coutAttendu;
check('Marge brute cohérente (net 22,5 M − coûts)', finance.margeBrute === margeAttendue, `${finance.margeBrute} GNF (taux ${finance.tauxMarge} %)`);
check('Marge positive et plausible pour l\'agence', finance.tauxMarge > 20 && finance.tauxMarge < 70, `${finance.tauxMarge} %`);

const encaissementsTotal = fin.encaissements.filter((e: any) => e.commandeId === order.id).reduce((s: number, e: any) => s + e.montant, 0);
check('Somme des encaissements = montant encaissé de la commande', encaissementsTotal === o14.montantEncaisse, `${encaissementsTotal}`);
check('Trésorerie : encaissements ≥ dépenses engagées (santé)', fin.encaissements.reduce((s: number, e: any) => s + e.montant, 0) >= fin.depenses.filter((d: any) => d.statut !== 'Refusée').reduce((s: number, d: any) => s + d.montantReel, 0));

const driveFiles = o14.fichiersDrive;
const driveFolders = new Set(driveFiles.map((f: any) => f.sousDossier));
check('Archivage Drive : ≥ 4 sous-dossiers normalisés utilisés', driveFolders.size >= 4, [...driveFolders].join(' · '));

const dashData = (await api('/api/state', tokens.dir)).body.state;
const closedCount = dashData.orders.filter((o: any) => o.statut === 'CLÔTURÉE').length;
const annulee = dashData.orders.filter((o: any) => o.statut === 'ANNULÉE').length;
const perdue = dashData.orders.filter((o: any) => o.statut === 'PERDUE').length;
check('Portefeuille final cohérent : 1 clôturée, 1 annulée, 1 perdue', closedCount >= 1 && annulee >= 2 && perdue === 1, `${closedCount}/${annulee}/${perdue}`);
endPhase();

// ══════════════════ BILAN ══════════════════
const pass = results.filter((r) => r.ok).length;
const fail = results.filter((r) => !r.ok).length;
console.log(`\n════════════════════════════════════════════`);
console.log(`BILAN : ${pass} PASS / ${fail} FAIL — ${results.length} contrôles`);
if (fail > 0) {
  console.log('\nÉchecs :');
  for (const r of results.filter((r) => !r.ok)) console.log(`  ❌ [${r.phase}] ${r.label}${r.detail ? ` — ${r.detail}` : ''}`);
}
if (findings.length) {
  console.log('\nANOMALIES DÉTECTÉES :');
  findings.forEach((f, i) => console.log(`  ⚠️  ${i + 1}. ${f}`));
}
console.log('\nAudit terminé.');
