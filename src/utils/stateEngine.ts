import type {
  AgendaEvent,
  AppNotification,
  AuditEntry,
  CatalogueItem,
  CaisseMouvement,
  Client,
  ClientRevision,
  CommandeWeb,
  CommercialDocument,
  DelegatedTask,
  DeletedItem,
  Depense,
  Employee,
  Encaissement,
  Equipement,
  ExpenseAllocation,
  ExpenseNature,
  InventoryCycle,
  InventorySession,
  JalonCode,
  MailRecord,
  MediaParution,
  MediaVente,
  MessageInterne,
  NettoyageMission,
  Order,
  PaymentMethod,
  PendingApproval,
  Provider,
  ProviderMission,
  RecurringChargeTemplate,
  ResourceReservation,
  ServiceFamily,
  SiteStatistique,
  StockArticle,
  StockMovement,
  UniteId,
  UniteProjet,
  UserAccount,
  UserRole,
  VlxTransaction,
} from '../types/concam.ts';
import { getUniteForPole, getUniteForRole, isRoleAgence, UNITES } from '../config/unites.ts';
import { SITES_MEDIA, nomSite } from '../config/sitesMedia.ts';
import {
  INITIAL_AGENDA,
  INITIAL_AUDIT_LOG,
  INITIAL_CLIENTS,
  INITIAL_DEPENSES,
  INITIAL_DOCUMENTS,
  INITIAL_EMPLOYEES,
  INITIAL_ENCAISSEMENTS,
  INITIAL_INVENTORIES,
  INITIAL_MAIL_RECORDS,
  INITIAL_NOTIFICATIONS,
  INITIAL_ORDERS,
  INITIAL_PENDING_APPROVALS,
  INITIAL_PROVIDERS,
  INITIAL_PROVIDER_MISSIONS,
  INITIAL_RECURRING_CHARGES,
  INITIAL_RESERVATIONS,
  INITIAL_SERVICE_FAMILIES,
  INITIAL_STOCK_ARTICLES,
  INITIAL_STOCK_MOVEMENTS,
  INITIAL_TASKS,
  INITIAL_TRASH,
  INITIAL_USERS,
} from '../data/seedData.ts';
import {
  applyScopeOrAmountModificationV5,
  areRequiredJalonsValidated,
  buildNormalizedDriveFileName,
  calculateExecutionRate,
  checkClosureReadiness,
  checkInvoiceQuoteCoherence,
  computeHTFromTTC,
  DEFAULT_RECURRING_PRESETS,
  filterOrdersByRLS,
  formatGNF,
  generateTransactionReference,
  getAccessibleModulesForRole,
  getDaysUntilDate,
  getDriveSubfolderForDocumentType,
  getExpenseAllocationForOrder,
  getNextSequentialCode,
  validateInventoryCounts,
} from './businessRules.ts';

export interface AppDataSnapshot {
  users: UserAccount[];
  driveUsedMb: number;
  serviceFamilies: ServiceFamily[];
  clients: Client[];
  orders: Order[];
  documents: CommercialDocument[];
  encaissements: Encaissement[];
  depenses: Depense[];
  recurringCharges: RecurringChargeTemplate[];
  stockArticles: StockArticle[];
  stockMovements: StockMovement[];
  inventories: InventorySession[];
  employees: Employee[];
  providers: Provider[];
  missions: ProviderMission[];
  agenda: AgendaEvent[];
  mailRecords: MailRecord[];
  tasks: DelegatedTask[];
  reservations: ResourceReservation[];
  pendingApprovals: PendingApproval[];
  auditLog: AuditEntry[];
  notifications: AppNotification[];
  trash: DeletedItem[];
  // ═══ Compartiments (unités opérationnelles) ═══
  caisse: CaisseMouvement[];
  parutions: MediaParution[];
  mediaVentes: MediaVente[];
  missionsNettoyage: NettoyageMission[];
  equipements: Equipement[];
  catalogue: CatalogueItem[];
  transactions: VlxTransaction[];
  uniteProjets: UniteProjet[];
  messages: MessageInterne[];
  /** Statistiques de visites des sites web du groupe média (1 ligne/site/jour). */
  siteStats: SiteStatistique[];
  /** Commandes passées directement sur les sites web (avant conversion en commande officielle). */
  commandesWeb: CommandeWeb[];
}

export function createDefaultSnapshot(includeSeedUsers = true): AppDataSnapshot {
  return {
    users: includeSeedUsers ? INITIAL_USERS.map((u) => ({ ...u })) : [],
    driveUsedMb: 0,
    serviceFamilies: INITIAL_SERVICE_FAMILIES.map((s) => ({
      ...s,
      jalonsObligatoires: [...s.jalonsObligatoires],
      jalonsMasques: [...s.jalonsMasques],
      checklistExecution: [...s.checklistExecution],
    })),
    clients: [...INITIAL_CLIENTS],
    orders: [...INITIAL_ORDERS],
    documents: [...INITIAL_DOCUMENTS],
    encaissements: [...INITIAL_ENCAISSEMENTS],
    depenses: [...INITIAL_DEPENSES],
    recurringCharges: [...INITIAL_RECURRING_CHARGES],
    stockArticles: [...INITIAL_STOCK_ARTICLES],
    stockMovements: [...INITIAL_STOCK_MOVEMENTS],
    inventories: [...INITIAL_INVENTORIES],
    employees: [...INITIAL_EMPLOYEES],
    providers: [...INITIAL_PROVIDERS],
    missions: [...INITIAL_PROVIDER_MISSIONS],
    agenda: [...INITIAL_AGENDA],
    mailRecords: [...INITIAL_MAIL_RECORDS],
    tasks: [...INITIAL_TASKS],
    reservations: [...INITIAL_RESERVATIONS],
    pendingApprovals: [...INITIAL_PENDING_APPROVALS],
    auditLog: [...INITIAL_AUDIT_LOG],
    notifications: [...INITIAL_NOTIFICATIONS],
    trash: [...INITIAL_TRASH],
    caisse: [],
    parutions: [],
    mediaVentes: [],
    missionsNettoyage: [],
    equipements: [],
    catalogue: [],
    transactions: [],
    uniteProjets: [],
    messages: [],
    siteStats: [],
    commandesWeb: [],
  };
}

export type AppActionName =
  | 'purgeDriveDrafts'
  | 'toggleUserStatus'
  | 'toggleUserMfa'
  | 'addClient'
  | 'mergeClientDuplicate'
  | 'updateProspectStatus'
  | 'logClientRelance'
  | 'createOrder'
  | 'assignOrderExecution'
  | 'validateJalon'
  | 'launchExecution'
  | 'grantDerogation'
  | 'toggleExecutionStep'
  | 'addExecutionStep'
  | 'confirmQualityAndDelivery'
  | 'addRevisionToOrder'
  | 'updateOrderAmountWithV5'
  | 'closeOrder'
  | 'cancelOrLoseOrder'
  | 'addPostClosureFollowup'
  | 'uploadDrivePiece'
  | 'handleApprovalDecision'
  | 'recordEncaissement'
  | 'createDepense'
  | 'approveDepense'
  | 'dispatchDepenseToProjects'
  | 'payMonthlyPayroll'
  | 'payRecurringCharge'
  | 'addRecurringCharge'
  | 'loadDefaultRecurringPresets'
  | 'createCommercialDoc'
  | 'updateDocumentStatus'
  | 'relanceDocument'
  | 'addStockArticle'
  | 'recordStockMovement'
  | 'generateInventorySession'
  | 'submitInventoryCount'
  | 'validateInventorySession'
  | 'addEmployee'
  | 'addProvider'
  | 'createProviderMission'
  | 'advanceMissionStatus'
  | 'updateEmployeePresence'
  | 'generateEmployeeContract'
  | 'addDelegatedTask'
  | 'updateTaskStatus'
  | 'addAgendaEvent'
  | 'addMailRecord'
  | 'toggleMailStatus'
  | 'addReservation'
  | 'addServiceFamily'
  | 'deleteClient'
  | 'deleteOrder'
  | 'deleteDocument'
  | 'deleteTask'
  | 'restoreTrashItem'
  // ═══ Compartiments — unités opérationnelles ═══
  | 'addCaisseMouvement'
  | 'addMediaParution'
  | 'advanceMediaParution'
  | 'addMediaVente'
  | 'addNettoyageMission'
  | 'advanceNettoyageMission'
  | 'addEquipement'
  | 'reformerEquipement'
  | 'addCatalogueItem'
  | 'addVlxTransaction'
  | 'returnLocation'
  | 'addUniteProjet'
  | 'updateUniteProjet'
  | 'sendMessage'
  | 'markMessageRead'
  | 'sendDocumentByEmail'
  | 'ingestWebStats'
  | 'receiveWebOrder'
  | 'convertirCommandeWeb'
  | 'archiverCommandeWeb'
  | 'markAllNotificationsRead'
  | 'markNotificationRead'
  | 'resetAllData';

export interface ToastNotice {
  text: string;
  type: 'success' | 'warning' | 'error';
}

export interface ActionExecutionOutput<R = unknown> {
  nextState: AppDataSnapshot;
  result: R;
  toast?: ToastNotice;
  rejected?: boolean;
  errorMessage?: string;
}

const ALL_ROLES: UserRole[] = [
  'directrice',
  'administrateur',
  'assistante',
  'commercial',
  'chef_pole',
  'executant',
  'comptabilite',
  'rh',
  'resp_media',
  'resp_nettoyage',
  'resp_vente',
  'operateur',
];

const ACTION_ROLE_MATRIX: Record<AppActionName, UserRole[]> = {
  purgeDriveDrafts: ['directrice', 'administrateur'],
  toggleUserStatus: ['directrice', 'administrateur'],
  toggleUserMfa: ['directrice', 'administrateur'],
  addServiceFamily: ['directrice', 'administrateur'],
  deleteClient: ['directrice', 'administrateur', 'assistante'],
  deleteOrder: ['directrice', 'administrateur'],
  deleteDocument: ['directrice', 'administrateur', 'assistante', 'comptabilite'],
  deleteTask: ['directrice', 'administrateur', 'assistante'],
  restoreTrashItem: ['directrice', 'administrateur'],

  // ═══ Compartiments — unités opérationnelles ═══
  addCaisseMouvement: ['directrice', 'administrateur', 'comptabilite', 'chef_pole', 'resp_media', 'resp_nettoyage', 'resp_vente'],
  addMediaParution: ['directrice', 'administrateur', 'resp_media'],
  advanceMediaParution: ['directrice', 'administrateur', 'resp_media', 'comptabilite'],
  addMediaVente: ['directrice', 'administrateur', 'resp_media'],
  addNettoyageMission: ['directrice', 'administrateur', 'resp_nettoyage'],
  advanceNettoyageMission: ['directrice', 'administrateur', 'resp_nettoyage', 'comptabilite'],
  addEquipement: ['directrice', 'administrateur', 'resp_nettoyage', 'chef_pole', 'resp_media', 'resp_vente'],
  reformerEquipement: ['directrice', 'administrateur', 'resp_nettoyage', 'chef_pole', 'resp_media', 'resp_vente'],
  addCatalogueItem: ['directrice', 'administrateur', 'resp_vente'],
  addVlxTransaction: ['directrice', 'administrateur', 'resp_vente'],
  returnLocation: ['directrice', 'administrateur', 'resp_vente'],
  addUniteProjet: ['directrice', 'administrateur', 'chef_pole', 'resp_media', 'resp_nettoyage', 'resp_vente'],
  updateUniteProjet: ['directrice', 'administrateur', 'chef_pole', 'resp_media', 'resp_nettoyage', 'resp_vente'],
  sendMessage: ['directrice', 'administrateur', 'assistante', 'commercial', 'comptabilite', 'rh', 'chef_pole', 'executant', 'resp_media', 'resp_nettoyage', 'resp_vente', 'operateur'],
  markMessageRead: ['directrice', 'administrateur', 'assistante', 'commercial', 'comptabilite', 'rh', 'chef_pole', 'executant', 'resp_media', 'resp_nettoyage', 'resp_vente', 'operateur'],
  resetAllData: ['directrice', 'administrateur'],

  addClient: ['directrice', 'administrateur', 'assistante', 'commercial', 'resp_agence'],
  mergeClientDuplicate: ['directrice', 'administrateur', 'assistante', 'commercial', 'resp_agence'],
  updateProspectStatus: ['directrice', 'administrateur', 'assistante', 'commercial', 'resp_agence'],
  logClientRelance: ['directrice', 'administrateur', 'assistante', 'commercial', 'resp_agence'],

  createOrder: ['directrice', 'assistante', 'commercial', 'resp_agence', 'resp_media'],
  assignOrderExecution: ['directrice', 'administrateur', 'chef_pole'],
  validateJalon: ['directrice', 'assistante', 'commercial', 'comptabilite', 'chef_pole', 'resp_agence'],
  launchExecution: ['directrice', 'chef_pole'],
  grantDerogation: ['directrice'],
  toggleExecutionStep: ['directrice', 'chef_pole', 'executant'],
  addExecutionStep: ['directrice', 'chef_pole', 'executant'],
  confirmQualityAndDelivery: ['directrice', 'chef_pole'],
  addRevisionToOrder: ['directrice', 'assistante', 'commercial', 'chef_pole', 'resp_agence'],
  updateOrderAmountWithV5: ['directrice', 'commercial', 'comptabilite'],
  closeOrder: ['directrice', 'assistante', 'commercial', 'comptabilite'],
  cancelOrLoseOrder: ['directrice', 'commercial'],
  addPostClosureFollowup: ['directrice', 'assistante', 'commercial', 'chef_pole', 'resp_agence'],
  uploadDrivePiece: ['directrice', 'administrateur', 'assistante', 'commercial', 'chef_pole', 'comptabilite', 'executant', 'resp_agence'],

  handleApprovalDecision: ['directrice'],

  recordEncaissement: ['directrice', 'comptabilite'],
  createDepense: ['directrice', 'comptabilite', 'chef_pole', 'assistante'],
  approveDepense: ['directrice', 'comptabilite'],
  dispatchDepenseToProjects: ['directrice', 'comptabilite'],
  payMonthlyPayroll: ['directrice', 'comptabilite'],
  payRecurringCharge: ['directrice', 'comptabilite'],
  addRecurringCharge: ['directrice', 'comptabilite'],
  loadDefaultRecurringPresets: ['directrice', 'comptabilite'],

  createCommercialDoc: ['directrice', 'assistante', 'commercial', 'comptabilite', 'resp_agence'],
  updateDocumentStatus: ['directrice', 'assistante', 'commercial', 'comptabilite', 'resp_agence'],
  relanceDocument: ['directrice', 'assistante', 'commercial', 'comptabilite', 'resp_agence'],
  sendDocumentByEmail: ['directrice', 'administrateur', 'assistante', 'commercial', 'comptabilite', 'resp_agence'],

  // ═══ Unité Média — sites web (ingestion externe + conversion) ═══
  ingestWebStats: ['directrice', 'administrateur', 'resp_media'],
  receiveWebOrder: ['directrice', 'administrateur', 'resp_media'],
  convertirCommandeWeb: ['directrice', 'administrateur', 'resp_media', 'commercial'],
  archiverCommandeWeb: ['directrice', 'administrateur', 'resp_media'],

  addStockArticle: ['directrice', 'assistante', 'comptabilite', 'chef_pole', 'resp_media', 'resp_nettoyage', 'resp_vente'],
  recordStockMovement: ['directrice', 'assistante', 'comptabilite', 'chef_pole', 'executant', 'resp_media', 'resp_nettoyage', 'resp_vente', 'operateur'],
  generateInventorySession: ['directrice', 'assistante', 'comptabilite', 'chef_pole', 'resp_media', 'resp_nettoyage', 'resp_vente'],
  submitInventoryCount: ['directrice', 'assistante', 'comptabilite', 'chef_pole', 'executant', 'resp_media', 'resp_nettoyage', 'resp_vente', 'operateur'],
  validateInventorySession: ['directrice', 'comptabilite'],

  addEmployee: ['directrice', 'rh'],
  updateEmployeePresence: ['directrice', 'rh'],
  generateEmployeeContract: ['directrice', 'rh'],
  addProvider: ['directrice', 'rh', 'chef_pole', 'comptabilite'],
  createProviderMission: ['directrice', 'chef_pole', 'comptabilite'],
  advanceMissionStatus: ['directrice', 'chef_pole', 'comptabilite'],

  addDelegatedTask: ['directrice', 'assistante', 'commercial', 'chef_pole', 'comptabilite'],
  updateTaskStatus: ['directrice', 'assistante', 'commercial', 'chef_pole', 'executant', 'comptabilite'],
  addAgendaEvent: ['directrice', 'assistante', 'commercial', 'chef_pole', 'comptabilite'],
  addMailRecord: ['directrice', 'assistante'],
  toggleMailStatus: ['directrice', 'assistante'],
  addReservation: ['directrice', 'assistante', 'commercial', 'chef_pole', 'executant', 'comptabilite'],

  markAllNotificationsRead: ALL_ROLES,
  markNotificationRead: ALL_ROLES,
};

export function isActionAllowedForRole(role: UserRole, action: AppActionName): boolean {
  const allowed = ACTION_ROLE_MATRIX[action];
  if (!allowed) return false;
  return allowed.includes(role);
}

/** Unité d'un utilisateur : champ explicite sinon déduite du rôle. */
export function getUniteOfUser(user: UserAccount): UniteId {
  return user.unite ?? getUniteForRole(user.role);
}

/** Un acteur non-agence n'agit que dans sa propre unité (cloisonnement par compartiment). */
export function assertUniteScope(actor: UserAccount, unite: UniteId): boolean {
  if (isRoleAgence(actor.role)) return true;
  return getUniteOfUser(actor) === unite;
}

