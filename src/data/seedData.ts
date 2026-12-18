import type {
  AgendaEvent,
  AppNotification,
  AuditEntry,
  Client,
  CommercialDocument,
  DelegatedTask,
  DeletedItem,
  Depense,
  Employee,
  Encaissement,
  InventorySession,
  MailRecord,
  Order,
  PendingApproval,
  Provider,
  ProviderMission,
  RecurringChargeTemplate,
  ResourceReservation,
  ServiceFamily,
  StockArticle,
  StockMovement,
  UserAccount,
} from '../types/concam';

export const AGENCY_IDENTITY = {
  raisonSociale: 'CONCAM SARL',
  secteur: 'Communication, marketing, événementiel',
  positionnement: 'Agence de communication 360° — « Marketing, Événementiel, Commercial »',
  creation: '2010 — plus de quinze ans d\'activité à Conakry',
  siege: 'Conakry, commune de Kaloum (quartier Manquepas / Rue du Commerce), République de Guinée',
  slogan: '« Développons ensemble votre image de marque »',
  directrice: 'Mme Conté Kadiatou Camara',
  organeEdite: 'Magazine « Réussite »',
  rccm: 'GN.KAL.2010.B.04182',
  nif: '482910473-K',
  tvaDefaut: 18,
  driveRoot: 'CONCAM_Gestion',
};

export const DRIVE_STANDARD_SUBFOLDERS = [
  { code: '01_FICHE_COMMANDE', label: '01_FICHE_COMMANDE/', desc: 'Résumé, besoin, paramètres, notes internes' },
  { code: '02_J1_PROPPOSITION', label: '02_J1_PROPPOSITION/', desc: 'Devis générés, preuves d\'envoi' },
  { code: '03_J2_FACTURES', label: '03_J2_FACTURES/', desc: 'Factures et avoirs' },
  { code: '04_J3_BONS_COMMANDE', label: '04_J3_BONS_COMMANDE/', desc: 'Bons de commande client scannés' },
  { code: '05_J4_PAIEMENTS', label: '05_J4_PAIEMENTS/', desc: 'Reçus générés, justificatifs bancaires / mobile money' },
  { code: '06_J5_CONTRATS', label: '06_J5_CONTRATS/', desc: 'Contrats générés et scannés' },
  { code: '07_LIVRABLES', label: '07_LIVRABLES/', desc: 'Fichiers produits pour le client (maquettes, HD)' },
  { code: '08_JUSTIFICATIFS_DEPENSES', label: '08_JUSTIFICATIFS_DEPENSES/', desc: 'Factures fournisseurs et prestataires du projet' },
  { code: '09_ECHANGES', label: '09_ECHANGES/', desc: 'Comptes rendus, emails importants, captures' },
  { code: '10_LIVRAISON_CLOTURE', label: '10_LIVRAISON_CLOTURE/', desc: 'Bons de livraison émargés, PV, enquête satisfaction' },
];

