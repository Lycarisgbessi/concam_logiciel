import fs from 'node:fs';
import path from 'node:path';
import { asc, desc, eq } from 'drizzle-orm';
import { ensurePostgresSchema, getDb, isDatabaseConfigured } from '../db/index.ts';
import { hashPassword } from './auth.ts';
import {
  agendaEventsTable,
  auditLogTable,
  caisseMouvementsTable,
  catalogueItemsTable,
  clientsTable,
  commercialDocumentsTable,
  commandesWebTable,
  delegatedTasksTable,
  depensesTable,
  employeesTable,
  encaissementsTable,
  equipementsTable,
  inventoriesTable,
  mailRecordsTable,
  mediaParutionsTable,
  mediaVentesTable,
  messagesTable,
  nettoyageMissionsTable,
  notificationsTable,
  ordersTable,
  siteStatsTable,
  pendingApprovalsTable,
  providerMissionsTable,
  providersTable,
  recurringChargesTable,
  resourceReservationsTable,
  serviceFamiliesTable,
  stockArticlesTable,
  stockMovementsTable,
  systemSettingsTable,
  trashItemsTable,
  uniteProjetsTable,
  usersTable,
  vlxTransactionsTable,
} from '../db/schema.ts';
import { INITIAL_SERVICE_FAMILIES, INITIAL_USERS } from '../data/seedData.ts';
import type { PoleId, UniteId, UserAccount, UserRole } from '../types/concam.ts';
import { getUniteForRole } from '../config/unites.ts';
import {
  createDefaultSnapshot,
  executeAppAction,
  type ActionExecutionOutput,
  type AppActionName,
  type AppDataSnapshot,
} from '../utils/stateEngine.ts';
import { getNextSequentialCode } from '../utils/businessRules.ts';
import { demoPassword } from '../config/demo.ts';

export interface StoredUserRecord extends UserAccount {
  passwordHash: string | null;
}

interface LocalDbFileShape {
  passwordHashes: Record<string, string>;
  snapshot: AppDataSnapshot;
}

const LOCAL_DATA_DIR = path.resolve(process.cwd(), '.data');
const LOCAL_DB_FILE = path.join(LOCAL_DATA_DIR, 'concam-db.json');

let localWriteQueue: Promise<unknown> = Promise.resolve();

function enqueueLocalOp<T>(fn: () => Promise<T> | T): Promise<T> {
  const next = localWriteQueue.then(() => fn());
  localWriteQueue = next.catch(() => undefined);
  return next;
}

function readLocalFileUnlocked(): LocalDbFileShape {
  if (!fs.existsSync(LOCAL_DB_FILE)) {
    const initial: LocalDbFileShape = {
      passwordHashes: {},
      snapshot: createDefaultSnapshot(true),
    };
    writeLocalFileUnlocked(initial);
    return initial;
  }
  const raw = fs.readFileSync(LOCAL_DB_FILE, 'utf8');
  const parsed = JSON.parse(raw) as Partial<LocalDbFileShape>;
  const defaults = createDefaultSnapshot(true);
  return {
    passwordHashes: parsed.passwordHashes || {},
    snapshot: {
      ...defaults,
      ...(parsed.snapshot || {}),
      users: parsed.snapshot?.users?.length ? parsed.snapshot.users : defaults.users,
      serviceFamilies: parsed.snapshot?.serviceFamilies?.length
        ? parsed.snapshot.serviceFamilies
        : defaults.serviceFamilies,
    },
  };
}

function writeLocalFileUnlocked(data: LocalDbFileShape): void {
  fs.mkdirSync(LOCAL_DATA_DIR, { recursive: true });
  const tmpFile = `${LOCAL_DB_FILE}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpFile, LOCAL_DB_FILE);
}

function nowFR(): string {
  const d = new Date();
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} ${hh}:${min}`;
}

async function seedPostgresDefaultsIfEmpty(): Promise<void> {
  const db = getDb();
  if (!db) return;
  await ensurePostgresSchema();

  // Migration permanente : upsert les comptes seed (ajoute les responsables d'unités
  // aux bases déjà déployées, rafraîchit rôle/libellé/unité sans toucher aux mots de passe).
  // Les nouveaux comptes d'unité reçoivent le mot de passe de démonstration (non-secret démo).
  const DEMO_UNIT_PASSWORD = demoPassword();
  const DEMO_UNIT_EMAILS = new Set(['media@concam.gn', 'nettoyage@concam.gn', 'logistique@concam.gn', 'operateur@concam.gn', 'agence@concam.gn']);
  for (const u of INITIAL_USERS) {
    await db
      .insert(usersTable)
      .values({
        id: u.id,
        nom: u.nom,
        email: u.email.toLowerCase(),
        passwordHash: DEMO_UNIT_EMAILS.has(u.email.toLowerCase()) ? hashPassword(DEMO_UNIT_PASSWORD) : null,
        role: u.role,
        roleLabel: u.roleLabel,
        pole: u.pole ?? null,
        poleLabel: u.poleLabel ?? null,
        unite: u.unite ?? null,
        actif: u.actif,
        mfaActive: u.mfaActive,
        derniereConnexion: u.derniereConnexion,
        appareil: u.appareil,
        initials: u.initials,
      })
      .onConflictDoUpdate({
        target: usersTable.id,
        set: {
          role: u.role,
          roleLabel: u.roleLabel,
          pole: u.pole ?? null,
          poleLabel: u.poleLabel ?? null,
          unite: u.unite ?? null,
          updatedAt: new Date(),
        },
      });
  }

  const existingServices = await db
    .select({ id: serviceFamiliesTable.id })
    .from(serviceFamiliesTable)
    .limit(1);
  if (existingServices.length === 0) {
    for (const s of INITIAL_SERVICE_FAMILIES) {
      await db
        .insert(serviceFamiliesTable)
        .values({
          id: s.id,
          numero: s.numero,
          nom: s.nom,
          prestationsTypiques: s.prestationsTypiques,
          unitesOeuvre: s.unitesOeuvre,
          livrablesTypiques: s.livrablesTypiques,
          poleId: s.poleId,
          poleLabel: s.poleLabel,
          jalonsObligatoires: s.jalonsObligatoires,
          jalonsMasques: s.jalonsMasques,
          acomptePourcent: s.acomptePourcent,
          remarqueGabarit: s.remarqueGabarit,
          checklistExecution: s.checklistExecution,
        })
        .onConflictDoNothing();
    }
  }
}