export function filterStateForUser(snapshot: AppDataSnapshot, user: UserAccount): AppDataSnapshot {
  const modules = getAccessibleModulesForRole(user.role);
  const canViewFinances = modules.includes('finances');
  const canViewCrm = modules.includes('crm');
  const canViewDocs = modules.includes('documents');
  const canViewStocks = modules.includes('stocks');
  const canViewRh = modules.includes('rh');
  const canViewAssistante = modules.includes('assistante');
  const canViewAdmin = modules.includes('administration');
  const canViewOrders = modules.includes('commandes');

  const safeUsers = snapshot.users.map((u) => ({
    ...u,
  }));

  const visibleOrders: Order[] = canViewOrders
    ? filterOrdersByRLS(snapshot.orders, user).map((o) =>
        user.role === 'executant'
          ? {
              ...o,
              montantDevis: 0,
              remisePourcent: 0,
              montantFacture: 0,
              montantEncaisse: 0,
              depensesEngagees: 0,
              coutMatiere: 0,
            }
          : o
      )
    : [];

  const canSeeEmployees =
    user.role === 'directrice' || user.role === 'rh' || user.role === 'comptabilite';

  const visibleEmployees: Employee[] = canSeeEmployees
    ? snapshot.employees.map((e) =>
        user.role === 'comptabilite'
          ? {
              ...e,
              piecesDossier: [],
            }
          : e
      )
    : [];

  const visibleApprovals: PendingApproval[] =
    user.role === 'directrice'
      ? snapshot.pendingApprovals
      : user.role === 'rh'
      ? snapshot.pendingApprovals.filter(
          (p) => p.type === 'Échéance RH' || p.type === 'Mission prestataire'
        )
      : user.role === 'comptabilite'
      ? snapshot.pendingApprovals.filter(
          (p) => p.type === 'Dépense' || p.type === 'Écart inventaire' || p.type === 'Mission prestataire'
        )
      : [];

  const visibleAuditLog = canViewAdmin || user.role === 'directrice' ? snapshot.auditLog : [];

  // ═══ Cloisonnement par compartiment : chaque unité ne voit que ses données ═══
  const uniteOfUser = getUniteOfUser(user);
  const seesAllUnits = isRoleAgence(user.role);
  const scopeByCompartiment = <T extends { compartiment?: UniteId }>(rows: T[]): T[] =>
    seesAllUnits ? rows : rows.filter((r) => (r.compartiment ?? 'production') === uniteOfUser);
  const scopeByUnite = <T extends { unite: UniteId }>(rows: T[]): T[] =>
    seesAllUnits ? rows : rows.filter((r) => r.unite === uniteOfUser);
  const isUnite = (u: UniteId) => seesAllUnits || uniteOfUser === u;

  const visibleCaisse = scopeByUnite(snapshot.caisse);
  const visibleStockArticles = scopeByCompartiment(snapshot.stockArticles);
  const visibleStockMovements = scopeByCompartiment(snapshot.stockMovements);
  const visibleInventories = scopeByCompartiment(snapshot.inventories);
  const visibleEquipements = scopeByUnite(snapshot.equipements);
  const visibleParutions = isUnite('media') ? snapshot.parutions : [];
  const visibleMediaVentes = isUnite('media') ? snapshot.mediaVentes : [];
  const visibleMissions = isUnite('nettoyage') ? snapshot.missionsNettoyage : [];
  const visibleCatalogue = isUnite('vente_location') ? snapshot.catalogue : [];
  const visibleTransactions = isUnite('vente_location') ? snapshot.transactions : [];
  const visibleUniteProjets = seesAllUnits
    ? snapshot.uniteProjets
    : snapshot.uniteProjets.filter((p) => p.unite === uniteOfUser);
  const visibleMessages = seesAllUnits
    ? snapshot.messages
    : snapshot.messages.filter(
        (m) =>
          m.deNom === user.nom ||
          m.versNom === user.nom ||
          m.versUnite === uniteOfUser ||
          m.versUnite === 'toutes'
      );

  return {
    users: safeUsers,
    driveUsedMb: snapshot.driveUsedMb,
    serviceFamilies: snapshot.serviceFamilies,
    clients: canViewCrm || canViewFinances || canViewDocs || user.role === 'assistante' ? snapshot.clients : [],
    orders: visibleOrders,
    documents: canViewDocs ? snapshot.documents : [],
    encaissements: canViewFinances ? snapshot.encaissements : [],
    depenses: canViewFinances ? snapshot.depenses : [],
    recurringCharges: canViewFinances ? snapshot.recurringCharges : [],
    stockArticles: canViewStocks ? visibleStockArticles : [],
    stockMovements: canViewStocks ? visibleStockMovements : [],
    inventories: canViewStocks ? visibleInventories : [],
    employees: visibleEmployees,
    providers: canViewRh || canViewAssistante || canViewFinances ? snapshot.providers : [],
    missions: canViewRh || canViewFinances ? snapshot.missions : [],
    agenda: canViewAssistante || canViewOrders ? snapshot.agenda : [],
    mailRecords: canViewAssistante ? snapshot.mailRecords : [],
    tasks: canViewAssistante || canViewOrders ? snapshot.tasks : [],
    reservations: canViewAssistante || canViewOrders ? snapshot.reservations : [],
    pendingApprovals: visibleApprovals,
    auditLog: visibleAuditLog,
    notifications: snapshot.notifications.filter((n) => n.rolesCibles.includes(user.role)),
    trash: canViewAdmin ? snapshot.trash : [],
    caisse: visibleCaisse,
    parutions: visibleParutions,
    mediaVentes: visibleMediaVentes,
    missionsNettoyage: visibleMissions,
    equipements: visibleEquipements,
    catalogue: visibleCatalogue,
    transactions: visibleTransactions,
    uniteProjets: visibleUniteProjets,
    messages: visibleMessages,
    // Sites web média : visibles par l'Administration et l'unité Média
    siteStats: isUnite('media') ? snapshot.siteStats : [],
    commandesWeb: isUnite('media') ? snapshot.commandesWeb : [],
  };
}

