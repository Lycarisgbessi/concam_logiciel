export type UserRole =
  | 'directrice'
  | 'administrateur'
  | 'assistante'
  | 'commercial'
  | 'chef_pole'
  | 'executant'
  | 'comptabilite'
  | 'rh';

export type PoleId =
  | 'strategie_commercial'
  | 'impression'
  | 'evenementiel'
  | 'creation'
  | 'web'
  | 'presse'
  | 'magazine';

export type ModuleId =
  | 'dashboard'
  | 'crm'
  | 'commandes'
  | 'documents'
  | 'finances'
  | 'stocks'
  | 'rh'
  | 'assistante'
  | 'administration';

export type OrderStatus =
  | 'BROUILLON'
  | 'ENREGISTRÉE'
  | 'EN PRÉPARATION'
  | 'EN VALIDATION'
  | 'PRÊTE À EXÉCUTER'
  | 'EN EXÉCUTION'
  | 'À CONFIRMER'
  | 'LIVRÉE'
  | 'CLÔTURÉE'
  | 'ANNULÉE'
  | 'PERDUE';

export type JalonCode = 'J1' | 'J2' | 'J3' | 'J4' | 'J5';

export type JalonStatus = 'A_FAIRE' | 'EN_ATTENTE' | 'VALIDE' | 'REFUSE' | 'MASQUE' | 'A_REVALIDER';

export type ClientSegment = 'prospect' | 'ponctuel' | 'recurrent';

export type DocumentType =
  | 'DEVIS'
  | 'FACTURE'
  | 'FACTURE_ACOMPTE'
  | 'AVOIR'
  | 'BON_COMMANDE'
  | 'BON_LIVRAISON'
  | 'RECU'
  | 'CONTRAT'
  | 'BON_PARUTION';

export type DocumentStatus = 'BROUILLON' | 'VALIDÉ' | 'ENVOYÉ' | 'ACCEPTÉ' | 'IMPAYÉ' | 'PAYÉ' | 'ARCHIVÉ';

export type PaymentMethod = 'Espèces' | 'Chèque' | 'Virement bancaire' | 'Orange Money' | 'MTN MoMo';

export type InventoryCycle = 'Journalier' | 'Hebdomadaire' | 'Mensuel' | 'Trimestriel';

export type ExpenseNature =
  | 'PROJET'
  | 'PRESTATAIRE_PONCTUEL'
  | 'MASSE_SALARIALE'
  | 'RECURRENTE'
  | 'AGENCE_PONCTUELLE';

export interface ExpenseAllocation {
  commandeId: string;
  montant: number;
  pourcentage?: number;
}

export interface UserAccount {
  id: string;
  nom: string;
  email: string;
  role: UserRole;
  roleLabel: string;
  pole?: PoleId;
  poleLabel?: string;
  actif: boolean;
  mfaActive: boolean;
  derniereConnexion: string;
  appareil: string;
  initials: string;
}

export interface ClientContact {
  id: string;
  nom: string;
  fonction: string;
  telephone: string;
  email: string;
}

export interface RelanceLog {
  id: string;
  date: string;
  canal: 'Email' | 'WhatsApp' | 'Téléphone';
  auteur: string;
  objet: string;
}

export interface Client {
  id: string;
  codeDrive: string;
  raisonSociale: string;
  sigle?: string;
  secteur: string;
  adresse: string;
  nif?: string;
  rccm?: string;
  modePaiementHabituel: PaymentMethod;
  conditionsCommerciales: string;
  segment: ClientSegment;
  statutProspect?: 'À qualifier' | 'Proposition à venir' | 'Converti' | 'Perdu';
  motifPerte?: string;
  prochaineAction?: string;
  echeancierRecurrent?: string;
  commercialReferent: string;
  notesInternes: string;
  contacts: ClientContact[];
  relances: RelanceLog[];
  createdAt: string;
}

export interface ServiceFamily {
  id: string;
  numero: number;
  nom: string;
  prestationsTypiques: string;
  unitesOeuvre: string;
  livrablesTypiques: string;
  poleId: PoleId;
  poleLabel: string;
  jalonsObligatoires: JalonCode[];
  jalonsMasques: JalonCode[];
  acomptePourcent: number;
  remarqueGabarit: string;
  checklistExecution: string[];
}

export interface JalonItem {
  code: JalonCode;
  intitule: string;
  obligatoire: boolean;
  masque: boolean;
  statut: JalonStatus;
  pieceAssociee?: string;
  driveSubfolder: string;
  dateValidation?: string;
  saisiPar?: string;
  validePar?: string;
  remisePourcent?: number;
  motifBlocage?: string;
}