async function loadPostgresSnapshot(txOrDb: NonNullable<ReturnType<typeof getDb>>): Promise<AppDataSnapshot> {
  const [
    usersRows,
    settingsRows,
    serviceRows,
    clientRows,
    orderRows,
    docRows,
    encRows,
    depRows,
    recRows,
    artRows,
    movRows,
    invRows,
    empRows,
    prvRows,
    misRows,
    agendaRows,
    mailRows,
    taskRows,
    resRows,
    appRows,
    auditRows,
    notifRows,
    trashRows,
    caisseRows,
    parutionRows,
    mediaVenteRows,
    nettoyageRows,
    equipementRows,
    catalogueRows,
    transactionRows,
    projetRows,
    messageRows,
    siteStatRows,
    commandeWebRows,
  ] = await Promise.all([
    txOrDb.select().from(usersTable).orderBy(asc(usersTable.id)),
    txOrDb.select().from(systemSettingsTable),
    txOrDb.select().from(serviceFamiliesTable).orderBy(asc(serviceFamiliesTable.numero)),
    txOrDb.select().from(clientsTable),
    txOrDb.select().from(ordersTable),
    txOrDb.select().from(commercialDocumentsTable),
    txOrDb.select().from(encaissementsTable),
    txOrDb.select().from(depensesTable),
    txOrDb.select().from(recurringChargesTable),
    txOrDb.select().from(stockArticlesTable),
    txOrDb.select().from(stockMovementsTable),
    txOrDb.select().from(inventoriesTable),
    txOrDb.select().from(employeesTable),
    txOrDb.select().from(providersTable),
    txOrDb.select().from(providerMissionsTable),
    txOrDb.select().from(agendaEventsTable),
    txOrDb.select().from(mailRecordsTable),
    txOrDb.select().from(delegatedTasksTable),
    txOrDb.select().from(resourceReservationsTable),
    txOrDb.select().from(pendingApprovalsTable),
    txOrDb.select().from(auditLogTable).orderBy(desc(auditLogTable.seq)),
    txOrDb.select().from(notificationsTable),
    txOrDb.select().from(trashItemsTable),
    txOrDb.select().from(caisseMouvementsTable),
    txOrDb.select().from(mediaParutionsTable),
    txOrDb.select().from(mediaVentesTable),
    txOrDb.select().from(nettoyageMissionsTable),
    txOrDb.select().from(equipementsTable),
    txOrDb.select().from(catalogueItemsTable),
    txOrDb.select().from(vlxTransactionsTable),
    txOrDb.select().from(uniteProjetsTable),
    txOrDb.select().from(messagesTable),
    txOrDb.select().from(siteStatsTable),
    txOrDb.select().from(commandesWebTable),
  ]);

  const driveSetting = settingsRows.find((s) => s.key === 'drive_used_mb');
  const driveUsedMb =
    typeof driveSetting?.valueJson === 'number' ? driveSetting.valueJson : 0;

  return {
    users: usersRows.map((u) => ({
      id: u.id,
      nom: u.nom,
      email: u.email,
      role: u.role as UserRole,
      roleLabel: u.roleLabel,
      pole: (u.pole as PoleId | null) || undefined,
      poleLabel: u.poleLabel || undefined,
      unite: (u.unite as UniteId | null) || getUniteForRole(u.role as UserRole),
      actif: u.actif,
      mfaActive: u.mfaActive,
      derniereConnexion: u.derniereConnexion,
      appareil: u.appareil,
      initials: u.initials,
    })),
    driveUsedMb,
    serviceFamilies: serviceRows.map((s) => ({
      id: s.id,
      numero: s.numero,
      nom: s.nom,
      prestationsTypiques: s.prestationsTypiques,
      unitesOeuvre: s.unitesOeuvre,
      livrablesTypiques: s.livrablesTypiques,
      poleId: s.poleId as PoleId,
      poleLabel: s.poleLabel,
      jalonsObligatoires: s.jalonsObligatoires,
      jalonsMasques: s.jalonsMasques,
      acomptePourcent: s.acomptePourcent,
      remarqueGabarit: s.remarqueGabarit,
      checklistExecution: s.checklistExecution,
    })),
    clients: clientRows.map((c) => ({
      id: c.id,
      codeDrive: c.codeDrive,
      raisonSociale: c.raisonSociale,
      sigle: c.sigle || undefined,
      secteur: c.secteur,
      adresse: c.adresse,
      nif: c.nif || undefined,
      rccm: c.rccm || undefined,
      modePaiementHabituel: c.modePaiementHabituel as AppDataSnapshot['clients'][number]['modePaiementHabituel'],
      conditionsCommerciales: c.conditionsCommerciales,
      segment: c.segment as AppDataSnapshot['clients'][number]['segment'],
      statutProspect: (c.statutProspect || undefined) as AppDataSnapshot['clients'][number]['statutProspect'],
      motifPerte: c.motifPerte || undefined,
      prochaineAction: c.prochaineAction || undefined,
      echeancierRecurrent: c.echeancierRecurrent || undefined,
      commercialReferent: c.commercialReferent,
      notesInternes: c.notesInternes,
      contacts: c.contacts,
      relances: c.relances,
      createdAt: c.createdAt,
    })),
    orders: orderRows.map((o) => ({
      id: o.id,
      titre: o.titre,
      clientId: o.clientId,
      clientNom: o.clientNom,
      serviceId: o.serviceId,
      serviceNom: o.serviceNom,
      poleId: o.poleId as PoleId,
      poleLabel: o.poleLabel,
      phase: o.phase,
      statut: o.statut as AppDataSnapshot['orders'][number]['statut'],
      descriptionBesoin: o.descriptionBesoin,
      quantites: o.quantites,
      delaiSouhaite: o.delaiSouhaite,
      deadlineClient: o.deadlineClient,
      deadlineInterne: o.deadlineInterne || undefined,
      enRetard: o.enRetard,
      montantDevis: o.montantDevis,
      remisePourcent: o.remisePourcent,
      remiseValideeDirectrice: o.remiseValideeDirectrice,
      montantFacture: o.montantFacture,
      montantEncaisse: o.montantEncaisse,
      depensesEngagees: o.depensesEngagees,
      coutMatiere: o.coutMatiere,
      acompteExigePourcent: o.acompteExigePourcent,
      verrouJalons: o.verrouJalons,
      derogationActive: o.derogationActive,
      motifDerogation: o.motifDerogation || undefined,
      derogationPar: o.derogationPar || undefined,
      derogationLe: o.derogationLe || undefined,
      executantAssigne: o.executantAssigne || undefined,
      responsablePole: o.responsablePole || undefined,
      jalons: o.jalons,
      etapesExecution: o.etapesExecution,
      revisions: o.revisions,
      fichiersDrive: o.fichiersDrive,
      driveFolderUrl: o.driveFolderUrl,
      piecesAttendues: o.piecesAttendues,
      enqueteSatisfaction: o.enqueteSatisfaction || undefined,
      motifSortieAnticipee: o.motifSortieAnticipee || undefined,
      suivisCloture: o.suivisCloture || undefined,
      abonnementParent: o.abonnementParent || undefined,
      createdAt: o.createdAt,
      updatedAt: o.updatedAt,
    })),
    documents: docRows.map((d) => ({
      id: d.id,
      type: d.type as AppDataSnapshot['documents'][number]['type'],
      numero: d.numero,
      commandeId: d.commandeId,
      clientId: d.clientId,
      clientNom: d.clientNom,
      dateEmission: d.dateEmission,
      dateEcheance: d.dateEcheance || undefined,
      montantHT: d.montantHT,
      tvaPourcent: d.tvaPourcent,
      montantTTC: d.montantTTC,
      statut: d.statut as AppDataSnapshot['documents'][number]['statut'],
      jalonAssocie: (d.jalonAssocie || undefined) as AppDataSnapshot['documents'][number]['jalonAssocie'],
      drivePath: d.drivePath,
      lignes: d.lignes,
      auteur: d.auteur,
      relancesEnvoyees: d.relancesEnvoyees,
    })),
    encaissements: encRows.map((e) => ({
      id: e.id,
      commandeId: e.commandeId,
      clientNom: e.clientNom,
      date: e.date,
      montant: e.montant,
      mode: e.mode as AppDataSnapshot['encaissements'][number]['mode'],
      referenceTransaction: e.referenceTransaction,
      recuNumero: e.recuNumero,
      justificatifNom: e.justificatifNom,
      typeImputation: e.typeImputation as AppDataSnapshot['encaissements'][number]['typeImputation'],
      enregistrePar: e.enregistrePar,
    })),
    depenses: depRows.map((d) => ({
      id: d.id,
      categorie: d.categorie as AppDataSnapshot['depenses'][number]['categorie'],
      nature: (d.nature || undefined) as AppDataSnapshot['depenses'][number]['nature'],
      sousCategorie: d.sousCategorie || undefined,
      poste: d.poste,
      commandeId: d.commandeId || undefined,
      allocations: d.allocations || undefined,
      fournisseur: d.fournisseur,
      montantEstime: d.montantEstime,
      montantReel: d.montantReel,
      modePaiement: (d.modePaiement || undefined) as AppDataSnapshot['depenses'][number]['modePaiement'],
      periodeMois: d.periodeMois || undefined,
      date: d.date,
      statut: d.statut as AppDataSnapshot['depenses'][number]['statut'],
      factureRef: d.factureRef || undefined,
      sansFactureDerogation: d.sansFactureDerogation || undefined,
      motifDerogation: d.motifDerogation || undefined,
      demandeur: d.demandeur,
    })),
    recurringCharges: recRows.map((r) => ({
      id: r.id,
      poste: r.poste,
      categorieCharge: r.categorieCharge || undefined,
      periodicite: r.periodicite as AppDataSnapshot['recurringCharges'][number]['periodicite'],
      montantPrevisionnel: r.montantPrevisionnel,
      fournisseur: r.fournisseur,
      modePaiement: r.modePaiement as AppDataSnapshot['recurringCharges'][number]['modePaiement'],
      pieceAttendue: r.pieceAttendue,
      payeCeMois: r.payeCeMois,
      montantPayeCeMois: r.montantPayeCeMois ?? undefined,
    })),
    stockArticles: artRows.map((a) => ({
      id: a.id,
      compartiment: (a.compartiment as UniteId | null) ?? 'production',
      reference: a.reference,
      designation: a.designation,
      categorie: a.categorie as AppDataSnapshot['stockArticles'][number]['categorie'],
      unite: a.unite as AppDataSnapshot['stockArticles'][number]['unite'],
      quantiteActuelle: a.quantiteActuelle,
      seuilMini: a.seuilMini,
      seuilMaxi: a.seuilMaxi,
      consommationMoyenneMois: a.consommationMoyenneMois,
      emplacement: a.emplacement,
      fournisseurHabituel: a.fournisseurHabituel,
      prixUnitaireGNF: a.prixUnitaireGNF,
      cycleInventaire: a.cycleInventaire as AppDataSnapshot['stockArticles'][number]['cycleInventaire'],
    })),
    stockMovements: movRows.map((m) => ({
      id: m.id,
      compartiment: (m.compartiment as UniteId | null) ?? 'production',
      articleId: m.articleId,
      articleNom: m.articleNom,
      type: m.type as AppDataSnapshot['stockMovements'][number]['type'],
      quantite: m.quantite,
      commandeId: m.commandeId || undefined,
      valeurGNF: m.valeurGNF,
      auteur: m.auteur,
      date: m.date,
      motif: m.motif,
    })),
    inventories: invRows.map((i) => ({
      id: i.id,
      compartiment: (i.compartiment as UniteId | null) ?? 'production',
      cycle: i.cycle as AppDataSnapshot['inventories'][number]['cycle'],
      date: i.date,
      statut: i.statut as AppDataSnapshot['inventories'][number]['statut'],
      responsableSaisie: i.responsableSaisie,
      validateur: i.validateur || undefined,
      lignes: i.lignes,
    })),
    employees: empRows.map((e) => ({
      id: e.id,
      codeDrive: e.codeDrive,
      nom: e.nom,
      poste: e.poste,
      poleId: e.poleId as PoleId,
      poleLabel: e.poleLabel,
      typeContrat: e.typeContrat as AppDataSnapshot['employees'][number]['typeContrat'],
      dateEntree: e.dateEntree,
      dateEcheance: e.dateEcheance || undefined,
      joursAvantEcheance: e.joursAvantEcheance ?? undefined,
      salaireBaseGNF: e.salaireBaseGNF,
      primesMoisGNF: e.primesMoisGNF,
      avancesMoisGNF: e.avancesMoisGNF,
      presenceStatut: e.presenceStatut as AppDataSnapshot['employees'][number]['presenceStatut'],
      piecesDossier: e.piecesDossier,
      actif: e.actif,
    })),
    providers: prvRows.map((p) => ({
      id: p.id,
      codeDrive: p.codeDrive,
      nom: p.nom,
      specialite: p.specialite,
      telephone: p.telephone,
      conditionsTarifaires: p.conditionsTarifaires,
      contratCadre: p.contratCadre,
    })),
    missions: misRows.map((m) => ({
      id: m.id,
      prestataireId: m.prestataireId,
      prestataireNom: m.prestataireNom,
      commandeId: m.commandeId,
      intitule: m.intitule,
      montantNegocie: m.montantNegocie,
      deadline: m.deadline,
      statut: m.statut as AppDataSnapshot['missions'][number]['statut'],
      valideeParDirectrice: m.valideeParDirectrice,
      factureRef: m.factureRef || undefined,
    })),
    agenda: agendaRows.map((a) => ({
      id: a.id,
      titre: a.titre,
      type: a.type as AppDataSnapshot['agenda'][number]['type'],
      date: a.date,
      heure: a.heure,
      lieu: a.lieu,
      participants: a.participants,
      commandeId: a.commandeId || undefined,
      clientNom: a.clientNom || undefined,
      rappelMinutes: a.rappelMinutes,
    })),
    mailRecords: mailRows.map((m) => ({
      id: m.id,
      sens: m.sens as AppDataSnapshot['mailRecords'][number]['sens'],
      date: m.date,
      tiers: m.tiers,
      objet: m.objet,
      destinataireInterne: m.destinataireInterne,
      pieceScannee: m.pieceScannee,
      statut: m.statut as AppDataSnapshot['mailRecords'][number]['statut'],
    })),
    tasks: taskRows.map((t) => ({
      id: t.id,
      titre: t.titre,
      description: t.description,
      assigneA: t.assigneA,
      creePar: t.creePar,
      priorite: t.priorite as AppDataSnapshot['tasks'][number]['priorite'],
      echeance: t.echeance,
      statut: t.statut as AppDataSnapshot['tasks'][number]['statut'],
      commandeId: t.commandeId || undefined,
      clientNom: t.clientNom || undefined,
    })),
    reservations: resRows.map((r) => ({
      id: r.id,
      ressource: r.ressource as AppDataSnapshot['reservations'][number]['ressource'],
      date: r.date,
      creneau: r.creneau,
      reservePar: r.reservePar,
      motif: r.motif,
    })),
    pendingApprovals: appRows.map((p) => ({
      id: p.id,
      type: p.type as AppDataSnapshot['pendingApprovals'][number]['type'],
      titre: p.titre,
      details: p.details,
      commandeId: p.commandeId || undefined,
      targetId: p.targetId || undefined,
      montantGNF: p.montantGNF ?? undefined,
      demandeur: p.demandeur,
      dateDemande: p.dateDemande,
      statut: p.statut as AppDataSnapshot['pendingApprovals'][number]['statut'],
      motifDecision: p.motifDecision || undefined,
    })),
    auditLog: auditRows.map((a) => ({
      id: a.id,
      horodatage: a.horodatage,
      auteur: a.auteur,
      role: a.role,
      action: a.action,
      objet: a.objet,
      commandeId: a.commandeId || undefined,
      phraseNaturelle: a.phraseNaturelle,
      avant: a.avant || undefined,
      apres: a.apres || undefined,
      motif: a.motif || undefined,
      contexte: a.contexte,
    })),
    notifications: notifRows.map((n) => ({
      id: n.id,
      titre: n.titre,
      message: n.message,
      type: n.type as AppDataSnapshot['notifications'][number]['type'],
      date: n.date,
      lu: n.lu,
      commandeId: n.commandeId || undefined,
      rolesCibles: n.rolesCibles,
    })),
    trash: trashRows.map((t) => ({
      id: t.id,
      typeObjet: t.typeObjet as AppDataSnapshot['trash'][number]['typeObjet'],
      libelle: t.libelle,
      supprimePar: t.supprimePar,
      dateSuppression: t.dateSuppression,
      joursRestants: t.joursRestants,
      payloadJson: t.payloadJson ?? undefined,
    })),
    caisse: caisseRows.map((c) => ({
      id: c.id,
      unite: c.unite as UniteId,
      type: c.type as 'Entrée' | 'Sortie',
      motif: c.motif,
      categorie: c.categorie || undefined,
      montant: c.montant,
      mode: c.mode as AppDataSnapshot['caisse'][number]['mode'],
      reference: c.reference || undefined,
      recuNumero: c.recuNumero,
      pieceNom: c.pieceNom || undefined,
      commandeId: c.commandeId || undefined,
      auteur: c.auteur,
      date: c.date,
    })),
    parutions: parutionRows.map((p) => ({
      id: p.id,
      support: p.support as AppDataSnapshot['parutions'][number]['support'],
      prestation: p.prestation as AppDataSnapshot['parutions'][number]['prestation'],
      clientId: p.clientId || undefined,
      clientNom: p.clientNom || undefined,
      commandeId: p.commandeId || undefined,
      titre: p.titre,
      edition: p.edition || undefined,
      emplacement: p.emplacement || undefined,
      date: p.date,
      montant: p.montant,
      statut: p.statut as AppDataSnapshot['parutions'][number]['statut'],
      recuNumero: p.recuNumero || undefined,
      factureNumero: p.factureNumero || undefined,
      auteur: p.auteur,
    })),
    mediaVentes: mediaVenteRows.map((v) => ({
      id: v.id,
      support: v.support as AppDataSnapshot['mediaVentes'][number]['support'],
      quantite: v.quantite,
      prixUnitaire: v.prixUnitaire,
      clientNom: v.clientNom,
      date: v.date,
      recuNumero: v.recuNumero,
      montant: v.montant,
      auteur: v.auteur,
    })),
    missionsNettoyage: nettoyageRows.map((m) => ({
      id: m.id,
      site: m.site,
      clientNom: m.clientNom || undefined,
      typeMission: m.typeMission as AppDataSnapshot['missionsNettoyage'][number]['typeMission'],
      taille: m.taille || undefined,
      agents: m.agents,
      date: m.date,
      statut: m.statut as AppDataSnapshot['missionsNettoyage'][number]['statut'],
      montant: m.montant,
      recuNumero: m.recuNumero || undefined,
      observation: m.observation || undefined,
      auteur: m.auteur,
    })),
    equipements: equipementRows.map((e) => ({
      id: e.id,
      unite: e.unite as UniteId,
      nom: e.nom,
      categorie: e.categorie,
      dateAcquisition: e.dateAcquisition,
      prixAchat: e.prixAchat,
      dureeAmortissementMois: e.dureeAmortissementMois,
      fournisseur: e.fournisseur || undefined,
      factureRef: e.factureRef || undefined,
      etat: e.etat as AppDataSnapshot['equipements'][number]['etat'],
      auteur: e.auteur,
    })),
    catalogue: catalogueRows.map((c) => ({
      id: c.id,
      nom: c.nom,
      categorie: c.categorie,
      mode: c.mode as AppDataSnapshot['catalogue'][number]['mode'],
      prixVente: c.prixVente ?? undefined,
      prixLocationJour: c.prixLocationJour ?? undefined,
      quantiteStock: c.quantiteStock,
      seuilMini: c.seuilMini,
      etatLocation: (c.etatLocation || undefined) as AppDataSnapshot['catalogue'][number]['etatLocation'],
      fournisseur: c.fournisseur || undefined,
      auteur: c.auteur,
    })),
    transactions: transactionRows.map((t) => ({
      id: t.id,
      type: t.type as AppDataSnapshot['transactions'][number]['type'],
      itemId: t.itemId,
      itemNom: t.itemNom,
      quantite: t.quantite,
      destinataire: t.destinataire,
      interne: t.interne,
      date: t.date,
      dateFin: t.dateFin || undefined,
      montant: t.montant,
      recuNumero: t.recuNumero || undefined,
      statut: t.statut as AppDataSnapshot['transactions'][number]['statut'],
      auteur: t.auteur,
    })),
    uniteProjets: projetRows.map((p) => ({
      id: p.id,
      unite: p.unite as UniteId,
      titre: p.titre,
      description: p.description || undefined,
      clientNom: p.clientNom || undefined,
      commandeId: p.commandeId || undefined,
      responsable: p.responsable || undefined,
      membres: p.membres ?? undefined,
      dateDebut: p.dateDebut,
      datePrevue: p.datePrevue || undefined,
      avancement: p.avancement,
      budget: p.budget ?? undefined,
      depensesEngagees: p.depensesEngagees ?? undefined,
      statut: p.statut as AppDataSnapshot['uniteProjets'][number]['statut'],
      auteur: p.auteur,
      createdAt: p.createdAt,
    })),
    messages: messageRows.map((m) => ({
      id: m.id,
      deNom: m.deNom,
      deUnite: m.deUnite as UniteId,
      versUnite: m.versUnite as AppDataSnapshot['messages'][number]['versUnite'],
      versNom: m.versNom || undefined,
      sujet: m.sujet,
      corps: m.corps,
      priorite: m.priorite as AppDataSnapshot['messages'][number]['priorite'],
      date: m.date,
      lusPar: m.lusPar,
    })),
    siteStats: siteStatRows.map((s) => ({
      id: s.id,
      site: s.site,
      date: s.date,
      visites: s.visites,
      visiteursUniques: s.visiteurs,
      pagesVues: s.pagesVues,
      heurePointe: s.heurePointe || undefined,
      misAJour: s.misAJour,
    })),
    commandesWeb: commandeWebRows.map((c) => ({
      id: c.id,
      site: c.site,
      service: c.service,
      clientNom: c.clientNom,
      clientEmail: c.clientEmail || undefined,
      clientTel: c.clientTel || undefined,
      montant: c.montant,
      details: c.details || undefined,
      statut: c.statut as AppDataSnapshot['commandesWeb'][number]['statut'],
      commandeId: c.commandeId || undefined,
      recuLe: c.recuLe,
      lu: c.lu,
    })),
  };
}

