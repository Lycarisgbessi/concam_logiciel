export type UserRole =
  | 'directrice'
  | 'administrateur'
  | 'assistante'
  | 'commercial'
  | 'resp_agence'
  | 'chef_pole'
  | 'executant'
  | 'comptabilite'
  | 'rh'
  | 'resp_media'
  | 'resp_nettoyage'
  | 'resp_vente'
  | 'operateur';

export type UniteId = 'agence' | 'production' | 'media' | 'nettoyage' | 'vente_location';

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
  | 'administration'
  | 'production'
  | 'media'
  | 'nettoyage'
  | 'vente_location'
  | 'performance'
  | 'messagerie';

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
  | 'PRO_FORMA'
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
  unite?: UniteId;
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
  /** Compartiment de suivi principal (dérivé des commandes si absent). */
  uniteSuivi?: UniteId;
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
  compartiment?: UniteId;
  reference: string;
  designation: string;
  categorie: 'Papier & Carton' | 'Encres & Consommables' | 'Bâches & Vinyles' | 'Objets vierges' | 'Produits de nettoyage' | 'Matériel & équipement';
  unite: 'rame' | 'feuille' | 'rouleau' | 'litre' | 'pièce' | 'kg' | 'unité' | 'bidon' | 'sachet';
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
  compartiment?: UniteId;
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
  compartiment?: UniteId;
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
  /** Compartiment de rattachement (organigramme segmenté). */
  unite?: UniteId;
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

// ══════════════ COMPARTIMENTS — UNITÉS OPÉRATIONNELLES ══════════════

/** Mouvement de caisse d'une unité (entrées / sorties avec reçu automatique). */
export interface CaisseMouvement {
  id: string;
  unite: UniteId;
  type: 'Entrée' | 'Sortie';
  motif: string;
  categorie?: string;
  montant: number;
  mode: PaymentMethod;
  reference?: string;
  recuNumero: string;
  pieceNom?: string;
  commandeId?: string;
  auteur: string;
  date: string;
}

/** Média-presse : parution, insertion pub, interview, espace web, abonnement. */
export type MediaSupport = 'reussite_magazine' | 'info_pro' | 'site_web' | 'reseaux_sociaux';
export type MediaPrestation =
  | 'insertion_pub'
  | 'redaction_article'
  | 'interview'
  | 'espace_web'
  | 'abonnement'
  | 'vente_exemplaire';

export interface MediaParution {
  id: string;
  support: MediaSupport;
  prestation: MediaPrestation;
  clientId?: string;
  clientNom?: string;
  commandeId?: string;
  titre: string;
  edition?: string;
  emplacement?: string;
  date: string;
  montant: number;
  statut: 'PLANIFIÉE' | 'PUBLIÉE' | 'FACTURÉE' | 'PAYÉE' | 'ANNULÉE';
  recuNumero?: string;
  factureNumero?: string;
  auteur: string;
}

/** Média : vente d'exemplaires du magazine (comptée dans l'unité média). */
export interface MediaVente {
  id: string;
  support: MediaSupport;
  quantite: number;
  prixUnitaire: number;
  clientNom: string;
  date: string;
  recuNumero: string;
  montant: number;
  auteur: string;
}

/** Nettoyage : mission exécutée (site, taille, agents, facturation). */
export interface NettoyageMission {
  id: string;
  site: string;
  clientNom?: string;
  typeMission: 'Bureaux' | 'Domicile' | 'Grand nettoyage' | 'Après travaux' | 'Autre';
  taille?: string;
  agents: string[];
  date: string;
  statut: 'PLANIFIÉE' | 'EN COURS' | 'TERMINÉE' | 'FACTURÉE' | 'PAYÉE';
  montant: number;
  recuNumero?: string;
  observation?: string;
  auteur: string;
}

/** Équipement amortissable (matériel d'unité, machines). */
export interface Equipement {
  id: string;
  unite: UniteId;
  nom: string;
  categorie: string;
  dateAcquisition: string;
  prixAchat: number;
  dureeAmortissementMois: number;
  fournisseur?: string;
  factureRef?: string;
  etat: 'Actif' | 'À renouveler' | 'Réformé';
  auteur: string;
}

/** Vente-Location : article du catalogue (distinction stricte vente / location). */
export interface CatalogueItem {
  id: string;
  nom: string;
  categorie: string;
  mode: 'Vente' | 'Location';
  prixVente?: number;
  prixLocationJour?: number;
  quantiteStock: number;
  seuilMini: number;
  etatLocation?: 'Disponible' | 'Loué' | 'Maintenance';
  fournisseur?: string;
  auteur: string;
}

/** Vente-Location : transaction (vente externe, vente interne entre unités, location). */
export interface VlxTransaction {
  id: string;
  type: 'Vente' | 'Location';
  itemId: string;
  itemNom: string;
  quantite: number;
  destinataire: string;
  interne: boolean;
  date: string;
  dateFin?: string;
  montant: number;
  recuNumero?: string;
  statut: 'VENDU' | 'LOUÉ' | 'RENDU' | 'FACTURÉ';
  auteur: string;
}

/** Projet porté par une unité (suivi par compartiment, vue panoramique côté Agence). */
export interface UniteProjet {
  id: string;
  unite: UniteId;
  titre: string;
  description?: string;
  clientNom?: string;
  commandeId?: string;
  responsable?: string;
  membres?: string[];
  dateDebut: string;
  datePrevue?: string;
  avancement: number;
  budget?: number;
  depensesEngagees?: number;
  statut: 'PLANIFIÉ' | 'EN COURS' | 'SUSPENDU' | 'TERMINÉ' | 'LIVRÉ';
  auteur: string;
  createdAt: string;
}

/** Messagerie interne inter-unités. */
export interface MessageInterne {
  id: string;
  deNom: string;
  deUnite: UniteId;
  versUnite: UniteId | 'toutes';
  versNom?: string;
  sujet: string;
  corps: string;
  priorite: 'Normale' | 'Haute';
  date: string;
  lusPar: string[];
}

// ══════════════ UNITÉ MÉDIA — SITES WEB & COMMANDES EN LIGNE ══════════════

/** Site web du groupe média (alimente les statistiques et les commandes en ligne). */
export interface SiteMedia {
  id: string;
  nom: string;
  url: string;
  enConstruction?: boolean;
}

/** Statistiques de visites quotidiennes d'un site (transmises par le site). */
export interface SiteStatistique {
  id: string;
  site: string;
  /** Date ISO AAAA-MM-JJ (une ligne par site et par jour). */
  date: string;
  visites: number;
  visiteursUniques: number;
  pagesVues: number;
  /** Heure(s) de plus forte fréquentation. */
  heurePointe?: string;
  misAJour: string;
}

/** Commande passée directement sur un des sites web du groupe. */
export interface CommandeWeb {
  id: string;
  site: string;
  service: string;
  clientNom: string;
  clientEmail?: string;
  clientTel?: string;
  montant: number;
  details?: string;
  statut: 'NOUVELLE' | 'CONVERTIE' | 'ARCHIVÉE';
  /** Commande officielle créée dans le chemin unique après conversion. */
  commandeId?: string;
  recuLe: string;
  lu: boolean;
}
