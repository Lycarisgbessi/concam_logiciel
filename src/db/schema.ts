import {
  bigint,
  boolean,
  doublePrecision,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';
import type {
  ClientContact,
  DriveFileMeta,
  ExecutionStep,
  ExpenseAllocation,
  InventorySession,
  JalonCode,
  JalonItem,
  RelanceLog,
  ClientRevision,
  UniteId,
  UserRole,
} from '../types/concam.ts';

export const usersTable = pgTable('users', {
  id: text('id').primaryKey(),
  nom: text('nom').notNull(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash'),
  role: text('role').notNull(),
  roleLabel: text('role_label').notNull(),
  pole: text('pole'),
  poleLabel: text('pole_label'),
  unite: text('unite'),
  actif: boolean('actif').notNull().default(true),
  mfaActive: boolean('mfa_active').notNull().default(false),
  derniereConnexion: text('derniere_connexion').notNull(),
  appareil: text('appareil').notNull(),
  initials: text('initials').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const systemSettingsTable = pgTable('system_settings', {
  key: text('key').primaryKey(),
  valueJson: jsonb('value_json').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const serviceFamiliesTable = pgTable('service_families', {
  id: text('id').primaryKey(),
  numero: integer('numero').notNull(),
  nom: text('nom').notNull(),
  prestationsTypiques: text('prestations_typiques').notNull(),
  unitesOeuvre: text('unites_oeuvre').notNull(),
  livrablesTypiques: text('livrables_typiques').notNull(),
  poleId: text('pole_id').notNull(),
  poleLabel: text('pole_label').notNull(),
  jalonsObligatoires: jsonb('jalons_obligatoires').$type<JalonCode[]>().notNull(),
  jalonsMasques: jsonb('jalons_masques').$type<JalonCode[]>().notNull(),
  acomptePourcent: doublePrecision('acompte_pourcent').notNull(),
  remarqueGabarit: text('remarque_gabarit').notNull(),
  checklistExecution: jsonb('checklist_execution').$type<string[]>().notNull(),
});

export const clientsTable = pgTable('clients', {
  id: text('id').primaryKey(),
  codeDrive: text('code_drive').notNull().unique(),
  raisonSociale: text('raison_sociale').notNull(),
  sigle: text('sigle'),
  secteur: text('secteur').notNull(),
  adresse: text('adresse').notNull(),
  nif: text('nif'),
  rccm: text('rccm'),
  modePaiementHabituel: text('mode_paiement_habituel').notNull(),
  conditionsCommerciales: text('conditions_commerciales').notNull(),
  segment: text('segment').notNull(),
  statutProspect: text('statut_prospect'),
  motifPerte: text('motif_perte'),
  prochaineAction: text('prochaine_action'),
  echeancierRecurrent: text('echeancier_recurrent'),
  commercialReferent: text('commercial_referent').notNull(),
  notesInternes: text('notes_internes').notNull(),
  contacts: jsonb('contacts').$type<ClientContact[]>().notNull(),
  relances: jsonb('relances').$type<RelanceLog[]>().notNull(),
  createdAt: text('created_at').notNull(),
});

export const ordersTable = pgTable('orders', {
  id: text('id').primaryKey(),
  titre: text('titre').notNull(),
  clientId: text('client_id').notNull().references(() => clientsTable.id, { onDelete: 'restrict' }),
  clientNom: text('client_nom').notNull(),
  serviceId: text('service_id').notNull(),
  serviceNom: text('service_nom').notNull(),
  poleId: text('pole_id').notNull(),
  poleLabel: text('pole_label').notNull(),
  phase: integer('phase').notNull(),
  statut: text('statut').notNull(),
  descriptionBesoin: text('description_besoin').notNull(),
  quantites: text('quantites').notNull(),
  delaiSouhaite: text('delai_souhaite').notNull(),
  deadlineClient: text('deadline_client').notNull(),
  deadlineInterne: text('deadline_interne'),
  enRetard: boolean('en_retard').notNull().default(false),
  montantDevis: bigint('montant_devis', { mode: 'number' }).notNull().default(0),
  remisePourcent: doublePrecision('remise_pourcent').notNull().default(0),
  remiseValideeDirectrice: boolean('remise_validee_directrice').notNull().default(true),
  montantFacture: bigint('montant_facture', { mode: 'number' }).notNull().default(0),
  montantEncaisse: bigint('montant_encaisse', { mode: 'number' }).notNull().default(0),
  depensesEngagees: bigint('depenses_engagees', { mode: 'number' }).notNull().default(0),
  coutMatiere: bigint('cout_matiere', { mode: 'number' }).notNull().default(0),
  acompteExigePourcent: doublePrecision('acompte_exige_pourcent').notNull().default(50),
  verrouJalons: boolean('verrou_jalons').notNull().default(true),
  derogationActive: boolean('derogation_active').notNull().default(false),
  motifDerogation: text('motif_derogation'),
  derogationPar: text('derogation_par'),
  derogationLe: text('derogation_le'),
  executantAssigne: text('executant_assigne'),
  responsablePole: text('responsable_pole'),
  jalons: jsonb('jalons').$type<JalonItem[]>().notNull(),
  etapesExecution: jsonb('etapes_execution').$type<ExecutionStep[]>().notNull(),
  revisions: jsonb('revisions').$type<ClientRevision[]>().notNull(),
  fichiersDrive: jsonb('fichiers_drive').$type<DriveFileMeta[]>().notNull(),
  driveFolderUrl: text('drive_folder_url').notNull(),
  piecesAttendues: jsonb('pieces_attendues').$type<string[]>().notNull(),
  enqueteSatisfaction: jsonb('enquete_satisfaction').$type<{
    noteGlobale: number;
    respectDelai: string;
    commentaire: string;
  } | null>(),
  motifSortieAnticipee: text('motif_sortie_anticipee'),
  suivisCloture: jsonb('suivis_cloture').$type<
    { id: string; date: string; auteur: string; note: string }[] | null
  >(),
  abonnementParent: text('abonnement_parent'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const commercialDocumentsTable = pgTable('commercial_documents', {
  id: text('id').primaryKey(),
  type: text('type').notNull(),
  numero: text('numero').notNull().unique(),
  commandeId: text('commande_id').notNull(),
  clientId: text('client_id').notNull(),
  clientNom: text('client_nom').notNull(),
  dateEmission: text('date_emission').notNull(),
  dateEcheance: text('date_echeance'),
  montantHT: bigint('montant_ht', { mode: 'number' }).notNull(),
  tvaPourcent: doublePrecision('tva_pourcent').notNull(),
  montantTTC: bigint('montant_ttc', { mode: 'number' }).notNull(),
  statut: text('statut').notNull(),
  jalonAssocie: text('jalon_associe'),
  drivePath: text('drive_path').notNull(),
  lignes: jsonb('lignes')
    .$type<{ designation: string; quantite: number; prixUnitaire: number }[]>()
    .notNull(),
  auteur: text('auteur').notNull(),
  relancesEnvoyees: integer('relances_envoyees').notNull().default(0),
});

export const encaissementsTable = pgTable('encaissements', {
  id: text('id').primaryKey(),
  commandeId: text('commande_id').notNull(),
  clientNom: text('client_nom').notNull(),
  date: text('date').notNull(),
  montant: bigint('montant', { mode: 'number' }).notNull(),
  mode: text('mode').notNull(),
  referenceTransaction: text('reference_transaction').notNull(),
  recuNumero: text('recu_numero').notNull(),
  justificatifNom: text('justificatif_nom').notNull(),
  typeImputation: text('type_imputation').notNull(),
  enregistrePar: text('enregistre_par').notNull(),
});

export const depensesTable = pgTable('depenses', {
  id: text('id').primaryKey(),
  categorie: text('categorie').notNull(),
  nature: text('nature'),
  sousCategorie: text('sous_categorie'),
  poste: text('poste').notNull(),
  commandeId: text('commande_id'),
  allocations: jsonb('allocations').$type<ExpenseAllocation[] | null>(),
  fournisseur: text('fournisseur').notNull(),
  montantEstime: bigint('montant_estime', { mode: 'number' }).notNull(),
  montantReel: bigint('montant_reel', { mode: 'number' }).notNull(),
  modePaiement: text('mode_paiement'),
  periodeMois: text('periode_mois'),
  date: text('date').notNull(),
  statut: text('statut').notNull(),
  factureRef: text('facture_ref'),
  sansFactureDerogation: boolean('sans_facture_derogation').default(false),
  motifDerogation: text('motif_derogation'),
  demandeur: text('demandeur').notNull(),
});

export const recurringChargesTable = pgTable('recurring_charges', {
  id: text('id').primaryKey(),
  poste: text('poste').notNull(),
  categorieCharge: text('categorie_charge'),
  periodicite: text('periodicite').notNull(),
  montantPrevisionnel: bigint('montant_previsionnel', { mode: 'number' }).notNull(),
  fournisseur: text('fournisseur').notNull(),
  modePaiement: text('mode_paiement').notNull(),
  pieceAttendue: text('piece_attendue').notNull(),
  payeCeMois: boolean('paye_ce_mois').notNull().default(false),
  montantPayeCeMois: bigint('montant_paye_ce_mois', { mode: 'number' }),
});

export const stockArticlesTable = pgTable('stock_articles', {
  id: text('id').primaryKey(),
  compartiment: text('compartiment').notNull().default('production'),
  reference: text('reference').notNull().unique(),
  designation: text('designation').notNull(),
  categorie: text('categorie').notNull(),
  unite: text('unite').notNull(),
  quantiteActuelle: doublePrecision('quantite_actuelle').notNull(),
  seuilMini: doublePrecision('seuil_mini').notNull(),
  seuilMaxi: doublePrecision('seuil_maxi').notNull(),
  consommationMoyenneMois: doublePrecision('consommation_moyenne_mois').notNull(),
  emplacement: text('emplacement').notNull(),
  fournisseurHabituel: text('fournisseur_habituel').notNull(),
  prixUnitaireGNF: bigint('prix_unitaire_gnf', { mode: 'number' }).notNull(),
  cycleInventaire: text('cycle_inventaire').notNull(),
});

export const stockMovementsTable = pgTable('stock_movements', {
  id: text('id').primaryKey(),
  compartiment: text('compartiment').notNull().default('production'),
  articleId: text('article_id').notNull(),
  articleNom: text('article_nom').notNull(),
  type: text('type').notNull(),
  quantite: doublePrecision('quantite').notNull(),
  commandeId: text('commande_id'),
  valeurGNF: bigint('valeur_gnf', { mode: 'number' }).notNull(),
  auteur: text('auteur').notNull(),
  date: text('date').notNull(),
  motif: text('motif').notNull(),
});

export const inventoriesTable = pgTable('inventories', {
  id: text('id').primaryKey(),
  compartiment: text('compartiment').notNull().default('production'),
  cycle: text('cycle').notNull(),
  date: text('date').notNull(),
  statut: text('statut').notNull(),
  responsableSaisie: text('responsable_saisie').notNull(),
  validateur: text('validateur'),
  lignes: jsonb('lignes').$type<InventorySession['lignes']>().notNull(),
});

// ════════ Compartiments — caisse, média, nettoyage, vente-location, projets, messagerie ════════

export const caisseMouvementsTable = pgTable('caisse_mouvements', {
  id: text('id').primaryKey(),
  unite: text('unite').notNull(),
  type: text('type').notNull(),
  motif: text('motif').notNull(),
  categorie: text('categorie'),
  montant: bigint('montant', { mode: 'number' }).notNull(),
  mode: text('mode').notNull(),
  reference: text('reference'),
  recuNumero: text('recu_numero').notNull(),
  pieceNom: text('piece_nom'),
  commandeId: text('commande_id'),
  auteur: text('auteur').notNull(),
  date: text('date').notNull(),
});

export const mediaParutionsTable = pgTable('media_parutions', {
  id: text('id').primaryKey(),
  support: text('support').notNull(),
  prestation: text('prestation').notNull(),
  clientId: text('client_id'),
  clientNom: text('client_nom'),
  commandeId: text('commande_id'),
  titre: text('titre').notNull(),
  edition: text('edition'),
  emplacement: text('emplacement'),
  date: text('date').notNull(),
  montant: bigint('montant', { mode: 'number' }).notNull(),
  statut: text('statut').notNull(),
  recuNumero: text('recu_numero'),
  factureNumero: text('facture_numero'),
  auteur: text('auteur').notNull(),
});

export const mediaVentesTable = pgTable('media_ventes', {
  id: text('id').primaryKey(),
  support: text('support').notNull(),
  quantite: integer('quantite').notNull(),
  prixUnitaire: bigint('prix_unitaire', { mode: 'number' }).notNull(),
  clientNom: text('client_nom').notNull(),
  date: text('date').notNull(),
  recuNumero: text('recu_numero').notNull(),
  montant: bigint('montant', { mode: 'number' }).notNull(),
  auteur: text('auteur').notNull(),
});

export const nettoyageMissionsTable = pgTable('nettoyage_missions', {
  id: text('id').primaryKey(),
  site: text('site').notNull(),
  clientNom: text('client_nom'),
  typeMission: text('type_mission').notNull(),
  taille: text('taille'),
  agents: jsonb('agents').$type<string[]>().notNull(),
  date: text('date').notNull(),
  statut: text('statut').notNull(),
  montant: bigint('montant', { mode: 'number' }).notNull(),
  recuNumero: text('recu_numero'),
  observation: text('observation'),
  auteur: text('auteur').notNull(),
});

export const equipementsTable = pgTable('equipements', {
  id: text('id').primaryKey(),
  unite: text('unite').notNull(),
  nom: text('nom').notNull(),
  categorie: text('categorie').notNull(),
  dateAcquisition: text('date_acquisition').notNull(),
  prixAchat: bigint('prix_achat', { mode: 'number' }).notNull(),
  dureeAmortissementMois: integer('duree_amortissement_mois').notNull(),
  fournisseur: text('fournisseur'),
  factureRef: text('facture_ref'),
  etat: text('etat').notNull(),
  auteur: text('auteur').notNull(),
});

export const catalogueItemsTable = pgTable('catalogue_items', {
  id: text('id').primaryKey(),
  nom: text('nom').notNull(),
  categorie: text('categorie').notNull(),
  mode: text('mode').notNull(),
  prixVente: bigint('prix_vente', { mode: 'number' }),
  prixLocationJour: bigint('prix_location_jour', { mode: 'number' }),
  quantiteStock: doublePrecision('quantite_stock').notNull(),
  seuilMini: doublePrecision('seuil_mini').notNull(),
  etatLocation: text('etat_location'),
  fournisseur: text('fournisseur'),
  auteur: text('auteur').notNull(),
});

export const vlxTransactionsTable = pgTable('vlx_transactions', {
  id: text('id').primaryKey(),
  type: text('type').notNull(),
  itemId: text('item_id').notNull(),
  itemNom: text('item_nom').notNull(),
  quantite: doublePrecision('quantite').notNull(),
  destinataire: text('destinataire').notNull(),
  interne: boolean('interne').notNull().default(false),
  date: text('date').notNull(),
  dateFin: text('date_fin'),
  montant: bigint('montant', { mode: 'number' }).notNull(),
  recuNumero: text('recu_numero'),
  statut: text('statut').notNull(),
  auteur: text('auteur').notNull(),
});

export const uniteProjetsTable = pgTable('unite_projets', {
  id: text('id').primaryKey(),
  unite: text('unite').notNull(),
  titre: text('titre').notNull(),
  description: text('description'),
  clientNom: text('client_nom'),
  commandeId: text('commande_id'),
  responsable: text('responsable'),
  membres: jsonb('membres').$type<string[]>(),
  dateDebut: text('date_debut').notNull(),
  datePrevue: text('date_prevue'),
  avancement: integer('avancement').notNull().default(0),
  budget: bigint('budget', { mode: 'number' }),
  depensesEngagees: bigint('depenses_engagees', { mode: 'number' }),
  statut: text('statut').notNull(),
  auteur: text('auteur').notNull(),
  createdAt: text('created_at').notNull(),
});

export const messagesTable = pgTable('messages', {
  id: text('id').primaryKey(),
  deNom: text('de_nom').notNull(),
  deUnite: text('de_unite').notNull(),
  versUnite: text('vers_unite').notNull(),
  versNom: text('vers_nom'),
  sujet: text('sujet').notNull(),
  corps: text('corps').notNull(),
  priorite: text('priorite').notNull(),
  date: text('date').notNull(),
  lusPar: jsonb('lus_par').$type<string[]>().notNull(),
});

export const siteStatsTable = pgTable('site_stats', {
  id: text('id').primaryKey(),
  site: text('site').notNull(),
  date: text('date').notNull(),
  visites: integer('visites').notNull().default(0),
  visiteurs: integer('visiteurs').notNull().default(0),
  pagesVues: integer('pages_vues').notNull().default(0),
  heurePointe: text('heure_pointe'),
  misAJour: text('mis_a_jour').notNull(),
});

export const commandesWebTable = pgTable('commandes_web', {
  id: text('id').primaryKey(),
  site: text('site').notNull(),
  service: text('service').notNull(),
  clientNom: text('client_nom').notNull(),
  clientEmail: text('client_email'),
  clientTel: text('client_tel'),
  montant: bigint('montant', { mode: 'number' }).notNull().default(0),
  details: text('details'),
  statut: text('statut').notNull(),
  commandeId: text('commande_id'),
  recuLe: text('recu_le').notNull(),
  lu: boolean('lu').notNull().default(false),
});

export const employeesTable = pgTable('employees', {
  id: text('id').primaryKey(),
  codeDrive: text('code_drive').notNull().unique(),
  nom: text('nom').notNull(),
  poste: text('poste').notNull(),
  poleId: text('pole_id').notNull(),
  poleLabel: text('pole_label').notNull(),
  typeContrat: text('type_contrat').notNull(),
  dateEntree: text('date_entree').notNull(),
  dateEcheance: text('date_echeance'),
  joursAvantEcheance: integer('jours_avant_echeance'),
  salaireBaseGNF: bigint('salaire_base_gnf', { mode: 'number' }).notNull(),
  primesMoisGNF: bigint('primes_mois_gnf', { mode: 'number' }).notNull(),
  avancesMoisGNF: bigint('avances_mois_gnf', { mode: 'number' }).notNull(),
  presenceStatut: text('presence_statut').notNull(),
  piecesDossier: jsonb('pieces_dossier').$type<string[]>().notNull(),
  actif: boolean('actif').notNull().default(true),
});

export const providersTable = pgTable('providers', {
  id: text('id').primaryKey(),
  codeDrive: text('code_drive').notNull().unique(),
  nom: text('nom').notNull(),
  specialite: text('specialite').notNull(),
  telephone: text('telephone').notNull(),
  conditionsTarifaires: text('conditions_tarifaires').notNull(),
  contratCadre: boolean('contrat_cadre').notNull().default(false),
});

export const providerMissionsTable = pgTable('provider_missions', {
  id: text('id').primaryKey(),
  prestataireId: text('prestataire_id').notNull(),
  prestataireNom: text('prestataire_nom').notNull(),
  commandeId: text('commande_id').notNull(),
  intitule: text('intitule').notNull(),
  montantNegocie: bigint('montant_negocie', { mode: 'number' }).notNull(),
  deadline: text('deadline').notNull(),
  statut: text('statut').notNull(),
  valideeParDirectrice: boolean('validee_par_directrice').notNull().default(false),
  factureRef: text('facture_ref'),
});

export const agendaEventsTable = pgTable('agenda_events', {
  id: text('id').primaryKey(),
  titre: text('titre').notNull(),
  type: text('type').notNull(),
  date: text('date').notNull(),
  heure: text('heure').notNull(),
  lieu: text('lieu').notNull(),
  participants: jsonb('participants').$type<string[]>().notNull(),
  commandeId: text('commande_id'),
  clientNom: text('client_nom'),
  rappelMinutes: integer('rappel_minutes').notNull().default(30),
});

export const mailRecordsTable = pgTable('mail_records', {
  id: text('id').primaryKey(),
  sens: text('sens').notNull(),
  date: text('date').notNull(),
  tiers: text('tiers').notNull(),
  objet: text('objet').notNull(),
  destinataireInterne: text('destinataire_interne').notNull(),
  pieceScannee: text('piece_scannee').notNull(),
  statut: text('statut').notNull(),
});

export const delegatedTasksTable = pgTable('delegated_tasks', {
  id: text('id').primaryKey(),
  titre: text('titre').notNull(),
  description: text('description').notNull(),
  assigneA: text('assigne_a').notNull(),
  creePar: text('cree_par').notNull(),
  priorite: text('priorite').notNull(),
  echeance: text('echeance').notNull(),
  statut: text('statut').notNull(),
  commandeId: text('commande_id'),
  clientNom: text('client_nom'),
});

export const resourceReservationsTable = pgTable('resource_reservations', {
  id: text('id').primaryKey(),
  ressource: text('ressource').notNull(),
  date: text('date').notNull(),
  creneau: text('creneau').notNull(),
  reservePar: text('reserve_par').notNull(),
  motif: text('motif').notNull(),
});

export const pendingApprovalsTable = pgTable('pending_approvals', {
  id: text('id').primaryKey(),
  type: text('type').notNull(),
  titre: text('titre').notNull(),
  details: text('details').notNull(),
  commandeId: text('commande_id'),
  targetId: text('target_id'),
  montantGNF: bigint('montant_gnf', { mode: 'number' }),
  demandeur: text('demandeur').notNull(),
  dateDemande: text('date_demande').notNull(),
  statut: text('statut').notNull(),
  motifDecision: text('motif_decision'),
});

export const auditLogTable = pgTable('audit_log', {
  seq: serial('seq').primaryKey(),
  id: text('id').notNull().unique(),
  horodatage: text('horodatage').notNull(),
  auteur: text('auteur').notNull(),
  role: text('role').notNull(),
  action: text('action').notNull(),
  objet: text('objet').notNull(),
  commandeId: text('commande_id'),
  phraseNaturelle: text('phrase_naturelle').notNull(),
  avant: text('avant'),
  apres: text('apres'),
  motif: text('motif'),
  contexte: text('contexte').notNull(),
});

export const notificationsTable = pgTable('notifications', {
  id: text('id').primaryKey(),
  titre: text('titre').notNull(),
  message: text('message').notNull(),
  type: text('type').notNull(),
  date: text('date').notNull(),
  lu: boolean('lu').notNull().default(false),
  commandeId: text('commande_id'),
  rolesCibles: jsonb('roles_cibles').$type<UserRole[]>().notNull(),
});

export const trashItemsTable = pgTable('trash_items', {
  id: text('id').primaryKey(),
  typeObjet: text('type_objet').notNull(),
  libelle: text('libelle').notNull(),
  supprimePar: text('supprime_par').notNull(),
  dateSuppression: text('date_suppression').notNull(),
  joursRestants: integer('jours_restants').notNull().default(30),
  payloadJson: jsonb('payload_json'),
});