export const INITIAL_USERS: UserAccount[] = [
  {
    id: 'USR-01',
    nom: 'Mme Conté Kadiatou Camara',
    email: 'direction@concam.gn',
    role: 'directrice',
    roleLabel: 'Directrice',
    actif: true,
    mfaActive: true,
    derniereConnexion: '06/12/2026 08:15',
    appareil: 'MacBook Pro · Chrome 131',
    initials: 'KC',
  },
  {
    id: 'USR-02',
    nom: 'Oumar Sylla',
    email: 'admin@concam.gn',
    role: 'administrateur',
    roleLabel: 'Administrateur',
    actif: true,
    mfaActive: true,
    derniereConnexion: '06/12/2026 07:50',
    appareil: 'PC Bureau · Firefox 133',
    initials: 'OS',
  },
  {
    id: 'USR-03',
    nom: 'Mariama Ciré Diallo',
    email: 'assistante@concam.gn',
    role: 'assistante',
    roleLabel: 'Assistante de direction',
    actif: true,
    mfaActive: true,
    derniereConnexion: '06/12/2026 08:02',
    appareil: 'PC Accueil · Chrome 131',
    initials: 'MD',
  },
  {
    id: 'USR-04',
    nom: 'Mamadou Alpha Bah',
    email: 'commercial@concam.gn',
    role: 'commercial',
    roleLabel: 'Commercial',
    pole: 'strategie_commercial',
    poleLabel: 'Pôle stratégie et commercial',
    actif: true,
    mfaActive: false,
    derniereConnexion: '06/12/2026 08:30',
    appareil: 'Android · Chrome Mobile',
    initials: 'MB',
  },
  {
    id: 'USR-05',
    nom: 'Sékouba Condé',
    email: 'impression@concam.gn',
    role: 'chef_pole',
    roleLabel: 'Responsable Unité de Production',
    pole: 'impression',
    poleLabel: 'Pôle impression et production',
    unite: 'production',
    actif: true,
    mfaActive: false,
    derniereConnexion: '06/12/2026 08:40',
    appareil: 'PC Atelier · Edge 131',
    initials: 'SC',
  },
  {
    id: 'USR-06',
    nom: 'Ibrahima Sory Sow',
    email: 'production@concam.gn',
    role: 'executant',
    roleLabel: 'Opérateur de Production',
    pole: 'impression',
    poleLabel: 'Pôle impression et production',
    unite: 'production',
    actif: true,
    mfaActive: false,
    derniereConnexion: '06/12/2026 09:05',
    appareil: 'Samsung Galaxy A54 · PWA',
    initials: 'IS',
  },
  {
    id: 'USR-07',
    nom: 'Fatou Bangoura',
    email: 'comptabilite@concam.gn',
    role: 'comptabilite',
    roleLabel: 'Comptabilité (Agence)',
    unite: 'agence',
    actif: true,
    mfaActive: true,
    derniereConnexion: '06/12/2026 08:10',
    appareil: 'PC Compta · Chrome 131',
    initials: 'FB',
  },
  {
    id: 'USR-08',
    nom: 'Aïssatou Kaba',
    email: 'rh@concam.gn',
    role: 'rh',
    roleLabel: 'Ressources humaines (Agence)',
    unite: 'agence',
    actif: true,
    mfaActive: false,
    derniereConnexion: '05/12/2026 17:20',
    appareil: 'PC RH · Chrome 131',
    initials: 'AK',
  },
  {
    id: 'USR-09',
    nom: 'Bah Aïssatou',
    email: 'media@concam.gn',
    role: 'resp_media',
    roleLabel: 'Responsable Unité Média-Presse',
    unite: 'media',
    actif: true,
    mfaActive: false,
    derniereConnexion: 'Jamais connecté',
    appareil: 'Navigateur Web',
    initials: 'BA',
  },
  {
    id: 'USR-10',
    nom: 'Souaré Mohamed',
    email: 'nettoyage@concam.gn',
    role: 'resp_nettoyage',
    roleLabel: 'Responsable Unité Nettoyage',
    unite: 'nettoyage',
    actif: true,
    mfaActive: false,
    derniereConnexion: 'Jamais connecté',
    appareil: 'Navigateur Web',
    initials: 'SM',
  },
  {
    id: 'USR-11',
    nom: 'Kourouma Fodé',
    email: 'logistique@concam.gn',
    role: 'resp_vente',
    roleLabel: 'Responsable Vente & Location',
    unite: 'vente_location',
    actif: true,
    mfaActive: false,
    derniereConnexion: 'Jamais connecté',
    appareil: 'Navigateur Web',
    initials: 'KF',
  },
  {
    id: 'USR-12',
    nom: 'Diallo Sékou',
    email: 'operateur@concam.gn',
    role: 'operateur',
    roleLabel: 'Opérateur d\'Unité',
    unite: 'production',
    actif: true,
    mfaActive: false,
    derniereConnexion: 'Jamais connecté',
    appareil: 'Navigateur Web',
    initials: 'DS',
  },
];