function formatTodayFR(now: Date): string {
  const dd = String(now.getDate()).padStart(2, '0');
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const yyyy = now.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function formatNowFR(now: Date): string {
  const hh = String(now.getHours()).padStart(2, '0');
  const min = String(now.getMinutes()).padStart(2, '0');
  return `${formatTodayFR(now)} ${hh}:${min}`;
}

function createAuditEntry(
  actor: UserAccount,
  now: Date,
  uidSeed: number,
  action: string,
  objet: string,
  phraseNaturelle: string,
  extra?: Partial<AuditEntry>
): AuditEntry {
  return {
    id: `AUD-${uidSeed}-${Math.floor(Math.random() * 900000) + 100000}`,
    horodatage: formatNowFR(now),
    auteur: actor.nom,
    role: actor.roleLabel,
    action,
    objet,
    phraseNaturelle,
    contexte: `${actor.appareil} · Session active`,
    ...extra,
  };
}

export function executeAppAction(
  state: AppDataSnapshot,
  actor: UserAccount,
  action: AppActionName,
  payload: any,
  now: Date = new Date()
): ActionExecutionOutput<any> {
  if (!isActionAllowedForRole(actor.role, action)) {
    const errorMessage = `Accès refusé pour le profil ${actor.roleLabel} sur l'action ${action}.`;
    return {
      nextState: state,
      result: { ok: false, error: errorMessage },
      toast: { text: errorMessage, type: 'error' },
      rejected: true,
      errorMessage,
    };
  }

  const today = formatTodayFR(now);
  const nowStr = formatNowFR(now);
  const iso = now.toISOString().slice(0, 10);
  const ts = now.getTime();

  const withAudit = (
    draft: AppDataSnapshot,
    auditAction: string,
    objet: string,
    phrase: string,
    extra?: Partial<AuditEntry>
  ): AppDataSnapshot => ({
    ...draft,
    auditLog: [createAuditEntry(actor, now, ts, auditAction, objet, phrase, extra), ...draft.auditLog],
  });

  // Génère des notifications ciblées par rôle (P2 : le centre de notifications devient vivant).
  const withNotifs = (
    draft: AppDataSnapshot,
    entries: Array<Omit<AppNotification, 'id' | 'date' | 'lu'>>
  ): AppDataSnapshot => ({
    ...draft,
    notifications: [
      ...entries.map((e, i) => ({
        id: `NTF-${ts}-${Math.floor(Math.random() * 900000) + 100000}-${i}`,
        date: nowStr,
        lu: false,
        ...e,
      })),
      ...draft.notifications,
    ],
  });

  switch (action) {
    case 'purgeDriveDrafts': {
      const freed = 340;
      const next: AppDataSnapshot = withAudit(
        {
          ...state,
          driveUsedMb: Math.max(1024, state.driveUsedMb - freed),
          notifications: state.notifications.map((n) => (n.type === 'drive' ? { ...n, lu: true } : n)),
        },
        'DRIVE_PURGE_BROUILLONS',
        'CONCAM_Gestion',
        `Le ${today}, ${actor.nom} a purgé les brouillons temporaires > 30 jours sur Google Drive (${freed} Mo libérés).`
      );
      return { nextState: next, result: { freed }, toast: { text: `Purge effectuée : ${freed} Mo libérés sur Google Drive.`, type: 'success' } };
    }

    case 'toggleUserStatus': {
      const userId = String(payload?.userId || '');
      const next = withAudit(
        {
          ...state,
          users: state.users.map((u) => (u.id === userId ? { ...u, actif: !u.actif } : u)),
        },
        'COMPTE_STATUT',
        userId,
        `${actor.nom} a modifié le statut d'activation du compte ${userId}.`
      );
      return { nextState: next, result: true, toast: { text: 'Statut du compte mis à jour et journalisé.', type: 'success' } };
    }

    case 'toggleUserMfa': {
      const userId = String(payload?.userId || '');
      const next = withAudit(
        {
          ...state,
          users: state.users.map((u) => (u.id === userId ? { ...u, mfaActive: !u.mfaActive } : u)),
        },
        'COMPTE_MFA',
        userId,
        `${actor.nom} a modifié le paramètre MFA du compte ${userId}.`
      );
      return { nextState: next, result: true, toast: { text: 'Paramètre MFA mis à jour.', type: 'success' } };
    }

    case 'addClient': {
      const nextCliId = getNextSequentialCode('CLI-', state.clients.map((c) => c.id), 1, 2);
      const num = getNextSequentialCode('CLIENT_', state.clients.map((c) => c.codeDrive), 1, 4).replace('CLIENT_', '');
      const slug = String(payload.raisonSociale || 'CLIENT').toUpperCase().replace(/[^A-Z0-9]+/g, '_').slice(0, 18);
      const newClient: Client = {
        ...payload,
        id: nextCliId,
        codeDrive: `CLIENT_${num}_${slug}`,
        relances: [],
        createdAt: today,
      };
      const next = withAudit(
        { ...state, clients: [newClient, ...state.clients] },
        'CLIENT_CREE',
        newClient.id,
        `Le ${today}, ${actor.nom} (${actor.roleLabel}) a créé la fiche client ${newClient.raisonSociale} et généré le dossier Drive ${newClient.codeDrive}.`
      );
      return {
        nextState: next,
        result: newClient,
        toast: { text: `Fiche client créée et dossier Drive ${newClient.codeDrive} généré.`, type: 'success' },
      };
    }

    case 'mergeClientDuplicate': {
      const { targetClientId, contact, note } = payload as {
        targetClientId: string;
        contact: { nom: string; fonction: string; telephone: string; email: string };
        note?: string;
      };
      const target = state.clients.find((c) => c.id === targetClientId);
      if (!target) return { nextState: state, result: undefined };
      const clients = state.clients.map((c) => {
        if (c.id !== targetClientId) return c;
        const nextContacts =
          contact.nom.trim() || contact.telephone.trim()
            ? [
                ...c.contacts,
                {
                  id: `CT-${ts}`,
                  nom: contact.nom.trim() || 'Contact complémentaire',
                  fonction: contact.fonction.trim() || 'Contact fusionné',
                  telephone: contact.telephone.trim() || c.contacts[0]?.telephone || '',
                  email: contact.email.trim() || 'contact@entreprise.gn',
                },
              ]
            : c.contacts;
        const nextNotes = note?.trim()
          ? `${c.notesInternes ? `${c.notesInternes} · ` : ''}${note.trim()}`
          : c.notesInternes;
        return { ...c, contacts: nextContacts, notesInternes: nextNotes };
      });
      const next = withAudit(
        { ...state, clients },
        'CLIENT_FUSION_DOUBLON',
        targetClientId,
        `Le ${today}, ${actor.nom} a fusionné un contact potentiel doublon sur la fiche existante ${target.raisonSociale} (CRM-06).`
      );
      return {
        nextState: next,
        result: true,
        toast: { text: `Contact fusionné sur la fiche ${target.raisonSociale} (historique conservé).`, type: 'success' },
      };
    }

    case 'updateProspectStatus': {
      const { clientId, statutProspect, prochaineAction, motifPerte } = payload as {
        clientId: string;
        statutProspect: NonNullable<Client['statutProspect']>;
        prochaineAction: string;
        motifPerte?: string;
      };
      const target = state.clients.find((c) => c.id === clientId);
      const clients = state.clients.map((c) =>
        c.id !== clientId
          ? c
          : {
              ...c,
              statutProspect,
              prochaineAction,
              motifPerte: statutProspect === 'Perdu' ? motifPerte : undefined,
              segment: statutProspect === 'Converti' ? ('ponctuel' as const) : c.segment,
            }
      );
      const next = withAudit(
        { ...state, clients },
        'PROSPECT_MAJ',
        clientId,
        `Le ${today}, ${actor.nom} a mis à jour le prospect ${target?.raisonSociale || clientId} : statut « ${statutProspect} ».`,
        { motif: motifPerte }
      );
      return {
        nextState: next,
        result: true,
        toast: {
          text:
            statutProspect === 'Converti'
              ? 'Prospect converti en client ponctuel.'
              : `Suivi prospect mis à jour : ${statutProspect}.`,
          type: 'success',
        },
      };
    }

    case 'logClientRelance': {
      const { clientId, canal, objet } = payload as {
        clientId: string;
        canal: 'Email' | 'WhatsApp' | 'Téléphone';
        objet: string;
      };
      const clients = state.clients.map((c) =>
        c.id === clientId
          ? {
              ...c,
              relances: [{ id: `REL-${ts}`, date: today, canal, auteur: actor.nom, objet }, ...c.relances],
            }
          : c
      );
      const next = withAudit(
        { ...state, clients },
        'RELANCE_CLIENT',
        clientId,
        `Le ${today}, ${actor.nom} a effectué une relance ${canal} auprès du client ${clientId} (${objet}).`
      );
      return {
        nextState: next,
        result: true,
        toast: { text: `Relance ${canal} enregistrée et tracée dans l'historique.`, type: 'success' },
      };
    }

    case 'createOrder': {
      const client = state.clients.find((c) => c.id === payload.clientId) || state.clients[0];
      const service = state.serviceFamilies.find((s) => s.id === payload.serviceId) || state.serviceFamilies[0];
      if (!client || !service) {
        return {
          nextState: state,
          result: null,
          toast: { text: 'Veuillez d\'abord créer ou sélectionner un client avant d\'enregistrer une commande.', type: 'error' },
        };
      }
      const orderId = getNextSequentialCode('CMD-2026-', state.orders.map((o) => o.id), 1, 4);
      const jalons = (['J1', 'J2', 'J3', 'J4', 'J5'] as JalonCode[]).map((code) => {
        const oblig = service.jalonsObligatoires.includes(code);
        const masque = service.jalonsMasques.includes(code);
        const titles: Record<JalonCode, string> = {
          J1: 'Proposition de service envoyée',
          J2: 'Facture envoyée',
          J3: 'Bon de commande client reçu',
          J4: `Paiement reçu (acompte ${service.acomptePourcent} %)`,
          J5: 'Contrat signé',
        };
        const folders: Record<JalonCode, string> = {
          J1: '02_J1_PROPPOSITION',
          J2: '03_J2_FACTURES',
          J3: '04_J3_BONS_COMMANDE',
          J4: '05_J4_PAIEMENTS',
          J5: '06_J5_CONTRATS',
        };
        return {
          code,
          intitule: titles[code],
          obligatoire: oblig,
          masque,
          statut: masque ? ('MASQUE' as const) : ('A_FAIRE' as const),
          driveSubfolder: folders[code],
        };
      });

      const newOrder: Order = {
        id: orderId,
        titre: payload.titre,
        clientId: client.id,
        clientNom: client.sigle || client.raisonSociale,
        serviceId: service.id,
        serviceNom: service.nom,
        poleId: service.poleId,
        poleLabel: service.poleLabel,
        phase: 3,
        statut: 'EN VALIDATION',
        descriptionBesoin: payload.descriptionBesoin,
        quantites: payload.quantites,
        delaiSouhaite: payload.delaiSouhaite,
        deadlineClient: payload.delaiSouhaite,
        enRetard: false,
        montantDevis: payload.montantDevis,
        remisePourcent: payload.remisePourcent,
        remiseValideeDirectrice: payload.remisePourcent <= 5,
        montantFacture: 0,
        montantEncaisse: 0,
        depensesEngagees: 0,
        coutMatiere: 0,
        acompteExigePourcent: service.acomptePourcent,
        verrouJalons: true,
        derogationActive: false,
        jalons,
        etapesExecution: service.checklistExecution.map((libelle, idx) => ({
          id: `EX-${idx + 1}`,
          libelle,
          confirme: false,
        })),
        revisions: [],
        fichiersDrive: [
          {
            id: `DF-${ts}`,
            nomNormalise: buildNormalizedDriveFileName('FICHE', orderId, iso),
            sousDossier: '01_FICHE_COMMANDE',
            type: 'Fiche commande',
            reference: orderId,
            tailleKo: 180,
            compresse: false,
            empreinte: `sha256:${ts.toString(16)}`,
            auteur: actor.nom,
            date: today,
            lienDrive: `drive://01_FICHE_COMMANDE/${orderId}`,
          },
          // Bon de commande importé numériquement (si fourni) → archivé en 04_J3_BONS_COMMANDE
          ...(payload.bonCommandeNom
            ? [
                {
                  id: `DF-${ts}-BC`,
                  nomNormalise: String(payload.bonCommandeNom).slice(0, 80),
                  sousDossier: '04_J3_BONS_COMMANDE',
                  type: 'Bon de commande client',
                  reference: payload.bonCommandeRef ? String(payload.bonCommandeRef) : 'BC importé',
                  tailleKo: Number(payload.bonCommandeKo) || 250,
                  compresse: false,
                  empreinte: `sha256:${ts}-bc`,
                  auteur: actor.nom,
                  date: today,
                  lienDrive: `drive://04_J3_BONS_COMMANDE/${orderId}`,
                },
              ]
            : []),
        ],
        driveFolderUrl: `https://drive.google.com/drive/folders/CONCAM_Gestion/01_CLIENTS/${client.codeDrive}/${orderId}`,
        piecesAttendues: ['Devis généré', 'Facture numérotée', 'Reçu acompte', 'Bon de livraison'],
        createdAt: today,
        updatedAt: today,
      };

      const nextPending =
        payload.remisePourcent > 5
          ? [
              {
                id: `VAL-${ts}`,
                type: 'Jalon / Remise' as const,
                titre: `Remise ${payload.remisePourcent} % — ${orderId} (${newOrder.clientNom})`,
                details: `Devis de ${formatGNF(payload.montantDevis)} avec remise demandée de ${payload.remisePourcent} %.`,
                commandeId: orderId,
                montantGNF: Math.round(payload.montantDevis * (1 - payload.remisePourcent / 100)),
                demandeur: actor.nom,
                dateDemande: nowStr,
                statut: 'En attente' as const,
              },
              ...state.pendingApprovals,
            ]
          : state.pendingApprovals;

      // ═══ FACTURE PRO FORMA AUTOMATIQUE (exigence Direction) ═══
      // Dès l'enregistrement d'une commande, le système génère la facture pro forma
      // avec références automatiques — téléchargeable et transférable (email / WhatsApp).
      const netProForma = Math.round(payload.montantDevis * (1 - (payload.remisePourcent || 0) / 100));
      const tvaDefaut = 18;
      const pfNumero = getNextSequentialCode('PF-2026-', state.documents.map((d) => d.numero), 1, 4);
      const proForma: CommercialDocument = {
        id: `DOC-PF-${ts}`,
        type: 'PRO_FORMA',
        numero: pfNumero,
        commandeId: orderId,
        clientId: newOrder.clientId,
        clientNom: newOrder.clientNom,
        dateEmission: today,
        montantHT: computeHTFromTTC(netProForma, tvaDefaut),
        tvaPourcent: tvaDefaut,
        montantTTC: netProForma,
        statut: 'VALIDÉ',
        drivePath: `02_J1_PROPPOSITION/${buildNormalizedDriveFileName('PRO_FORMA', pfNumero, iso)}`,
        lignes: [
          {
            designation: `${newOrder.titre} — Facture pro forma (commande ${orderId})`,
            quantite: 1,
            prixUnitaire: computeHTFromTTC(netProForma, tvaDefaut),
          },
        ],
        auteur: actor.nom,
        relancesEnvoyees: 0,
      };
      const fichiersAvecProForma = [
        ...newOrder.fichiersDrive,
        {
          id: `DF-${ts}-PF`,
          nomNormalise: buildNormalizedDriveFileName('PRO_FORMA', pfNumero, iso),
          sousDossier: '02_J1_PROPPOSITION',
          type: 'Facture pro forma',
          reference: proForma.numero,
          tailleKo: 210,
          compresse: false,
          empreinte: `sha256:${ts}-pf`,
          auteur: actor.nom,
          date: today,
          lienDrive: `drive://02_J1_PROPPOSITION/${proForma.numero}`,
        },
      ];
      // Attache la pièce pro forma directement au newOrder AVANT l'insertion
      const newOrderComplet = { ...newOrder, fichiersDrive: fichiersAvecProForma };
      const baseAvecProForma = {
        ...state,
        orders: [newOrderComplet, ...state.orders],
        documents: [proForma, ...state.documents],
      };
      const notifBaseOrder = { ...baseAvecProForma, pendingApprovals: nextPending };
      const notifiedOrder =
        payload.remisePourcent > 5
          ? withNotifs(notifBaseOrder, [
              {
                titre: `Validation requise : remise ${payload.remisePourcent} % — ${orderId}`,
                message: `${actor.nom} demande l'approbation d'une remise sur « ${newOrder.titre} » (${formatGNF(payload.montantDevis)} → net ${formatGNF(Math.round(payload.montantDevis * (1 - payload.remisePourcent / 100)))}).`,
                type: 'validation' as const,
                commandeId: orderId,
                rolesCibles: ['directrice' as const],
              },
            ])
          : withNotifs(notifBaseOrder, [
              {
                titre: `Facture pro forma ${proForma.numero} générée — ${orderId}`,
                message: `${actor.nom} a enregistré la commande et généré automatiquement la facture pro forma de ${formatGNF(netProForma)} (TVA ${tvaDefaut} %) — téléchargeable et transférable par email/WhatsApp.`,
                type: 'validation' as const,
                commandeId: orderId,
                rolesCibles: ['directrice' as const, 'comptabilite' as const],
              },
            ]);
      const next = withAudit(
        notifiedOrder,
        'COMMANDE_CREEE',
        orderId,
        `Le ${today}, ${actor.nom} (${actor.roleLabel}) a enregistré la commande ${orderId} « ${newOrder.titre} », routée vers ${service.poleLabel}, dossier Drive créé et facture pro forma ${proForma.numero} générée automatiquement.`,
        { commandeId: orderId }
      );
      return {
        nextState: next,
        result: { ...newOrder, proForma },
        toast: { text: `Commande ${orderId} enregistrée, routée vers ${service.poleLabel} — facture pro forma ${proForma.numero} générée automatiquement.`, type: 'success' },
      };
    }

    case 'assignOrderExecution': {
      const { orderId, executantAssigne, deadlineInterne } = payload;
      const orders = state.orders.map((o) =>
        o.id === orderId
          ? {
              ...o,
              executantAssigne: String(executantAssigne || '').trim() || undefined,
              deadlineInterne: String(deadlineInterne || '').trim() || undefined,
              updatedAt: today,
            }
          : o
      );
      const next = withAudit(
        { ...state, orders },
        'AFFECTATION_EXECUTANT',
        orderId,
        `Le ${today}, ${actor.nom} a affecté ${executantAssigne} sur ${orderId} avec deadline interne au ${deadlineInterne}.`,
        { commandeId: orderId }
      );
      return {
        nextState: next,
        result: true,
        toast: { text: `Exécutant ${executantAssigne} affecté sur ${orderId}.`, type: 'success' },
      };
    }

    case 'validateJalon': {
      const { orderId, code, pieceRef } = payload as { orderId: string; code: JalonCode; pieceRef?: string };
      const orders = state.orders.map((o) => {
        if (o.id !== orderId) return o;
        const updatedJalons = o.jalons.map((j) =>
          j.code === code
            ? {
                ...j,
                statut: 'VALIDE' as const,
                dateValidation: today,
                validePar: actor.nom,
                saisiPar: j.saisiPar || actor.nom,
                pieceAssociee: pieceRef || j.pieceAssociee || `Pièce ${code} validée`,
                motifBlocage: undefined,
              }
            : j
        );
        const allOk = areRequiredJalonsValidated(updatedJalons);
        const nextStatus = allOk && o.statut === 'EN VALIDATION' ? ('PRÊTE À EXÉCUTER' as const) : o.statut;
        const nextPhase = allOk && o.phase < 7 ? 7 : o.phase;
        return {
          ...o,
          jalons: updatedJalons,
          verrouJalons: !allOk && !o.derogationActive,
          derogationActive: allOk ? false : o.derogationActive,
          remiseValideeDirectrice: code === 'J1' ? true : o.remiseValideeDirectrice,
          statut: nextStatus,
          phase: nextPhase,
          updatedAt: today,
        };
      });
      const jalonNotified =
        actor.role !== 'directrice'
          ? withNotifs({ ...state, orders }, [
              {
                titre: `Jalon ${code} validé sur ${orderId}`,
                message: `${actor.nom} (${actor.roleLabel}) a validé le jalon ${code}${pieceRef ? ` — pièce : ${pieceRef}` : ''}.`,
                type: 'jalon' as const,
                commandeId: orderId,
                rolesCibles: ['directrice' as const],
              },
            ])
          : { ...state, orders };
      const next = withAudit(
        jalonNotified,
        'JALON_VALIDE',
        orderId,
        `Le ${today}, ${actor.nom} (${actor.roleLabel}) a validé le jalon ${code} sur la commande ${orderId}.`,
        { commandeId: orderId }
      );
      return { nextState: next, result: true, toast: { text: `Jalon ${code} validé sur ${orderId}.`, type: 'success' } };
    }

    case 'launchExecution': {
      const orderId = String(payload?.orderId || '');
      const order = state.orders.find((o) => o.id === orderId);
      if (!order) return { nextState: state, result: { ok: false, reason: 'Commande introuvable.' } };
      const canLaunch = order.derogationActive || areRequiredJalonsValidated(order.jalons);
      if (!canLaunch) {
        return {
          nextState: state,
          result: {
            ok: false,
            reason: "Verrou actif (Règle V1) : tous les jalons obligatoires doivent être validés avant de lancer l'exécution.",
          },
        };
      }
      const orders = state.orders.map((o) =>
        o.id === orderId
          ? {
              ...o,
              phase: Math.max(o.phase, 8),
              statut:
                o.statut === 'EN VALIDATION' ||
                o.statut === 'ENREGISTRÉE' ||
                o.statut === 'EN PRÉPARATION' ||
                o.statut === 'PRÊTE À EXÉCUTER'
                  ? ('EN EXÉCUTION' as const)
                  : o.statut,
              verrouJalons: false,
              updatedAt: today,
            }
          : o
      );
      const next = withAudit(
        { ...state, orders },
        'EXECUTION_LANCEE',
        orderId,
        `Le ${today}, ${actor.nom} a lancé l'exécution de la commande ${orderId} (${order.poleLabel}).`,
        { commandeId: orderId }
      );
      return { nextState: next, result: { ok: true }, toast: { text: `Commande ${orderId} passée EN EXÉCUTION.`, type: 'success' } };
    }

    case 'grantDerogation': {
      const { orderId, motif } = payload as { orderId: string; motif: string };
      const orders = state.orders.map((o) =>
        o.id === orderId
          ? {
              ...o,
              derogationActive: true,
              verrouJalons: false,
              motifDerogation: motif,
              derogationPar: actor.nom,
              derogationLe: nowStr,
              statut: o.statut === 'EN VALIDATION' || o.statut === 'PRÊTE À EXÉCUTER' ? ('EN EXÉCUTION' as const) : o.statut,
              phase: Math.max(o.phase, 8),
              updatedAt: today,
            }
          : o
      );
      const next = withAudit(
        { ...state, orders },
        'DEROGATION_VERROU',
        orderId,
        `Le ${today}, ${actor.nom} (Directrice) a accordé une dérogation de verrou sur ${orderId}.`,
        { commandeId: orderId, motif }
      );
      return {
        nextState: next,
        result: true,
        toast: { text: `Dérogation accordée sur ${orderId} — dossier signalé jusqu'à régularisation.`, type: 'warning' },
      };
    }

    case 'toggleExecutionStep': {
      const { orderId, stepId } = payload as { orderId: string; stepId: string };
      const order = state.orders.find((o) => o.id === orderId);
      if (!order) return { nextState: state, result: false };
      if (order.statut === 'CLÔTURÉE' || order.statut === 'ANNULÉE' || order.statut === 'PERDUE') {
        return { nextState: state, result: false };
      }
      const canExecute = order.derogationActive || areRequiredJalonsValidated(order.jalons);
      if (!canExecute && order.statut === 'EN VALIDATION') {
        return {
          nextState: state,
          result: false,
          toast: { text: 'Validez d\'abord les jalons obligatoires (ou demandez une dérogation) avant de pointer l\'exécution.', type: 'error' },
        };
      }
      const toggledStep = order.etapesExecution.find((st) => st.id === stepId);
      if (!toggledStep) return { nextState: state, result: false };

      const nextConfirmed = !toggledStep.confirme;
      const steps = order.etapesExecution.map((st) =>
        st.id === stepId
          ? {
              ...st,
              confirme: nextConfirmed,
              confirmePar: nextConfirmed ? actor.nom : undefined,
              confirmeLe: nextConfirmed ? nowStr : undefined,
            }
          : st
      );
      const newRate = calculateExecutionRate(steps);
      let nextStatus = order.statut;
      if (newRate === 100) {
        if (order.statut !== 'LIVRÉE') nextStatus = 'À CONFIRMER';
      } else if (
        order.statut === 'PRÊTE À EXÉCUTER' ||
        order.statut === 'EN VALIDATION' ||
        order.statut === 'À CONFIRMER' ||
        order.statut === 'LIVRÉE'
      ) {
        nextStatus = 'EN EXÉCUTION';
      }
      const orders = state.orders.map((o) =>
        o.id === orderId
          ? {
              ...o,
              etapesExecution: steps,
              statut: nextStatus,
              phase: Math.max(o.phase, 8),
              verrouJalons: false,
              updatedAt: today,
            }
          : o
      );
      const next = withAudit(
        { ...state, orders },
        nextConfirmed ? 'ETAPE_CONFIRMEE' : 'ETAPE_ANNULEE',
        orderId,
        nextConfirmed
          ? `Le ${today}, ${actor.nom} (${actor.roleLabel}) a confirmé l'étape « ${toggledStep.libelle} » sur ${orderId} (taux d'exécution : ${newRate} %).`
          : `Le ${today}, ${actor.nom} (${actor.roleLabel}) a réinitialisé l'étape « ${toggledStep.libelle} » sur ${orderId} (${newRate} %).`,
        { commandeId: orderId }
      );
      return {
        nextState: next,
        result: true,
        toast: nextConfirmed
          ? {
              text:
                newRate === 100
                  ? `100 % des étapes terminées — ${orderId} passe en contrôle qualité (« À CONFIRMER »).`
                  : `Étape confirmée (${newRate} % d'exécution).`,
              type: 'success',
            }
          : { text: `Confirmation retirée (${newRate} % d'exécution).`, type: 'warning' },
      };
    }

    case 'addExecutionStep': {
      const { orderId, libelle } = payload as { orderId: string; libelle: string };
      const clean = String(libelle || '').trim();
      if (!clean) return { nextState: state, result: false };
      const orders = state.orders.map((o) => {
        if (o.id !== orderId) return o;
        const newStep = { id: `EX-${ts}`, libelle: clean, confirme: false };
        return {
          ...o,
          etapesExecution: [...o.etapesExecution, newStep],
          statut: o.statut === 'À CONFIRMER' || o.statut === 'LIVRÉE' ? ('EN EXÉCUTION' as const) : o.statut,
          phase: o.statut === 'LIVRÉE' ? 8 : o.phase,
          updatedAt: today,
        };
      });
      const next = withAudit(
        { ...state, orders },
        'ETAPE_CONTROLE_AJOUTEE',
        orderId,
        `Le ${today}, ${actor.nom} a ajouté une étape de contrôle « ${clean} » sur ${orderId}.`,
        { commandeId: orderId }
      );
      return { nextState: next, result: true, toast: { text: `Étape « ${clean} » ajoutée au suivi d'exécution.`, type: 'success' } };
    }

    case 'confirmQualityAndDelivery': {
      const orderId = String(payload?.orderId || '');
      const order = state.orders.find((o) => o.id === orderId);
      if (!order) return { nextState: state, result: false };
      const rate = calculateExecutionRate(order.etapesExecution);
      if (rate < 100) {
        return {
          nextState: state,
          result: false,
          toast: { text: 'Veuillez confirmer toutes les étapes d\'exécution et de contrôle (100 %) avant de valider la livraison.', type: 'error' },
        };
      }
      const orders = state.orders.map((o) =>
        o.id === orderId ? { ...o, phase: 9, statut: 'LIVRÉE' as const, updatedAt: today } : o
      );
      const next = withAudit(
        { ...state, orders },
        'CONTROLE_LIVRAISON_VALIDE',
        orderId,
        `Le ${today}, ${actor.nom} (${actor.roleLabel}) a validé le contrôle qualité et marqué ${orderId} comme LIVRÉE.`,
        { commandeId: orderId }
      );
      return {
        nextState: next,
        result: true,
        toast: { text: `Contrôle qualité validé — ${orderId} est marquée LIVRÉE (prête pour clôture).`, type: 'success' },
      };
    }

    case 'addRevisionToOrder': {
      const { orderId, rev } = payload as { orderId: string; rev: Omit<ClientRevision, 'id' | 'date' | 'auteur'> };
      const orders = state.orders.map((o) => {
        if (o.id !== orderId) return o;
        const revision: ClientRevision = { ...rev, id: `REV-${ts}`, date: today, auteur: actor.nom };
        const nextAmount = o.montantDevis + rev.impactMontant;
        const nextJalons = rev.reouvertureJalons ? applyScopeOrAmountModificationV5(o.jalons) : o.jalons;
        return {
          ...o,
          montantDevis: nextAmount,
          revisions: [revision, ...o.revisions],
          jalons: nextJalons,
          verrouJalons: rev.reouvertureJalons ? true : o.verrouJalons,
          statut: rev.reouvertureJalons ? ('EN VALIDATION' as const) : o.statut,
          updatedAt: today,
        };
      });
      const next = withAudit(
        { ...state, orders },
        'REVISION_CLIENT',
        orderId,
        `Le ${today}, ${actor.nom} a consigné une révision sur ${orderId}${rev.reouvertureJalons ? ' (jalons financiers réinitialisés selon Règle V5)' : ''}.`,
        { commandeId: orderId, motif: rev.description }
      );
      return {
        nextState: next,
        result: true,
        toast: {
          text: rev.reouvertureJalons
            ? 'Révision enregistrée — jalons financiers J2/J4 réinitialisés (Règle V5).'
            : 'Révision client consignée.',
          type: rev.reouvertureJalons ? 'warning' : 'success',
        },
      };
    }

    case 'updateOrderAmountWithV5': {
      const { orderId, newAmount, motif } = payload as { orderId: string; newAmount: number; motif: string };
      const orders = state.orders.map((o) => {
        if (o.id !== orderId) return o;
        return {
          ...o,
          montantDevis: newAmount,
          jalons: applyScopeOrAmountModificationV5(o.jalons),
          verrouJalons: true,
          statut: 'EN VALIDATION' as const,
          updatedAt: today,
        };
      });
      const next = withAudit(
        { ...state, orders },
        'MODIFICATION_MONTANT_V5',
        orderId,
        `Le ${today}, ${actor.nom} a modifié le montant de ${orderId} à ${formatGNF(newAmount)} ; jalons J2/J4 réinitialisés (Règle V5).`,
        { commandeId: orderId, motif }
      );
      return {
        nextState: next,
        result: true,
        toast: { text: 'Montant modifié — jalons financiers J2/J4 réinitialisés (Règle V5).', type: 'warning' },
      };
    }

    case 'closeOrder': {
      const { orderId, survey } = payload;
      const order = state.orders.find((o) => o.id === orderId);
      if (!order) {
        const err = 'Commande introuvable.';
        return { nextState: state, result: { ok: false, error: err }, rejected: true, errorMessage: err };
      }
      // Règle CMD-06 appliquée côté serveur : complétude obligatoire avant clôture.
      const readiness = checkClosureReadiness(order);
      if (!readiness.ready) {
        const errorMessage = `Clôture refusée (CMD-06) : ${readiness.missingItems.join(' · ')}.`;
        return {
          nextState: state,
          result: { ok: false, error: errorMessage },
          toast: { text: errorMessage, type: 'error' },
          rejected: true,
          errorMessage,
        };
      }
      const orders = state.orders.map((o) =>
        o.id === orderId ? { ...o, phase: 9, statut: 'CLÔTURÉE' as const, enqueteSatisfaction: survey, updatedAt: today } : o
      );
      const notifBase = { ...state, orders };
      const next =
        actor.role !== 'directrice'
          ? withNotifs(notifBase, [
              {
                titre: `Commande ${orderId} clôturée`,
                message: `${actor.nom} (${actor.roleLabel}) a clôturé « ${order.titre} » — enquête satisfaction ${survey?.noteGlobale ?? '-'}/5.`,
                type: 'alerte' as const,
                commandeId: orderId,
                rolesCibles: ['directrice' as const],
              },
            ])
          : notifBase;
      const nextAudited = withAudit(
        next,
        'COMMANDE_CLOTUREE',
        orderId,
        `Le ${today}, ${actor.nom} a clôturé la commande ${orderId} après contrôle de complétude et enquête de satisfaction (${survey?.noteGlobale ?? '-'}/5).`,
        { commandeId: orderId }
      );
      return { nextState: nextAudited, result: true, toast: { text: `Commande ${orderId} clôturée et archivée.`, type: 'success' } };
    }

    case 'cancelOrLoseOrder': {
      const { orderId, statut, motifSortieAnticipee } = payload as {
        orderId: string;
        statut: 'ANNULÉE' | 'PERDUE';
        motifSortieAnticipee: string;
      };
      const orders = state.orders.map((o) =>
        o.id === orderId
          ? {
              ...o,
              statut,
              verrouJalons: false,
              derogationActive: false,
              motifSortieAnticipee,
              updatedAt: today,
            }
          : o
      );
      const next = withAudit(
        { ...state, orders },
        statut === 'ANNULÉE' ? 'COMMANDE_ANNULEE' : 'COMMANDE_PERDUE',
        orderId,
        `Le ${today}, ${actor.nom} a passé la commande ${orderId} en sortie anticipée (${statut}).`,
        { commandeId: orderId, motif: motifSortieAnticipee }
      );
      return {
        nextState: next,
        result: true,
        toast: { text: `Commande ${orderId} marquée ${statut} avec motif journalisé.`, type: 'warning' },
      };
    }

    case 'addPostClosureFollowup': {
      const { orderId, note } = payload as { orderId: string; note: string };
      const clean = String(note || '').trim();
      if (!clean) return { nextState: state, result: false };
      const orders = state.orders.map((o) =>
        o.id === orderId
          ? {
              ...o,
              suivisCloture: [{ id: `SC-${ts}`, date: today, auteur: actor.nom, note: clean }, ...(o.suivisCloture || [])],
              updatedAt: today,
            }
          : o
      );
      const next = withAudit(
        { ...state, orders },
        'SUIVI_POST_CLOTURE',
        orderId,
        `Le ${today}, ${actor.nom} a consigné un suivi de clôture sur ${orderId} : « ${clean} ».`,
        { commandeId: orderId }
      );
      return { nextState: next, result: true, toast: { text: 'Suivi post-clôture enregistré.', type: 'success' } };
    }

    case 'uploadDrivePiece': {
      const { orderId, sousDossier, type, reference, tailleKo } = payload as {
        orderId: string;
        sousDossier: string;
        type: string;
        reference: string;
        tailleKo: number;
      };
      const nomNormalise = buildNormalizedDriveFileName(type, reference, iso);
      const compresse = tailleKo > 1024;
      const finalSize = compresse ? Math.round(tailleKo * 0.42) : tailleKo;
      const orders = state.orders.map((o) =>
        o.id === orderId
          ? {
              ...o,
              fichiersDrive: [
                ...o.fichiersDrive,
                {
                  id: `DF-${ts}`,
                  nomNormalise,
                  sousDossier,
                  type,
                  reference,
                  tailleKo: finalSize,
                  compresse,
                  empreinte: `sha256:${ts.toString(16)}`,
                  auteur: actor.nom,
                  date: today,
                  lienDrive: `drive://${sousDossier}/${nomNormalise}`,
                },
              ],
            }
          : o
      );
      const next = withAudit(
        { ...state, orders, driveUsedMb: state.driveUsedMb + Math.max(1, Math.round(finalSize / 1024)) },
        'PIECE_DRIVE_DEPOSEE',
        orderId,
        `Le ${today}, ${actor.nom} a déposé ${nomNormalise} dans ${sousDossier}/ sur Drive${compresse ? ' (compressé automatiquement)' : ''}.`,
        { commandeId: orderId }
      );
      return { nextState: next, result: true, toast: { text: `Pièce ${nomNormalise} archivée dans ${sousDossier}/.`, type: 'success' } };
    }

    case 'approveDepense': {
      const { depenseId, newStatut } = payload as { depenseId: string; newStatut: Depense['statut'] };
      const dep = state.depenses.find((d) => d.id === depenseId);
      const depenses = state.depenses.map((d) => (d.id === depenseId ? { ...d, statut: newStatut } : d));
      const becomingEffective =
        dep &&
        (newStatut === 'Approuvée Directrice' || newStatut === 'Payée') &&
        dep.statut !== 'Approuvée Directrice' &&
        dep.statut !== 'Payée';
      const orders =
        becomingEffective && dep
          ? state.orders.map((o) => {
              const alloc = getExpenseAllocationForOrder(dep, o.id);
              return alloc > 0 ? { ...o, depensesEngagees: o.depensesEngagees + alloc } : o;
            })
          : state.orders;
      const pendingApprovals =
        newStatut === 'Approuvée Directrice' || newStatut === 'Payée' || newStatut === 'Refusée'
          ? state.pendingApprovals.map((p) =>
              p.targetId === depenseId && p.statut === 'En attente'
                ? { ...p, statut: newStatut === 'Refusée' ? ('Refusé' as const) : ('Validé' as const) }
                : p
            )
          : state.pendingApprovals;

      const next = withAudit(
        { ...state, depenses, orders, pendingApprovals },
        'DEPENSE_STATUT',
        depenseId,
        `Le ${today}, ${actor.nom} a passé la dépense ${dep?.poste || depenseId} au statut « ${newStatut} ».`,
        { commandeId: dep?.commandeId }
      );
      return { nextState: next, result: true, toast: { text: `Dépense mise à jour : ${newStatut}.`, type: 'success' } };
    }

    case 'dispatchDepenseToProjects': {
      const { depenseId, allocations } = payload as { depenseId: string; allocations: ExpenseAllocation[] };
      const dep = state.depenses.find((d) => d.id === depenseId);
      if (!dep) return { nextState: state, result: false };
      const cleanAllocations = allocations.filter((a) => a.commandeId && a.montant > 0);
      const isEffective = dep.statut === 'Approuvée Directrice' || dep.statut === 'Payée';
      const nextSingleCmdId = cleanAllocations.length === 1 ? cleanAllocations[0].commandeId : undefined;
      const depenses = state.depenses.map((d) =>
        d.id === depenseId
          ? {
              ...d,
              categorie:
                cleanAllocations.length > 0
                  ? ('Projet' as const)
                  : d.categorie === 'Récurrente'
                  ? ('Récurrente' as const)
                  : ('Générale ponctuelle' as const),
              nature: cleanAllocations.length > 0 && d.nature !== 'PRESTATAIRE_PONCTUEL' ? ('PROJET' as const) : d.nature,
              commandeId: nextSingleCmdId,
              allocations: cleanAllocations.length > 0 ? cleanAllocations : undefined,
            }
          : d
      );
      const orders = isEffective
        ? state.orders.map((o) => {
            const oldAlloc = getExpenseAllocationForOrder(dep, o.id);
            const newAlloc = cleanAllocations.filter((a) => a.commandeId === o.id).reduce((sum, a) => sum + a.montant, 0);
            const delta = newAlloc - oldAlloc;
            return delta !== 0 ? { ...o, depensesEngagees: Math.max(0, o.depensesEngagees + delta) } : o;
          })
        : state.orders;
      const summaryText =
        cleanAllocations.length === 0
          ? 'désaffectée (agence hors projet)'
          : cleanAllocations.map((a) => `${a.commandeId} (${formatGNF(a.montant)})`).join(', ');
      const next = withAudit(
        { ...state, depenses, orders },
        'DISPATCH_DEPENSE_PROJET',
        depenseId,
        `Le ${today}, ${actor.nom} a ventilé la dépense « ${dep.poste} » sur : ${summaryText}.`
      );
      return {
        nextState: next,
        result: true,
        toast: { text: `Dispatching enregistré sur ${cleanAllocations.length} projet(s).`, type: 'success' },
      };
    }

    case 'advanceMissionStatus': {
      const { missionId, nextStatus } = payload as { missionId: string; nextStatus: ProviderMission['statut'] };
      const mission = state.missions.find((m) => m.id === missionId);
      if (!mission) return { nextState: state, result: false };
      if (nextStatus === 'PAYÉE' && !mission.valideeParDirectrice && mission.statut !== 'VALIDÉE') {
        return {
          nextState: state,
          result: false,
          toast: { text: 'Règle RH-04 : impossible de payer un prestataire avant validation de sa mission.', type: 'error' },
        };
      }
      const missions = state.missions.map((m) =>
        m.id === missionId
          ? {
              ...m,
              statut: nextStatus,
              valideeParDirectrice: nextStatus === 'VALIDÉE' || nextStatus === 'PAYÉE' ? true : m.valideeParDirectrice,
            }
          : m
      );
      const pendingApprovals =
        nextStatus === 'VALIDÉE' || nextStatus === 'PAYÉE'
          ? state.pendingApprovals.map((p) =>
              p.type === 'Mission prestataire' && p.targetId === missionId && p.statut === 'En attente'
                ? { ...p, statut: 'Validé' as const }
                : p
            )
          : state.pendingApprovals;
      const next = withAudit(
        { ...state, missions, pendingApprovals },
        'MISSION_STATUT',
        mission.commandeId,
        `Le ${today}, ${actor.nom} a passé la mission ${mission.intitule} au statut « ${nextStatus} ».`,
        { commandeId: mission.commandeId }
      );
      return { nextState: next, result: true, toast: { text: `Mission mise à jour : ${nextStatus}.`, type: 'success' } };
    }

    case 'validateInventorySession': {
      const sessionId = String(payload?.sessionId || '');
      const session = state.inventories.find((inv) => inv.id === sessionId);
      if (!session) return { nextState: state, result: false };
      const inventories = state.inventories.map((inv) =>
        inv.id === sessionId ? { ...inv, statut: 'Validé' as const, validateur: actor.nom } : inv
      );
      const varianceLines = session.lignes.filter((l) => l.ecart !== 0);
      let stockArticles = state.stockArticles;
      let stockMovements = state.stockMovements;
      if (varianceLines.length > 0) {
        stockArticles = state.stockArticles.map((a) => {
          const line = varianceLines.find((vl) => vl.articleId === a.id);
          return line ? { ...a, quantiteActuelle: line.quantitePhysique } : a;
        });
        const adjustmentMovements: StockMovement[] = varianceLines.map((l, idx) => {
          const art = state.stockArticles.find((a) => a.id === l.articleId);
          const unitPrice = art?.prixUnitaireGNF || 0;
          return {
            id: `MV-ADJ-${ts}-${idx}`,
            articleId: l.articleId,
            articleNom: l.designation,
            type: 'Ajustement',
            quantite: l.ecart,
            valeurGNF: Math.abs(l.ecart) * unitPrice,
            auteur: actor.nom,
            date: today,
            motif: `Ajustement inventaire ${sessionId} : ${l.motifEcart || 'Écart validé'}`,
          };
        });
        stockMovements = [...adjustmentMovements, ...state.stockMovements];
      }
      const next = withAudit(
        { ...state, inventories, stockArticles, stockMovements },
        'INVENTAIRE_VALIDE',
        sessionId,
        `Le ${today}, ${actor.nom} a validé la feuille d'inventaire ${sessionId}${varianceLines.length > 0 ? ` (${varianceLines.length} ajustement(s) de stock appliqué(s))` : ''}.`
      );
      return { nextState: next, result: true, toast: { text: `Inventaire ${sessionId} validé et stock ajusté.`, type: 'success' } };
    }

    case 'createCommercialDoc': {
      const { type, commandeId, montantHT, tvaPourcent, designation } = payload as {
        type: CommercialDocument['type'];
        commandeId: string;
        montantHT: number;
        tvaPourcent: number;
        designation: string;
      };
      const order = state.orders.find((o) => o.id === commandeId);
      const prefixMap: Record<CommercialDocument['type'], string> = {
        DEVIS: 'DEV',
        PRO_FORMA: 'PF',
        FACTURE: 'FAC',
        FACTURE_ACOMPTE: 'FAC',
        AVOIR: 'AVR',
        BON_COMMANDE: 'BC',
        BON_LIVRAISON: 'BL',
        RECU: 'REC',
        CONTRAT: 'CTR',
        BON_PARUTION: 'BP',
      };
      const prefix = prefixMap[type];
      const existingCodes = [
        ...state.documents.map((d) => d.numero),
        ...(type === 'RECU' ? state.encaissements.map((e) => e.recuNumero) : []),
      ];
      const numero = getNextSequentialCode(`${prefix}-2026-`, existingCodes, 1, 4);
      const ttc = Math.round(montantHT * (1 + tvaPourcent / 100));
      // Règle V4 appliquée côté serveur : cohérence facture vs devis accepté.
      if (order && (type === 'FACTURE' || type === 'FACTURE_ACOMPTE')) {
        const coh = checkInvoiceQuoteCoherence(
          order.montantDevis,
          order.remisePourcent,
          order.remiseValideeDirectrice,
          Math.max(order.montantFacture, ttc)
        );
        if (!coh.coherent) {
          return {
            nextState: state,
            result: { ok: false, error: coh.message },
            toast: { text: coh.message || 'Incohérence documentaire (V4).', type: 'error' },
            rejected: true,
            errorMessage: coh.message || 'Incohérence documentaire (V4).',
          };
        }
      }
      const driveSubfolder = getDriveSubfolderForDocumentType(type);
      const nomNormalise = buildNormalizedDriveFileName(type, numero, iso);
      const drivePath = `${driveSubfolder}/${nomNormalise}`;
      const jalonMap: Partial<Record<CommercialDocument['type'], JalonCode>> = {
        DEVIS: 'J1',
        FACTURE: 'J2',
        FACTURE_ACOMPTE: 'J2',
        BON_COMMANDE: 'J3',
        RECU: 'J4',
        CONTRAT: 'J5',
      };
      const orderNetTTC = order ? Math.round(order.montantDevis * (1 - (order.remisePourcent || 0) / 100)) : 0;
      const alreadyPaid = Boolean(
        order &&
          (type === 'FACTURE' || type === 'FACTURE_ACOMPTE') &&
          order.montantDevis > 0 &&
          order.montantEncaisse >= orderNetTTC
      );
      const doc: CommercialDocument = {
        id: `DOC-${ts}`,
        type,
        numero,
        commandeId,
        clientId: order?.clientId || '',
        clientNom: order?.clientNom || 'Client',
        dateEmission: today,
        dateEcheance: type === 'FACTURE' || type === 'FACTURE_ACOMPTE' ? '20/12/2026' : undefined,
        montantHT,
        tvaPourcent,
        montantTTC: ttc,
        statut: alreadyPaid ? 'PAYÉ' : 'VALIDÉ',
        jalonAssocie: jalonMap[type],
        drivePath,
        lignes: [{ designation, quantite: 1, prixUnitaire: montantHT }],
        auteur: actor.nom,
        relancesEnvoyees: 0,
      };
      const documents = [doc, ...state.documents];
      const orders = order
        ? state.orders.map((o) =>
            o.id === commandeId
              ? {
                  ...o,
                  montantFacture:
                    type === 'FACTURE' || type === 'FACTURE_ACOMPTE'
                      ? Math.max(o.montantFacture, ttc)
                      : type === 'AVOIR'
                      ? Math.max(0, o.montantFacture - ttc)
                      : o.montantFacture,
                  fichiersDrive: [
                    ...o.fichiersDrive,
                    {
                      id: `DF-${ts}`,
                      nomNormalise,
                      sousDossier: driveSubfolder,
                      type,
                      reference: numero,
                      tailleKo: 225,
                      compresse: false,
                      empreinte: `sha256:${ts.toString(16)}`,
                      auteur: actor.nom,
                      date: today,
                      lienDrive: `drive://${drivePath}`,
                    },
                  ],
                  updatedAt: today,
                }
              : o
          )
        : state.orders;
      const next = withAudit(
        { ...state, documents, orders },
        'DOCUMENT_GENERE',
        numero,
        `Le ${today}, ${actor.nom} a généré et archivé le document ${numero} (${type}) de ${formatGNF(ttc)} dans ${driveSubfolder}/ sur ${commandeId}.`,
        { commandeId }
      );
      return {
        nextState: next,
        result: doc,
        toast: { text: `Document ${numero} généré et archivé dans ${driveSubfolder}/.`, type: 'success' },
      };
    }

    case 'handleApprovalDecision': {
      const { approvalId, decision, motif } = payload as {
        approvalId: string;
        decision: 'Validé' | 'Refusé' | 'Différé';
        motif?: string;
      };
      const target = state.pendingApprovals.find((p) => p.id === approvalId);
      let working: AppDataSnapshot = {
        ...state,
        pendingApprovals: state.pendingApprovals.map((p) =>
          p.id === approvalId ? { ...p, statut: decision, motifDecision: motif } : p
        ),
      };

      if (target) {
        if (target.type === 'Jalon / Remise' && target.commandeId && decision === 'Validé') {
          const ord = working.orders.find((o) => o.id === target.commandeId);
          const existingDevis = working.documents.find((d) => d.commandeId === target.commandeId && d.type === 'DEVIS');
          let pieceRef = existingDevis ? `${existingDevis.numero} (Remise approuvée Directrice)` : 'Remise approuvée par la Directrice';
          if (ord && !existingDevis) {
            const remise = ord.remisePourcent || 0;
            const net = Math.round(ord.montantDevis * (1 - remise / 100));
            const docRes = executeAppAction(
              working,
              actor,
              'createCommercialDoc',
              {
                type: 'DEVIS',
                commandeId: ord.id,
                montantHT: computeHTFromTTC(net, 18),
                tvaPourcent: 18,
                designation: `${ord.titre} (Remise ${remise} % approuvée)`,
              },
              new Date(ts + 1)
            );
            working = docRes.nextState;
            pieceRef = `${docRes.result.numero} (Remise ${remise} % validée)`;
          }
          working = executeAppAction(
            working,
            actor,
            'validateJalon',
            { orderId: target.commandeId, code: 'J1', pieceRef },
            new Date(ts + 2)
          ).nextState;
        } else if (target.type === 'Dépense' && target.targetId) {
          if (decision === 'Validé') {
            working = executeAppAction(working, actor, 'approveDepense', { depenseId: target.targetId, newStatut: 'Approuvée Directrice' }, new Date(ts + 1)).nextState;
          } else if (decision === 'Refusé') {
            working = executeAppAction(working, actor, 'approveDepense', { depenseId: target.targetId, newStatut: 'Refusée' }, new Date(ts + 1)).nextState;
          }
        } else if (target.type === 'Mission prestataire' && target.targetId && decision === 'Validé') {
          working = executeAppAction(working, actor, 'advanceMissionStatus', { missionId: target.targetId, nextStatus: 'VALIDÉE' }, new Date(ts + 1)).nextState;
        } else if (target.type === 'Écart inventaire' && target.targetId && decision === 'Validé') {
          working = executeAppAction(working, actor, 'validateInventorySession', { sessionId: target.targetId }, new Date(ts + 1)).nextState;
        } else if (target.type === 'Échéance RH' && target.targetId && decision === 'Validé') {
          working = {
            ...working,
            employees: working.employees.map((emp) =>
              emp.id === target.targetId
                ? {
                    ...emp,
                    typeContrat: 'CDI' as const,
                    dateEcheance: undefined,
                    joursAvantEcheance: undefined,
                    piecesDossier: [...emp.piecesDossier, 'Confirmation CDI signée'],
                  }
                : emp
            ),
          };
        }

        working = withAudit(
          working,
          `DECISION_${decision.toUpperCase()}`,
          target.commandeId || target.targetId || target.id,
          `Le ${today}, ${actor.nom} a marqué « ${decision} » sur : ${target.titre}.`,
          { commandeId: target.commandeId, motif }
        );
      }

      return { nextState: working, result: true, toast: { text: `Décision « ${decision} » enregistrée et journalisée.`, type: 'success' } };
    }

    case 'recordEncaissement': {
      const { commandeId, montant: rawMontant, mode, referenceTransaction: rawRef, justificatifNom: rawJust, typeImputation } = payload;
      const montant = Number(rawMontant);
      // Garde-fous serveur (audit P1-b) : montant valide, commande active, pas de sur-encaissement (V4).
      if (!Number.isFinite(montant) || montant <= 0) {
        const errorMessage = 'Encaissement refusé : le montant doit être strictement positif.';
        return { nextState: state, result: { ok: false, error: errorMessage }, toast: { text: errorMessage, type: 'error' }, rejected: true, errorMessage };
      }
      const order = state.orders.find((o) => o.id === commandeId);
      if (!order) {
        const errorMessage = 'Encaissement refusé : commande introuvable.';
        return { nextState: state, result: { ok: false, error: errorMessage }, toast: { text: errorMessage, type: 'error' }, rejected: true, errorMessage };
      }
      if (order.statut === 'ANNULÉE' || order.statut === 'PERDUE' || order.statut === 'CLÔTURÉE') {
        const errorMessage = `Encaissement refusé : la commande ${commandeId} est ${order.statut}.`;
        return { nextState: state, result: { ok: false, error: errorMessage }, toast: { text: errorMessage, type: 'error' }, rejected: true, errorMessage };
      }
      const netAttenduEnc = Math.round(order.montantDevis * (1 - (order.remisePourcent || 0) / 100));
      if ((order.montantEncaisse || 0) + montant > netAttenduEnc) {
        const errorMessage = `Encaissement refusé (V4) : le total encaissé ${formatGNF((order.montantEncaisse || 0) + montant)} dépasserait le net attendu de ${formatGNF(netAttenduEnc)}.`;
        return { nextState: state, result: { ok: false, error: errorMessage }, toast: { text: errorMessage, type: 'error' }, rejected: true, errorMessage };
      }
      const recuNumero = getNextSequentialCode(
        'REC-2026-',
        [...state.encaissements.map((e) => e.recuNumero), ...state.documents.map((d) => d.numero)],
        1,
        4
      );
      const referenceTransaction =
        rawRef && String(rawRef).trim()
          ? String(rawRef).trim()
          : generateTransactionReference(mode, state.encaissements.map((e) => e.referenceTransaction), now);
      const justificatifNom = rawJust ? String(rawJust).trim() : '';
      const recuFileName = buildNormalizedDriveFileName('RECU', recuNumero, iso);
      const drivePath = `05_J4_PAIEMENTS/${recuFileName}`;

      const newEnc: Encaissement = {
        id: `ENC-${ts}`,
        commandeId,
        clientNom: order?.clientNom || 'Client',
        date: today,
        montant,
        mode,
        referenceTransaction,
        recuNumero,
        justificatifNom,
        typeImputation,
        enregistrePar: actor.nom,
      };
      const newTotalEncaisse = (order?.montantEncaisse || 0) + montant;
      const orderNet = order ? Math.round(order.montantDevis * (1 - (order.remisePourcent || 0) / 100)) : 0;
      const isOrderSettled = Boolean(order && newTotalEncaisse >= orderNet);

      const recuDoc: CommercialDocument = {
        id: `DOC-REC-${ts}`,
        type: 'RECU',
        numero: recuNumero,
        commandeId,
        clientId: order?.clientId || '',
        clientNom: order?.clientNom || 'Client',
        dateEmission: today,
        montantHT: montant,
        tvaPourcent: 0,
        montantTTC: montant,
        statut: 'ARCHIVÉ',
        jalonAssocie: 'J4',
        drivePath,
        lignes: [{ designation: `${typeImputation} (${mode} · Réf. ${referenceTransaction}) — ${commandeId}`, quantite: 1, prixUnitaire: montant }],
        auteur: actor.nom,
        relancesEnvoyees: 0,
      };

      const documents = [
        recuDoc,
        ...state.documents.map((d) =>
          isOrderSettled && d.commandeId === commandeId && (d.type === 'FACTURE' || d.type === 'FACTURE_ACOMPTE')
            ? { ...d, statut: 'PAYÉ' as const }
            : d
        ),
      ];

      const orders = state.orders.map((o) => {
        if (o.id !== commandeId) return o;
        const newTotal = o.montantEncaisse + montant;
        const net = Math.round(o.montantDevis * (1 - (o.remisePourcent || 0) / 100));
        const reqAcompte = Math.round((net * o.acompteExigePourcent) / 100);
        const j4Valid = newTotal >= reqAcompte;
        const updatedJalons = o.jalons.map((j) =>
          j.code === 'J4' && j4Valid
            ? {
                ...j,
                statut: 'VALIDE' as const,
                dateValidation: today,
                pieceAssociee: `${recuNumero} (${mode} · ${referenceTransaction})`,
                saisiPar: actor.nom,
                validePar: `Contrôle acompte ≥ ${o.acompteExigePourcent} %`,
                motifBlocage: undefined,
              }
            : j
        );
        const allOk = areRequiredJalonsValidated(updatedJalons);
        return {
          ...o,
          montantEncaisse: newTotal,
          jalons: updatedJalons,
          verrouJalons: !allOk && !o.derogationActive,
          derogationActive: allOk ? false : o.derogationActive,
          statut: allOk && o.statut === 'EN VALIDATION' ? ('PRÊTE À EXÉCUTER' as const) : o.statut,
          phase: allOk && o.phase < 7 ? 7 : o.phase,
          fichiersDrive: [
            ...o.fichiersDrive,
            {
              id: `DF-${ts}`,
              nomNormalise: recuFileName,
              sousDossier: '05_J4_PAIEMENTS',
              type: 'Reçu',
              reference: recuNumero,
              tailleKo: 198,
              compresse: false,
              empreinte: `sha256:${ts.toString(16)}`,
              auteur: actor.nom,
              date: today,
              lienDrive: `drive://${drivePath}`,
            },
          ],
          updatedAt: today,
        };
      });

      const nextBase = { ...state, encaissements: [newEnc, ...state.encaissements], documents, orders };
      const next = withAudit(
        withNotifs(nextBase, [
          {
            titre: `Encaissement ${formatGNF(montant)} sur ${commandeId}`,
            message: `${actor.nom} a encaissé un ${typeImputation} (${mode} · ${referenceTransaction}) — reçu ${recuNumero} archivé.`,
            type: 'paiement' as const,
            commandeId,
            rolesCibles: ['directrice' as const],
          },
        ]),
        'ENCAISSEMENT_ENREGISTRE',
        commandeId,
        `Le ${today}, ${actor.nom} (${actor.roleLabel}) a enregistré un encaissement de ${formatGNF(montant)} (${referenceTransaction}) sur ${commandeId}, reçu ${recuNumero} généré et archivé.`,
        { commandeId }
      );
      return {
        nextState: next,
        result: { recuNumero, referenceTransaction },
        toast: { text: `Encaissement enregistré (${referenceTransaction}) — reçu ${recuNumero} généré et archivé.`, type: 'success' },
      };
    }

    case 'createDepense': {
      const depId = `DEP-${ts}`;
      const normalizedAllocations: ExpenseAllocation[] | undefined =
        payload.allocations && payload.allocations.length > 0
          ? payload.allocations.filter((a: ExpenseAllocation) => a.commandeId && a.montant > 0)
          : payload.commandeId
          ? [{ commandeId: payload.commandeId, montant: payload.montant, pourcentage: 100 }]
          : undefined;
      const singleCmdId =
        normalizedAllocations && normalizedAllocations.length === 1 ? normalizedAllocations[0].commandeId : payload.commandeId;
      const autoApprove = actor.role === 'directrice';
      const initialStatut: Depense['statut'] = autoApprove ? 'Approuvée Directrice' : 'Demandée';
      const resolvedNature: ExpenseNature =
        payload.nature ||
        (normalizedAllocations && normalizedAllocations.length > 0
          ? 'PROJET'
          : payload.categorie === 'Récurrente'
          ? 'RECURRENTE'
          : 'AGENCE_PONCTUELLE');

      const newDep: Depense = {
        id: depId,
        categorie: payload.categorie,
        nature: resolvedNature,
        sousCategorie: payload.sousCategorie,
        poste: payload.poste,
        commandeId: singleCmdId,
        allocations: normalizedAllocations,
        fournisseur: payload.fournisseur,
        montantEstime: payload.montant,
        montantReel: payload.montant,
        modePaiement: payload.modePaiement,
        date: today,
        statut: initialStatut,
        factureRef: payload.factureRef,
        sansFactureDerogation: payload.sansFactureDerogation,
        motifDerogation: payload.motifDerogation,
        demandeur: actor.nom,
      };
      const orders =
        autoApprove && normalizedAllocations && normalizedAllocations.length > 0
          ? state.orders.map((o) => {
              const alloc = normalizedAllocations
                .filter((a) => a.commandeId === o.id)
                .reduce((sum, a) => sum + a.montant, 0);
              return alloc > 0 ? { ...o, depensesEngagees: o.depensesEngagees + alloc } : o;
            })
          : state.orders;

      const pendingApprovals = !autoApprove
        ? [
            {
              id: `VAL-${ts}`,
              type: 'Dépense' as const,
              titre: `${payload.poste} (${payload.fournisseur})`,
              details: payload.sansFactureDerogation
                ? `Dérogation sans facture : ${payload.motifDerogation}`
                : `Facture réf. ${payload.factureRef}`,
              commandeId: singleCmdId,
              targetId: depId,
              montantGNF: payload.montant,
              demandeur: actor.nom,
              dateDemande: nowStr,
              statut: 'En attente' as const,
            },
            ...state.pendingApprovals,
          ]
        : state.pendingApprovals;

      const next = withAudit(
        withNotifs(
          { ...state, depenses: [newDep, ...state.depenses], orders, pendingApprovals },
          autoApprove
            ? []
            : [
                {
                  titre: `Validation dépense : ${payload.poste} (${formatGNF(payload.montant)})`,
                  message: `Demande de ${actor.nom} — ${payload.sansFactureDerogation ? 'dérogation sans facture' : `facture ${payload.factureRef || 'à fournir'}`} · ${payload.fournisseur}.`,
                  type: 'validation' as const,
                  commandeId: singleCmdId,
                  rolesCibles: ['directrice' as const],
                },
              ]
        ),
        'DEPENSE_DEMANDEE',
        singleCmdId || depId,
        `Le ${today}, ${actor.nom} a enregistré une dépense (${resolvedNature}) de ${formatGNF(payload.montant)} : ${payload.poste}.`,
        { commandeId: singleCmdId }
      );
      return {
        nextState: next,
        result: newDep,
        toast: {
          text: autoApprove
            ? `Dépense approuvée et imputée (${formatGNF(payload.montant)}).`
            : 'Demande de dépense enregistrée et envoyée en validation.',
          type: 'success',
        },
      };
    }

    case 'payMonthlyPayroll': {
      const activeEmps = state.employees.filter((e) => e.actif);
      if (activeEmps.length === 0) {
        return { nextState: state, result: false, toast: { text: 'Aucun employé actif dans le module RH.', type: 'warning' } };
      }
      const netTotal = activeEmps.reduce(
        (s, e) => s + Math.max(0, (e.salaireBaseGNF || 0) + (e.primesMoisGNF || 0) - (e.avancesMoisGNF || 0)),
        0
      );
      if (netTotal <= 0) {
        return { nextState: state, result: false, toast: { text: 'Montant net de la paie nul.', type: 'warning' } };
      }
      const periode = `${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()}`;
      if (state.depenses.some((d) => d.nature === 'MASSE_SALARIALE' && d.periodeMois === periode && d.statut !== 'Refusée')) {
        return {
          nextState: state,
          result: false,
          toast: { text: `La masse salariale de la période ${periode} a déjà été enregistrée.`, type: 'warning' },
        };
      }
      const depId = `DEP-PAIE-${ts}`;
      const statut: Depense['statut'] = actor.role === 'directrice' ? 'Payée' : 'Demandée';
      const newDep: Depense = {
        id: depId,
        categorie: 'Générale ponctuelle',
        nature: 'MASSE_SALARIALE',
        sousCategorie: 'Salaires nets mensuels',
        poste: `Paie mensuelle personnel (${activeEmps.length} employé${activeEmps.length > 1 ? 's' : ''}) — ${periode}`,
        fournisseur: 'Personnel CONCAM SARL',
        montantEstime: netTotal,
        montantReel: netTotal,
        modePaiement: 'Virement bancaire',
        periodeMois: periode,
        date: today,
        statut,
        factureRef: `PAIE-${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`,
        demandeur: actor.nom,
      };
      const pendingApprovals =
        statut !== 'Payée'
          ? [
              {
                id: `VAL-${ts}`,
                type: 'Dépense' as const,
                titre: newDep.poste,
                details: `Bulletin collectif ${newDep.factureRef}`,
                targetId: depId,
                montantGNF: netTotal,
                demandeur: actor.nom,
                dateDemande: nowStr,
                statut: 'En attente' as const,
              },
              ...state.pendingApprovals,
            ]
          : state.pendingApprovals;
      const next = withAudit(
        { ...state, depenses: [newDep, ...state.depenses], pendingApprovals },
        'PAIE_MENSUELLE',
        depId,
        `Le ${today}, ${actor.nom} a ${statut === 'Payée' ? 'validé et versé' : 'soumis'} la masse salariale de ${periode} (${formatGNF(netTotal)}).`
      );
      return {
        nextState: next,
        result: true,
        toast: { text: `Masse salariale ${periode} enregistrée (${formatGNF(netTotal)}).`, type: 'success' },
      };
    }

    case 'payRecurringCharge': {
      const { chargeId, montantReel } = payload as { chargeId: string; montantReel: number };
      const recurringCharges = state.recurringCharges.map((c) =>
        c.id === chargeId ? { ...c, payeCeMois: true, montantPayeCeMois: montantReel } : c
      );
      const next = withAudit(
        { ...state, recurringCharges },
        'CHARGE_RECURRENTE_PAYEE',
        chargeId,
        `Le ${today}, ${actor.nom} a enregistré le paiement de la charge récurrente ${chargeId} (${formatGNF(montantReel)}).`
      );
      return { nextState: next, result: true, toast: { text: `Charge mensuelle réglée (${formatGNF(montantReel)}).`, type: 'success' } };
    }

    case 'addRecurringCharge': {
      const id = getNextSequentialCode('REC-CH-', state.recurringCharges.map((r) => r.id), 1, 2);
      const created: RecurringChargeTemplate = { ...payload, id, payeCeMois: false };
      const next = withAudit(
        { ...state, recurringCharges: [created, ...state.recurringCharges] },
        'CHARGE_RECURRENTE_AJOUTEE',
        id,
        `Le ${today}, ${actor.nom} a ajouté la charge récurrente « ${created.poste} » (${formatGNF(created.montantPrevisionnel)} / ${created.periodicite}).`
      );
      return { nextState: next, result: created, toast: { text: `Charge récurrente « ${created.poste} » ajoutée.`, type: 'success' } };
    }

    case 'loadDefaultRecurringPresets': {
      const existingPostes = new Set(state.recurringCharges.map((r) => r.poste.toLowerCase()));
      const toAdd = DEFAULT_RECURRING_PRESETS.filter((p) => !existingPostes.has(p.poste.toLowerCase()));
      if (toAdd.length === 0) {
        return { nextState: state, result: 0, toast: { text: 'Les charges fixes types sont déjà présentes.', type: 'warning' } };
      }
      const existingCodes = state.recurringCharges.map((r) => r.id);
      const created: RecurringChargeTemplate[] = toAdd.map((item) => {
        const nextId = getNextSequentialCode('REC-CH-', existingCodes, 1, 2);
        existingCodes.push(nextId);
        return { ...item, id: nextId, payeCeMois: false };
      });
      const next = withAudit(
        { ...state, recurringCharges: [...created, ...state.recurringCharges] },
        'CHARGES_RECURRENTES_MODELES',
        'FIN-REC',
        `Le ${today}, ${actor.nom} a chargé ${created.length} poste(s) de charges fixes types (Loyer, EDG, Internet, Carburant, Abonnements).`
      );
      return { nextState: next, result: created.length, toast: { text: `${created.length} charge(s) fixe(s) type(s) ajoutée(s).`, type: 'success' } };
    }

    case 'updateDocumentStatus': {
      const { docId, nextStatus } = payload as { docId: string; nextStatus: CommercialDocument['statut'] };
      const target = state.documents.find((d) => d.id === docId);
      if (!target) return { nextState: state, result: false };
      const documents = state.documents.map((d) => (d.id === docId ? { ...d, statut: nextStatus } : d));
      const next = withAudit(
        { ...state, documents },
        'DOCUMENT_STATUT',
        target.numero,
        `Le ${today}, ${actor.nom} a passé le document ${target.numero} au statut « ${nextStatus} » (${target.drivePath}).`,
        { commandeId: target.commandeId }
      );
      return { nextState: next, result: true, toast: { text: `Document ${target.numero} passé au statut ${nextStatus}.`, type: 'success' } };
    }

    case 'relanceDocument': {
      const docId = String(payload?.docId || '');
      const target = state.documents.find((d) => d.id === docId);
      if (!target) return { nextState: state, result: false };
      const documents = state.documents.map((d) => (d.id === docId ? { ...d, relancesEnvoyees: d.relancesEnvoyees + 1 } : d));
      const next = withAudit(
        { ...state, documents },
        'DOCUMENT_RELANCE',
        target.numero,
        `Le ${today}, ${actor.nom} a envoyé la relance n° ${target.relancesEnvoyees + 1} pour ${target.numero} (${target.clientNom}).`,
        { commandeId: target.commandeId }
      );
      return { nextState: next, result: true, toast: { text: `Relance n° ${target.relancesEnvoyees + 1} envoyée pour ${target.numero}.`, type: 'success' } };
    }

    case 'addStockArticle': {
      const id = getNextSequentialCode('STK-', state.stockArticles.map((a) => a.id), 1, 2);
      const compartiment = (payload.compartiment as UniteId | undefined) || getUniteOfUser(actor);
      const created: StockArticle = { ...payload, id, compartiment };
      const next = withAudit(
        { ...state, stockArticles: [created, ...state.stockArticles] },
        'STOCK_ARTICLE_CREE',
        created.reference,
        `Le ${today}, ${actor.nom} a créé l'article de stock « ${created.designation} » (${created.reference}) — compartiment ${compartiment}.`
      );
      return { nextState: next, result: created, toast: { text: `Article ${created.designation} ajouté au catalogue stock.`, type: 'success' } };
    }

    case 'recordStockMovement': {
      const { articleId, type, quantite, commandeId, motif } = payload as {
        articleId: string;
        type: StockMovement['type'];
        quantite: number;
        commandeId?: string;
        motif: string;
      };
      const article = state.stockArticles.find((a) => a.id === articleId);
      if (!article) return { nextState: state, result: false };
      if (type === 'Sortie' && quantite > article.quantiteActuelle) {
        return {
          nextState: state,
          result: false,
          toast: {
            text: `Stock insuffisant pour ${article.designation} (${article.quantiteActuelle} ${article.unite}(s) disponible(s)).`,
            type: 'error',
          },
        };
      }
      const delta = type === 'Sortie' ? -quantite : quantite;
      const valeur = quantite * article.prixUnitaireGNF;
      const stockArticles = state.stockArticles.map((a) =>
        a.id === articleId ? { ...a, quantiteActuelle: Math.max(0, a.quantiteActuelle + delta) } : a
      );
      const stockMovements: StockMovement[] = [
        {
          id: `MV-${ts}`,
          compartiment: (article.compartiment ?? 'production') as UniteId,
          articleId: article.id,
          articleNom: article.designation,
          type,
          quantite,
          commandeId,
          valeurGNF: valeur,
          auteur: actor.nom,
          date: today,
          motif,
        },
        ...state.stockMovements,
      ];
      const orders =
        type === 'Sortie' && commandeId
          ? state.orders.map((o) => (o.id === commandeId ? { ...o, coutMatiere: o.coutMatiere + valeur } : o))
          : state.orders;
      const wasBelowThreshold = article.quantiteActuelle <= article.seuilMini;
      const newQty = stockArticles.find((a) => a.id === articleId)?.quantiteActuelle ?? 0;
      const isBelowThreshold = newQty <= article.seuilMini;
      const stockNext = { ...state, stockArticles, stockMovements, orders };
      const next = withAudit(
        withNotifs(
          stockNext,
          !wasBelowThreshold && isBelowThreshold
            ? [
                {
                  titre: `Seuil d'alerte atteint : ${article.designation}`,
                  message: `Stock à ${newQty} ${article.unite}(s) — seuil mini ${article.seuilMini}. Réapprovisionnement suggéré (${formatGNF(article.prixUnitaireGNF)}/${article.unite}).`,
                  type: 'stock' as const,
                  rolesCibles: ['directrice' as const, 'comptabilite' as const, 'assistante' as const],
                },
              ]
            : []
        ),
        'MOUVEMENT_STOCK',
        article.reference,
        `Le ${today}, ${actor.nom} a enregistré une ${type.toLowerCase()} de ${quantite} ${article.unite}(s) sur ${article.designation}${commandeId ? ` (imputée à ${commandeId})` : ''}.`,
        { commandeId, motif }
      );
      return { nextState: next, result: true, toast: { text: `Mouvement de stock enregistré (${formatGNF(valeur)}).`, type: 'success' } };
    }

    case 'generateInventorySession': {
      const cycle = payload.cycle as InventoryCycle;
      const compartiment = (payload.compartiment as UniteId | undefined) || getUniteOfUser(actor);
      const articlesForCycle = state.stockArticles.filter(
        (a) =>
          ((a.compartiment ?? 'production') as UniteId) === compartiment &&
          (cycle === 'Trimestriel' || a.cycleInventaire === cycle)
      );
      if (articlesForCycle.length === 0) {
        return { nextState: state, result: null, toast: { text: `Aucun article configuré sur le cycle ${cycle}.`, type: 'warning' } };
      }
      const code = getNextSequentialCode('INV-2026-', state.inventories.map((i) => i.id), 1207, 4);
      const session: InventorySession = {
        id: code,
        compartiment,
        cycle,
        date: today,
        statut: 'En cours',
        responsableSaisie: actor.nom,
        lignes: articlesForCycle.map((a) => ({
          articleId: a.id,
          designation: a.designation,
          unite: a.unite,
          quantiteTheorique: a.quantiteActuelle,
          quantitePhysique: a.quantiteActuelle,
          ecart: 0,
        })),
      };
      const next = withAudit(
        { ...state, inventories: [session, ...state.inventories] },
        'INVENTAIRE_GENERE',
        code,
        `Le ${today}, ${actor.nom} a généré la feuille d'inventaire ${cycle.toLowerCase()} ${code} (${articlesForCycle.length} articles).`
      );
      return { nextState: next, result: session, toast: { text: `Feuille d'inventaire ${code} (${cycle}) générée.`, type: 'success' } };
    }

    case 'submitInventoryCount': {
      const { sessionId, counts } = payload as {
        sessionId: string;
        counts: Record<string, { physique: number; motif?: string }>;
      };
      const session = state.inventories.find((inv) => inv.id === sessionId);
      if (!session) return { nextState: state, result: { ok: false, error: 'Feuille introuvable.' } };
      const check = validateInventoryCounts(session.lignes, counts);
      if (!check.valid) {
        const error = `Règle STK-03 : motif obligatoire pour l'écart sur ${check.missingDesignations.join(', ')}.`;
        return { nextState: state, result: { ok: false, error }, toast: { text: error, type: 'error' } };
      }
      const updatedLines = session.lignes.map((l) => {
        const c = counts[l.articleId];
        const physique = c?.physique ?? l.quantitePhysique;
        const ecart = physique - l.quantiteTheorique;
        return {
          ...l,
          quantitePhysique: physique,
          ecart,
          motifEcart: ecart !== 0 ? (c?.motif ?? l.motifEcart)?.trim() : undefined,
        };
      });
      const inventories = state.inventories.map((inv) =>
        inv.id === sessionId ? { ...inv, statut: 'À valider' as const, lignes: updatedLines } : inv
      );
      const next = withAudit(
        withNotifs(
          { ...state, inventories },
          [
            {
              titre: `Inventaire ${sessionId} à valider`,
              message: `${actor.nom} a soumis le comptage — écarts à contrôler avant validation.`,
              type: 'stock' as const,
              rolesCibles: ['directrice' as const, 'comptabilite' as const],
            },
          ]
        ),
        'INVENTAIRE_SAISI',
        sessionId,
        `Le ${today}, ${actor.nom} a soumis le comptage d'inventaire ${sessionId} pour validation.`
      );
      return { nextState: next, result: { ok: true }, toast: { text: "Feuille d'inventaire soumise pour validation.", type: 'success' } };
    }

    case 'addEmployee': {
      const id = getNextSequentialCode('EMP-', state.employees.map((e) => e.id), 1, 2);
      const num = id.replace('EMP-', '').padStart(4, '0');
      const slug = String(payload.nom || 'EMPLOYE').toUpperCase().replace(/[^A-Z0-9]+/g, '_').slice(0, 14);
      const created: Employee = {
        ...payload,
        id,
        codeDrive: `EMPLOYE_${num}_${slug}`,
        unite: payload.unite ?? getUniteForPole(payload.poleId),
        piecesDossier: payload.piecesDossier || [`Contrat ${payload.typeContrat}`],
        actif: true,
      };
      const next = withAudit(
        { ...state, employees: [created, ...state.employees] },
        'RH_EMPLOYE_AJOUTE',
        created.codeDrive,
        `Le ${today}, ${actor.nom} a créé le dossier salarié de ${created.nom} (${created.poste}).`
      );
      return {
        nextState: next,
        result: created,
        toast: { text: `Collaborateur ${created.nom} enregistré et dossier ${created.codeDrive} créé.`, type: 'success' },
      };
    }

    case 'addProvider': {
      const id = getNextSequentialCode('PRV-', state.providers.map((p) => p.id), 1, 2);
      const num = id.replace('PRV-', '').padStart(4, '0');
      const slug = String(payload.nom || 'PREST').toUpperCase().replace(/[^A-Z0-9]+/g, '_').slice(0, 16);
      const created: Provider = { ...payload, id, codeDrive: `PRESTATAIRE_${num}_${slug}` };
      const next = withAudit(
        { ...state, providers: [created, ...state.providers] },
        'RH_PRESTATAIRE_AJOUTE',
        created.codeDrive,
        `Le ${today}, ${actor.nom} a référencé le prestataire externe ${created.nom} (${created.specialite}).`
      );
      return { nextState: next, result: created, toast: { text: `Prestataire ${created.nom} référencé.`, type: 'success' } };
    }

    case 'createProviderMission': {
      const missionId = `MIS-${ts}`;
      const newMission: ProviderMission = { ...payload, id: missionId, statut: 'PLANIFIÉE', valideeParDirectrice: false };
      const pendingApprovals = [
        {
          id: `VAL-MIS-${ts}`,
          type: 'Mission prestataire' as const,
          titre: `Validation mission ${payload.prestataireNom} — ${payload.commandeId}`,
          details: `${payload.intitule} (deadline ${payload.deadline})`,
          commandeId: payload.commandeId,
          targetId: missionId,
          montantGNF: payload.montantNegocie,
          demandeur: actor.nom,
          dateDemande: nowStr,
          statut: 'En attente' as const,
        },
        ...state.pendingApprovals,
      ];
      const next = withAudit(
        withNotifs(
          { ...state, missions: [newMission, ...state.missions], pendingApprovals },
          [
            {
              titre: `Validation mission : ${payload.prestataireNom} — ${payload.commandeId}`,
              message: `${actor.nom} propose « ${payload.intitule} » à ${formatGNF(payload.montantNegocie)} (deadline ${payload.deadline}).`,
              type: 'validation' as const,
              commandeId: payload.commandeId,
              rolesCibles: ['directrice' as const],
            },
          ]
        ),
        'MISSION_PRESTATAIRE_CREEE',
        payload.commandeId,
        `Le ${today}, ${actor.nom} a créé une mission pour ${payload.prestataireNom} sur ${payload.commandeId} (${formatGNF(payload.montantNegocie)}).`,
        { commandeId: payload.commandeId }
      );
      return { nextState: next, result: newMission, toast: { text: 'Mission prestataire créée et soumise à validation Directrice.', type: 'success' } };
    }

    case 'updateEmployeePresence': {
      const { employeeId, presenceStatut } = payload as { employeeId: string; presenceStatut: Employee['presenceStatut'] };
      const emp = state.employees.find((e) => e.id === employeeId);
      const employees = state.employees.map((e) => (e.id === employeeId ? { ...e, presenceStatut } : e));
      const next = withAudit(
        { ...state, employees },
        'RH_PRESENCE_MAJ',
        employeeId,
        `Le ${today}, ${actor.nom} a mis à jour la présence de ${emp?.nom || employeeId} : ${presenceStatut}.`
      );
      return { nextState: next, result: true, toast: { text: `Présence de ${emp?.nom || "l'employé"} mise à jour : ${presenceStatut}.`, type: 'success' } };
    }

    case 'generateEmployeeContract': {
      const { employeeId, contractType } = payload as { employeeId: string; contractType: Employee['typeContrat'] };
      const emp = state.employees.find((e) => e.id === employeeId);
      if (!emp) return { nextState: state, result: false };
      const label = `Contrat ${contractType} généré (${today})`;
      const employees = state.employees.map((e) => {
        if (e.id !== employeeId) return e;
        const targetDate = contractType === 'CDI' ? undefined : e.dateEcheance || '31/03/2027';
        return {
          ...e,
          typeContrat: contractType,
          dateEcheance: targetDate,
          joursAvantEcheance: targetDate ? (getDaysUntilDate(targetDate, now) ?? undefined) : undefined,
          piecesDossier: [...e.piecesDossier, label],
        };
      });
      const next = withAudit(
        { ...state, employees },
        'RH_CONTRAT_GENERE',
        emp.codeDrive,
        `Le ${today}, ${actor.nom} a généré un contrat ${contractType} pour ${emp.nom} et l'a archivé dans ${emp.codeDrive}.`
      );
      return { nextState: next, result: true, toast: { text: `Contrat ${contractType} généré et archivé dans ${emp.codeDrive}.`, type: 'success' } };
    }

    case 'addDelegatedTask': {
      const created: DelegatedTask = { ...payload, id: `TSK-${ts}`, creePar: actor.nom, statut: 'À faire' };
      const assigneeRole = state.users.find((u) => u.nom === created.assigneA)?.role;
      const next = withAudit(
        withNotifs(
          { ...state, tasks: [created, ...state.tasks] },
          [
            {
              titre: `Nouvelle tâche : ${created.titre}`,
              message: `${actor.nom} vous a assigné une tâche (${created.priorite}) — échéance ${created.echeance}.`,
              type: 'echeance' as const,
              commandeId: created.commandeId,
              rolesCibles: [assigneeRole || 'directrice'] as UserRole[],
            },
          ]
        ),
        'TACHE_CREEE',
        created.id,
        `Le ${today}, ${actor.nom} a délégué la tâche « ${created.titre} » à ${created.assigneA}.`
      );
      return { nextState: next, result: created, toast: { text: `Tâche déléguée à ${created.assigneA}.`, type: 'success' } };
    }

    case 'updateTaskStatus': {
      const { taskId, statut } = payload as { taskId: string; statut: DelegatedTask['statut'] };
      return {
        nextState: { ...state, tasks: state.tasks.map((t) => (t.id === taskId ? { ...t, statut } : t)) },
        result: true,
        toast: { text: `Statut de tâche mis à jour : ${statut}.`, type: 'success' },
      };
    }

    case 'addAgendaEvent': {
      const created: AgendaEvent = { ...payload, id: `AG-${ts}` };
      const next = withAudit(
        { ...state, agenda: [created, ...state.agenda] },
        'AGENDA_AJOUT',
        created.titre,
        `Le ${today}, ${actor.nom} a ajouté « ${created.titre} » à l'agenda (${created.date} à ${created.heure}).`
      );
      return { nextState: next, result: created, toast: { text: "Rendez-vous ajouté à l'agenda partagé.", type: 'success' } };
    }

    case 'addMailRecord': {
      const record: MailRecord = { ...payload, id: `CR-${ts}`, date: String(payload.date || '').trim() || today };
      const next = withAudit(
        { ...state, mailRecords: [record, ...state.mailRecords] },
        'COURRIER_ENREGISTRE',
        record.tiers,
        `Le ${today}, ${actor.nom} a enregistré un courrier ${record.sens.toLowerCase()} (${record.objet}).`
      );
      return { nextState: next, result: record, toast: { text: 'Courrier enregistré et scan archivé.', type: 'success' } };
    }

    case 'toggleMailStatus': {
      const mailId = String(payload?.mailId || '');
      const target = state.mailRecords.find((m) => m.id === mailId);
      if (!target) return { nextState: state, result: false };
      const nextStatut: MailRecord['statut'] = target.statut === 'En cours' ? 'Traité' : 'En cours';
      const mailRecords = state.mailRecords.map((m) => (m.id === mailId ? { ...m, statut: nextStatut } : m));
      const next = withAudit(
        { ...state, mailRecords },
        'COURRIER_STATUT',
        mailId,
        `Le ${today}, ${actor.nom} a marqué le courrier « ${target.objet} » comme « ${nextStatut} ».`
      );
      return { nextState: next, result: true, toast: { text: `Courrier marqué « ${nextStatut} ».`, type: 'success' } };
    }

    case 'addReservation': {
      const res = payload as Omit<ResourceReservation, 'id'>;
      const conflict = state.reservations.find(
        (r) =>
          r.ressource === res.ressource &&
          r.date.trim() === res.date.trim() &&
          r.creneau.trim().toLowerCase() === res.creneau.trim().toLowerCase()
      );
      if (conflict) {
        const error = `Créneau déjà réservé pour ${res.ressource} le ${res.date} (${res.creneau}).`;
        return { nextState: state, result: { ok: false, error }, toast: { text: error, type: 'error' } };
      }
      const created: ResourceReservation = { ...res, id: `RES-${ts}` };
      const next = withAudit(
        { ...state, reservations: [created, ...state.reservations] },
        'RESERVATION_CREEE',
        created.ressource,
        `Le ${today}, ${actor.nom} a réservé ${created.ressource} le ${created.date} (${created.creneau}).`
      );
      return { nextState: next, result: { ok: true }, toast: { text: `Réservation confirmée : ${created.ressource} (${created.date}).`, type: 'success' } };
    }

    case 'addServiceFamily': {
      const nextNum = state.serviceFamilies.length + 1;
      const created: ServiceFamily = { ...payload, id: `SRV-${String(nextNum).padStart(2, '0')}`, numero: nextNum };
      const next = withAudit(
        { ...state, serviceFamilies: [...state.serviceFamilies, created] },
        'PARAM_SERVICE_AJOUTE',
        created.id,
        `Le ${today}, ${actor.nom} a ajouté la famille de services « ${created.nom} » au catalogue.`
      );
      return { nextState: next, result: created, toast: { text: `Famille de services « ${created.nom} » ajoutée sans intervention technique.`, type: 'success' } };
    }

    // ===== CORBEILLE (30 jours) — suppression réversible avec payload complet =====
    case 'deleteClient': {
      const clientId = String(payload?.clientId || '');
      const target = state.clients.find((c) => c.id === clientId);
      if (!target) return { nextState: state, result: false };
      const hasActiveOrders = state.orders.some(
        (o) => o.clientId === clientId && o.statut !== 'CLÔTURÉE' && o.statut !== 'ANNULÉE' && o.statut !== 'PERDUE'
      );
      if (hasActiveOrders) {
        const errorMessage = `Suppression refusée : ${target.raisonSociale} a des commandes actives.`;
        return { nextState: state, result: { ok: false, error: errorMessage }, toast: { text: errorMessage, type: 'error' }, rejected: true, errorMessage };
      }
      const trashItem: DeletedItem = {
        id: `TRX-${ts}-${Math.floor(Math.random() * 900000) + 100000}`,
        typeObjet: 'Client',
        libelle: target.raisonSociale,
        supprimePar: actor.nom,
        dateSuppression: nowStr,
        joursRestants: 30,
        payloadJson: target,
      };
      const next = withAudit(
        { ...state, clients: state.clients.filter((c) => c.id !== clientId), trash: [trashItem, ...state.trash] },
        'CLIENT_SUPPRIME',
        clientId,
        `Le ${today}, ${actor.nom} a déplacé la fiche client ${target.raisonSociale} vers la corbeille (conservation 30 jours).`
      );
      return { nextState: next, result: true, toast: { text: `Fiche « ${target.raisonSociale} » mise à la corbeille (30 j).`, type: 'success' } };
    }

    case 'deleteOrder': {
      const orderId = String(payload?.orderId || '');
      const target = state.orders.find((o) => o.id === orderId);
      if (!target) return { nextState: state, result: false };
      if ((target.montantEncaisse || 0) > 0) {
        const errorMessage = `Suppression refusée : la commande ${orderId} a des encaissements (${formatGNF(target.montantEncaisse)}). Utilisez « Annuler / Perdre ».`;
        return { nextState: state, result: { ok: false, error: errorMessage }, toast: { text: errorMessage, type: 'error' }, rejected: true, errorMessage };
      }
      const trashItem: DeletedItem = {
        id: `TRX-${ts}-${Math.floor(Math.random() * 900000) + 100000}`,
        typeObjet: 'Commande',
        libelle: `${target.id} — ${target.titre}`,
        supprimePar: actor.nom,
        dateSuppression: nowStr,
        joursRestants: 30,
        payloadJson: target,
      };
      const next = withAudit(
        { ...state, orders: state.orders.filter((o) => o.id !== orderId), trash: [trashItem, ...state.trash] },
        'COMMANDE_SUPPRIMEE',
        orderId,
        `Le ${today}, ${actor.nom} a déplacé la commande ${orderId} « ${target.titre} » vers la corbeille (conservation 30 jours).`,
        { commandeId: orderId }
      );
      return { nextState: next, result: true, toast: { text: `Commande ${orderId} mise à la corbeille (30 j).`, type: 'success' } };
    }

    case 'deleteDocument': {
      const docId = String(payload?.docId || '');
      const target = state.documents.find((d) => d.id === docId);
      if (!target) return { nextState: state, result: false };
      const trashItem: DeletedItem = {
        id: `TRX-${ts}-${Math.floor(Math.random() * 900000) + 100000}`,
        typeObjet: 'Document',
        libelle: `${target.numero} (${target.type})`,
        supprimePar: actor.nom,
        dateSuppression: nowStr,
        joursRestants: 30,
        payloadJson: target,
      };
      const next = withAudit(
        { ...state, documents: state.documents.filter((d) => d.id !== docId), trash: [trashItem, ...state.trash] },
        'DOCUMENT_SUPPRIME',
        target.numero,
        `Le ${today}, ${actor.nom} a déplacé le document ${target.numero} (${target.type}) vers la corbeille.`,
        { commandeId: target.commandeId }
      );
      return { nextState: next, result: true, toast: { text: `Document ${target.numero} mis à la corbeille (30 j).`, type: 'success' } };
    }

    case 'deleteTask': {
      const taskId = String(payload?.taskId || '');
      const target = state.tasks.find((t) => t.id === taskId);
      if (!target) return { nextState: state, result: false };
      const trashItem: DeletedItem = {
        id: `TRX-${ts}-${Math.floor(Math.random() * 900000) + 100000}`,
        typeObjet: 'Tâche',
        libelle: target.titre,
        supprimePar: actor.nom,
        dateSuppression: nowStr,
        joursRestants: 30,
        payloadJson: target,
      };
      const next = withAudit(
        { ...state, tasks: state.tasks.filter((t) => t.id !== taskId), trash: [trashItem, ...state.trash] },
        'TACHE_SUPPRIMEE',
        target.id,
        `Le ${today}, ${actor.nom} a déplacé la tâche « ${target.titre} » vers la corbeille.`
      );
      return { nextState: next, result: true, toast: { text: `Tâche « ${target.titre} » mise à la corbeille (30 j).`, type: 'success' } };
    }

    case 'restoreTrashItem': {
      const trashId = String(payload?.trashId || '');
      const item = state.trash.find((t) => t.id === trashId);
      const trash = state.trash.filter((t) => t.id !== trashId);
      let restored: AppDataSnapshot = { ...state, trash };
      const payloadObj = item?.payloadJson as Record<string, any> | undefined;
      if (item && payloadObj) {
        switch (item.typeObjet) {
          case 'Client':
            if (!restored.clients.some((c) => c.id === payloadObj.id)) {
              restored = { ...restored, clients: [payloadObj as Client, ...restored.clients] };
            }
            break;
          case 'Commande':
            if (!restored.orders.some((o) => o.id === payloadObj.id)) {
              restored = { ...restored, orders: [payloadObj as Order, ...restored.orders] };
            }
            break;
          case 'Document':
            if (!restored.documents.some((d) => d.id === payloadObj.id)) {
              restored = { ...restored, documents: [payloadObj as CommercialDocument, ...restored.documents] };
            }
            break;
          case 'Tâche':
            if (!restored.tasks.some((t) => t.id === payloadObj.id)) {
              restored = { ...restored, tasks: [payloadObj as DelegatedTask, ...restored.tasks] };
            }
            break;
        }
      }
      const next = item
        ? withAudit(
            restored,
            'CORBEILLE_RESTAURATION',
            item.id,
            `Le ${today}, ${actor.nom} a restauré l'élément « ${item.libelle} » depuis la corbeille.`
          )
        : { ...state, trash };
      return {
        nextState: next,
        result: true,
        toast: item ? { text: `Élément « ${item.libelle} » restauré.`, type: 'success' } : undefined,
      };
    }

    case 'markAllNotificationsRead': {
      return {
        nextState: {
          ...state,
          notifications: state.notifications.map((n) =>
            n.rolesCibles.includes(actor.role) ? { ...n, lu: true } : n
          ),
        },
        result: true,
      };
    }

    case 'markNotificationRead': {
      const notifId = String(payload?.notifId || '');
      return {
        nextState: {
          ...state,
          notifications: state.notifications.map((n) => (n.id === notifId ? { ...n, lu: true } : n)),
        },
        result: true,
      };
    }

    // ══════════════════ COMPARTIMENTS — UNITÉS OPÉRATIONNELLES ══════════════════

    case 'addCaisseMouvement': {
      const unite = payload.unite as UniteId;
      const type = payload.type as 'Entrée' | 'Sortie';
      const montant = Number(payload.montant);
      if (!assertUniteScope(actor, unite)) {
        const errorMessage = 'Cloisonnement : vous ne pouvez gérer que la caisse de votre unité.';
        return { nextState: state, result: { ok: false, error: errorMessage }, toast: { text: errorMessage, type: 'error' }, rejected: true, errorMessage };
      }
      if (!Number.isFinite(montant) || montant <= 0) {
        const errorMessage = 'Montant de caisse invalide (doit être strictement positif).';
        return { nextState: state, result: { ok: false, error: errorMessage }, toast: { text: errorMessage, type: 'error' }, rejected: true, errorMessage };
      }
      const prefix = `REC-${unite === 'production' ? 'PROD' : unite === 'media' ? 'MED' : unite === 'nettoyage' ? 'NET' : 'VL'}-`;
      const recuNumero = getNextSequentialCode(prefix, state.caisse.map((c) => c.recuNumero), 1, 4);
      const mouvement: CaisseMouvement = {
        id: `CSH-${ts}-${Math.floor(Math.random() * 90000) + 10000}`,
        unite,
        type,
        motif: String(payload.motif || (type === 'Entrée' ? 'Entrée diverse' : 'Sortie diverse')),
        categorie: payload.categorie,
        montant,
        mode: payload.mode || 'Espèces',
        reference: payload.reference,
        recuNumero,
        pieceNom: payload.pieceNom,
        commandeId: payload.commandeId,
        auteur: actor.nom,
        date: today,
      };
      const notifBase = { ...state, caisse: [mouvement, ...state.caisse] };
      const next = withAudit(
        type === 'Sortie' && montant >= 2000000
          ? withNotifs(notifBase, [
              {
                titre: `Sortie de caisse importante — ${unite}`,
                message: `${actor.nom} a enregistré une sortie de ${formatGNF(montant)} : ${mouvement.motif} (reçu ${recuNumero}).`,
                type: 'paiement' as const,
                rolesCibles: ['directrice' as const, 'comptabilite' as const],
              },
            ])
          : notifBase,
        'CAISSE_MOUVEMENT',
        recuNumero,
        `Le ${today}, ${actor.nom} a enregistré une ${type.toLowerCase()} de caisse de ${formatGNF(montant)} (${unite}) : ${mouvement.motif} — reçu ${recuNumero}.`
      );
      return {
        nextState: next,
        result: mouvement,
        toast: { text: `${type} de caisse enregistrée — reçu ${recuNumero}.`, type: 'success' },
      };
    }

    case 'addMediaParution': {
      const parution: MediaParution = {
        id: `PAR-${ts}-${Math.floor(Math.random() * 90000) + 10000}`,
        support: payload.support,
        prestation: payload.prestation,
        clientId: payload.clientId,
        clientNom: payload.clientNom,
        commandeId: payload.commandeId,
        titre: payload.titre,
        edition: payload.edition,
        emplacement: payload.emplacement,
        date: payload.date || today,
        montant: Number(payload.montant) || 0,
        statut: 'PLANIFIÉE',
        auteur: actor.nom,
      };
      const next = withAudit(
        { ...state, parutions: [parution, ...state.parutions] },
        'MEDIA_PARUTION_PLANIFIEE',
        parution.id,
        `Le ${today}, ${actor.nom} a planifié une ${parution.prestation.replace('_', ' ')} « ${parution.titre} » sur ${parution.support} (${formatGNF(parution.montant)}).`
      );
      return { nextState: next, result: parution, toast: { text: 'Parution planifiée dans l\'unité média.', type: 'success' } };
    }

    case 'advanceMediaParution': {
      const parutionId = String(payload?.parutionId || '');
      const nextStatut = payload.nextStatut as MediaParution['statut'];
      const target = state.parutions.find((p) => p.id === parutionId);
      if (!target) return { nextState: state, result: false };
      const allowed: Record<MediaParution['statut'], MediaParution['statut'][]> = {
        'PLANIFIÉE': ['PUBLIÉE', 'ANNULÉE'],
        'PUBLIÉE': ['FACTURÉE', 'ANNULÉE'],
        'FACTURÉE': ['PAYÉE'],
        'PAYÉE': [],
        'ANNULÉE': [],
      };
      if (!allowed[target.statut].includes(nextStatut)) {
        const errorMessage = `Transition invalide : ${target.statut} → ${nextStatut}.`;
        return { nextState: state, result: { ok: false, error: errorMessage }, toast: { text: errorMessage, type: 'error' }, rejected: true, errorMessage };
      }
      let caisse = state.caisse;
      let updated: MediaParution = { ...target, statut: nextStatut };
      if (nextStatut === 'FACTURÉE' && !target.factureNumero) {
        updated.factureNumero = getNextSequentialCode('FAC-2026-', state.documents.map((d) => d.numero), 1, 4);
      }
      if (nextStatut === 'PAYÉE' && !target.recuNumero) {
        const recuNumero = getNextSequentialCode('REC-MED-', state.caisse.map((c) => c.recuNumero), 1, 4);
        updated.recuNumero = recuNumero;
        caisse = [
          {
            id: `CSH-${ts}-${Math.floor(Math.random() * 90000) + 10000}`,
            unite: 'media',
            type: 'Entrée',
            motif: `Paiement parution : ${target.titre}`,
            categorie: 'Parution / insertion',
            montant: target.montant,
            mode: 'Virement bancaire',
            recuNumero,
            commandeId: target.commandeId,
            auteur: actor.nom,
            date: today,
          },
          ...caisse,
        ];
      }
      const parutions = state.parutions.map((p) => (p.id === parutionId ? updated : p));
      const next = withAudit(
        { ...state, parutions, caisse },
        'MEDIA_PARUTION_STATUT',
        target.id,
        `Le ${today}, ${actor.nom} a passé la parution « ${target.titre} » au statut ${nextStatut}${updated.factureNumero ? ` (facture ${updated.factureNumero})` : ''}${updated.recuNumero ? ` (reçu ${updated.recuNumero})` : ''}.`
      );
      return { nextState: next, result: updated, toast: { text: `Parution mise à jour : ${nextStatut}.`, type: 'success' } };
    }

    case 'addMediaVente': {
      const quantite = Math.max(1, Number(payload.quantite) || 1);
      const prixUnitaire = Number(payload.prixUnitaire) || 0;
      const montant = quantite * prixUnitaire;
      const recuNumero = getNextSequentialCode('REC-MED-', state.caisse.map((c) => c.recuNumero), 1, 4);
      const vente: MediaVente = {
        id: `MVS-${ts}-${Math.floor(Math.random() * 90000) + 10000}`,
        support: payload.support,
        quantite,
        prixUnitaire,
        clientNom: String(payload.clientNom || 'Client comptoir'),
        date: today,
        recuNumero,
        montant,
        auteur: actor.nom,
      };
      const caisse: CaisseMouvement = {
        id: `CSH-${ts}-${Math.floor(Math.random() * 90000) + 10000}`,
        unite: 'media',
        type: 'Entrée',
        motif: `Vente ${quantite} exemplaire(s) — ${vente.clientNom}`,
        categorie: 'Vente magazine',
        montant,
        mode: 'Espèces',
        recuNumero,
        auteur: actor.nom,
        date: today,
      };
      const next = withAudit(
        { ...state, mediaVentes: [vente, ...state.mediaVentes], caisse: [caisse, ...state.caisse] },
        'MEDIA_VENTE',
        recuNumero,
        `Le ${today}, ${actor.nom} a vendu ${quantite} exemplaire(s) (${vente.support}) à ${vente.clientNom} pour ${formatGNF(montant)} — reçu ${recuNumero}.`
      );
      return { nextState: next, result: vente, toast: { text: `Vente enregistrée — reçu ${recuNumero}.`, type: 'success' } };
    }

    case 'addNettoyageMission': {
      const mission: NettoyageMission = {
        id: `NMS-${ts}-${Math.floor(Math.random() * 90000) + 10000}`,
        site: payload.site,
        clientNom: payload.clientNom,
        typeMission: payload.typeMission || 'Autre',
        taille: payload.taille,
        agents: payload.agents || [],
        date: payload.date || today,
        montant: Number(payload.montant) || 0,
        statut: 'PLANIFIÉE',
        observation: payload.observation,
        auteur: actor.nom,
      };
      const next = withAudit(
        { ...state, missionsNettoyage: [mission, ...state.missionsNettoyage] },
        'NETTOYAGE_MISSION_PLANIFIEE',
        mission.id,
        `Le ${today}, ${actor.nom} a planifié une mission de nettoyage (${mission.typeMission}) au site « ${mission.site} » — ${formatGNF(mission.montant)}.`
      );
      return { nextState: next, result: mission, toast: { text: 'Mission de nettoyage planifiée.', type: 'success' } };
    }

    case 'advanceNettoyageMission': {
      const missionId = String(payload?.missionId || '');
      const nextStatut = payload.nextStatut as NettoyageMission['statut'];
      const target = state.missionsNettoyage.find((m) => m.id === missionId);
      if (!target) return { nextState: state, result: false };
      const allowed: Record<NettoyageMission['statut'], NettoyageMission['statut'][]> = {
        'PLANIFIÉE': ['EN COURS'],
        'EN COURS': ['TERMINÉE'],
        'TERMINÉE': ['FACTURÉE'],
        'FACTURÉE': ['PAYÉE'],
        'PAYÉE': [],
      };
      if (!allowed[target.statut]?.includes(nextStatut)) {
        const errorMessage = `Transition invalide : ${target.statut} → ${nextStatut}.`;
        return { nextState: state, result: { ok: false, error: errorMessage }, toast: { text: errorMessage, type: 'error' }, rejected: true, errorMessage };
      }
      let caisse = state.caisse;
      let updated: NettoyageMission = { ...target, statut: nextStatut };
      if (nextStatut === 'PAYÉE' && !target.recuNumero) {
        const recuNumero = getNextSequentialCode('REC-NET-', state.caisse.map((c) => c.recuNumero), 1, 4);
        updated.recuNumero = recuNumero;
        caisse = [
          {
            id: `CSH-${ts}-${Math.floor(Math.random() * 90000) + 10000}`,
            unite: 'nettoyage',
            type: 'Entrée',
            motif: `Paiement mission nettoyage : ${target.site}`,
            categorie: 'Mission nettoyage',
            montant: target.montant,
            mode: 'Espèces',
            recuNumero,
            auteur: actor.nom,
            date: today,
          },
          ...caisse,
        ];
      }
      const missionsNettoyage = state.missionsNettoyage.map((m) => (m.id === missionId ? updated : m));
      const next = withAudit(
        { ...state, missionsNettoyage, caisse },
        'NETTOYAGE_MISSION_STATUT',
        target.id,
        `Le ${today}, ${actor.nom} a passé la mission « ${target.site} » au statut ${nextStatut}${updated.recuNumero ? ` (reçu ${updated.recuNumero})` : ''}.`
      );
      return { nextState: next, result: updated, toast: { text: `Mission mise à jour : ${nextStatut}.`, type: 'success' } };
    }

    case 'addEquipement': {
      const unite = (payload.unite as UniteId) || getUniteOfUser(actor);
      const equipement: Equipement = {
        id: `EQP-${ts}-${Math.floor(Math.random() * 90000) + 10000}`,
        unite,
        nom: payload.nom,
        categorie: payload.categorie,
        dateAcquisition: payload.dateAcquisition || today,
        prixAchat: Number(payload.prixAchat) || 0,
        dureeAmortissementMois: Math.max(1, Number(payload.dureeAmortissementMois) || 12),
        fournisseur: payload.fournisseur,
        factureRef: payload.factureRef,
        etat: 'Actif',
        auteur: actor.nom,
      };
      const next = withAudit(
        { ...state, equipements: [equipement, ...state.equipements] },
        'EQUIPEMENT_AJOUTE',
        equipement.nom,
        `Le ${today}, ${actor.nom} a enregistré l'équipement « ${equipement.nom} » (${formatGNF(equipement.prixAchat)}, amortissement ${equipement.dureeAmortissementMois} mois) pour ${unite}.`
      );
      return { nextState: next, result: equipement, toast: { text: `Équipement « ${equipement.nom} » enregistré.`, type: 'success' } };
    }

    case 'reformerEquipement': {
      const equipementId = String(payload?.equipementId || '');
      const etat = payload.etat as Equipement['etat'];
      const target = state.equipements.find((e) => e.id === equipementId);
      if (!target) return { nextState: state, result: false };
      const equipements = state.equipements.map((e) => (e.id === equipementId ? { ...e, etat } : e));
      const next = withAudit(
        { ...state, equipements },
        'EQUIPEMENT_ETAT',
        target.nom,
        `Le ${today}, ${actor.nom} a passé l'équipement « ${target.nom} » à l'état « ${etat} » (renouvellement / réforme).`
      );
      return { nextState: next, result: true, toast: { text: `Équipement « ${target.nom} » : ${etat}.`, type: 'success' } };
    }

    case 'addCatalogueItem': {
      const item: CatalogueItem = {
        id: `CAT-${ts}-${Math.floor(Math.random() * 90000) + 10000}`,
        nom: payload.nom,
        categorie: payload.categorie,
        mode: payload.mode,
        prixVente: payload.prixVente ? Number(payload.prixVente) : undefined,
        prixLocationJour: payload.prixLocationJour ? Number(payload.prixLocationJour) : undefined,
        quantiteStock: Number(payload.quantiteStock) || 0,
        seuilMini: Number(payload.seuilMini) || 0,
        etatLocation: payload.mode === 'Location' ? 'Disponible' : undefined,
        fournisseur: payload.fournisseur,
        auteur: actor.nom,
      };
      const next = withAudit(
        { ...state, catalogue: [item, ...state.catalogue] },
        'CATALOGUE_AJOUT',
        item.nom,
        `Le ${today}, ${actor.nom} a ajouté « ${item.nom} » au catalogue ${item.mode === 'Vente' ? 'de vente' : 'de location'} (stock ${item.quantiteStock}).`
      );
      return { nextState: next, result: item, toast: { text: `« ${item.nom} » ajouté au catalogue.`, type: 'success' } };
    }

    case 'addVlxTransaction': {
      const itemId = String(payload?.itemId || '');
      const item = state.catalogue.find((c) => c.id === itemId);
      if (!item) return { nextState: state, result: false };
      const type = payload.type as 'Vente' | 'Location';
      const quantite = Math.max(1, Number(payload.quantite) || 1);
      const jours = Math.max(1, Number(payload.jours) || 1);
      const interne = Boolean(payload.interne);
      const destinataire = String(payload.destinataire || (interne ? 'Unité interne' : 'Client externe'));
      let montant = 0;
      if (type === 'Vente') {
        montant = (item.prixVente || 0) * quantite;
        if (quantite > item.quantiteStock) {
          const errorMessage = `Stock insuffisant : ${item.quantiteStock} disponible(s) pour ${item.nom}.`;
          return { nextState: state, result: { ok: false, error: errorMessage }, toast: { text: errorMessage, type: 'error' }, rejected: true, errorMessage };
        }
      } else {
        montant = (item.prixLocationJour || 0) * jours * quantite;
        if (item.etatLocation && item.etatLocation !== 'Disponible') {
          const errorMessage = `« ${item.nom} » est actuellement ${item.etatLocation.toLowerCase()} — location impossible.`;
          return { nextState: state, result: { ok: false, error: errorMessage }, toast: { text: errorMessage, type: 'error' }, rejected: true, errorMessage };
        }
      }
      const recuNumero = getNextSequentialCode('REC-VL-', state.caisse.map((c) => c.recuNumero), 1, 4);
      const transaction: VlxTransaction = {
        id: `VLX-${ts}-${Math.floor(Math.random() * 90000) + 10000}`,
        type,
        itemId: item.id,
        itemNom: item.nom,
        quantite,
        destinataire,
        interne,
        date: today,
        dateFin: type === 'Location' ? payload.dateFin || undefined : undefined,
        montant,
        recuNumero,
        statut: type === 'Vente' ? 'VENDU' : 'LOUÉ',
        auteur: actor.nom,
      };
      const catalogue = state.catalogue.map((c) =>
        c.id === itemId
          ? type === 'Vente'
            ? { ...c, quantiteStock: Math.max(0, c.quantiteStock - quantite) }
            : { ...c, etatLocation: c.quantiteStock <= 1 ? 'Loué' as const : c.etatLocation }
          : c
      );
      const caisse: CaisseMouvement = {
        id: `CSH-${ts}-${Math.floor(Math.random() * 90000) + 10000}`,
        unite: 'vente_location',
        type: 'Entrée',
        motif: `${type} ${quantite}× ${item.nom} — ${destinataire}${interne ? ' (vente interne)' : ''}`,
        categorie: interne ? 'Vente interne' : type === 'Vente' ? 'Vente matériel' : 'Location matériel',
        montant,
        mode: 'Espèces',
        recuNumero,
        auteur: actor.nom,
        date: today,
      };
      const next = withAudit(
        { ...state, catalogue, transactions: [transaction, ...state.transactions], caisse: [caisse, ...state.caisse] },
        'VLX_TRANSACTION',
        recuNumero,
        `Le ${today}, ${actor.nom} a enregistré une ${type.toLowerCase()} de ${quantite}× ${item.nom} pour ${destinataire} (${formatGNF(montant)}) — reçu ${recuNumero}.`
      );
      return { nextState: next, result: transaction, toast: { text: `${type} enregistrée — reçu ${recuNumero}.`, type: 'success' } };
    }

    case 'returnLocation': {
      const transactionId = String(payload?.transactionId || '');
      const target = state.transactions.find((t) => t.id === transactionId);
      if (!target || target.type !== 'Location') return { nextState: state, result: false };
      if (target.statut === 'RENDU') {
        const errorMessage = 'Cette location a déjà été retournée.';
        return { nextState: state, result: { ok: false, error: errorMessage }, toast: { text: errorMessage, type: 'error' }, rejected: true, errorMessage };
      }
      const transactions = state.transactions.map((t) => (t.id === transactionId ? { ...t, statut: 'RENDU' as const } : t));
      const catalogue = state.catalogue.map((c) =>
        c.id === target.itemId && c.mode === 'Location' ? { ...c, etatLocation: 'Disponible' as const } : c
      );
      const next = withAudit(
        { ...state, transactions, catalogue },
        'VLX_RETOUR_LOCATION',
        target.itemNom,
        `Le ${today}, ${actor.nom} a enregistré le retour de la location « ${target.itemNom} » (${target.destinataire}).`
      );
      return { nextState: next, result: true, toast: { text: `Retour de location enregistré : ${target.itemNom}.`, type: 'success' } };
    }

    case 'addUniteProjet': {
      const unite = (payload.unite as UniteId) || getUniteOfUser(actor);
      if (!assertUniteScope(actor, unite)) {
        const errorMessage = 'Cloisonnement : vous ne pouvez créer des projets que dans votre unité.';
        return { nextState: state, result: { ok: false, error: errorMessage }, toast: { text: errorMessage, type: 'error' }, rejected: true, errorMessage };
      }
      const projet: UniteProjet = {
        id: `PRJ-${ts}-${Math.floor(Math.random() * 90000) + 10000}`,
        unite,
        titre: payload.titre,
        description: payload.description,
        clientNom: payload.clientNom,
        commandeId: payload.commandeId,
        responsable: payload.responsable || actor.nom,
        membres: payload.membres,
        dateDebut: payload.dateDebut || today,
        datePrevue: payload.datePrevue,
        avancement: 0,
        budget: payload.budget ? Number(payload.budget) : undefined,
        depensesEngagees: 0,
        statut: 'PLANIFIÉ',
        auteur: actor.nom,
        createdAt: nowStr,
      };
      const next = withAudit(
        { ...state, uniteProjets: [projet, ...state.uniteProjets] },
        'UNITE_PROJET_CREE',
        projet.titre,
        `Le ${today}, ${actor.nom} a créé le projet « ${projet.titre} » dans l'unité ${unite}${projet.datePrevue ? ` (échéance ${projet.datePrevue})` : ''}.`
      );
      return { nextState: next, result: projet, toast: { text: `Projet « ${projet.titre} » créé.`, type: 'success' } };
    }

    case 'updateUniteProjet': {
      const projetId = String(payload?.projetId || '');
      const patch = (payload?.patch || {}) as Partial<Pick<UniteProjet, 'statut' | 'avancement' | 'depensesEngagees' | 'datePrevue'>>;
      const target = state.uniteProjets.find((p) => p.id === projetId);
      if (!target) return { nextState: state, result: false };
      if (!assertUniteScope(actor, target.unite)) {
        const errorMessage = 'Cloisonnement : ce projet appartient à une autre unité.';
        return { nextState: state, result: { ok: false, error: errorMessage }, toast: { text: errorMessage, type: 'error' }, rejected: true, errorMessage };
      }
      const avancement = patch.avancement !== undefined ? Math.max(0, Math.min(100, Math.round(Number(patch.avancement)))) : target.avancement;
      const uniteProjets = state.uniteProjets.map((p) =>
        p.id === projetId
          ? {
              ...p,
              statut: patch.statut ?? p.statut,
              avancement,
              depensesEngagees: patch.depensesEngagees ?? p.depensesEngagees,
              datePrevue: patch.datePrevue ?? p.datePrevue,
            }
          : p
      );
      const next = withAudit(
        { ...state, uniteProjets },
        'UNITE_PROJET_MAJ',
        target.titre,
        `Le ${today}, ${actor.nom} a mis à jour le projet « ${target.titre} » : avancement ${avancement} %${patch.statut ? `, statut ${patch.statut}` : ''}.`
      );
      return { nextState: next, result: true, toast: { text: `Projet mis à jour (${avancement} %).`, type: 'success' } };
    }

    case 'sendMessage': {
      const versUnite = (payload.versUnite as UniteId | 'toutes') || 'toutes';
      const message: MessageInterne = {
        id: `MSG-${ts}-${Math.floor(Math.random() * 900000) + 100000}`,
        deNom: actor.nom,
        deUnite: getUniteOfUser(actor),
        versUnite,
        versNom: payload.versNom || undefined,
        sujet: String(payload.sujet || 'Sans objet'),
        corps: String(payload.corps || ''),
        priorite: payload.priorite === 'Haute' ? 'Haute' : 'Normale',
        date: nowStr,
        lusPar: [],
      };
      const destRoles: UserRole[] =
        message.versNom && state.users.find((u) => u.nom === message.versNom)
          ? [state.users.find((u) => u.nom === message.versNom)!.role]
          : versUnite === 'toutes'
          ? (UNITES.filter((u) => u.id !== 'agence').map((u) => u.roleResponsable) as UserRole[])
          : [UNITES.find((u) => u.id === versUnite)?.roleResponsable ?? 'directrice'];
      const next = withAudit(
        withNotifs(
          { ...state, messages: [message, ...state.messages] },
          [
            {
              titre: `Message interne${message.priorite === 'Haute' ? ' — URGENT' : ''} : ${message.sujet}`,
              message: `${actor.nom} (${message.deUnite}) → ${versUnite}${message.versNom ? ` / ${message.versNom}` : ''} : ${message.corps.slice(0, 90)}`,
              type: message.priorite === 'Haute' ? 'alerte' : 'validation',
              rolesCibles: destRoles.includes(actor.role) ? destRoles.concat('directrice' as UserRole) : destRoles,
            },
          ]
        ),
        'MESSAGE_ENVOYE',
        versUnite,
        `Le ${today}, ${actor.nom} a envoyé un message interne à ${versUnite}${message.versNom ? ` (${message.versNom})` : ''} : « ${message.sujet} ».`
      );
      return { nextState: next, result: message, toast: { text: 'Message envoyé.', type: 'success' } };
    }

    case 'markMessageRead': {
      const messageId = String(payload?.messageId || '');
      const messages = state.messages.map((m) =>
        m.id === messageId && !m.lusPar.includes(actor.nom) ? { ...m, lusPar: [...m.lusPar, actor.nom] } : m
      );
      return { nextState: { ...state, messages }, result: true };
    }

    case 'sendDocumentByEmail': {
      // Audit de l'envoi (le transport SMTP effectif est géré par l'endpoint serveur).
      const documentId = String(payload?.documentId || '');
      const to = String(payload?.to || '').trim();
      const target = state.documents.find((d) => d.id === documentId);
      if (!target) {
        const errorMessage = 'Document introuvable.';
        return { nextState: state, result: { ok: false, error: errorMessage }, toast: { text: errorMessage, type: 'error' }, rejected: true, errorMessage };
      }
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to)) {
        const errorMessage = 'Adresse email du destinataire invalide.';
        return { nextState: state, result: { ok: false, error: errorMessage }, toast: { text: errorMessage, type: 'error' }, rejected: true, errorMessage };
      }
      const next = withAudit(
        state,
        'DOCUMENT_ENVOYE_EMAIL',
        target.numero,
        `Le ${today}, ${actor.nom} a envoyé le document ${target.numero} (${target.type}, ${formatGNF(target.montantTTC)}) par email à ${to}.`,
        { commandeId: target.commandeId }
      );
      return { nextState: next, result: { ok: true }, toast: { text: `Document ${target.numero} envoyé par email à ${to}.`, type: 'success' } };
    }

    // ══════════════════ MÉDIA — SITES WEB (ingestion + conversion) ══════════════════

    case 'ingestWebStats': {
      const site = String(payload?.site || '');
      if (!SITES_MEDIA.some((s) => s.id === site)) {
        const errorMessage = `Site inconnu : ${site}.`;
        return { nextState: state, result: { ok: false, error: errorMessage }, toast: { text: errorMessage, type: 'error' }, rejected: true, errorMessage };
      }
      const dateISO = String(payload?.date || now.toISOString().slice(0, 10));
      const visites = Math.max(0, Math.round(Number(payload?.visites) || 0));
      const visiteurs = Math.max(0, Math.round(Number(payload?.visiteurs) || 0));
      const pagesVues = Math.max(0, Math.round(Number(payload?.pagesVues) || 0));
      // mode 'delta' (ponts des sites) : les compteurs s'ADDITIONNENT au total du
      // jour au lieu de le remplacer — indispensable sur Vercel serverless où les
      // ponts transmettent par lots successifs (chaque lot est un delta).
      const modeDelta = payload?.mode === 'delta';
      if (visites <= 0 && visiteurs <= 0 && pagesVues <= 0) {
        const errorMessage = 'Statistiques vides : au moins un compteur doit être renseigné.';
        return { nextState: state, result: { ok: false, error: errorMessage }, toast: { text: errorMessage, type: 'error' }, rejected: true, errorMessage };
      }
      const existante = state.siteStats.find((s) => s.site === site && s.date === dateISO);
      const ligne: SiteStatistique = existante
        ? modeDelta
          ? { ...existante, visites: existante.visites + visites, visiteursUniques: existante.visiteursUniques + visiteurs, pagesVues: existante.pagesVues + pagesVues, heurePointe: payload.heurePointe || existante.heurePointe, misAJour: nowStr }
          : { ...existante, visites, visiteursUniques: visiteurs, pagesVues, heurePointe: payload.heurePointe || existante.heurePointe, misAJour: nowStr }
        : {
            id: `WST-${ts}-${Math.floor(Math.random() * 900000) + 100000}`,
            site,
            date: dateISO,
            visites,
            visiteursUniques: visiteurs,
            pagesVues,
            heurePointe: payload.heurePointe || undefined,
            misAJour: nowStr,
          };
      const siteStats = existante
        ? state.siteStats.map((s) => (s.id === existante.id ? ligne : s))
        : [ligne, ...state.siteStats];
      const next = withAudit(
        { ...state, siteStats },
        existante ? 'WEB_STATS_MAJ' : 'WEB_STATS_INGEST',
        `${site} · ${dateISO}`,
        `Le ${today}, ${actor.nom} a ${existante ? 'mis à jour' : 'transmis'} les statistiques de visites de ${site} (${dateISO}) : ${visites} visite(s), ${visiteurs} visiteur(s) unique(s).`
      );
      return { nextState: next, result: ligne, toast: { text: `Statistiques ${site} enregistrées (${visites} visites).`, type: 'success' } };
    }

    case 'receiveWebOrder': {
      const site = String(payload?.site || '');
      if (!SITES_MEDIA.some((s) => s.id === site)) {
        const errorMessage = `Site inconnu : ${site}.`;
        return { nextState: state, result: { ok: false, error: errorMessage }, toast: { text: errorMessage, type: 'error' }, rejected: true, errorMessage };
      }
      const service = String(payload?.service || '').trim();
      const clientNom = String(payload?.clientNom || '').trim();
      if (!service || !clientNom) {
        const errorMessage = 'Commande web incomplète : service et nom du client obligatoires.';
        return { nextState: state, result: { ok: false, error: errorMessage }, toast: { text: errorMessage, type: 'error' }, rejected: true, errorMessage };
      }
      const commande: CommandeWeb = {
        id: `WCM-${ts}-${Math.floor(Math.random() * 900000) + 100000}`,
        site,
        service,
        clientNom,
        clientEmail: payload.clientEmail || undefined,
        clientTel: payload.clientTel || undefined,
        montant: Math.max(0, Math.round(Number(payload?.montant) || 0)),
        details: payload.details || undefined,
        statut: 'NOUVELLE',
        recuLe: nowStr,
        lu: false,
      };
      const next = withAudit(
        withNotifs(
          { ...state, commandesWeb: [commande, ...state.commandesWeb] },
          [
            {
              titre: `Commande web reçue — ${nomSite(site)}`,
              message: `${clientNom} a commandé « ${service} » (${formatGNF(commande.montant)}) sur ${nomSite(site)}. À convertir en commande officielle.`,
              type: 'validation' as const,
              rolesCibles: ['resp_media' as const, 'directrice' as const],
            },
          ]
        ),
        'WEB_ORDER_RECUE',
        commande.id,
        `Le ${today}, le site ${site} a transmis une commande web de ${clientNom} : ${service} (${formatGNF(commande.montant)}).`
      );
      return { nextState: next, result: commande, toast: { text: `Commande web reçue et notifiée à l'unité Média.`, type: 'success' } };
    }

    case 'convertirCommandeWeb': {
      const commandeWebId = String(payload?.commandeWebId || '');
      const serviceId = String(payload?.serviceId || 'SRV-07');
      const target = state.commandesWeb.find((c) => c.id === commandeWebId);
      if (!target) return { nextState: state, result: false };
      if (target.statut !== 'NOUVELLE') {
        const errorMessage = `Cette commande web est déjà ${target.statut.toLowerCase()}.`;
        return { nextState: state, result: { ok: false, error: errorMessage }, toast: { text: errorMessage, type: 'error' }, rejected: true, errorMessage };
      }
      // Résout ou crée le client à partir des coordonnées web
      let client = state.clients.find(
        (c) =>
          (target.clientEmail && c.contacts.some((ct) => ct.email && ct.email.toLowerCase() === String(target.clientEmail).toLowerCase())) ||
          (target.clientTel && c.contacts.some((ct) => ct.telephone.replace(/\D/g, '').endsWith(String(target.clientTel).replace(/\D/g, '').slice(-8))))
      );
      let working = state;
      if (!client) {
        const res = executeAppAction(working, actor, 'addClient', {
          raisonSociale: target.clientNom,
          secteur: 'Client web — ' + nomSite(target.site),
          adresse: 'Conakry, Guinée',
          modePaiementHabituel: 'Orange Money',
          conditionsCommerciales: 'Acompte 50 % (commande web)',
          segment: 'ponctuel',
          commercialReferent: actor.nom,
          notesInternes: `Créé automatiquement depuis une commande web sur ${nomSite(target.site)} du ${today}.`,
          contacts: [
            {
              id: `CT-${ts}`,
              nom: target.clientNom,
              fonction: 'Client en ligne',
              telephone: target.clientTel || '',
              email: target.clientEmail || '',
            },
          ],
        });
        working = res.nextState;
        client = res.result as Client;
      }
      // Crée la commande officielle (le chemin unique s'applique : jalons + pro forma auto)
      const delaiDefaut = new Date(ts + 45 * 86400000).toLocaleDateString('fr-FR');
      const resOrder = executeAppAction(working, actor, 'createOrder', {
        clientId: client.id,
        serviceId,
        titre: `[Web ${nomSite(target.site)}] ${target.service} — ${target.clientNom}`,
        descriptionBesoin: target.details || `Commande passée en ligne sur ${nomSite(target.site)}.`,
        quantites: '1',
        delaiSouhaite: payload.delaiSouhaite || delaiDefaut,
        montantDevis: target.montant,
        remisePourcent: 0,
      });
      if ((resOrder.result as any)?.id === undefined) {
        const errorMessage = 'La création de la commande officielle a échoué.';
        return { nextState: state, result: { ok: false, error: errorMessage }, toast: { text: errorMessage, type: 'error' }, rejected: true, errorMessage };
      }
      const commandeId = (resOrder.result as any).id as string;
      // Applique la conversion SUR l'état issu de la création interne (sinon écrasement perdu).
      const commandesWeb = resOrder.nextState.commandesWeb.map((c) =>
        c.id === commandeWebId ? { ...c, statut: 'CONVERTIE' as const, commandeId } : c
      );
      const next = withAudit(
        { ...resOrder.nextState, commandesWeb },
        'WEB_ORDER_CONVERTIE',
        commandeId,
        `Le ${today}, ${actor.nom} a converti la commande web ${target.service} (${target.clientNom}) en commande officielle ${commandeId}.`,
        { commandeId }
      );
      return {
        nextState: next,
        result: { commandeId },
        toast: { text: `Commande web convertie en ${commandeId} — chemin unique activé avec pro forma automatique.`, type: 'success' },
      };
    }

    case 'archiverCommandeWeb': {
      const commandeWebId = String(payload?.commandeWebId || '');
      const commandesWeb = state.commandesWeb.map((c) =>
        c.id === commandeWebId ? { ...c, statut: 'ARCHIVÉE' as const } : c
      );
      const next = withAudit(
        { ...state, commandesWeb },
        'WEB_ORDER_ARCHIVEE',
        commandeWebId,
        `Le ${today}, ${actor.nom} a archivé la commande web ${commandeWebId}.`
      );
      return { nextState: next, result: true, toast: { text: 'Commande web archivée.', type: 'success' } };
    }

    case 'resetAllData': {
      const next: AppDataSnapshot = {
        users: state.users.length > 0 ? state.users : INITIAL_USERS.map((u) => ({ ...u })),
        driveUsedMb: 0,
        serviceFamilies: INITIAL_SERVICE_FAMILIES.map((s) => ({
          ...s,
          jalonsObligatoires: [...s.jalonsObligatoires],
          jalonsMasques: [...s.jalonsMasques],
          checklistExecution: [...s.checklistExecution],
        })),
        clients: [],
        orders: [],
        documents: [],
        encaissements: [],
        depenses: [],
        recurringCharges: [],
        stockArticles: [],
        stockMovements: [],
        inventories: [],
        employees: [],
        providers: [],
        missions: [],
        agenda: [],
        mailRecords: [],
        tasks: [],
        reservations: [],
        pendingApprovals: [],
        auditLog: [],
        notifications: [],
        trash: [],
        caisse: [],
        parutions: [],
        mediaVentes: [],
        missionsNettoyage: [],
        equipements: [],
        catalogue: [],
        transactions: [],
        uniteProjets: [],
        messages: [],
        siteStats: [],
        commandesWeb: [],
      };
      return {
        nextState: next,
        result: true,
        toast: { text: 'Toutes les données opérationnelles ont été effacées — plateforme prête pour votre test.', type: 'success' },
      };
    }

    default:
      return { nextState: state, result: undefined, rejected: true, errorMessage: `Action inconnue : ${action}` };
  }
}
