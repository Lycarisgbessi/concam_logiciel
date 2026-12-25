import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef } from 'react';
import type {
  AgendaEvent,
  AppNotification,
  AuditEntry,
  CatalogueItem,
  CaisseMouvement,
  Client,
  ClientRevision,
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
  ModuleId,
  NettoyageMission,
  Order,
  PaymentMethod,
  PendingApproval,
  PoleId,
  Provider,
  ProviderMission,
  RecurringChargeTemplate,
  ResourceReservation,
  ServiceFamily,
  StockArticle,
  StockMovement,
  UniteId,
  UniteProjet,
  UserAccount,
  UserRole,
  VlxTransaction,
  SiteStatistique,
  CommandeWeb,
} from '../types/concam';
import { INITIAL_USERS } from '../data/seedData';
import { getAccessibleModulesForRole } from '../utils/businessRules';
import {
  createDefaultSnapshot,
  executeAppAction,
  type AppActionName,
  type AppDataSnapshot,
} from '../utils/stateEngine';

export interface DriveQuotaInfo {
  usedMb: number;
  totalMb: number;
  usedGbLabel: string;
  totalGbLabel: string;
  percent: number;
  alertLevel: 'ok' | 'warning' | 'critical';
}

export type AuthStatus = 'checking' | 'unauthenticated' | 'authenticated';

