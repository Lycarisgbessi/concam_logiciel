import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _concamPostgresPool: Pool | undefined;
  var _concamSchemaReady: Promise<void> | undefined;
}

export function isDatabaseConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL && process.env.DATABASE_URL.trim().length > 0);
}

export function getPgPool(): Pool | null {
  if (!isDatabaseConfigured()) return null;
  if (!global._concamPostgresPool) {
    const connectionString = process.env.DATABASE_URL!.trim();
    const needsSsl =
      connectionString.includes('sslmode=require') ||
      connectionString.includes('neon.tech') ||
      process.env.PGSSL === 'true';
    global._concamPostgresPool = new Pool({
      connectionString,
      ssl: needsSsl ? { rejectUnauthorized: false } : undefined,
      max: 10,
      connectionTimeoutMillis: 15000,
    });
    global._concamPostgresPool.on('error', (err) => {
      console.error('Unexpected idle PostgreSQL client error:', err);
    });
  }
  return global._concamPostgresPool;
}

export function getDb() {
  const pool = getPgPool();
  if (!pool) return null;
  return drizzle(pool, { schema });
}

const INIT_DDL_SQL = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  nom TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT,
  role TEXT NOT NULL,
  role_label TEXT NOT NULL,
  pole TEXT,
  pole_label TEXT,
  actif BOOLEAN NOT NULL DEFAULT TRUE,
  mfa_active BOOLEAN NOT NULL DEFAULT FALSE,
  derniere_connexion TEXT NOT NULL,
  appareil TEXT NOT NULL,
  initials TEXT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS system_settings (
  key TEXT PRIMARY KEY,
  value_json JSONB NOT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS service_families (
  id TEXT PRIMARY KEY,
  numero INTEGER NOT NULL,
  nom TEXT NOT NULL,
  prestations_typiques TEXT NOT NULL,
  unites_oeuvre TEXT NOT NULL,
  livrables_typiques TEXT NOT NULL,
  pole_id TEXT NOT NULL,
  pole_label TEXT NOT NULL,
  jalons_obligatoires JSONB NOT NULL,
  jalons_masques JSONB NOT NULL,
  acompte_pourcent DOUBLE PRECISION NOT NULL,
  remarque_gabarit TEXT NOT NULL,
  checklist_execution JSONB NOT NULL
);

CREATE TABLE IF NOT EXISTS clients (
  id TEXT PRIMARY KEY,
  code_drive TEXT NOT NULL UNIQUE,
  raison_sociale TEXT NOT NULL,
  sigle TEXT,
  secteur TEXT NOT NULL,
  adresse TEXT NOT NULL,
  nif TEXT,
  rccm TEXT,
  mode_paiement_habituel TEXT NOT NULL,
  conditions_commerciales TEXT NOT NULL,
  segment TEXT NOT NULL,
  statut_prospect TEXT,
  motif_perte TEXT,
  prochaine_action TEXT,
  echeancier_recurrent TEXT,
  commercial_referent TEXT NOT NULL,
  notes_internes TEXT NOT NULL,
  contacts JSONB NOT NULL,
  relances JSONB NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  titre TEXT NOT NULL,
  client_id TEXT NOT NULL REFERENCES clients(id) ON DELETE RESTRICT,
  client_nom TEXT NOT NULL,
  service_id TEXT NOT NULL,
  service_nom TEXT NOT NULL,
  pole_id TEXT NOT NULL,
  pole_label TEXT NOT NULL,
  phase INTEGER NOT NULL,
  statut TEXT NOT NULL,
  description_besoin TEXT NOT NULL,
  quantites TEXT NOT NULL,
  delai_souhaite TEXT NOT NULL,
  deadline_client TEXT NOT NULL,
  deadline_interne TEXT,
  en_retard BOOLEAN NOT NULL DEFAULT FALSE,
  montant_devis BIGINT NOT NULL DEFAULT 0,
  remise_pourcent DOUBLE PRECISION NOT NULL DEFAULT 0,
  remise_validee_directrice BOOLEAN NOT NULL DEFAULT TRUE,
  montant_facture BIGINT NOT NULL DEFAULT 0,
  montant_encaisse BIGINT NOT NULL DEFAULT 0,
  depenses_engagees BIGINT NOT NULL DEFAULT 0,
  cout_matiere BIGINT NOT NULL DEFAULT 0,
  acompte_exige_pourcent DOUBLE PRECISION NOT NULL DEFAULT 50,
  verrou_jalons BOOLEAN NOT NULL DEFAULT TRUE,
  derogation_active BOOLEAN NOT NULL DEFAULT FALSE,
  motif_derogation TEXT,
  derogation_par TEXT,
  derogation_le TEXT,
  executant_assigne TEXT,
  responsable_pole TEXT,
  jalons JSONB NOT NULL,
  etapes_execution JSONB NOT NULL,
  revisions JSONB NOT NULL,
  fichiers_drive JSONB NOT NULL,
  drive_folder_url TEXT NOT NULL,
  pieces_attendues JSONB NOT NULL,
  enquete_satisfaction JSONB,
  motif_sortie_anticipee TEXT,
  suivis_cloture JSONB,
  abonnement_parent TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS commercial_documents (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL,
  numero TEXT NOT NULL UNIQUE,
  commande_id TEXT NOT NULL,
  client_id TEXT NOT NULL,
  client_nom TEXT NOT NULL,
  date_emission TEXT NOT NULL,
  date_echeance TEXT,
  montant_ht BIGINT NOT NULL,
  tva_pourcent DOUBLE PRECISION NOT NULL,
  montant_ttc BIGINT NOT NULL,
  statut TEXT NOT NULL,
  jalon_associe TEXT,
  drive_path TEXT NOT NULL,
  lignes JSONB NOT NULL,
  auteur TEXT NOT NULL,
  relances_envoyees INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS encaissements (
  id TEXT PRIMARY KEY,
  commande_id TEXT NOT NULL,
  client_nom TEXT NOT NULL,
  date TEXT NOT NULL,
  montant BIGINT NOT NULL,
  mode TEXT NOT NULL,
  reference_transaction TEXT NOT NULL,
  recu_numero TEXT NOT NULL,
  justificatif_nom TEXT NOT NULL,
  type_imputation TEXT NOT NULL,
  enregistre_par TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS depenses (
  id TEXT PRIMARY KEY,
  categorie TEXT NOT NULL,
  nature TEXT,
  sous_categorie TEXT,
  poste TEXT NOT NULL,
  commande_id TEXT,
  allocations JSONB,
  fournisseur TEXT NOT NULL,
  montant_estime BIGINT NOT NULL,
  montant_reel BIGINT NOT NULL,
  mode_paiement TEXT,
  periode_mois TEXT,
  date TEXT NOT NULL,
  statut TEXT NOT NULL,
  facture_ref TEXT,
  sans_facture_derogation BOOLEAN DEFAULT FALSE,
  motif_derogation TEXT,
  demandeur TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS recurring_charges (
  id TEXT PRIMARY KEY,
  poste TEXT NOT NULL,
  categorie_charge TEXT,
  periodicite TEXT NOT NULL,
  montant_previsionnel BIGINT NOT NULL,
  fournisseur TEXT NOT NULL,
  mode_paiement TEXT NOT NULL,
  piece_attendue TEXT NOT NULL,
  paye_ce_mois BOOLEAN NOT NULL DEFAULT FALSE,
  montant_paye_ce_mois BIGINT
);

CREATE TABLE IF NOT EXISTS stock_articles (
  id TEXT PRIMARY KEY,
  reference TEXT NOT NULL UNIQUE,
  designation TEXT NOT NULL,
  categorie TEXT NOT NULL,
  unite TEXT NOT NULL,
  quantite_actuelle DOUBLE PRECISION NOT NULL,
  seuil_mini DOUBLE PRECISION NOT NULL,
  seuil_maxi DOUBLE PRECISION NOT NULL,
  consommation_moyenne_mois DOUBLE PRECISION NOT NULL,
  emplacement TEXT NOT NULL,
  fournisseur_habituel TEXT NOT NULL,
  prix_unitaire_gnf BIGINT NOT NULL,
  cycle_inventaire TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS stock_movements (
  id TEXT PRIMARY KEY,
  article_id TEXT NOT NULL,
  article_nom TEXT NOT NULL,
  type TEXT NOT NULL,
  quantite DOUBLE PRECISION NOT NULL,
  commande_id TEXT,
  valeur_gnf BIGINT NOT NULL,
  auteur TEXT NOT NULL,
  date TEXT NOT NULL,
  motif TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS inventories (
  id TEXT PRIMARY KEY,
  cycle TEXT NOT NULL,
  date TEXT NOT NULL,
  statut TEXT NOT NULL,
  responsable_saisie TEXT NOT NULL,
  validateur TEXT,
  lignes JSONB NOT NULL
);

CREATE TABLE IF NOT EXISTS employees (
  id TEXT PRIMARY KEY,
  code_drive TEXT NOT NULL UNIQUE,
  nom TEXT NOT NULL,
  poste TEXT NOT NULL,
  pole_id TEXT NOT NULL,
  pole_label TEXT NOT NULL,
  type_contrat TEXT NOT NULL,
  date_entree TEXT NOT NULL,
  date_echeance TEXT,
  jours_avant_echeance INTEGER,
  salaire_base_gnf BIGINT NOT NULL,
  primes_mois_gnf BIGINT NOT NULL,
  avances_mois_gnf BIGINT NOT NULL,
  presence_statut TEXT NOT NULL,
  pieces_dossier JSONB NOT NULL,
  actif BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS providers (
  id TEXT PRIMARY KEY,
  code_drive TEXT NOT NULL UNIQUE,
  nom TEXT NOT NULL,
  specialite TEXT NOT NULL,
  telephone TEXT NOT NULL,
  conditions_tarifaires TEXT NOT NULL,
  contrat_cadre BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS provider_missions (
  id TEXT PRIMARY KEY,
  prestataire_id TEXT NOT NULL,
  prestataire_nom TEXT NOT NULL,
  commande_id TEXT NOT NULL,
  intitule TEXT NOT NULL,
  montant_negocie BIGINT NOT NULL,
  deadline TEXT NOT NULL,
  statut TEXT NOT NULL,
  validee_par_directrice BOOLEAN NOT NULL DEFAULT FALSE,
  facture_ref TEXT
);

CREATE TABLE IF NOT EXISTS agenda_events (
  id TEXT PRIMARY KEY,
  titre TEXT NOT NULL,
  type TEXT NOT NULL,
  date TEXT NOT NULL,
  heure TEXT NOT NULL,
  lieu TEXT NOT NULL,
  participants JSONB NOT NULL,
  commande_id TEXT,
  client_nom TEXT,
  rappel_minutes INTEGER NOT NULL DEFAULT 30
);

CREATE TABLE IF NOT EXISTS mail_records (
  id TEXT PRIMARY KEY,
  sens TEXT NOT NULL,
  date TEXT NOT NULL,
  tiers TEXT NOT NULL,
  objet TEXT NOT NULL,
  destinataire_interne TEXT NOT NULL,
  piece_scannee TEXT NOT NULL,
  statut TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS delegated_tasks (
  id TEXT PRIMARY KEY,
  titre TEXT NOT NULL,
  description TEXT NOT NULL,
  assigne_a TEXT NOT NULL,
  cree_par TEXT NOT NULL,
  priorite TEXT NOT NULL,
  echeance TEXT NOT NULL,
  statut TEXT NOT NULL,
  commande_id TEXT,
  client_nom TEXT
);

CREATE TABLE IF NOT EXISTS resource_reservations (
  id TEXT PRIMARY KEY,
  ressource TEXT NOT NULL,
  date TEXT NOT NULL,
  creneau TEXT NOT NULL,
  reserve_par TEXT NOT NULL,
  motif TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS pending_approvals (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL,
  titre TEXT NOT NULL,
  details TEXT NOT NULL,
  commande_id TEXT,
  target_id TEXT,
  montant_gnf BIGINT,
  demandeur TEXT NOT NULL,
  date_demande TEXT NOT NULL,
  statut TEXT NOT NULL,
  motif_decision TEXT
);

CREATE TABLE IF NOT EXISTS audit_log (
  seq SERIAL PRIMARY KEY,
  id TEXT NOT NULL UNIQUE,
  horodatage TEXT NOT NULL,
  auteur TEXT NOT NULL,
  role TEXT NOT NULL,
  action TEXT NOT NULL,
  objet TEXT NOT NULL,
  commande_id TEXT,
  phrase_naturelle TEXT NOT NULL,
  avant TEXT,
  apres TEXT,
  motif TEXT,
  contexte TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  titre TEXT NOT NULL,
  message TEXT NOT NULL,
  type TEXT NOT NULL,
  date TEXT NOT NULL,
  lu BOOLEAN NOT NULL DEFAULT FALSE,
  commande_id TEXT,
  roles_cibles JSONB NOT NULL
);

CREATE TABLE IF NOT EXISTS trash_items (
  id TEXT PRIMARY KEY,
  type_objet TEXT NOT NULL,
  libelle TEXT NOT NULL,
  supprime_par TEXT NOT NULL,
  date_suppression TEXT NOT NULL,
  jours_restants INTEGER NOT NULL DEFAULT 30,
  payload_json JSONB
);

-- Migrations idempotentes pour les bases déjà déployées
ALTER TABLE trash_items ADD COLUMN IF NOT EXISTS payload_json JSONB;
ALTER TABLE users ADD COLUMN IF NOT EXISTS unite TEXT;
ALTER TABLE stock_articles ADD COLUMN IF NOT EXISTS compartiment TEXT NOT NULL DEFAULT 'production';
ALTER TABLE stock_movements ADD COLUMN IF NOT EXISTS compartiment TEXT NOT NULL DEFAULT 'production';
ALTER TABLE inventories ADD COLUMN IF NOT EXISTS compartiment TEXT NOT NULL DEFAULT 'production';

CREATE TABLE IF NOT EXISTS caisse_mouvements (
  id TEXT PRIMARY KEY,
  unite TEXT NOT NULL,
  type TEXT NOT NULL,
  motif TEXT NOT NULL,
  categorie TEXT,
  montant BIGINT NOT NULL,
  mode TEXT NOT NULL,
  reference TEXT,
  recu_numero TEXT NOT NULL,
  piece_nom TEXT,
  commande_id TEXT,
  auteur TEXT NOT NULL,
  date TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS media_parutions (
  id TEXT PRIMARY KEY,
  support TEXT NOT NULL,
  prestation TEXT NOT NULL,
  client_id TEXT,
  client_nom TEXT,
  commande_id TEXT,
  titre TEXT NOT NULL,
  edition TEXT,
  emplacement TEXT,
  date TEXT NOT NULL,
  montant BIGINT NOT NULL,
  statut TEXT NOT NULL,
  recu_numero TEXT,
  facture_numero TEXT,
  auteur TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS media_ventes (
  id TEXT PRIMARY KEY,
  support TEXT NOT NULL,
  quantite INTEGER NOT NULL,
  prix_unitaire BIGINT NOT NULL,
  client_nom TEXT NOT NULL,
  date TEXT NOT NULL,
  recu_numero TEXT NOT NULL,
  montant BIGINT NOT NULL,
  auteur TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS nettoyage_missions (
  id TEXT PRIMARY KEY,
  site TEXT NOT NULL,
  client_nom TEXT,
  type_mission TEXT NOT NULL,
  taille TEXT,
  agents JSONB NOT NULL,
  date TEXT NOT NULL,
  statut TEXT NOT NULL,
  montant BIGINT NOT NULL,
  recu_numero TEXT,
  observation TEXT,
  auteur TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS equipements (
  id TEXT PRIMARY KEY,
  unite TEXT NOT NULL,
  nom TEXT NOT NULL,
  categorie TEXT NOT NULL,
  date_acquisition TEXT NOT NULL,
  prix_achat BIGINT NOT NULL,
  duree_amortissement_mois INTEGER NOT NULL,
  fournisseur TEXT,
  facture_ref TEXT,
  etat TEXT NOT NULL,
  auteur TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS catalogue_items (
  id TEXT PRIMARY KEY,
  nom TEXT NOT NULL,
  categorie TEXT NOT NULL,
  mode TEXT NOT NULL,
  prix_vente BIGINT,
  prix_location_jour BIGINT,
  quantite_stock DOUBLE PRECISION NOT NULL,
  seuil_mini DOUBLE PRECISION NOT NULL,
  etat_location TEXT,
  fournisseur TEXT,
  auteur TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS vlx_transactions (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL,
  item_id TEXT NOT NULL,
  item_nom TEXT NOT NULL,
  quantite DOUBLE PRECISION NOT NULL,
  destinataire TEXT NOT NULL,
  interne BOOLEAN NOT NULL DEFAULT FALSE,
  date TEXT NOT NULL,
  date_fin TEXT,
  montant BIGINT NOT NULL,
  recu_numero TEXT,
  statut TEXT NOT NULL,
  auteur TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS unite_projets (
  id TEXT PRIMARY KEY,
  unite TEXT NOT NULL,
  titre TEXT NOT NULL,
  description TEXT,
  client_nom TEXT,
  commande_id TEXT,
  responsable TEXT,
  membres JSONB,
  date_debut TEXT NOT NULL,
  date_prevue TEXT,
  avancement INTEGER NOT NULL DEFAULT 0,
  budget BIGINT,
  depenses_engagees BIGINT,
  statut TEXT NOT NULL,
  auteur TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS messages (
  id TEXT PRIMARY KEY,
  de_nom TEXT NOT NULL,
  de_unite TEXT NOT NULL,
  vers_unite TEXT NOT NULL,
  vers_nom TEXT,
  sujet TEXT NOT NULL,
  corps TEXT NOT NULL,
  priorite TEXT NOT NULL,
  date TEXT NOT NULL,
  lus_par JSONB NOT NULL
);

CREATE TABLE IF NOT EXISTS site_stats (
  id TEXT PRIMARY KEY,
  site TEXT NOT NULL,
  date TEXT NOT NULL,
  visites INTEGER NOT NULL DEFAULT 0,
  visiteurs INTEGER NOT NULL DEFAULT 0,
  pages_vues INTEGER NOT NULL DEFAULT 0,
  heure_pointe TEXT,
  mis_a_jour TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS commandes_web (
  id TEXT PRIMARY KEY,
  site TEXT NOT NULL,
  service TEXT NOT NULL,
  client_nom TEXT NOT NULL,
  client_email TEXT,
  client_tel TEXT,
  montant BIGINT NOT NULL DEFAULT 0,
  details TEXT,
  statut TEXT NOT NULL,
  commande_id TEXT,
  recu_le TEXT NOT NULL,
  lu BOOLEAN NOT NULL DEFAULT FALSE
);
`;

export async function ensurePostgresSchema(): Promise<void> {
  const pool = getPgPool();
  if (!pool) return;
  if (!global._concamSchemaReady) {
    global._concamSchemaReady = (async () => {
      await pool.query(INIT_DDL_SQL);
    })();
  }
  try {
    await global._concamSchemaReady;
  } catch (err) {
    global._concamSchemaReady = undefined;
    throw err;
  }
}