async function persistPostgresChanges(
  tx: any,
  prev: AppDataSnapshot,
  next: AppDataSnapshot,
  isReset: boolean
): Promise<void> {
  if (isReset) {
    // Respect FK order: orders before clients
    await tx.delete(ordersTable);
    await tx.delete(clientsTable);
    await tx.delete(commercialDocumentsTable);
    await tx.delete(encaissementsTable);
    await tx.delete(depensesTable);
    await tx.delete(recurringChargesTable);
    await tx.delete(stockArticlesTable);
    await tx.delete(stockMovementsTable);
    await tx.delete(inventoriesTable);
    await tx.delete(employeesTable);
    await tx.delete(providersTable);
    await tx.delete(providerMissionsTable);
    await tx.delete(agendaEventsTable);
    await tx.delete(mailRecordsTable);
    await tx.delete(delegatedTasksTable);
    await tx.delete(resourceReservationsTable);
    await tx.delete(pendingApprovalsTable);
    await tx.delete(auditLogTable);
    await tx.delete(notificationsTable);
    await tx.delete(trashItemsTable);
  }

  if (next.driveUsedMb !== prev.driveUsedMb) {
    await tx
      .insert(systemSettingsTable)
      .values({ key: 'drive_used_mb', valueJson: next.driveUsedMb })
      .onConflictDoUpdate({
        target: systemSettingsTable.key,
        set: { valueJson: next.driveUsedMb, updatedAt: new Date() },
      });
  }

  if (next.users !== prev.users) {
    for (const u of next.users) {
      await tx
        .update(usersTable)
        .set({
          nom: u.nom,
          role: u.role,
          roleLabel: u.roleLabel,
          pole: u.pole ?? null,
          poleLabel: u.poleLabel ?? null,
          unite: u.unite ?? getUniteForRole(u.role),
          actif: u.actif,
          mfaActive: u.mfaActive,
          derniereConnexion: u.derniereConnexion,
          appareil: u.appareil,
          initials: u.initials,
          updatedAt: new Date(),
        })
        .where(eq(usersTable.id, u.id));
    }
  }

  if (next.serviceFamilies !== prev.serviceFamilies) {
    await tx.delete(serviceFamiliesTable);
    if (next.serviceFamilies.length > 0) {
      await tx.insert(serviceFamiliesTable).values(next.serviceFamilies);
    }
  }

  if (next.clients !== prev.clients && !isReset) {
    // Propagation des suppressions : les lignes absentes du nouveau snapshot sont retirées.
    const keptClientIds = new Set(next.clients.map((c) => c.id));
    const removedClientIds = prev.clients.filter((c) => !keptClientIds.has(c.id)).map((c) => c.id);
    for (const removedId of removedClientIds) {
      await tx.delete(clientsTable).where(eq(clientsTable.id, removedId));
    }
    for (const c of next.clients) {
      await tx
        .insert(clientsTable)
        .values({
          id: c.id,
          codeDrive: c.codeDrive,
          raisonSociale: c.raisonSociale,
          sigle: c.sigle ?? null,
          secteur: c.secteur,
          adresse: c.adresse,
          nif: c.nif ?? null,
          rccm: c.rccm ?? null,
          modePaiementHabituel: c.modePaiementHabituel,
          conditionsCommerciales: c.conditionsCommerciales,
          segment: c.segment,
          statutProspect: c.statutProspect ?? null,
          motifPerte: c.motifPerte ?? null,
          prochaineAction: c.prochaineAction ?? null,
          echeancierRecurrent: c.echeancierRecurrent ?? null,
          commercialReferent: c.commercialReferent,
          notesInternes: c.notesInternes,
          contacts: c.contacts,
          relances: c.relances,
          createdAt: c.createdAt,
        })
        .onConflictDoUpdate({
          target: clientsTable.id,
          set: {
            raisonSociale: c.raisonSociale,
            sigle: c.sigle ?? null,
            secteur: c.secteur,
            adresse: c.adresse,
            nif: c.nif ?? null,
            rccm: c.rccm ?? null,
            modePaiementHabituel: c.modePaiementHabituel,
            conditionsCommerciales: c.conditionsCommerciales,
            segment: c.segment,
            statutProspect: c.statutProspect ?? null,
            motifPerte: c.motifPerte ?? null,
            prochaineAction: c.prochaineAction ?? null,
            echeancierRecurrent: c.echeancierRecurrent ?? null,
            notesInternes: c.notesInternes,
            contacts: c.contacts,
            relances: c.relances,
          },
        });
    }
  }

  if (next.orders !== prev.orders && !isReset) {
    // Propagation des suppressions (corbeille) : les commandes retirées du snapshot sont supprimées.
    const keptOrderIds = new Set(next.orders.map((o) => o.id));
    const removedOrderIds = prev.orders.filter((o) => !keptOrderIds.has(o.id)).map((o) => o.id);
    for (const removedId of removedOrderIds) {
      await tx.delete(ordersTable).where(eq(ordersTable.id, removedId));
    }
    for (const o of next.orders) {
      await tx
        .insert(ordersTable)
        .values({
          id: o.id,
          titre: o.titre,
          clientId: o.clientId,
          clientNom: o.clientNom,
          serviceId: o.serviceId,
          serviceNom: o.serviceNom,
          poleId: o.poleId,
          poleLabel: o.poleLabel,
          phase: o.phase,
          statut: o.statut,
          descriptionBesoin: o.descriptionBesoin,
          quantites: o.quantites,
          delaiSouhaite: o.delaiSouhaite,
          deadlineClient: o.deadlineClient,
          deadlineInterne: o.deadlineInterne ?? null,
          enRetard: o.enRetard,
          montantDevis: o.montantDevis,
          remisePourcent: o.remisePourcent,
          remiseValideeDirectrice: o.remiseValideeDirectrice,
          montantFacture: o.montantFacture,
          montantEncaisse: o.montantEncaisse,
          depensesEngagees: o.depensesEngagees,
          coutMatiere: o.coutMatiere,
          acompteExigePourcent: o.acompteExigePourcent,
          verrouJalons: o.verrouJalons,
          derogationActive: o.derogationActive,
          motifDerogation: o.motifDerogation ?? null,
          derogationPar: o.derogationPar ?? null,
          derogationLe: o.derogationLe ?? null,
          executantAssigne: o.executantAssigne ?? null,
          responsablePole: o.responsablePole ?? null,
          jalons: o.jalons,
          etapesExecution: o.etapesExecution,
          revisions: o.revisions,
          fichiersDrive: o.fichiersDrive,
          driveFolderUrl: o.driveFolderUrl,
          piecesAttendues: o.piecesAttendues,
          enqueteSatisfaction: o.enqueteSatisfaction ?? null,
          motifSortieAnticipee: o.motifSortieAnticipee ?? null,
          suivisCloture: o.suivisCloture ?? null,
          abonnementParent: o.abonnementParent ?? null,
          createdAt: o.createdAt,
          updatedAt: o.updatedAt,
        })
        .onConflictDoUpdate({
          target: ordersTable.id,
          set: {
            phase: o.phase,
            statut: o.statut,
            deadlineInterne: o.deadlineInterne ?? null,
            enRetard: o.enRetard,
            montantDevis: o.montantDevis,
            remisePourcent: o.remisePourcent,
            remiseValideeDirectrice: o.remiseValideeDirectrice,
            montantFacture: o.montantFacture,
            montantEncaisse: o.montantEncaisse,
            depensesEngagees: o.depensesEngagees,
            coutMatiere: o.coutMatiere,
            verrouJalons: o.verrouJalons,
            derogationActive: o.derogationActive,
            motifDerogation: o.motifDerogation ?? null,
            derogationPar: o.derogationPar ?? null,
            derogationLe: o.derogationLe ?? null,
            executantAssigne: o.executantAssigne ?? null,
            responsablePole: o.responsablePole ?? null,
            jalons: o.jalons,
            etapesExecution: o.etapesExecution,
            revisions: o.revisions,
            fichiersDrive: o.fichiersDrive,
            enqueteSatisfaction: o.enqueteSatisfaction ?? null,
            motifSortieAnticipee: o.motifSortieAnticipee ?? null,
            suivisCloture: o.suivisCloture ?? null,
            updatedAt: o.updatedAt,
          },
        });
    }
  }

  const replaceSimpleTable = async (
    changed: boolean,
    table: any,
    rows: any[],
    mapRow?: (item: any) => any
  ) => {
    if (!changed || isReset) return;
    await tx.delete(table);
    if (rows.length > 0) {
      await tx.insert(table).values(mapRow ? rows.map(mapRow) : rows);
    }
  };

  await replaceSimpleTable(next.documents !== prev.documents, commercialDocumentsTable, next.documents, (d) => ({
    ...d,
    dateEcheance: d.dateEcheance ?? null,
    jalonAssocie: d.jalonAssocie ?? null,
  }));
  await replaceSimpleTable(next.encaissements !== prev.encaissements, encaissementsTable, next.encaissements);
  await replaceSimpleTable(next.depenses !== prev.depenses, depensesTable, next.depenses, (d) => ({
    ...d,
    nature: d.nature ?? null,
    sousCategorie: d.sousCategorie ?? null,
    commandeId: d.commandeId ?? null,
    allocations: d.allocations ?? null,
    modePaiement: d.modePaiement ?? null,
    periodeMois: d.periodeMois ?? null,
    factureRef: d.factureRef ?? null,
    sansFactureDerogation: d.sansFactureDerogation ?? false,
    motifDerogation: d.motifDerogation ?? null,
  }));
  await replaceSimpleTable(next.recurringCharges !== prev.recurringCharges, recurringChargesTable, next.recurringCharges, (r) => ({
    ...r,
    categorieCharge: r.categorieCharge ?? null,
    montantPayeCeMois: r.montantPayeCeMois ?? null,
  }));
  await replaceSimpleTable(next.stockArticles !== prev.stockArticles, stockArticlesTable, next.stockArticles);
  await replaceSimpleTable(next.stockMovements !== prev.stockMovements, stockMovementsTable, next.stockMovements, (m) => ({
    ...m,
    commandeId: m.commandeId ?? null,
  }));
  await replaceSimpleTable(next.inventories !== prev.inventories, inventoriesTable, next.inventories, (i) => ({
    ...i,
    validateur: i.validateur ?? null,
  }));
  await replaceSimpleTable(next.employees !== prev.employees, employeesTable, next.employees, (e) => ({
    ...e,
    dateEcheance: e.dateEcheance ?? null,
    joursAvantEcheance: e.joursAvantEcheance ?? null,
  }));
  await replaceSimpleTable(next.providers !== prev.providers, providersTable, next.providers);
  await replaceSimpleTable(next.missions !== prev.missions, providerMissionsTable, next.missions, (m) => ({
    ...m,
    factureRef: m.factureRef ?? null,
  }));
  await replaceSimpleTable(next.agenda !== prev.agenda, agendaEventsTable, next.agenda, (a) => ({
    ...a,
    commandeId: a.commandeId ?? null,
    clientNom: a.clientNom ?? null,
  }));
  await replaceSimpleTable(next.mailRecords !== prev.mailRecords, mailRecordsTable, next.mailRecords);
  await replaceSimpleTable(next.tasks !== prev.tasks, delegatedTasksTable, next.tasks, (t) => ({
    ...t,
    commandeId: t.commandeId ?? null,
    clientNom: t.clientNom ?? null,
  }));
  await replaceSimpleTable(next.reservations !== prev.reservations, resourceReservationsTable, next.reservations);
  await replaceSimpleTable(next.pendingApprovals !== prev.pendingApprovals, pendingApprovalsTable, next.pendingApprovals, (p) => ({
    ...p,
    commandeId: p.commandeId ?? null,
    targetId: p.targetId ?? null,
    montantGNF: p.montantGNF ?? null,
    motifDecision: p.motifDecision ?? null,
  }));
  await replaceSimpleTable(next.notifications !== prev.notifications, notificationsTable, next.notifications, (n) => ({
    ...n,
    commandeId: n.commandeId ?? null,
  }));
  await replaceSimpleTable(next.trash !== prev.trash, trashItemsTable, next.trash);
  // ═══ Compartiments ═══
  await replaceSimpleTable(next.caisse !== prev.caisse, caisseMouvementsTable, next.caisse, (c) => ({
    ...c,
    categorie: c.categorie ?? null,
    reference: c.reference ?? null,
    pieceNom: c.pieceNom ?? null,
    commandeId: c.commandeId ?? null,
  }));
  await replaceSimpleTable(next.parutions !== prev.parutions, mediaParutionsTable, next.parutions, (p) => ({
    ...p,
    clientId: p.clientId ?? null,
    clientNom: p.clientNom ?? null,
    commandeId: p.commandeId ?? null,
    edition: p.edition ?? null,
    emplacement: p.emplacement ?? null,
    recuNumero: p.recuNumero ?? null,
    factureNumero: p.factureNumero ?? null,
  }));
  await replaceSimpleTable(next.mediaVentes !== prev.mediaVentes, mediaVentesTable, next.mediaVentes);
  await replaceSimpleTable(next.missionsNettoyage !== prev.missionsNettoyage, nettoyageMissionsTable, next.missionsNettoyage, (m) => ({
    ...m,
    clientNom: m.clientNom ?? null,
    taille: m.taille ?? null,
    recuNumero: m.recuNumero ?? null,
    observation: m.observation ?? null,
  }));
  await replaceSimpleTable(next.equipements !== prev.equipements, equipementsTable, next.equipements, (e) => ({
    ...e,
    fournisseur: e.fournisseur ?? null,
    factureRef: e.factureRef ?? null,
  }));
  await replaceSimpleTable(next.catalogue !== prev.catalogue, catalogueItemsTable, next.catalogue, (c) => ({
    ...c,
    prixVente: c.prixVente ?? null,
    prixLocationJour: c.prixLocationJour ?? null,
    etatLocation: c.etatLocation ?? null,
    fournisseur: c.fournisseur ?? null,
  }));
  await replaceSimpleTable(next.transactions !== prev.transactions, vlxTransactionsTable, next.transactions, (t) => ({
    ...t,
    dateFin: t.dateFin ?? null,
    recuNumero: t.recuNumero ?? null,
  }));
  await replaceSimpleTable(next.uniteProjets !== prev.uniteProjets, uniteProjetsTable, next.uniteProjets, (p) => ({
    ...p,
    description: p.description ?? null,
    clientNom: p.clientNom ?? null,
    commandeId: p.commandeId ?? null,
    responsable: p.responsable ?? null,
    membres: p.membres ?? null,
    datePrevue: p.datePrevue ?? null,
    budget: p.budget ?? null,
    depensesEngagees: p.depensesEngagees ?? null,
  }));
  await replaceSimpleTable(next.messages !== prev.messages, messagesTable, next.messages, (m) => ({
    ...m,
    versNom: m.versNom ?? null,
  }));
  await replaceSimpleTable(next.siteStats !== prev.siteStats, siteStatsTable, next.siteStats, (s) => ({
    ...s,
    heurePointe: s.heurePointe ?? null,
  }));
  await replaceSimpleTable(next.commandesWeb !== prev.commandesWeb, commandesWebTable, next.commandesWeb, (c) => ({
    ...c,
    clientEmail: c.clientEmail ?? null,
    clientTel: c.clientTel ?? null,
    details: c.details ?? null,
    commandeId: c.commandeId ?? null,
  }));

  // Audit log: append-only insert of new entries in chronological order
  if (next.auditLog !== prev.auditLog && !isReset) {
    const existingIds = new Set(prev.auditLog.map((a) => a.id));
    const newEntries = next.auditLog.filter((a) => !existingIds.has(a.id)).reverse();
    for (const a of newEntries) {
      await tx
        .insert(auditLogTable)
        .values({
          id: a.id,
          horodatage: a.horodatage,
          auteur: a.auteur,
          role: a.role,
          action: a.action,
          objet: a.objet,
          commandeId: a.commandeId ?? null,
          phraseNaturelle: a.phraseNaturelle,
          avant: a.avant ?? null,
          apres: a.apres ?? null,
          motif: a.motif ?? null,
          contexte: a.contexte,
        })
        .onConflictDoNothing();
    }
  }
}