interface AppContextValue {
  // Auth & Session (token held strictly in JS/React memory)
  authStatus: AuthStatus;
  authInitialized: boolean;
  envPasscodeActive: boolean;
  suggestedAdminEmail?: string;
  authUser: UserAccount | null;
  /** Token de session (usage interne : appels directs aux endpoints serveur). */
  authToken: string | null;
  claimInitialPassword: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  loginWithPassword: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  logout: () => void;
  createUserAccount: (payload: {
    nom: string;
    email: string;
    role: UserRole;
    pole?: PoleId;
    poleLabel?: string;
    password: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  setUserPassword: (userId: string, password: string) => Promise<{ ok: boolean; error?: string }>;

  // Navigation & UI
  activeModule: ModuleId;
  setActiveModule: (module: ModuleId) => void;
  selectedOrderId: string | null;
  setSelectedOrderId: (id: string | null) => void;
  selectedClientId: string | null;
  setSelectedClientId: (id: string | null) => void;
  openNewOrderWizard: boolean;
  setOpenNewOrderWizard: (open: boolean) => void;
  openNewClientModal: boolean;
  setOpenNewClientModal: (open: boolean) => void;
  openNewEncModal: boolean;
  setOpenNewEncModal: (open: boolean) => void;
  prefillEncOrderId: string | null;
  setPrefillEncOrderId: (id: string | null) => void;
  openNewDepModal: boolean;
  setOpenNewDepModal: (open: boolean) => void;
  prefillDepOrderId: string | null;
  setPrefillDepOrderId: (id: string | null) => void;
  showWorkflowAssistant: boolean;
  setShowWorkflowAssistant: (open: boolean) => void;
  fontSizeScale: 'normal' | 'large';
  setFontSizeScale: (scale: 'normal' | 'large') => void;
  lowBandwidthMode: boolean;
  setLowBandwidthMode: (val: boolean) => void;
  toastMessage: { text: string; type: 'success' | 'warning' | 'error' } | null;
  showToast: (text: string, type?: 'success' | 'warning' | 'error') => void;

  // Auth / Active Profile
  users: UserAccount[];
  currentUser: UserAccount;
  switchUserRole: (role: UserRole) => void;
  toggleUserStatus: (userId: string) => void;
  toggleUserMfa: (userId: string) => void;

  // Drive Quota
  driveQuotaInfo: DriveQuotaInfo;
  purgeDriveDrafts: () => void;

  // Core Entities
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
  // ═══ Compartiments (unités) ═══
  caisse: CaisseMouvement[];
  parutions: MediaParution[];
  mediaVentes: MediaVente[];
  missionsNettoyage: NettoyageMission[];
  equipements: Equipement[];
  catalogue: CatalogueItem[];
  transactions: VlxTransaction[];
  uniteProjets: UniteProjet[];
  messages: MessageInterne[];
  /** Sites web média : stats de visites + commandes en ligne (unité Média). */
  siteStats: SiteStatistique[];
  commandesWeb: CommandeWeb[];

  // Mutations sites web média
  ingesterStats: (payload: { site: string; visites: number; visiteurs?: number; pagesVues?: number; date?: string; heurePointe?: string }) => void;
  convertirCommandeWeb: (commandeWebId: string, serviceId?: string, delaiSouhaite?: string) => void;
  archiverCommandeWeb: (commandeWebId: string) => void;

  // Mutations compartiments
  addCaisseMouvement: (payload: {
    unite: UniteId;
    type: 'Entrée' | 'Sortie';
    motif: string;
    categorie?: string;
    montant: number;
    mode?: PaymentMethod;
    pieceNom?: string;
    commandeId?: string;
  }) => CaisseMouvement | undefined;
  addMediaParution: (payload: {
    support: MediaParution['support'];
    prestation: MediaParution['prestation'];
    clientId?: string;
    clientNom?: string;
    commandeId?: string;
    titre: string;
    edition?: string;
    emplacement?: string;
    date?: string;
    montant: number;
  }) => MediaParution | undefined;
  advanceMediaParution: (parutionId: string, nextStatut: MediaParution['statut']) => void;
  addMediaVente: (payload: { support: MediaVente['support']; quantite: number; prixUnitaire: number; clientNom: string }) => MediaVente | undefined;
  addNettoyageMission: (payload: {
    site: string;
    clientNom?: string;
    typeMission: NettoyageMission['typeMission'];
    taille?: string;
    agents?: string[];
    date?: string;
    montant: number;
    observation?: string;
  }) => NettoyageMission | undefined;
  advanceNettoyageMission: (missionId: string, nextStatut: NettoyageMission['statut']) => void;
  addEquipement: (payload: {
    unite?: UniteId;
    nom: string;
    categorie: string;
    dateAcquisition?: string;
    prixAchat: number;
    dureeAmortissementMois: number;
    fournisseur?: string;
    factureRef?: string;
  }) => Equipement | undefined;
  reformerEquipement: (equipementId: string, etat: Equipement['etat']) => void;
  addCatalogueItem: (payload: {
    nom: string;
    categorie: string;
    mode: CatalogueItem['mode'];
    prixVente?: number;
    prixLocationJour?: number;
    quantiteStock: number;
    seuilMini: number;
    fournisseur?: string;
  }) => CatalogueItem | undefined;
  addVlxTransaction: (payload: {
    type: 'Vente' | 'Location';
    itemId: string;
    quantite: number;
    destinataire: string;
    interne?: boolean;
    jours?: number;
    dateFin?: string;
  }) => VlxTransaction | undefined;
  returnLocation: (transactionId: string) => void;
  addUniteProjet: (payload: {
    unite?: UniteId;
    titre: string;
    description?: string;
    clientNom?: string;
    commandeId?: string;
    responsable?: string;
    membres?: string[];
    dateDebut?: string;
    datePrevue?: string;
    budget?: number;
  }) => UniteProjet | undefined;
  updateUniteProjet: (
    projetId: string,
    patch: Partial<Pick<UniteProjet, 'statut' | 'avancement' | 'depensesEngagees' | 'datePrevue'>>
  ) => void;
  sendMessage: (payload: {
    versUnite: UniteId | 'toutes';
    versNom?: string;
    sujet: string;
    corps: string;
    priorite?: MessageInterne['priorite'];
  }) => MessageInterne | undefined;
  markMessageRead: (messageId: string) => void;

  // Mutations
  addClient: (client: Omit<Client, 'id' | 'codeDrive' | 'createdAt' | 'relances'>) => Client;
  mergeClientDuplicate: (
    targetClientId: string,
    contact: { nom: string; fonction: string; telephone: string; email: string },
    note?: string
  ) => void;
  updateProspectStatus: (
    clientId: string,
    statutProspect: NonNullable<Client['statutProspect']>,
    prochaineAction: string,
    motifPerte?: string
  ) => void;
  logClientRelance: (clientId: string, canal: 'Email' | 'WhatsApp' | 'Téléphone', objet: string) => void;
  createOrder: (payload: {
    clientId: string;
    serviceId: string;
    titre: string;
    descriptionBesoin: string;
    quantites: string;
    delaiSouhaite: string;
    montantDevis: number;
    remisePourcent: number;
    /** Bon de commande importé numériquement (archivé en 04_J3_BONS_COMMANDE). */
    bonCommandeNom?: string;
    bonCommandeRef?: string;
    bonCommandeKo?: number;
  }) => Order | null;
  assignOrderExecution: (orderId: string, executantAssigne: string, deadlineInterne: string) => void;
  validateJalon: (orderId: string, code: JalonCode, pieceRef?: string) => void;
  launchExecution: (orderId: string) => { ok: boolean; reason?: string };
  grantDerogation: (orderId: string, motif: string) => void;
  toggleExecutionStep: (orderId: string, stepId: string) => void;
  addExecutionStep: (orderId: string, libelle: string) => void;
  confirmQualityAndDelivery: (orderId: string) => void;
  addRevisionToOrder: (orderId: string, rev: Omit<ClientRevision, 'id' | 'date' | 'auteur'>) => void;
  updateOrderAmountWithV5: (orderId: string, newAmount: number, motif: string) => void;
  closeOrder: (orderId: string, survey: { noteGlobale: number; respectDelai: string; commentaire: string }) => void;
  cancelOrLoseOrder: (orderId: string, statut: 'ANNULÉE' | 'PERDUE', motifSortieAnticipee: string) => void;
  addPostClosureFollowup: (orderId: string, note: string) => void;
  uploadDrivePiece: (orderId: string, sousDossier: string, type: string, reference: string, tailleKo: number) => void;
  handleApprovalDecision: (approvalId: string, decision: 'Validé' | 'Refusé' | 'Différé', motif?: string) => void;
  recordEncaissement: (payload: {
    commandeId: string;
    montant: number;
    mode: Encaissement['mode'];
    referenceTransaction?: string;
    justificatifNom?: string;
    typeImputation: Encaissement['typeImputation'];
  }) => { recuNumero: string; referenceTransaction: string };
  createDepense: (payload: {
    categorie: Depense['categorie'];
    nature?: ExpenseNature;
    sousCategorie?: string;
    poste: string;
    commandeId?: string;
    allocations?: ExpenseAllocation[];
    fournisseur: string;
    montant: number;
    modePaiement?: PaymentMethod;
    factureRef?: string;
    sansFactureDerogation?: boolean;
    motifDerogation?: string;
  }) => void;
  approveDepense: (depenseId: string, newStatut: Depense['statut']) => void;
  dispatchDepenseToProjects: (depenseId: string, allocations: ExpenseAllocation[]) => void;
  payMonthlyPayroll: () => void;
  payRecurringCharge: (chargeId: string, montantReel: number) => void;
  addRecurringCharge: (charge: Omit<RecurringChargeTemplate, 'id' | 'payeCeMois'>) => void;
  loadDefaultRecurringPresets: () => void;
  createCommercialDoc: (payload: {
    type: CommercialDocument['type'];
    commandeId: string;
    montantHT: number;
    tvaPourcent: number;
    designation: string;
  }) => CommercialDocument;
  updateDocumentStatus: (docId: string, nextStatus: CommercialDocument['statut']) => void;
  relanceDocument: (docId: string) => void;
  addStockArticle: (article: Omit<StockArticle, 'id'>) => StockArticle;
  recordStockMovement: (payload: {
    articleId: string;
    type: StockMovement['type'];
    quantite: number;
    commandeId?: string;
    motif: string;
  }) => boolean;
  generateInventorySession: (cycle: InventoryCycle) => InventorySession | null;
  submitInventoryCount: (
    sessionId: string,
    counts: Record<string, { physique: number; motif?: string }>
  ) => { ok: boolean; error?: string };
  validateInventorySession: (sessionId: string) => void;
  addEmployee: (emp: Omit<Employee, 'id' | 'codeDrive' | 'piecesDossier' | 'actif'> & { piecesDossier?: string[] }) => Employee;
  addProvider: (prv: Omit<Provider, 'id' | 'codeDrive'>) => Provider;
  createProviderMission: (payload: Omit<ProviderMission, 'id' | 'statut' | 'valideeParDirectrice'>) => void;
  advanceMissionStatus: (missionId: string, nextStatus: ProviderMission['statut']) => void;
  updateEmployeePresence: (employeeId: string, presenceStatut: Employee['presenceStatut']) => void;
  generateEmployeeContract: (employeeId: string, contractType: Employee['typeContrat']) => void;
  addDelegatedTask: (task: Omit<DelegatedTask, 'id' | 'creePar' | 'statut'>) => void;
  updateTaskStatus: (taskId: string, statut: DelegatedTask['statut']) => void;
  addAgendaEvent: (evt: Omit<AgendaEvent, 'id'>) => void;
  addMailRecord: (mail: Omit<MailRecord, 'id' | 'date'> & { date?: string }) => void;
  toggleMailStatus: (mailId: string) => void;
  addReservation: (res: Omit<ResourceReservation, 'id'>) => { ok: boolean; error?: string };
  addServiceFamily: (service: Omit<ServiceFamily, 'id' | 'numero'>) => void;
  deleteClient: (clientId: string) => void;
  deleteOrder: (orderId: string) => void;
  deleteDocument: (docId: string) => void;
  deleteTask: (taskId: string) => void;
  restoreTrashItem: (trashId: string) => void;
  markAllNotificationsRead: () => void;
  markNotificationRead: (notifId: string) => void;
  resetAllData: () => void;
}

const AppStateContext = createContext<AppContextValue | null>(null);

export const AppStateProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [authStatus, setAuthStatus] = useState<AuthStatus>('checking');
  const [authInitialized, setAuthInitialized] = useState<boolean>(false);
  const [envPasscodeActive, setEnvPasscodeActive] = useState<boolean>(false);
  const [suggestedAdminEmail, setSuggestedAdminEmail] = useState<string | undefined>('direction@concam.gn');

  const [authToken, setAuthToken] = useState<string | null>(null);
  const tokenRef = useRef<string | null>(null);
  tokenRef.current = authToken;

  const [authUser, setAuthUser] = useState<UserAccount | null>(null);
  const [effectiveUser, setEffectiveUser] = useState<UserAccount>(INITIAL_USERS[0]);

  const [snapshot, setSnapshot] = useState<AppDataSnapshot>(() => createDefaultSnapshot(true));
  const snapshotRef = useRef<AppDataSnapshot>(snapshot);
  snapshotRef.current = snapshot;

  const currentUserRef = useRef<UserAccount>(effectiveUser);
  currentUserRef.current = effectiveUser;

  const syncQueueRef = useRef<Promise<void>>(Promise.resolve());
  const pendingOpsRef = useRef<number>(0);

  const [activeModule, setActiveModule] = useState<ModuleId>('dashboard');
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [selectedClientId, setSelectedClientId] = useState<string | null>(null);
  const [openNewOrderWizard, setOpenNewOrderWizard] = useState<boolean>(false);
  const [openNewClientModal, setOpenNewClientModal] = useState<boolean>(false);
  const [openNewEncModal, setOpenNewEncModal] = useState<boolean>(false);
  const [prefillEncOrderId, setPrefillEncOrderId] = useState<string | null>(null);
  const [openNewDepModal, setOpenNewDepModal] = useState<boolean>(false);
  const [prefillDepOrderId, setPrefillDepOrderId] = useState<string | null>(null);
  const [showWorkflowAssistant, setShowWorkflowAssistant] = useState<boolean>(true);
  const [fontSizeScale, setFontSizeScale] = useState<'normal' | 'large'>('normal');
  const [lowBandwidthMode, setLowBandwidthMode] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<{ text: string; type: 'success' | 'warning' | 'error' } | null>(null);

  const showToast = useCallback((text: string, type: 'success' | 'warning' | 'error' = 'success') => {
    setToastMessage({ text, type });
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const t = setTimeout(() => setToastMessage(null), 4200);
    return () => clearTimeout(t);
  }, [toastMessage]);

  const fetchServerState = useCallback(async (token: string) => {
    const res = await fetch('/api/state', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.status === 401) {
      tokenRef.current = null;
      setAuthToken(null);
      setAuthUser(null);
      setAuthStatus('unauthenticated');
      return;
    }
    if (!res.ok) throw new Error('Erreur lors du chargement des données.');
    const data = await res.json();
    if (data.user) setAuthUser(data.user);
    if (data.effectiveUser) {
      setEffectiveUser(data.effectiveUser);
      currentUserRef.current = data.effectiveUser;
    }
    if (data.state) {
      setSnapshot(data.state);
      snapshotRef.current = data.state;
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch('/api/auth/status');
        if (!res.ok) throw new Error('Status check failed');
        const data = await res.json();
        if (!active) return;
        setAuthInitialized(Boolean(data.initialized));
        setEnvPasscodeActive(Boolean(data.envPasscodeActive));
        setSuggestedAdminEmail(data.suggestedAdminEmail);
        setAuthStatus('unauthenticated');
      } catch {
        if (!active) return;
        setAuthStatus('unauthenticated');
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const handleFocusRefresh = () => {
      const tok = tokenRef.current;
      if (!tok || pendingOpsRef.current > 0) return;
      fetchServerState(tok).catch(() => undefined);
    };
    window.addEventListener('focus', handleFocusRefresh);
    return () => window.removeEventListener('focus', handleFocusRefresh);
  }, [fetchServerState]);

  const establishAuthenticatedSession = useCallback(
    async (data: { token: string; user: UserAccount; effectiveUser: UserAccount }) => {
      tokenRef.current = data.token;
      setAuthToken(data.token);
      setAuthUser(data.user);
      setEffectiveUser(data.effectiveUser);
      currentUserRef.current = data.effectiveUser;
      setAuthInitialized(true);
      await fetchServerState(data.token);
      const allowed = getAccessibleModulesForRole(data.effectiveUser.role);
      setActiveModule(allowed.includes('dashboard') ? 'dashboard' : allowed[0] || 'dashboard');
      setSelectedOrderId(null);
      setSelectedClientId(null);
      setAuthStatus('authenticated');
    },
    [fetchServerState]
  );

  const claimInitialPassword = useCallback(
    async (email: string, password: string): Promise<{ ok: boolean; error?: string }> => {
      try {
        const res = await fetch('/api/auth/bootstrap', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password }),
        });
        const data = await res.json();
        if (!res.ok) {
          if (res.status === 409) setAuthInitialized(true);
          return { ok: false, error: data.error || 'Activation impossible.' };
        }
        await establishAuthenticatedSession(data);
        showToast('Compte Direction activé et connecté.');
        return { ok: true };
      } catch {
        return { ok: false, error: 'Impossible de joindre le serveur.' };
      }
    },
    [establishAuthenticatedSession, showToast]
  );

  const loginWithPassword = useCallback(
    async (email: string, password: string): Promise<{ ok: boolean; error?: string }> => {
      try {
        const res = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password }),
        });
        const data = await res.json();
        if (!res.ok) {
          return { ok: false, error: data.error || 'Identifiants invalides.' };
        }
        await establishAuthenticatedSession(data);
        showToast(`Bienvenue, ${data.user.nom}`);
        return { ok: true };
      } catch {
        return { ok: false, error: 'Impossible de joindre le serveur.' };
      }
    },
    [establishAuthenticatedSession, showToast]
  );

  const logout = useCallback(() => {
    tokenRef.current = null;
    setAuthToken(null);
    setAuthUser(null);
    setAuthStatus('unauthenticated');
    setSnapshot(createDefaultSnapshot(true));
    setSelectedOrderId(null);
    setSelectedClientId(null);
    setActiveModule('dashboard');
    showToast('Session fermée.');
  }, [showToast]);

  const createUserAccount = useCallback(
    async (payload: {
      nom: string;
      email: string;
      role: UserRole;
      pole?: PoleId;
      poleLabel?: string;
      password: string;
    }): Promise<{ ok: boolean; error?: string }> => {
      const tok = tokenRef.current;
      if (!tok) return { ok: false, error: 'Session expirée.' };
      try {
        const res = await fetch('/api/auth/users', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${tok}`,
          },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok) return { ok: false, error: data.error || 'Création refusée.' };
        if (data.state) {
          setSnapshot(data.state);
          snapshotRef.current = data.state;
        }
        showToast(`Compte créé pour ${payload.nom}.`);
        return { ok: true };
      } catch {
        return { ok: false, error: 'Erreur réseau lors de la création.' };
      }
    },
    [showToast]
  );

  const setUserPassword = useCallback(
    async (userId: string, password: string): Promise<{ ok: boolean; error?: string }> => {
      const tok = tokenRef.current;
      if (!tok) return { ok: false, error: 'Session expirée.' };
      try {
        const res = await fetch(`/api/auth/users/${encodeURIComponent(userId)}/password`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${tok}`,
          },
          body: JSON.stringify({ password }),
        });
        const data = await res.json();
        if (!res.ok) return { ok: false, error: data.error || 'Mise à jour refusée.' };
        showToast('Mot de passe mis à jour avec succès.');
        return { ok: true };
      } catch {
        return { ok: false, error: 'Erreur réseau lors de la mise à jour.' };
      }
    },
    [showToast]
  );

  const switchUserRole = useCallback(
    (role: UserRole) => {
      const tok = tokenRef.current;
      if (!tok) return;
      if (authUser && authUser.role !== 'directrice' && authUser.role !== 'administrateur') {
        showToast('Changement de profil réservé à la Direction ou à l\'Administrateur.', 'error');
        return;
      }
      const foundLocal = snapshotRef.current.users.find((u) => u.role === role);
      if (foundLocal) {
        setEffectiveUser(foundLocal);
        currentUserRef.current = foundLocal;
        const allowed = getAccessibleModulesForRole(role);
        if (!allowed.includes(activeModule)) {
          setActiveModule('dashboard');
        }
        setSelectedOrderId(null);
        setSelectedClientId(null);
      }

      syncQueueRef.current = syncQueueRef.current.then(async () => {
        try {
          const res = await fetch('/api/auth/impersonate', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${tokenRef.current}`,
            },
            body: JSON.stringify({ role }),
          });
          const data = await res.json();
          if (!res.ok) {
            showToast(data.error || 'Profil inaccessible.', 'error');
            return;
          }
          tokenRef.current = data.token;
          setAuthToken(data.token);
          if (data.effectiveUser) {
            setEffectiveUser(data.effectiveUser);
            currentUserRef.current = data.effectiveUser;
            showToast(`Profil actif : ${data.effectiveUser.nom} (${data.effectiveUser.roleLabel})`, 'success');
          }
          if (data.state) {
            setSnapshot(data.state);
            snapshotRef.current = data.state;
          }
        } catch {
          showToast('Erreur réseau lors du changement de profil.', 'error');
        }
      });
    },
    [activeModule, authUser, showToast]
  );

  const runAction = useCallback(
    <R = unknown>(action: AppActionName, payload: Record<string, unknown> = {}): R => {
      const outcome = executeAppAction(
        snapshotRef.current,
        currentUserRef.current,
        action,
        payload,
        new Date()
      );

      if (outcome.nextState !== snapshotRef.current) {
        snapshotRef.current = outcome.nextState;
        setSnapshot(outcome.nextState);
      }
      if (outcome.toast) {
        showToast(outcome.toast.text, outcome.toast.type);
      }
      if (outcome.rejected) {
        return outcome.result as R;
      }

      pendingOpsRef.current += 1;
      syncQueueRef.current = syncQueueRef.current
        .then(async () => {
          const tok = tokenRef.current;
          if (!tok) return;
          // Réseaux intermittents (Guinée ↔ cloud) : jusqu'à 3 tentatives avec backoff
          let res: Response | null = null;
          let lastNetError: Error | null = null;
          for (let attempt = 0; attempt < 3; attempt++) {
            try {
              res = await fetch(`/api/actions/${encodeURIComponent(action)}`, {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  Authorization: `Bearer ${tok}`,
                },
                body: JSON.stringify(payload),
              });
              lastNetError = null;
              break;
            } catch (netErr) {
              lastNetError = netErr instanceof Error ? netErr : new Error(String(netErr));
              if (attempt < 2) {
                await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
              }
            }
          }
          if (!res) {
            showToast(`Synchronisation interrompue (réseau) — nouvelle tentative dans quelques secondes : ${action}.`, 'warning');
            if (lastNetError) console.warn('[CONCAM] Échec sync après 3 tentatives :', lastNetError.message);
            return;
          }
          if (res.status === 401) {
            tokenRef.current = null;
            setAuthToken(null);
            setAuthUser(null);
            setAuthStatus('unauthenticated');
            return;
          }
          const data = await res.json();
          if (!res.ok) {
            showToast(data.error || 'Action refusée par le serveur.', 'error');
            if (data.state) {
              snapshotRef.current = data.state;
              setSnapshot(data.state);
            } else {
              await fetchServerState(tok);
            }
            return;
          }
          if (data.state && pendingOpsRef.current <= 1) {
            snapshotRef.current = data.state;
            setSnapshot(data.state);
          }
        })
        .catch(async () => {
          showToast('Synchronisation serveur interrompue — rechargement des données.', 'warning');
          const tok = tokenRef.current;
          if (tok) await fetchServerState(tok).catch(() => undefined);
        })
        .finally(() => {
          pendingOpsRef.current = Math.max(0, pendingOpsRef.current - 1);
        });

      return outcome.result as R;
    },
    [fetchServerState, showToast]
  );

  const driveQuotaInfo = useMemo<DriveQuotaInfo>(() => {
    const totalMb = 15360;
    const percent = Math.round((snapshot.driveUsedMb / totalMb) * 100);
    const usedGbLabel = (snapshot.driveUsedMb / 1024).toFixed(1).replace('.', ',');
    const totalGbLabel = (totalMb / 1024).toFixed(1).replace('.', ',');
    const alertLevel = percent >= 90 ? 'critical' : percent >= 80 ? 'warning' : 'ok';
    return {
      usedMb: snapshot.driveUsedMb,
      totalMb,
      usedGbLabel,
      totalGbLabel,
      percent,
      alertLevel,
    };
  }, [snapshot.driveUsedMb]);

  const purgeDriveDrafts = () => {
    runAction('purgeDriveDrafts', {});
  };
  const toggleUserStatus = (userId: string) => {
    runAction('toggleUserStatus', { userId });
  };
  const toggleUserMfa = (userId: string) => {
    runAction('toggleUserMfa', { userId });
  };
  const addClient = (payload: Omit<Client, 'id' | 'codeDrive' | 'createdAt' | 'relances'>): Client =>
    runAction<Client>('addClient', payload as Record<string, unknown>);
  const mergeClientDuplicate = (
    targetClientId: string,
    contact: { nom: string; fonction: string; telephone: string; email: string },
    note?: string
  ) => {
    runAction('mergeClientDuplicate', { targetClientId, contact, note });
  };
  const updateProspectStatus = (
    clientId: string,
    statutProspect: NonNullable<Client['statutProspect']>,
    prochaineAction: string,
    motifPerte?: string
  ) => {
    runAction('updateProspectStatus', { clientId, statutProspect, prochaineAction, motifPerte });
  };
  const logClientRelance = (clientId: string, canal: 'Email' | 'WhatsApp' | 'Téléphone', objet: string) => {
    runAction('logClientRelance', { clientId, canal, objet });
  };
  const createOrder = (payload: {
    clientId: string;
    serviceId: string;
    titre: string;
    descriptionBesoin: string;
    quantites: string;
    delaiSouhaite: string;
    montantDevis: number;
    remisePourcent: number;
  }): Order | null => runAction<Order | null>('createOrder', payload);
  const assignOrderExecution = (orderId: string, executantAssigne: string, deadlineInterne: string) => {
    runAction('assignOrderExecution', { orderId, executantAssigne, deadlineInterne });
  };
  const validateJalon = (orderId: string, code: JalonCode, pieceRef?: string) => {
    runAction('validateJalon', { orderId, code, pieceRef });
  };
  const launchExecution = (orderId: string) =>
    runAction<{ ok: boolean; reason?: string }>('launchExecution', { orderId });
  const grantDerogation = (orderId: string, motif: string) => {
    runAction('grantDerogation', { orderId, motif });
  };
  const toggleExecutionStep = (orderId: string, stepId: string) => {
    runAction('toggleExecutionStep', { orderId, stepId });
  };
  const addExecutionStep = (orderId: string, libelle: string) => {
    runAction('addExecutionStep', { orderId, libelle });
  };
  const confirmQualityAndDelivery = (orderId: string) => {
    runAction('confirmQualityAndDelivery', { orderId });
  };
  const addRevisionToOrder = (orderId: string, rev: Omit<ClientRevision, 'id' | 'date' | 'auteur'>) => {
    runAction('addRevisionToOrder', { orderId, rev });
  };
  const updateOrderAmountWithV5 = (orderId: string, newAmount: number, motif: string) => {
    runAction('updateOrderAmountWithV5', { orderId, newAmount, motif });
  };
  const closeOrder = (
    orderId: string,
    survey: { noteGlobale: number; respectDelai: string; commentaire: string }
  ) => {
    runAction('closeOrder', { orderId, survey });
  };
  const cancelOrLoseOrder = (orderId: string, statut: 'ANNULÉE' | 'PERDUE', motifSortieAnticipee: string) => {
    runAction('cancelOrLoseOrder', { orderId, statut, motifSortieAnticipee });
  };
  const addPostClosureFollowup = (orderId: string, note: string) => {
    runAction('addPostClosureFollowup', { orderId, note });
  };
  const uploadDrivePiece = (
    orderId: string,
    sousDossier: string,
    type: string,
    reference: string,
    tailleKo: number
  ) => {
    runAction('uploadDrivePiece', { orderId, sousDossier, type, reference, tailleKo });
  };
  const handleApprovalDecision = (
    approvalId: string,
    decision: 'Validé' | 'Refusé' | 'Différé',
    motif?: string
  ) => {
    runAction('handleApprovalDecision', { approvalId, decision, motif });
  };
  const recordEncaissement = (payload: {
    commandeId: string;
    montant: number;
    mode: Encaissement['mode'];
    referenceTransaction?: string;
    justificatifNom?: string;
    typeImputation: Encaissement['typeImputation'];
  }) =>
    runAction<{ recuNumero: string; referenceTransaction: string }>(
      'recordEncaissement',
      payload as Record<string, unknown>
    );
  const createDepense = (payload: {
    categorie: Depense['categorie'];
    nature?: ExpenseNature;
    sousCategorie?: string;
    poste: string;
    commandeId?: string;
    allocations?: ExpenseAllocation[];
    fournisseur: string;
    montant: number;
    modePaiement?: PaymentMethod;
    factureRef?: string;
    sansFactureDerogation?: boolean;
    motifDerogation?: string;
  }) => {
    runAction('createDepense', payload as Record<string, unknown>);
  };
  const approveDepense = (depenseId: string, newStatut: Depense['statut']) => {
    runAction('approveDepense', { depenseId, newStatut });
  };
  const dispatchDepenseToProjects = (depenseId: string, allocations: ExpenseAllocation[]) => {
    runAction('dispatchDepenseToProjects', { depenseId, allocations });
  };
  const payMonthlyPayroll = () => {
    runAction('payMonthlyPayroll', {});
  };
  const payRecurringCharge = (chargeId: string, montantReel: number) => {
    runAction('payRecurringCharge', { chargeId, montantReel });
  };
  const addRecurringCharge = (charge: Omit<RecurringChargeTemplate, 'id' | 'payeCeMois'>) => {
    runAction('addRecurringCharge', charge as Record<string, unknown>);
  };
  const loadDefaultRecurringPresets = () => {
    runAction('loadDefaultRecurringPresets', {});
  };
  const createCommercialDoc = (payload: {
    type: CommercialDocument['type'];
    commandeId: string;
    montantHT: number;
    tvaPourcent: number;
    designation: string;
  }) => runAction<CommercialDocument>('createCommercialDoc', payload as Record<string, unknown>);
  const updateDocumentStatus = (docId: string, nextStatus: CommercialDocument['statut']) => {
    runAction('updateDocumentStatus', { docId, nextStatus });
  };
  const relanceDocument = (docId: string) => {
    runAction('relanceDocument', { docId });
  };
  const addStockArticle = (article: Omit<StockArticle, 'id'>) =>
    runAction<StockArticle>('addStockArticle', article as Record<string, unknown>);
  const recordStockMovement = (payload: {
    articleId: string;
    type: StockMovement['type'];
    quantite: number;
    commandeId?: string;
    motif: string;
  }) => runAction<boolean>('recordStockMovement', payload as Record<string, unknown>);
  const generateInventorySession = (cycle: InventoryCycle) =>
    runAction<InventorySession | null>('generateInventorySession', { cycle });
  const submitInventoryCount = (
    sessionId: string,
    counts: Record<string, { physique: number; motif?: string }>
  ) => runAction<{ ok: boolean; error?: string }>('submitInventoryCount', { sessionId, counts });
  const validateInventorySession = (sessionId: string) => {
    runAction('validateInventorySession', { sessionId });
  };
  const addEmployee = (
    emp: Omit<Employee, 'id' | 'codeDrive' | 'piecesDossier' | 'actif'> & { piecesDossier?: string[] }
  ) => runAction<Employee>('addEmployee', emp as Record<string, unknown>);
  const addProvider = (prv: Omit<Provider, 'id' | 'codeDrive'>) =>
    runAction<Provider>('addProvider', prv as Record<string, unknown>);
  const createProviderMission = (payload: Omit<ProviderMission, 'id' | 'statut' | 'valideeParDirectrice'>) => {
    runAction('createProviderMission', payload as Record<string, unknown>);
  };
  const advanceMissionStatus = (missionId: string, nextStatus: ProviderMission['statut']) => {
    runAction('advanceMissionStatus', { missionId, nextStatus });
  };
  const updateEmployeePresence = (employeeId: string, presenceStatut: Employee['presenceStatut']) => {
    runAction('updateEmployeePresence', { employeeId, presenceStatut });
  };
  const generateEmployeeContract = (employeeId: string, contractType: Employee['typeContrat']) => {
    runAction('generateEmployeeContract', { employeeId, contractType });
  };
  const addDelegatedTask = (task: Omit<DelegatedTask, 'id' | 'creePar' | 'statut'>) => {
    runAction('addDelegatedTask', task as Record<string, unknown>);
  };
  const updateTaskStatus = (taskId: string, statut: DelegatedTask['statut']) => {
    runAction('updateTaskStatus', { taskId, statut });
  };
  const addAgendaEvent = (evt: Omit<AgendaEvent, 'id'>) => {
    runAction('addAgendaEvent', evt as Record<string, unknown>);
  };
  const addMailRecord = (mail: Omit<MailRecord, 'id' | 'date'> & { date?: string }) => {
    runAction('addMailRecord', mail as Record<string, unknown>);
  };
  const toggleMailStatus = (mailId: string) => {
    runAction('toggleMailStatus', { mailId });
  };
  const addReservation = (res: Omit<ResourceReservation, 'id'>) =>
    runAction<{ ok: boolean; error?: string }>('addReservation', res as Record<string, unknown>);
  const addServiceFamily = (service: Omit<ServiceFamily, 'id' | 'numero'>) => {
    runAction('addServiceFamily', service as Record<string, unknown>);
  };
  const deleteClient = (clientId: string) => runAction('deleteClient', { clientId });
  const deleteOrder = (orderId: string) => runAction('deleteOrder', { orderId });
  const deleteDocument = (docId: string) => runAction('deleteDocument', { docId });
  const deleteTask = (taskId: string) => runAction('deleteTask', { taskId });
  const restoreTrashItem = (trashId: string) => {
    runAction('restoreTrashItem', { trashId });
  };
  const markAllNotificationsRead = () => {
    runAction('markAllNotificationsRead', {});
  };
  const markNotificationRead = (notifId: string) => {
    runAction('markNotificationRead', { notifId });
  };
  const resetAllData = () => {
    runAction('resetAllData', {});
    setSelectedOrderId(null);
    setSelectedClientId(null);
    setPrefillEncOrderId(null);
    setPrefillDepOrderId(null);
    setOpenNewDepModal(false);
    setActiveModule('dashboard');
  };

  // ═══ Compartiments (unités opérationnelles) ═══
  const addCaisseMouvement = (payload: Parameters<AppContextValue['addCaisseMouvement']>[0]) =>
    runAction<CaisseMouvement | undefined>('addCaisseMouvement', payload as Record<string, unknown>);
  const addMediaParution = (payload: Parameters<AppContextValue['addMediaParution']>[0]) =>
    runAction<MediaParution | undefined>('addMediaParution', payload as Record<string, unknown>);
  const advanceMediaParution = (parutionId: string, nextStatut: MediaParution['statut']) =>
    runAction('advanceMediaParution', { parutionId, nextStatut });
  const addMediaVente = (payload: Parameters<AppContextValue['addMediaVente']>[0]) =>
    runAction<MediaVente | undefined>('addMediaVente', payload as Record<string, unknown>);
  const addNettoyageMission = (payload: Parameters<AppContextValue['addNettoyageMission']>[0]) =>
    runAction<NettoyageMission | undefined>('addNettoyageMission', payload as Record<string, unknown>);
  const advanceNettoyageMission = (missionId: string, nextStatut: NettoyageMission['statut']) =>
    runAction('advanceNettoyageMission', { missionId, nextStatut });
  const addEquipement = (payload: Parameters<AppContextValue['addEquipement']>[0]) =>
    runAction<Equipement | undefined>('addEquipement', payload as Record<string, unknown>);
  const reformerEquipement = (equipementId: string, etat: Equipement['etat']) =>
    runAction('reformerEquipement', { equipementId, etat });
  const addCatalogueItem = (payload: Parameters<AppContextValue['addCatalogueItem']>[0]) =>
    runAction<CatalogueItem | undefined>('addCatalogueItem', payload as Record<string, unknown>);
  const addVlxTransaction = (payload: Parameters<AppContextValue['addVlxTransaction']>[0]) =>
    runAction<VlxTransaction | undefined>('addVlxTransaction', payload as Record<string, unknown>);
  const returnLocation = (transactionId: string) => runAction('returnLocation', { transactionId });
  const addUniteProjet = (payload: Parameters<AppContextValue['addUniteProjet']>[0]) =>
    runAction<UniteProjet | undefined>('addUniteProjet', payload as Record<string, unknown>);
  const updateUniteProjet = (
    projetId: string,
    patch: Partial<Pick<UniteProjet, 'statut' | 'avancement' | 'depensesEngagees' | 'datePrevue'>>
  ) => runAction('updateUniteProjet', { projetId, patch });
  const sendMessage = (payload: Parameters<AppContextValue['sendMessage']>[0]) =>
    runAction<MessageInterne | undefined>('sendMessage', payload as Record<string, unknown>);
  const markMessageRead = (messageId: string) => runAction('markMessageRead', { messageId });
  const ingesterStats = (payload: Parameters<AppContextValue['ingesterStats']>[0]) =>
    runAction('ingestWebStats', payload as Record<string, unknown>);
  const convertirCommandeWeb = (commandeWebId: string, serviceId?: string, delaiSouhaite?: string) =>
    runAction('convertirCommandeWeb', { commandeWebId, serviceId, delaiSouhaite });
  const archiverCommandeWeb = (commandeWebId: string) => runAction('archiverCommandeWeb', { commandeWebId });

  return (
    <AppStateContext.Provider
      value={{
        authStatus,
        authInitialized,
        envPasscodeActive,
        suggestedAdminEmail,
        authUser,
        authToken,
        claimInitialPassword,
        loginWithPassword,
        logout,
        createUserAccount,
        setUserPassword,
        activeModule,
        setActiveModule,
        selectedOrderId,
        setSelectedOrderId,
        selectedClientId,
        setSelectedClientId,
        openNewOrderWizard,
        setOpenNewOrderWizard,
        openNewClientModal,
        setOpenNewClientModal,
        openNewEncModal,
        setOpenNewEncModal,
        prefillEncOrderId,
        setPrefillEncOrderId,
        openNewDepModal,
        setOpenNewDepModal,
        prefillDepOrderId,
        setPrefillDepOrderId,
        showWorkflowAssistant,
        setShowWorkflowAssistant,
        fontSizeScale,
        setFontSizeScale,
        lowBandwidthMode,
        setLowBandwidthMode,
        toastMessage,
        showToast,
        users: snapshot.users,
        currentUser: effectiveUser,
        switchUserRole,
        toggleUserStatus,
        toggleUserMfa,
        driveQuotaInfo,
        purgeDriveDrafts,
        serviceFamilies: snapshot.serviceFamilies,
        clients: snapshot.clients,
        orders: snapshot.orders,
        documents: snapshot.documents,
        encaissements: snapshot.encaissements,
        depenses: snapshot.depenses,
        recurringCharges: snapshot.recurringCharges,
        stockArticles: snapshot.stockArticles,
        stockMovements: snapshot.stockMovements,
        inventories: snapshot.inventories,
        employees: snapshot.employees,
        providers: snapshot.providers,
        missions: snapshot.missions,
        agenda: snapshot.agenda,
        mailRecords: snapshot.mailRecords,
        tasks: snapshot.tasks,
        reservations: snapshot.reservations,
        pendingApprovals: snapshot.pendingApprovals,
        auditLog: snapshot.auditLog,
        notifications: snapshot.notifications,
        trash: snapshot.trash,
        caisse: snapshot.caisse,
        parutions: snapshot.parutions,
        mediaVentes: snapshot.mediaVentes,
        missionsNettoyage: snapshot.missionsNettoyage,
        equipements: snapshot.equipements,
        catalogue: snapshot.catalogue,
        transactions: snapshot.transactions,
        uniteProjets: snapshot.uniteProjets,
        messages: snapshot.messages,
        siteStats: snapshot.siteStats,
        commandesWeb: snapshot.commandesWeb,
        addCaisseMouvement,
        addMediaParution,
        advanceMediaParution,
        addMediaVente,
        addNettoyageMission,
        advanceNettoyageMission,
        addEquipement,
        reformerEquipement,
        addCatalogueItem,
        addVlxTransaction,
        returnLocation,
        addUniteProjet,
        updateUniteProjet,
        sendMessage,
        markMessageRead,
        ingesterStats,
        convertirCommandeWeb,
        archiverCommandeWeb,
        addClient,
        mergeClientDuplicate,
        updateProspectStatus,
        logClientRelance,
        createOrder,
        assignOrderExecution,
        validateJalon,
        launchExecution,
        grantDerogation,
        toggleExecutionStep,
        addExecutionStep,
        confirmQualityAndDelivery,
        addRevisionToOrder,
        updateOrderAmountWithV5,
        closeOrder,
        cancelOrLoseOrder,
        addPostClosureFollowup,
        uploadDrivePiece,
        handleApprovalDecision,
        recordEncaissement,
        createDepense,
        approveDepense,
        dispatchDepenseToProjects,
        payMonthlyPayroll,
        payRecurringCharge,
        addRecurringCharge,
        loadDefaultRecurringPresets,
        createCommercialDoc,
        updateDocumentStatus,
        relanceDocument,
        addStockArticle,
        recordStockMovement,
        generateInventorySession,
        submitInventoryCount,
        validateInventorySession,
        addEmployee,
        addProvider,
        createProviderMission,
        advanceMissionStatus,
        updateEmployeePresence,
        generateEmployeeContract,
        addDelegatedTask,
        updateTaskStatus,
        addAgendaEvent,
        addMailRecord,
        toggleMailStatus,
        addReservation,
        addServiceFamily,
        deleteClient,
        deleteOrder,
        deleteDocument,
        deleteTask,
        restoreTrashItem,
        markAllNotificationsRead,
        markNotificationRead,
        resetAllData,
      }}
    >
      {children}
    </AppStateContext.Provider>
  );
};

export function useAppState(): AppContextValue {
  const ctx = useContext(AppStateContext);
  if (!ctx) throw new Error('useAppState must be used inside AppStateProvider');
  return ctx;
}