export interface ExecutionStep {
  id: string;
  libelle: string;
  confirme: boolean;
  confirmePar?: string;
  confirmeLe?: string;
}

export interface ClientRevision {
  id: string;
  date: string;
  auteur: string;
  description: string;
  impactDelai: string;
  impactMontant: number;
  reouvertureJalons: boolean;
}

export interface DriveFileMeta {
  id: string;
  nomNormalise: string;
  sousDossier: string;
  type: string;
  reference: string;
  tailleKo: number;
  compresse: boolean;
  empreinte: string;
  auteur: string;
  date: string;
  lienDrive: string;
}

export interface Order {
  id: string;
  titre: string;
  clientId: string;
  clientNom: string;
  serviceId: string;
  serviceNom: string;
  poleId: PoleId;
  poleLabel: string;
  phase: number;
  statut: OrderStatus;
  descriptionBesoin: string;
  quantites: string;
  delaiSouhaite: string;
  deadlineClient: string;
  deadlineInterne?: string;
  enRetard: boolean;
  montantDevis: number;
  remisePourcent: number;
  remiseValideeDirectrice: boolean;
  montantFacture: number;
  montantEncaisse: number;
  depensesEngagees: number;
  coutMatiere: number;
  acompteExigePourcent: number;
  verrouJalons: boolean;
  derogationActive: boolean;
  motifDerogation?: string;
  derogationPar?: string;
  derogationLe?: string;
  executantAssigne?: string;
  responsablePole?: string;
  jalons: JalonItem[];
  etapesExecution: ExecutionStep[];
  revisions: ClientRevision[];
  fichiersDrive: DriveFileMeta[];
  driveFolderUrl: string;
  piecesAttendues: string[];
  enqueteSatisfaction?: {
    noteGlobale: number;
    respectDelai: string;
    commentaire: string;
  };
  motifSortieAnticipee?: string;
  suivisCloture?: { id: string; date: string; auteur: string; note: string }[];
  abonnementParent?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CommercialDocument {
  id: string;
  type: DocumentType;
  numero: string;
  commandeId: string;
  clientId: string;
  clientNom: string;
  dateEmission: string;
  dateEcheance?: string;
  montantHT: number;
  tvaPourcent: number;
  montantTTC: number;
  statut: DocumentStatus;
  jalonAssocie?: JalonCode;
  drivePath: string;
  lignes: { designation: string; quantite: number; prixUnitaire: number }[];
  auteur: string;
  relancesEnvoyees: number;
}

export interface Encaissement {
  id: string;
  commandeId: string;
  clientNom: string;
  date: string;
  montant: number;
  mode: PaymentMethod;
  referenceTransaction: string;
  recuNumero: string;
  justificatifNom: string;
  typeImputation: 'Acompte' | 'Paiement intermédiaire' | 'Solde' | 'À imputer';
  enregistrePar: string;
}

export interface Depense {
  id: string;
  categorie: 'Projet' | 'Générale ponctuelle' | 'Récurrente';
  nature?: ExpenseNature;
  sousCategorie?: string;
  poste: string;
  commandeId?: string;
  allocations?: ExpenseAllocation[];
  fournisseur: string;
  montantEstime: number;
  montantReel: number;
  modePaiement?: PaymentMethod;
  periodeMois?: string;
  date: string;
  statut: 'Demandée' | 'Validée Comptabilité' | 'Approuvée Directrice' | 'Payée' | 'Refusée';
  factureRef?: string;
  sansFactureDerogation?: boolean;
  motifDerogation?: string;
  demandeur: string;
}

export interface RecurringChargeTemplate {
  id: string;
  poste: string;
  categorieCharge?: string;
  periodicite: 'Mensuelle' | 'Trimestrielle' | 'Annuelle';
  montantPrevisionnel: number;
  fournisseur: string;
  modePaiement: PaymentMethod;
  pieceAttendue: string;
  payeCeMois: boolean;
  montantPayeCeMois?: number;
}

export interface StockArticle {
  id: string;
  reference: string;
  designation: string;
  categorie: 'Papier & Carton' | 'Encres & Consommables' | 'Bâches & Vinyles' | 'Objets vierges';
  unite: 'rame' | 'feuille' | 'rouleau' | 'litre' | 'pièce' | 'kg';
  quantiteActuelle: number;
  seuilMini: number;
  seuilMaxi: number;
  consommationMoyenneMois: number;
  emplacement: string;
  fournisseurHabituel: string;
  prixUnitaireGNF: number;
  cycleInventaire: InventoryCycle;
}

export interface StockMovement {
  id: string;
  articleId: string;
  articleNom: string;
  type: 'Entrée' | 'Sortie' | 'Retour' | 'Ajustement';
  quantite: number;
  commandeId?: string;
  valeurGNF: number;
  auteur: string;
  date: string;
  motif: string;
}

export interface InventorySession {
  id: string;
  cycle: InventoryCycle;
  date: string;
  statut: 'En cours' | 'À valider' | 'Validé';
  responsableSaisie: string;
  validateur?: string;
  lignes: {
    articleId: string;
    designation: string;
    unite: string;
    quantiteTheorique: number;
    quantitePhysique: number;
    ecart: number;
    motifEcart?: string;
  }[];
}

export interface Employee {
  id: string;
  codeDrive: string;
  nom: string;
  poste: string;
  poleId: PoleId;
  poleLabel: string;
  typeContrat: 'CDI' | 'CDD' | 'Période d\'essai';
  dateEntree: string;
  dateEcheance?: string;
  joursAvantEcheance?: number;
  salaireBaseGNF: number;
  primesMoisGNF: number;
  avancesMoisGNF: number;
  presenceStatut: 'Présent' | 'Congé' | 'Mission' | 'Absent';
  piecesDossier: string[];
  actif: boolean;
}

export interface Provider {
  id: string;
  codeDrive: string;
  nom: string;
  specialite: string;
  telephone: string;
  conditionsTarifaires: string;
  contratCadre: boolean;
}

export interface ProviderMission {
  id: string;
  prestataireId: string;
  prestataireNom: string;
  commandeId: string;
  intitule: string;
  montantNegocie: number;
  deadline: string;
  statut: 'PLANIFIÉE' | 'EN COURS' | 'À VALIDER' | 'VALIDÉE' | 'PAYÉE';
  valideeParDirectrice: boolean;
  factureRef?: string;
}

export interface AgendaEvent {
  id: string;
  titre: string;
  type: 'Rendez-vous client' | 'Réunion interne' | 'Événement à couvrir';
  date: string;
  heure: string;
  lieu: string;
  participants: string[];
  commandeId?: string;
  clientNom?: string;
  rappelMinutes: number;
}

export interface MailRecord {
  id: string;
  sens: 'Entrant' | 'Sortant';
  date: string;
  tiers: string;
  objet: string;
  destinataireInterne: string;
  pieceScannee: string;
  statut: 'En cours' | 'Traité';
}

export interface DelegatedTask {
  id: string;
  titre: string;
  description: string;
  assigneA: string;
  creePar: string;
  priorite: 'Haute' | 'Normale' | 'Basse';
  echeance: string;
  statut: 'À faire' | 'En cours' | 'Faite' | 'Annulée';
  commandeId?: string;
  clientNom?: string;
}

export interface ResourceReservation {
  id: string;
  ressource: 'Salle de réunion Kaloum' | 'Salle Direction' | 'Projecteur HD Epson' | 'Sono légère portable';
  date: string;
  creneau: string;
  reservePar: string;
  motif: string;
}

export interface PendingApproval {
  id: string;
  type: 'Jalon / Remise' | 'Dépense' | 'Contrat' | 'Mission prestataire' | 'Écart inventaire' | 'Échéance RH';
  titre: string;
  details: string;
  commandeId?: string;
  targetId?: string;
  montantGNF?: number;
  demandeur: string;
  dateDemande: string;
  statut: 'En attente' | 'Validé' | 'Refusé' | 'Différé';
  motifDecision?: string;
}

export interface AuditEntry {
  id: string;
  horodatage: string;
  auteur: string;
  role: string;
  action: string;
  objet: string;
  commandeId?: string;
  phraseNaturelle: string;
  avant?: string;
  apres?: string;
  motif?: string;
  contexte: string;
}

export interface AppNotification {
  id: string;
  titre: string;
  message: string;
  type: 'alerte' | 'validation' | 'jalon' | 'paiement' | 'stock' | 'drive' | 'echeance';
  date: string;
  lu: boolean;
  commandeId?: string;
  rolesCibles: UserRole[];
}

export interface DeletedItem {
  id: string;
  typeObjet: 'Client' | 'Commande' | 'Document' | 'Tâche';
  libelle: string;
  supprimePar: string;
  dateSuppression: string;
  joursRestants: number;
  /** Copie intégrale de l'objet supprimé pour permettre la restauration réelle. */
  payloadJson?: unknown;
}