export const INITIAL_SERVICE_FAMILIES: ServiceFamily[] = [
  {
    id: 'SRV-01',
    numero: 1,
    nom: 'Agence conseil en communication',
    prestationsTypiques: 'Stratégie de communication, plans media, accompagnement marketing et commercial',
    unitesOeuvre: 'Mission de conseil, plan de communication',
    livrablesTypiques: 'Note de stratégie, plan media, suivi d\'accompagnement',
    poleId: 'strategie_commercial',
    poleLabel: 'Pôle stratégie et commercial',
    jalonsObligatoires: ['J1', 'J5', 'J4'],
    jalonsMasques: ['J3'],
    acomptePourcent: 50,
    remarqueGabarit: 'Contrat de mission systématique ; échéancier possible',
    checklistExecution: ['Audit initial validé', 'Note stratégique rédigée', 'Plan média présenté', 'Compte rendu final remis'],
  },
  {
    id: 'SRV-02',
    numero: 2,
    nom: 'Impression numérique et offset',
    prestationsTypiques: 'Cartes de visite, flyers, affiches, brochures, catalogues, manuels, bâches, kakémonos, roll-up, papeterie d\'entreprise',
    unitesOeuvre: 'À la pièce ou au millier : cartes, flyers, affiches, brochures, bâches, kakémonos, roll-up',
    livrablesTypiques: 'Tirages finis ; BAT validé',
    poleId: 'impression',
    poleLabel: 'Pôle impression et production',
    jalonsObligatoires: ['J1', 'J2', 'J4'],
    jalonsMasques: ['J3', 'J5'],
    acomptePourcent: 50,
    remarqueGabarit: 'Client récurrent : J3 et J5 masqués ; délai court (Nouveau client : J5 ou J3 requis)',
    checklistExecution: ['Maquette validée par le client (BAT)', 'Tirage lancé', 'Finition terminée', 'Contrôle qualité quantité/coupe'],
  },
  {
    id: 'SRV-03',
    numero: 3,
    nom: 'Marquage d\'objets publicitaires',
    prestationsTypiques: 'T-shirts, polos, casquettes, badges, gadgets et objets personnalisés',
    unitesOeuvre: 'À la pièce : t-shirts, polos, casquettes, badges, gadgets',
    livrablesTypiques: 'Objets marqués ; échantillon validé',
    poleId: 'impression',
    poleLabel: 'Pôle impression et production',
    jalonsObligatoires: ['J1', 'J2', 'J4'],
    jalonsMasques: ['J3', 'J5'],
    acomptePourcent: 50,
    remarqueGabarit: 'Échantillon validé avant la série (étape de gabarit)',
    checklistExecution: ['Échantillon test validé par le client', 'Approvisionnement supports vierges', 'Marquage série terminé', 'Conditionnement et comptage'],
  },
  {
    id: 'SRV-04',
    numero: 4,
    nom: 'Événementiel',
    prestationsTypiques: 'Séminaires, conférences, congrès, lancements de produits, animations commerciales, marketing direct',
    unitesOeuvre: 'Forfait événement : séminaire, conférence, lancement, animation commerciale',
    livrablesTypiques: 'Event book ; logistique ; procès-verbal',
    poleId: 'evenementiel',
    poleLabel: 'Pôle événementiel',
    jalonsObligatoires: ['J1', 'J5', 'J4'],
    jalonsMasques: [],
    acomptePourcent: 60,
    remarqueGabarit: 'Acompte de 60 % obligatoire ; missions prestataires bloquées avant l\'acompte',
    checklistExecution: ['Repérage salle & plan de salle validés', 'Missions prestataires confirmées (J-7)', 'Installation & habillage signalétique', 'Check-list Jour J & photo-reportage', 'Procès-verbal de fin d\'événement'],
  },
  {
    id: 'SRV-05',
    numero: 5,
    nom: 'Création graphique et identité visuelle',
    prestationsTypiques: 'Logos, chartes graphiques, maquettes, habillage de supports',
    unitesOeuvre: 'Forfait création : logo, charte, maquettes',
    livrablesTypiques: 'Fichiers sources ; charte PDF',
    poleId: 'creation',
    poleLabel: 'Pôle création',
    jalonsObligatoires: ['J1', 'J4'],
    jalonsMasques: ['J3', 'J5'],
    acomptePourcent: 40,
    remarqueGabarit: 'BAT obligatoire avant livraison (étape de gabarit)',
    checklistExecution: ['Brief créatif validé', 'Propositions de pistes graphiques envoyées', 'BAT signé par le client', 'Livraison fichiers sources & PDF HD'],
  },
  {
    id: 'SRV-06',
    numero: 6,
    nom: 'Relations presse / organe de presse',
    prestationsTypiques: 'Communiqués, dossiers de presse, relations médias, couverture d\'événements',
    unitesOeuvre: 'Campagne presse, communiqués, dossiers',
    livrablesTypiques: 'Dossier de presse ; revue de couverture',
    poleId: 'presse',
    poleLabel: 'Pôle presse',
    jalonsObligatoires: ['J1', 'J3', 'J4'],
    jalonsMasques: [],
    acomptePourcent: 50,
    remarqueGabarit: 'Relance médias et revue de presse archivée',
    checklistExecution: ['Rédaction communiqué / dossier de presse', 'Validation rédactionnelle client', 'Diffusion médias & relances', 'Compilation revue de couverture'],
  },
  {
    id: 'SRV-07',
    numero: 7,
    nom: 'Magazine « Réussite »',
    prestationsTypiques: 'Vente d\'espaces publicitaires, articles sponsorisés, abonnements, production éditoriale',
    unitesOeuvre: 'Espace publicitaire au numéro ou abonnement ; article sponsorisé',
    livrablesTypiques: 'Bon de parution ; exemplaire témoin',
    poleId: 'magazine',
    poleLabel: 'Pôle magazine',
    jalonsObligatoires: ['J1', 'J3', 'J5', 'J4'],
    jalonsMasques: [],
    acomptePourcent: 100,
    remarqueGabarit: 'Bon de commande officiel requis ; paiement avant parution pour annonceurs institutionnels',
    checklistExecution: ['Visuel reçu de l\'annonceur (ou maquette)', 'Calage chemin de fer & épreuve', 'Parution effective du numéro', 'Envoi bon de parution & exemplaire témoin'],
  },
  {
    id: 'SRV-08',
    numero: 8,
    nom: 'Services web et digitaux',
    prestationsTypiques: 'Création et refonte de sites web, applications mobiles, intranets, e-commerce, portails, hébergement, campagnes email/SMS',
    unitesOeuvre: 'Site ou refonte (forfait) ; application ; maintenance mensuelle ; hébergement',
    livrablesTypiques: 'Site livré ; contrat de maintenance ; rapport de campagne',
    poleId: 'web',
    poleLabel: 'Pôle web et digital',
    jalonsObligatoires: ['J1', 'J5', 'J4'],
    jalonsMasques: ['J3'],
    acomptePourcent: 40,
    remarqueGabarit: '40 % au démarrage ; échéancier par livrables : maquette, mise en ligne, recette',
    checklistExecution: ['Architecture & maquettes UI validées', 'Développement & intégration contenus', 'Recette pré-production client', 'Mise en ligne & formation prise en main'],
  },
  {
    id: 'SRV-09',
    numero: 9,
    nom: 'Manuels et supports d\'information',
    prestationsTypiques: 'Conception et production de manuels, guides, supports institutionnels et pédagogiques',
    unitesOeuvre: 'Conception et production : manuels, guides, supports institutionnels',
    livrablesTypiques: 'Manuels imprimés ; maquettes',
    poleId: 'impression',
    poleLabel: 'Pôle création + impression',
    jalonsObligatoires: ['J1', 'J2', 'J4'],
    jalonsMasques: ['J3', 'J5'],
    acomptePourcent: 50,
    remarqueGabarit: 'Métré matière rattaché au projet',
    checklistExecution: ['Mise en page éditoriale terminée', 'BAT approuvé par le client', 'Impression & façonnage/reliure', 'Livraison et émargement'],
  },
];