export const storage = {
  async getUsers(): Promise<UserAccount[]> {
    try {
      if (isDatabaseConfigured()) {
        await seedPostgresDefaultsIfEmpty();
        const db = getDb()!;
        const rows = await db.select().from(usersTable).orderBy(asc(usersTable.id));
        return rows.map((u) => ({
          id: u.id,
          nom: u.nom,
          email: u.email,
          role: u.role as UserRole,
          roleLabel: u.roleLabel,
          pole: (u.pole as PoleId | null) || undefined,
          poleLabel: u.poleLabel || undefined,
          unite: (u.unite as UniteId | null) || getUniteForRole(u.role as UserRole),
          actif: u.actif,
          mfaActive: u.mfaActive,
          derniereConnexion: u.derniereConnexion,
          appareil: u.appareil,
          initials: u.initials,
        }));
      }
      return await enqueueLocalOp(() => readLocalFileUnlocked().snapshot.users);
    } catch (error) {
      console.error('Failed to read users from storage:', error);
      throw new Error('Erreur lors de la lecture des comptes utilisateurs.', { cause: error });
    }
  },

  async getAuthStatus(): Promise<{ hasAnyPasswordHash: boolean; envPasscodeActive: boolean }> {
    const envPasscodeActive = Boolean(process.env.CONCAM_ADMIN_PASSCODE?.trim());
    try {
      if (isDatabaseConfigured()) {
        await seedPostgresDefaultsIfEmpty();
        const db = getDb()!;
        const rows = await db.select({ passwordHash: usersTable.passwordHash }).from(usersTable);
        return {
          hasAnyPasswordHash: rows.some((r) => Boolean(r.passwordHash)),
          envPasscodeActive,
        };
      }
      return await enqueueLocalOp(() => {
        const data = readLocalFileUnlocked();
        return {
          hasAnyPasswordHash: Object.values(data.passwordHashes).some((h) => Boolean(h)),
          envPasscodeActive,
        };
      });
    } catch (error) {
      console.error('Failed to query auth status:', error);
      throw new Error('Erreur lors de la vérification du statut d\'authentification.', { cause: error });
    }
  },

  async getUserWithHashByEmail(email: string): Promise<StoredUserRecord | null> {
    const cleanEmail = email.trim().toLowerCase();
    try {
      if (isDatabaseConfigured()) {
        await seedPostgresDefaultsIfEmpty();
        const db = getDb()!;
        const rows = await db
          .select()
          .from(usersTable)
          .where(eq(usersTable.email, cleanEmail))
          .limit(1);
        const u = rows[0];
        if (!u) return null;
        return {
          id: u.id,
          nom: u.nom,
          email: u.email,
          passwordHash: u.passwordHash,
          role: u.role as UserRole,
          roleLabel: u.roleLabel,
          pole: (u.pole as PoleId | null) || undefined,
          poleLabel: u.poleLabel || undefined,
          unite: (u.unite as UniteId | null) || getUniteForRole(u.role as UserRole),
          actif: u.actif,
          mfaActive: u.mfaActive,
          derniereConnexion: u.derniereConnexion,
          appareil: u.appareil,
          initials: u.initials,
        };
      }
      return await enqueueLocalOp(() => {
        const data = readLocalFileUnlocked();
        const u = data.snapshot.users.find((usr) => usr.email.toLowerCase() === cleanEmail);
        if (!u) return null;
        return { ...u, passwordHash: data.passwordHashes[u.id] ?? null };
      });
    } catch (error) {
      console.error('Failed to read user by email:', error);
      throw new Error('Erreur lors de la recherche du compte.', { cause: error });
    }
  },

  async claimBootstrapPassword(
    email: string,
    passwordHash: string
  ): Promise<{ ok: boolean; user?: UserAccount; error?: string; status?: number }> {
    const cleanEmail = email.trim().toLowerCase();
    try {
      if (isDatabaseConfigured()) {
        await seedPostgresDefaultsIfEmpty();
        const db = getDb()!;
        return await db.transaction(async (tx) => {
          const all = await tx.select().from(usersTable);
          if (all.some((u) => Boolean(u.passwordHash))) {
            return { ok: false, error: 'Le premier démarrage a déjà été configuré.', status: 409 };
          }
          const target = all.find(
            (u) =>
              u.email.toLowerCase() === cleanEmail &&
              (u.role === 'directrice' || u.role === 'administrateur')
          );
          if (!target) {
            return {
              ok: false,
              error: 'Utilisez un compte Direction ou Administrateur (ex. direction@concam.gn).',
              status: 400,
            };
          }
          await tx
            .update(usersTable)
            .set({ passwordHash, derniereConnexion: nowFR(), updatedAt: new Date() })
            .where(eq(usersTable.id, target.id));
          return {
            ok: true,
            user: {
              id: target.id,
              nom: target.nom,
              email: target.email,
              role: target.role as UserRole,
              roleLabel: target.roleLabel,
              pole: (target.pole as PoleId | null) || undefined,
              poleLabel: target.poleLabel || undefined,
              unite: (target.unite as UniteId | null) || getUniteForRole(target.role as UserRole),
              actif: target.actif,
              mfaActive: target.mfaActive,
              derniereConnexion: nowFR(),
              appareil: target.appareil,
              initials: target.initials,
            },
          };
        });
      }
      return await enqueueLocalOp(() => {
        const data = readLocalFileUnlocked();
        if (Object.values(data.passwordHashes).some((h) => Boolean(h))) {
          return { ok: false, error: 'Le premier démarrage a déjà été configuré.', status: 409 };
        }
        const target = data.snapshot.users.find(
          (u) =>
            u.email.toLowerCase() === cleanEmail &&
            (u.role === 'directrice' || u.role === 'administrateur')
        );
        if (!target) {
          return {
            ok: false,
            error: 'Utilisez un compte Direction ou Administrateur (ex. direction@concam.gn).',
            status: 400,
          };
        }
        data.passwordHashes[target.id] = passwordHash;
        target.derniereConnexion = nowFR();
        writeLocalFileUnlocked(data);
        return { ok: true, user: target };
      });
    } catch (error) {
      console.error('Bootstrap claim error:', error);
      throw new Error('Impossible d\'enregistrer le mot de passe initial.', { cause: error });
    }
  },

  async setUserPassword(userId: string, passwordHash: string): Promise<boolean> {
    try {
      if (isDatabaseConfigured()) {
        await seedPostgresDefaultsIfEmpty();
        const db = getDb()!;
        const updated = await db
          .update(usersTable)
          .set({ passwordHash, updatedAt: new Date() })
          .where(eq(usersTable.id, userId))
          .returning({ id: usersTable.id });
        return updated.length > 0;
      }
      return await enqueueLocalOp(() => {
        const data = readLocalFileUnlocked();
        const found = data.snapshot.users.find((u) => u.id === userId);
        if (!found) return false;
        data.passwordHashes[userId] = passwordHash;
        writeLocalFileUnlocked(data);
        return true;
      });
    } catch (error) {
      console.error('Set password error:', error);
      throw new Error('Erreur lors de la mise à jour du mot de passe.', { cause: error });
    }
  },

  async createUserAccount(input: {
    nom: string;
    email: string;
    role: UserRole;
    roleLabel: string;
    pole?: PoleId;
    poleLabel?: string;
    passwordHash: string;
    actor: UserAccount;
  }): Promise<{ ok: boolean; user?: UserAccount; error?: string }> {
    const cleanEmail = input.email.trim().toLowerCase();
    const parts = input.nom.trim().split(/\s+/);
    const initials =
      parts.length >= 2
        ? `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
        : input.nom.trim().slice(0, 2).toUpperCase();
    try {
      if (isDatabaseConfigured()) {
        await seedPostgresDefaultsIfEmpty();
        const db = getDb()!;
        return await db.transaction(async (tx) => {
          const existing = await tx
            .select({ id: usersTable.id })
            .from(usersTable)
            .where(eq(usersTable.email, cleanEmail))
            .limit(1);
          if (existing.length > 0) {
            return { ok: false, error: 'Un compte existe déjà avec cet email.' };
          }
          const all = await tx.select({ id: usersTable.id }).from(usersTable);
          const id = getNextSequentialCode('USR-', all.map((u) => u.id), 1, 2);
          const created: UserAccount = {
            id,
            nom: input.nom.trim(),
            email: cleanEmail,
            role: input.role,
            roleLabel: input.roleLabel,
            pole: input.pole,
            poleLabel: input.poleLabel,
            unite: getUniteForRole(input.role),
            actif: true,
            mfaActive: false,
            derniereConnexion: 'Jamais connecté',
            appareil: 'Navigateur Web',
            initials,
          };
          await tx.insert(usersTable).values({
            ...created,
            passwordHash: input.passwordHash,
            pole: created.pole ?? null,
            poleLabel: created.poleLabel ?? null,
          });
          await tx.insert(auditLogTable).values({
            id: `AUD-${Date.now()}`,
            horodatage: nowFR(),
            auteur: input.actor.nom,
            role: input.actor.roleLabel,
            action: 'COMPTE_CREE',
            objet: created.id,
            commandeId: null,
            phraseNaturelle: `${input.actor.nom} a créé le compte individuel ${created.nom} (${created.roleLabel}).`,
            avant: null,
            apres: null,
            motif: null,
            contexte: `${input.actor.appareil} · Session active`,
          });
          return { ok: true, user: created };
        });
      }
      return await enqueueLocalOp(() => {
        const data = readLocalFileUnlocked();
        if (data.snapshot.users.some((u) => u.email.toLowerCase() === cleanEmail)) {
          return { ok: false, error: 'Un compte existe déjà avec cet email.' };
        }
        const id = getNextSequentialCode('USR-', data.snapshot.users.map((u) => u.id), 1, 2);
        const created: UserAccount = {
          id,
          nom: input.nom.trim(),
          email: cleanEmail,
          role: input.role,
          roleLabel: input.roleLabel,
          pole: input.pole,
          poleLabel: input.poleLabel,
          unite: getUniteForRole(input.role),
          actif: true,
          mfaActive: false,
          derniereConnexion: 'Jamais connecté',
          appareil: 'Navigateur Web',
          initials,
        };
        data.snapshot.users = [...data.snapshot.users, created];
        data.passwordHashes[id] = input.passwordHash;
        data.snapshot.auditLog = [
          {
            id: `AUD-${Date.now()}`,
            horodatage: nowFR(),
            auteur: input.actor.nom,
            role: input.actor.roleLabel,
            action: 'COMPTE_CREE',
            objet: created.id,
            phraseNaturelle: `${input.actor.nom} a créé le compte individuel ${created.nom} (${created.roleLabel}).`,
            contexte: `${input.actor.appareil} · Session active`,
          },
          ...data.snapshot.auditLog,
        ];
        writeLocalFileUnlocked(data);
        return { ok: true, user: created };
      });
    } catch (error) {
      console.error('Create user account error:', error);
      throw new Error('Erreur lors de la création du compte.', { cause: error });
    }
  },

  async recordLogin(userId: string, deviceInfo: string): Promise<void> {
    const loginTime = nowFR();
    try {
      if (isDatabaseConfigured()) {
        const db = getDb()!;
        await db
          .update(usersTable)
          .set({
            derniereConnexion: loginTime,
            appareil: deviceInfo.slice(0, 80),
            updatedAt: new Date(),
          })
          .where(eq(usersTable.id, userId));
        return;
      }
      await enqueueLocalOp(() => {
        const data = readLocalFileUnlocked();
        data.snapshot.users = data.snapshot.users.map((u) =>
          u.id === userId ? { ...u, derniereConnexion: loginTime, appareil: deviceInfo.slice(0, 80) } : u
        );
        writeLocalFileUnlocked(data);
      });
    } catch (err) {
      console.error('Failed to record login timestamp:', err);
    }
  },

  async loadSnapshot(): Promise<AppDataSnapshot> {
    try {
      if (isDatabaseConfigured()) {
        await seedPostgresDefaultsIfEmpty();
        const db = getDb()!;
        return await loadPostgresSnapshot(db);
      }
      return await enqueueLocalOp(() => readLocalFileUnlocked().snapshot);
    } catch (error) {
      console.error('Failed to load snapshot:', error);
      throw new Error('Impossible de charger les données depuis la base.', { cause: error });
    }
  },

  async runAction(
    actor: UserAccount,
    action: AppActionName,
    payload: any
  ): Promise<ActionExecutionOutput<any> & { snapshot: AppDataSnapshot }> {
    try {
      if (isDatabaseConfigured()) {
        await seedPostgresDefaultsIfEmpty();
        const db = getDb()!;
        return await db.transaction(async (tx) => {
          const prev = await loadPostgresSnapshot(tx as any);
          const outcome = executeAppAction(prev, actor, action, payload, new Date());
          if (!outcome.rejected && outcome.nextState !== prev) {
            await persistPostgresChanges(tx, prev, outcome.nextState, action === 'resetAllData');
          }
          return { ...outcome, snapshot: outcome.nextState };
        });
      }
      return await enqueueLocalOp(() => {
        const data = readLocalFileUnlocked();
        const outcome = executeAppAction(data.snapshot, actor, action, payload, new Date());
        if (!outcome.rejected && outcome.nextState !== data.snapshot) {
          data.snapshot = outcome.nextState;
          writeLocalFileUnlocked(data);
        }
        return { ...outcome, snapshot: outcome.nextState };
      });
    } catch (error) {
      console.error(`Action ${action} failed:`, error);
      throw new Error('Erreur lors de l\'enregistrement en base de données.', { cause: error });
    }
  },
};