export const INITIAL_CLIENTS: Client[] = [];

export const INITIAL_ORDERS: Order[] = [];

export const INITIAL_DOCUMENTS: CommercialDocument[] = [];

export const INITIAL_ENCAISSEMENTS: Encaissement[] = [];

export const INITIAL_DEPENSES: Depense[] = [];

export const INITIAL_RECURRING_CHARGES: RecurringChargeTemplate[] = [];

export const INITIAL_STOCK_ARTICLES: StockArticle[] = [];

export const INITIAL_STOCK_MOVEMENTS: StockMovement[] = [];

export const INITIAL_INVENTORIES: InventorySession[] = [];

export const INITIAL_EMPLOYEES: Employee[] = [];

export const INITIAL_PROVIDERS: Provider[] = [];

export const INITIAL_PROVIDER_MISSIONS: ProviderMission[] = [];

export const INITIAL_AGENDA: AgendaEvent[] = [];

export const INITIAL_MAIL_RECORDS: MailRecord[] = [];

export const INITIAL_TASKS: DelegatedTask[] = [];

export const INITIAL_RESERVATIONS: ResourceReservation[] = [];

export const INITIAL_PENDING_APPROVALS: PendingApproval[] = [];

export const INITIAL_AUDIT_LOG: AuditEntry[] = [];

export const INITIAL_NOTIFICATIONS: AppNotification[] = [];

export const INITIAL_TRASH: DeletedItem[] = [];

export const CONTEXTUAL_HELP: Record<string, { titre: string; resume: string; conseils: string[]; guideProfil: string }> = {
  dashboard: {
    titre: 'Accueil et poste de pilotage',
    resume: 'Votre écran d\'accueil affiche uniquement vos priorités du jour : validations en attente, commandes à traiter, alertes et échéances.',
    conseils: [
      'Directrice : validez ou refusez directement depuis le bloc « À valider aujourd\'hui » en moins de 30 secondes.',
      'Code couleur constant : Vert = Validé/Clôturé, Orange = À traiter/En validation, Bleu = En exécution, Rouge = Retard ou Dérogation.',
      'Utilisez la barre de recherche en haut pour retrouver instantanément un client, une commande (CMD-...) ou une facture.',
    ],
    guideProfil: 'Chaque profil dispose d\'une vue filtrée selon ses responsabilités (RLS).',
  },
  crm: {
    titre: 'Module CRM et portefeuille clients',
    resume: 'Le CRM est le point d\'entrée du Chemin Unique. Toute commande naît d\'une fiche client, qui crée automatiquement son dossier Google Drive.',
    conseils: [
      'Détection des doublons : à la création, le logiciel vérifie automatiquement le nom et le téléphone pour éviter les fiches multiples.',
      'Clients récurrents : suivez leur échéancier (abonnements Magazine Réussite, maintenance web) et relancez en 1 clic par WhatsApp ou Email.',
    ],
    guideProfil: 'Les commerciaux, l\'assistante et la direction peuvent créer et enrichir les fiches clients.',
  },
  commandes: {
    titre: 'Module Commandes — « Le chemin unique »',
    resume: 'Toutes les commandes suivent les mêmes 9 phases, quel que soit le service. Les 5 jalons (J1 à J5) verrouillent l\'exécution tant qu\'ils ne sont pas validés.',
    conseils: [
      'Règle V1 : Le bouton « Lancer l\'exécution » reste verrouillé tant que les jalons obligatoires du gabarit ne sont pas validés.',
      'Règle V2 : Seule la Directrice peut lever le verrou par dérogation avec motif obligatoire (le dossier s\'affiche alors en rouge).',
      'Chaque pièce générée ou scannée est rangée dans l\'un des 10 sous-dossiers normalisés Google Drive.',
    ],
    guideProfil: 'Les chefs de pôles et exécutants confirment chaque étape de production pour mettre à jour le taux d\'exécution en temps réel.',
  },
  documents: {
    titre: 'Documents commerciaux conformes OHADA',
    resume: 'Générez des devis (DEV-), factures (FAC-), reçus (REC-), bons de livraison (BL-) et contrats (CTR-) numérotés séquentiellement sans trou ni doublon.',
    conseils: [
      'Une facture reprend automatiquement les lignes du devis accepté (contrôle de cohérence Règle V4).',
      'Tout document validé est automatiquement archivé en PDF dans le sous-dossier jalon correspondant sur Google Drive.',
    ],
    guideProfil: 'Mentions légales CONCAM SARL (RCCM, NIF, TVA 18 % en Guinée) pré-intégrées.',
  },
  finances: {
    titre: 'Comptabilité opérationnelle & finances',
    resume: 'Règle d\'or transversale : toute dépense exige une facture (sauf dérogation Directrice), et tout encaissement génère automatiquement un reçu.',
    conseils: [
      'Les charges récurrentes (salaires, loyer, EDG, fibre) apparaissent automatiquement chaque mois dans l\'onglet « À payer ».',
      'Consultez la marge brute réelle par projet (Facturé - Dépenses - Coût matière) et exportez le journal mensuel pour l\'expert-comptable.',
    ],
    guideProfil: 'Seule la Comptabilité enregistre les encaissements et factures ; la Directrice approuve selon les seuils.',
  },
  stocks: {
    titre: 'Stocks, consommables et inventaires périodiques',
    resume: 'Suivez le papier, le carton, les encres, les bâches et les objets vierges. Chaque sortie rattachée à une commande alimente le coût matière du projet.',
    conseils: [
      'Les inventaires suivent 4 cycles paramétrables : Journalier (encres, A4/A3), Hebdomadaire (bâches, vinyles), Mensuel, Trimestriel.',
      'Tout écart d\'inventaire doit être motivé avant validation par la Comptabilité ou la Directrice.',
    ],
    guideProfil: 'Les seuils mini déclenchent une fiche d\'achat suggérée pour éviter toute rupture.',
  },
  rh: {
    titre: 'Ressources humaines et prestataires externes',
    resume: 'Distingue le personnel stable (CDI/CDD/essai avec alertes à J-30 et J-15) des prestataires externes payés à la tâche par mission rattachée à une commande.',
    conseils: [
      'Confidentialité (RLS) : les salaires et primes ne sont visibles que par la Directrice et le profil RH.',
      'Règle RH-04 : impossible de payer un prestataire tant que sa mission n\'est pas validée.',
    ],
    guideProfil: 'Les chefs de pôles peuvent créer des missions prestataires liées à leurs commandes après versement de l\'acompte.',
  },
  assistante: {
    titre: 'Espace Assistante de direction',
    resume: 'Centralise l\'agenda partagé de la Directrice, le registre du courrier entrant/sortant avec scans, les tâches déléguées et les réservations de salles/matériel.',
    conseils: [
      'Relais du chemin unique : enregistrez des commandes pour le compte du commercial et importez les pièces scannées depuis un téléphone.',
      'Les rendez-vous et tâches génèrent des rappels automatiques.',
    ],
    guideProfil: 'Partagé avec la Directrice pour une coordination fluide au quotidien.',
  },
  administration: {
    titre: 'Paramétrage, Google Drive & Journal d\'audit',
    resume: 'Configurez les 9 familles de services, les gabarits de jalons, les comptes/MFA, les quotas Google Drive (alertes 80 % / 90 %) et consultez le journal d\'audit infalsifiable.',
    conseils: [
      'Extensibilité : ajoutez une nouvelle famille de services ou modifiez un pourcentage d\'acompte sans développeur.',
      'Le journal d\'audit est en écriture seule (append-only) et trace « qui fait quoi, comment, avec qui et à quel moment ».',
    ],
    guideProfil: 'Accès strictement réservé à la Directrice et à l\'Administrateur.',
  },
};
