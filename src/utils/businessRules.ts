import type {
  Client,
  Depense,
  DocumentType,
  Employee,
  Encaissement,
  ExecutionStep,
  ExpenseAllocation,
  ExpenseNature,
  InventorySession,
  JalonItem,
  ModuleId,
  Order,
  OrderStatus,
  PaymentMethod,
  ProviderMission,
  RecurringChargeTemplate,
  UserAccount,
  UserRole,
} from '../types/concam';

/**
 * Formate un montant en Franc Guinéen (GNF) sans décimale avec séparateur de milliers par espace (chapitre 3.5).
 */
export function formatGNF(amount: number): string {
  const rounded = Math.round(amount || 0);
  const formatted = rounded
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return `${formatted} GNF`;
}

/**
 * Calcule le montant HT entier à partir d'un net TTC cible afin d'éviter un écart de ±1 GNF après application de la TVA.
 */
export function computeHTFromTTC(targetTTC: number, tvaPourcent: number): number {
  const cleanTTC = Math.round(targetTTC || 0);
  if (tvaPourcent <= 0) return cleanTTC;
  const factor = 1 + tvaPourcent / 100;
  const rounded = Math.round(cleanTTC / factor);
  if (Math.round(rounded * factor) === cleanTTC) return rounded;
  if (Math.round((rounded + 1) * factor) === cleanTTC) return rounded + 1;
  if (Math.round((rounded - 1) * factor) === cleanTTC) return rounded - 1;
  // Si aucun entier HT ne produit exactement targetTTC (ex. saut de 2 GNF avec TVA 18 %), ne jamais dépasser targetTTC (Règle V4)
  return Math.round(rounded * factor) > cleanTTC ? rounded - 1 : rounded;
}

/**
 * Parse une date au format français JJ/MM/AAAA (ou ISO AAAA-MM-JJ) à minuit local.
 */
export function parseFrenchDate(dateStr?: string): Date | null {
  if (!dateStr) return null;
  const trimmed = dateStr.trim();
  const frMatch = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (frMatch) {
    const day = parseInt(frMatch[1], 10);
    const month = parseInt(frMatch[2], 10) - 1;
    const year = parseInt(frMatch[3], 10);
    const d = new Date(year, month, day);
    if (d.getFullYear() === year && d.getMonth() === month && d.getDate() === day) {
      return d;
    }
    return null;
  }
  const isoMatch = trimmed.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (isoMatch) {
    const year = parseInt(isoMatch[1], 10);
    const month = parseInt(isoMatch[2], 10) - 1;
    const day = parseInt(isoMatch[3], 10);
    const d = new Date(year, month, day);
    if (d.getFullYear() === year && d.getMonth() === month && d.getDate() === day) {
      return d;
    }
  }
  return null;
}

/**
 * Retourne le nombre de jours calendaires entre referenceDate et dateStr (< 0 = dépassé, 0 = aujourd'hui).
 */
export function getDaysUntilDate(dateStr?: string, referenceDate: Date = new Date()): number | null {
  const target = parseFrenchDate(dateStr);
  if (!target) return null;
  const refMidnight = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  );
  const diffMs = target.getTime() - refMidnight.getTime();
  return Math.round(diffMs / 86400000);
}

/**
 * Génère automatiquement une référence de transaction unique selon le mode de paiement (FIN-02).
 */
export function generateTransactionReference(
  mode: PaymentMethod,
  existingRefs: string[],
  referenceDate: Date = new Date()
): string {
  const prefixByMode: Record<PaymentMethod, string> = {
    'Orange Money': 'OM',
    'MTN MoMo': 'MOMO',
    'Virement bancaire': 'VIR',
    'Chèque': 'CHQ',
    'Espèces': 'CAISSE',
  };
  const prefix = prefixByMode[mode] || 'TRX';
  const yyyy = referenceDate.getFullYear();
  const mm = String(referenceDate.getMonth() + 1).padStart(2, '0');
  const dd = String(referenceDate.getDate()).padStart(2, '0');
  const dateStamp = `${yyyy}${mm}${dd}`;
  return getNextSequentialCode(`${prefix}-${dateStamp}-`, existingRefs, 1, 4);
}

/**
 * Calcule le taux d'exécution d'une commande (chapitre 5.5 & 6.2).
 */
export function calculateExecutionRate(steps: ExecutionStep[]): number {
  if (!steps || steps.length === 0) return 0;
  const done = steps.filter((s) => s.confirme).length;
  return Math.round((done / steps.length) * 100);
}

/**
 * Vérifie si tous les jalons obligatoires (non masqués) sont validés (Règle V1).
 */
export function areRequiredJalonsValidated(jalons: JalonItem[]): boolean {
  const required = jalons.filter((j) => j.obligatoire && !j.masque);
  if (required.length === 0) return true;
  return required.every((j) => j.statut === 'VALIDE');
}

/**
 * Vérifie la Règle V3 : Acompte exigé sur J4.
 */
export function validateJ4DepositRequirement(
  montantDevis: number,
  remisePourcent: number,
  montantEncaisse: number,
  acompteExigePourcent: number
): { valid: boolean; montantNet: number; acompteRequis: number; message?: string } {
  const montantNet = Math.round(montantDevis * (1 - (remisePourcent || 0) / 100));
  const acompteRequis = Math.round((montantNet * (acompteExigePourcent || 0)) / 100);
  if (montantEncaisse < acompteRequis) {
    return {
      valid: false,
      montantNet,
      acompteRequis,
      message: `Acompte insuffisant (Règle V3) : ${formatGNF(montantEncaisse)} encaissés sur ${formatGNF(acompteRequis)} exigés (${acompteExigePourcent} %).`,
    };
  }
  return { valid: true, montantNet, acompteRequis };
}

/**
 * Vérifie la Règle V4 : Cohérence documentaire facture vs devis accepté.
 */
export function checkInvoiceQuoteCoherence(
  montantDevis: number,
  remisePourcent: number,
  remiseValideeDirectrice: boolean,
  montantFacture: number
): { coherent: boolean; message?: string } {
  const netAttendu = Math.round(montantDevis * (1 - (remisePourcent || 0) / 100));
  if (remisePourcent > 5 && !remiseValideeDirectrice) {
    return {
      coherent: false,
      message: `Remise de ${remisePourcent} % supérieure au seuil (5 %) sans validation de la Directrice (Règle V4).`,
    };
  }
  if (montantFacture > montantDevis) {
    return {
      coherent: false,
      message: `Incohérence bloquante (Règle V4) : le montant facturé (${formatGNF(montantFacture)}) dépasse le devis accepté (${formatGNF(montantDevis)}).`,
    };
  }
  if (montantFacture > netAttendu && remisePourcent > 0) {
    return {
      coherent: false,
      message: `Écart entre le net après remise (${formatGNF(netAttendu)}) et la facture (${formatGNF(montantFacture)}).`,
    };
  }
  return { coherent: true };
}

/**
 * Applique la Règle V5 : modification de montant ou de périmètre après validation des jalons financiers.
 */
export function applyScopeOrAmountModificationV5(jalons: JalonItem[]): JalonItem[] {
  return jalons.map((j) => {
    if ((j.code === 'J2' || j.code === 'J4') && j.statut === 'VALIDE') {
      return {
        ...j,
        statut: 'A_REVALIDER',
        motifBlocage: 'Réinitialisé suite à modification de montant ou périmètre (Règle V5)',
      };
    }
    return j;
  });
}

/**
 * Vérifie si la commande peut passer en exécution (Règles V1 & V2).
 */
export function canStartExecution(order: Pick<Order, 'jalons' | 'derogationActive'>): boolean {
  return order.derogationActive || areRequiredJalonsValidated(order.jalons);
}

/**
 * Calcule la marge brute opérationnelle d'un projet (chapitre 6.4.4).
 */
export function calculateProjectMargin(order: Pick<Order, 'montantFacture' | 'montantDevis' | 'remisePourcent' | 'depensesEngagees' | 'coutMatiere'>): {
  baseRevenu: number;
  coutTotal: number;
  margeBrute: number;
  tauxMarge: number;
} {
  const netDevis = Math.round(order.montantDevis * (1 - (order.remisePourcent || 0) / 100));
  const baseRevenu = order.montantFacture > 0 ? order.montantFacture : netDevis;
  const coutTotal = (order.depensesEngagees || 0) + (order.coutMatiere || 0);
  const margeBrute = baseRevenu - coutTotal;
  const tauxMarge = baseRevenu > 0 ? Math.round((margeBrute / baseRevenu) * 100) : 0;
  return { baseRevenu, coutTotal, margeBrute, tauxMarge };
}

/**
 * Génère le nom normalisé d'une pièce importée selon la règle 7.3.3.
 */
export function buildNormalizedDriveFileName(type: string, reference: string, isoDate: string): string {
  const cleanType = type.trim().toUpperCase().replace(/[^A-Z0-9]+/g, '_');
  const cleanRef = reference.trim().toUpperCase().replace(/[^A-Z0-9-]+/g, '_');
  const datePart = isoDate.slice(0, 10);
  return `${cleanType}_${cleanRef}_${datePart}.pdf`;
}

/**
 * Détecte les doublons potentiels lors de la création d'une fiche client (chapitre 6.1, CRM-06).
 */
export function findPotentialClientDuplicates(
  clients: Client[],
  raisonSociale: string,
  telephone: string
): Client[] {
  const normalizedName = raisonSociale.trim().toLowerCase();
  const normalizedPhone = telephone.replace(/\D/g, '');
  if (!normalizedName && !normalizedPhone) return [];

  return clients.filter((c) => {
    const nameMatch =
      normalizedName.length >= 3 &&
      (c.raisonSociale.toLowerCase().includes(normalizedName) ||
        normalizedName.includes(c.raisonSociale.toLowerCase()));
    const phoneMatch =
      normalizedPhone.length >= 6 &&
      c.contacts.some((ct) => ct.telephone.replace(/\D/g, '').includes(normalizedPhone));
    return nameMatch || phoneMatch;
  });
}

/**
 * Calcule le prochain code séquentiel sans trou ni collision (DOC-01 / CMD-01 / FIN-02).
 */
export function getNextSequentialCode(
  prefixYear: string,
  existingCodes: string[],
  fallbackStart = 1,
  padLength = 4
): string {
  const escaped = prefixYear.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`^${escaped}(\\d+)`);
  let maxNum = fallbackStart - 1;
  for (const code of existingCodes) {
    const match = code.match(regex);
    if (match) {
      const val = parseInt(match[1], 10);
      if (!Number.isNaN(val) && val > maxNum) {
        maxNum = val;
      }
    }
  }
  return `${prefixYear}${String(maxNum + 1).padStart(padLength, '0')}`;
}

/**
 * Retourne le sous-dossier Google Drive exact pour chaque type de document commercial (DOC-02 / 5.7).
 */
export function getDriveSubfolderForDocumentType(type: DocumentType): string {
  switch (type) {
    case 'DEVIS':
    case 'PRO_FORMA':
      return '02_J1_PROPPOSITION';
    case 'FACTURE':
    case 'FACTURE_ACOMPTE':
    case 'AVOIR':
      return '03_J2_FACTURES';
    case 'BON_COMMANDE':
      return '04_J3_BONS_COMMANDE';
    case 'RECU':
      return '05_J4_PAIEMENTS';
    case 'CONTRAT':
      return '06_J5_CONTRATS';
    case 'BON_LIVRAISON':
    case 'BON_PARUTION':
      return '10_LIVRAISON_CLOTURE';
    default:
      return '01_FICHE_COMMANDE';
  }
}

/**
 * Vérifie la Règle STK-03 : tout écart d'inventaire non nul exige un motif explicite.
 */
export function validateInventoryCounts(
  lignes: InventorySession['lignes'],
  counts: Record<string, { physique: number; motif?: string }>
): { valid: boolean; missingDesignations: string[] } {
  const missingDesignations: string[] = [];
  for (const ligne of lignes) {
    const entry = counts[ligne.articleId];
    const physique = entry?.physique ?? ligne.quantitePhysique;
    const ecart = physique - ligne.quantiteTheorique;
    const motif = (entry?.motif ?? ligne.motifEcart ?? '').trim();
    if (ecart !== 0 && !motif) {
      missingDesignations.push(ligne.designation);
    }
  }
  return {
    valid: missingDesignations.length === 0,
    missingDesignations,
  };
}

/**
 * Vérifie si un profil a accès à un module et filtre les commandes selon les règles RLS (chapitre 4.2 & 7.5).
 * Architecture par compartiments : l'Agence voit tout ; chaque unité voit son périmètre.
 */
export function getAccessibleModulesForRole(role: UserRole, unite?: string): ModuleId[] {
  switch (role) {
    case 'directrice':
    case 'administrateur':
      // Tour de contrôle : vue panoramique sur toutes les unités
      return ['dashboard', 'crm', 'commandes', 'documents', 'finances', 'stocks', 'rh', 'assistante', 'administration', 'production', 'media', 'nettoyage', 'vente_location', 'performance', 'messagerie'];
    case 'assistante':
      return ['dashboard', 'crm', 'commandes', 'documents', 'stocks', 'assistante', 'messagerie'];
    case 'commercial':
      // Section commerciale de l'Agence : vue panoramique sur les projets de toutes les unités
      return ['dashboard', 'crm', 'commandes', 'documents', 'assistante', 'performance', 'messagerie'];
    case 'comptabilite':
      // Section finance de l'Agence : confluence des finances de toutes les unités
      return ['dashboard', 'commandes', 'documents', 'finances', 'stocks', 'rh', 'assistante', 'performance', 'messagerie'];
    case 'resp_agence':
      // Unité Agence de Communication : conseil, stratégie, gestion d'image
      return ['dashboard', 'crm', 'commandes', 'documents', 'performance', 'messagerie'];
    case 'rh':
      return ['dashboard', 'rh', 'messagerie'];
    case 'chef_pole':
      return ['dashboard', 'commandes', 'production', 'stocks', 'performance', 'messagerie'];
    case 'executant':
      return ['dashboard', 'commandes', 'production', 'messagerie'];
    case 'resp_media':
      // L'unité Média suit les commandes web converties via le chemin unique
      // + stocks de son compartiment (la matrice d'actions lui permet d'écrire)
      return ['dashboard', 'commandes', 'media', 'stocks', 'performance', 'messagerie'];
    case 'resp_nettoyage':
      return ['dashboard', 'commandes', 'nettoyage', 'stocks', 'performance', 'messagerie'];
    case 'resp_vente':
      return ['dashboard', 'commandes', 'vente_location', 'stocks', 'performance', 'messagerie'];
    case 'operateur': {
      const uniteModule: ModuleId =
        unite === 'media' ? 'media' : unite === 'nettoyage' ? 'nettoyage' : unite === 'vente_location' ? 'vente_location' : 'production';
      return ['dashboard', uniteModule, 'messagerie'];
    }
    default:
      return ['dashboard'];
  }
}

export function filterOrdersByRLS(orders: Order[], user: UserAccount): Order[] {
  if (
    user.role === 'directrice' ||
    user.role === 'administrateur' ||
    user.role === 'assistante' ||
    user.role === 'comptabilite' ||
    user.role === 'commercial'
  ) {
    return orders;
  }
  if (user.role === 'chef_pole') {
    return orders.filter((o) => !user.pole || o.poleId === user.pole);
  }
  if (user.role === 'executant') {
    return orders.filter(
      (o) => (!user.pole || o.poleId === user.pole) && (!o.executantAssigne || o.executantAssigne === user.nom || o.statut === 'PRÊTE À EXÉCUTER' || o.statut === 'EN EXÉCUTION')
    );
  }
  if (user.role === 'operateur') {
    const unite = user.unite ?? 'production';
    const poles = unite === 'production' ? ['impression'] : unite === 'media' ? ['presse', 'magazine'] : [];
    return orders.filter(
      (o) =>
        poles.includes(o.poleId) &&
        (!o.executantAssigne || o.executantAssigne === user.nom || o.statut === 'PRÊTE À EXÉCUTER' || o.statut === 'EN EXÉCUTION')
    );
  }
  // Responsables d'unités : leurs commandes de compartiment, montants complets
  if (user.role === 'resp_media') {
    return orders.filter((o) => ['presse', 'magazine', 'web'].includes(o.poleId));
  }
  if (user.role === 'resp_agence') {
    return orders.filter((o) => ['strategie_commercial', 'evenementiel'].includes(o.poleId));
  }
  return [];
}

/**
 * Retourne la couleur sémantique constante pour chaque statut normalisé (Exigence E10).
 */
export function getOrderStatusBadgeClasses(statut: OrderStatus): {
  bg: string;
  text: string;
  dot: string;
} {
  switch (statut) {
    case 'CLÔTURÉE':
    case 'LIVRÉE':
      return { bg: 'bg-emerald-50 border-emerald-200', text: 'text-emerald-800', dot: 'bg-emerald-600' };
    case 'EN EXÉCUTION':
    case 'PRÊTE À EXÉCUTER':
      return { bg: 'bg-sky-50 border-sky-200', text: 'text-sky-800', dot: 'bg-sky-600' };
    case 'EN VALIDATION':
    case 'À CONFIRMER':
    case 'EN PRÉPARATION':
      return { bg: 'bg-amber-50 border-amber-200', text: 'text-amber-800', dot: 'bg-amber-600' };
    case 'ENREGISTRÉE':
    case 'BROUILLON':
      return { bg: 'bg-slate-100 border-slate-200', text: 'text-slate-700', dot: 'bg-slate-500' };
    case 'ANNULÉE':
    case 'PERDUE':
      return { bg: 'bg-rose-50 border-rose-200', text: 'text-rose-800', dot: 'bg-rose-600' };
    default:
      return { bg: 'bg-slate-100 border-slate-200', text: 'text-slate-700', dot: 'bg-slate-500' };
  }
}

/**
 * Vérifie si la clôture d'une commande est autorisée (chapitre 5.6 & CMD-06).
 */
export function checkClosureReadiness(order: Order): {
  ready: boolean;
  missingItems: string[];
} {
  const missingItems: string[] = [];
  const executionRate = calculateExecutionRate(order.etapesExecution);
  if (executionRate < 100) {
    missingItems.push(`Taux d'exécution à ${executionRate} % (100 % requis)`);
  }
  const netAmount = Math.round(order.montantDevis * (1 - (order.remisePourcent || 0) / 100));
  if (order.montantEncaisse < netAmount) {
    missingItems.push(`Reste à encaisser : ${formatGNF(netAmount - order.montantEncaisse)}`);
  }
  const hasDeliveryNote = order.fichiersDrive.some((f) => f.sousDossier === '10_LIVRAISON_CLOTURE');
  if (!hasDeliveryNote) {
    missingItems.push('Bon de livraison émargé ou PV manquant dans 10_LIVRAISON_CLOTURE/');
  }
  if (!areRequiredJalonsValidated(order.jalons) && !order.derogationActive) {
    missingItems.push('Jalons obligatoires non complets');
  }
  return {
    ready: missingItems.length === 0,
    missingItems,
  };
}

export const EXPENSE_NATURE_META: Record<
  ExpenseNature,
  {
    label: string;
    shortLabel: string;
    description: string;
    sousCategories: string[];
  }
> = {
  PROJET: {
    label: 'Dépense spécifique projet',
    shortLabel: 'Projets',
    description: 'Coûts engagés directement pour exécuter une ou plusieurs commandes clients (dispatching exact ou ventilé).',
    sousCategories: [
      'Sous-traitance impression & finition',
      'Location salle, chapiteau & sono',
      'Prestation terrain & cachet événement',
      'Transport, coursier & livraison client',
      'Achat matière spécifique commande',
      'Autre dépense projet',
    ],
  },
  PRESTATAIRE_PONCTUEL: {
    label: 'Prestataire ponctuel (Hors projet / Support)',
    shortLabel: 'Prestataires ponctuels',
    description: 'Interventions ponctuelles de prestataires externes ou sous-traitants (peut aussi être dispatchée sur projet).',
    sousCategories: [
      'Maintenance informatique & réseau',
      'Électricien, plombier & travaux locaux',
      'Audit, conseil juridique ou comptable',
      'Coursier externe & logistique',
      'Nettoyage & sécurité ponctuelle',
      'Autre prestation ponctuelle',
    ],
  },
  MASSE_SALARIALE: {
    label: 'Masse salariale & RH',
    shortLabel: 'Masse salariale',
    description: 'Salaires mensuels, primes, avances sur salaire et charges sociales du personnel CONCAM.',
    sousCategories: [
      'Salaires nets mensuels',
      'Primes & commissions',
      'Avance sur salaire',
      'Charges sociales & impôts (CNSS / RTS)',
      'Indemnité transport / mission',
    ],
  },
  RECURRENTE: {
    label: 'Charge fixe récurrente',
    shortLabel: 'Charges récurrentes',
    description: 'Frais fixes périodiques de fonctionnement (loyer, EDG, SEG, internet, abonnements).',
    sousCategories: [
      'Loyer bureaux & ateliers',
      'Électricité (EDG) & Eau (SEG)',
      'Internet fibre & Téléphonie',
      'Carburant groupe électrogène',
      'Abonnements logiciels & cloud',
      'Entretien & gardiennage mensuel',
    ],
  },
  AGENCE_PONCTUELLE: {
    label: "Dépense ponctuelle d'agence",
    shortLabel: 'Agence ponctuelle',
    description: 'Achats et frais généraux non rattachés à une commande précise.',
    sousCategories: [
      'Fournitures & papeterie bureau',
      'Carburant & déplacements prospection',
      'Réparation matériel / imprimante',
      'Frais bancaires & Mobile Money',
      'Impôts, patente & timbres fiscaux',
      'Accueil client & prospection commerciale',
    ],
  },
};

export const DEFAULT_RECURRING_PRESETS: Array<Omit<RecurringChargeTemplate, 'id' | 'payeCeMois'>> = [
  {
    poste: 'Loyer bureaux & atelier Kaloum',
    categorieCharge: 'Loyer bureaux & ateliers',
    periodicite: 'Mensuelle',
    montantPrevisionnel: 6500000,
    fournisseur: 'Bailleur Kaloum',
    modePaiement: 'Virement bancaire',
    pieceAttendue: 'Quittance de loyer',
  },
  {
    poste: 'Électricité (EDG) & Eau (SEG)',
    categorieCharge: 'Électricité (EDG) & Eau (SEG)',
    periodicite: 'Mensuelle',
    montantPrevisionnel: 1200000,
    fournisseur: 'EDG / SEG Conakry',
    modePaiement: 'Orange Money',
    pieceAttendue: 'Facture EDG / Reçu',
  },
  {
    poste: 'Internet Fibre & Téléphonie Pro',
    categorieCharge: 'Internet fibre & Téléphonie',
    periodicite: 'Mensuelle',
    montantPrevisionnel: 850000,
    fournisseur: 'Orange Guinée / MouNa',
    modePaiement: 'Orange Money',
    pieceAttendue: 'Facture opérateur',
  },
  {
    poste: 'Carburant groupe électrogène',
    categorieCharge: 'Carburant groupe électrogène',
    periodicite: 'Mensuelle',
    montantPrevisionnel: 1500000,
    fournisseur: 'Station Total Kaloum',
    modePaiement: 'Espèces',
    pieceAttendue: 'Ticket / Bon carburant',
  },
  {
    poste: 'Abonnements logiciels & Google Workspace',
    categorieCharge: 'Abonnements logiciels & cloud',
    periodicite: 'Mensuelle',
    montantPrevisionnel: 600000,
    fournisseur: 'Google / Adobe',
    modePaiement: 'Virement bancaire',
    pieceAttendue: 'Facture PDF',
  },
];

export function inferExpenseNature(dep: Pick<Depense, 'nature' | 'categorie' | 'commandeId' | 'allocations'>): ExpenseNature {
  if (dep.nature) return dep.nature;
  if (dep.categorie === 'Projet' || (dep.allocations && dep.allocations.length > 0) || Boolean(dep.commandeId)) {
    return 'PROJET';
  }
  if (dep.categorie === 'Récurrente') return 'RECURRENTE';
  return 'AGENCE_PONCTUELLE';
}

export function getExpenseAllocationForOrder(
  dep: Pick<Depense, 'commandeId' | 'allocations' | 'montantReel'>,
  commandeId: string
): number {
  if (dep.allocations && dep.allocations.length > 0) {
    return dep.allocations
      .filter((a) => a.commandeId === commandeId)
      .reduce((sum, a) => sum + (a.montant || 0), 0);
  }
  return dep.commandeId === commandeId ? dep.montantReel || 0 : 0;
}

export function getTotalAllocatedToProjects(
  dep: Pick<Depense, 'commandeId' | 'allocations' | 'montantReel'>
): number {
  if (dep.allocations && dep.allocations.length > 0) {
    return dep.allocations.reduce((sum, a) => sum + (a.montant || 0), 0);
  }
  return dep.commandeId ? dep.montantReel || 0 : 0;
}

export function normalizeEvenAllocations(commandeIds: string[], totalMontant: number): ExpenseAllocation[] {
  if (commandeIds.length === 0 || totalMontant <= 0) return [];
  const base = Math.floor(totalMontant / commandeIds.length);
  const remainder = totalMontant - base * commandeIds.length;
  return commandeIds.map((id, idx) => {
    const montant = base + (idx === 0 ? remainder : 0);
    return {
      commandeId: id,
      montant,
      pourcentage: Math.round((montant / totalMontant) * 100),
    };
  });
}

export interface ProjectFinanceBreakdown {
  baseRevenu: number;
  encaisse: number;
  resteAEncaisser: number;
  depensesDirectesEtDispatchees: number;
  depensesEnAttente: number;
  coutMissionsExternes: number;
  coutMatiereStock: number;
  coutTotal: number;
  margeBrute: number;
  tauxMarge: number;
}

export function computeDispatchedProjectFinance(
  order: Order,
  depenses: Depense[],
  missions: ProviderMission[]
): ProjectFinanceBreakdown {
  const netDevis = Math.round(order.montantDevis * (1 - (order.remisePourcent || 0) / 100));
  const baseRevenu = order.montantFacture > 0 ? order.montantFacture : netDevis;
  const resteAEncaisser = Math.max(0, netDevis - order.montantEncaisse);

  let depensesDirectesEtDispatchees = 0;
  let depensesEnAttente = 0;
  for (const d of depenses) {
    if (d.statut === 'Refusée') continue;
    const alloc = getExpenseAllocationForOrder(d, order.id);
    if (alloc <= 0) continue;
    if (d.statut === 'Approuvée Directrice' || d.statut === 'Payée') {
      depensesDirectesEtDispatchees += alloc;
    } else {
      depensesEnAttente += alloc;
    }
  }

  const coutMissionsExternes = missions
    .filter((m) => m.commandeId === order.id && (m.statut === 'VALIDÉE' || m.statut === 'PAYÉE'))
    .reduce((sum, m) => sum + (m.montantNegocie || 0), 0);

  const coutMatiereStock = order.coutMatiere || 0;
  const coutTotal = depensesDirectesEtDispatchees + coutMissionsExternes + coutMatiereStock;
  const margeBrute = baseRevenu - coutTotal;
  const tauxMarge = baseRevenu > 0 ? Math.round((margeBrute / baseRevenu) * 100) : 0;

  return {
    baseRevenu,
    encaisse: order.montantEncaisse || 0,
    resteAEncaisser,
    depensesDirectesEtDispatchees,
    depensesEnAttente,
    coutMissionsExternes,
    coutMatiereStock,
    coutTotal,
    margeBrute,
    tauxMarge,
  };
}

export interface GlobalFinanceSummary {
  totalEntrees: number;
  caisseEspeces: number;
  totalResteAEncaisser: number;
  totalChargesRecurrentesPayees: number;
  totalChargesRecurrentesPrevisionnel: number;
  totalMasseSalarialeVersee: number;
  masseSalarialePrevueMois: number;
  totalPrestatairesPonctuelsHorsProjet: number;
  totalAgencePonctuelle: number;
  totalCoutsProjets: number;
  totalDepensesEnAttenteValidation: number;
  totalSortiesValidees: number;
  soldeNetTresorerie: number;
  margeBruteCumuleeProjets: number;
}

export function computeGlobalFinanceSummary(params: {
  orders: Order[];
  encaissements: Encaissement[];
  depenses: Depense[];
  recurringCharges: RecurringChargeTemplate[];
  employees: Employee[];
  missions: ProviderMission[];
}): GlobalFinanceSummary {
  const { orders, encaissements, depenses, recurringCharges, employees, missions } = params;

  const totalEntrees = encaissements.reduce((s, e) => s + (e.montant || 0), 0);
  const caisseEspeces = encaissements
    .filter((e) => e.mode === 'Espèces')
    .reduce((s, e) => s + (e.montant || 0), 0);

  const totalResteAEncaisser = orders
    .filter((o) => o.statut !== 'ANNULÉE' && o.statut !== 'PERDUE')
    .reduce((sum, o) => {
      const net = Math.round(o.montantDevis * (1 - (o.remisePourcent || 0) / 100));
      return sum + Math.max(0, net - o.montantEncaisse);
    }, 0);

  const totalChargesRecurrentesPrevisionnel = recurringCharges.reduce(
    (s, c) => s + (c.montantPrevisionnel || 0),
    0
  );
  const recurringTemplatePaid = recurringCharges.reduce(
    (s, c) => s + (c.payeCeMois ? c.montantPayeCeMois || c.montantPrevisionnel : 0),
    0
  );

  const masseSalarialePrevueMois = employees
    .filter((e) => e.actif)
    .reduce((s, e) => s + Math.max(0, (e.salaireBaseGNF || 0) + (e.primesMoisGNF || 0) - (e.avancesMoisGNF || 0)), 0);

  let depensesRecurrentesLog = 0;
  let totalMasseSalarialeVersee = 0;
  let totalPrestatairesPonctuelsHorsProjet = 0;
  let totalAgencePonctuelle = 0;
  let totalDepensesProjetsValidees = 0;
  let totalDepensesEnAttenteValidation = 0;

  for (const d of depenses) {
    if (d.statut === 'Refusée') continue;
    const nature = inferExpenseNature(d);
    const allocatedPart = getTotalAllocatedToProjects(d);
    const unallocatedPart = Math.max(0, (d.montantReel || 0) - allocatedPart);
    const isEffective = d.statut === 'Approuvée Directrice' || d.statut === 'Payée';

    if (!isEffective) {
      totalDepensesEnAttenteValidation += d.montantReel || 0;
      continue;
    }

    totalDepensesProjetsValidees += allocatedPart;

    if (nature === 'MASSE_SALARIALE') {
      totalMasseSalarialeVersee += unallocatedPart;
    } else if (nature === 'RECURRENTE') {
      depensesRecurrentesLog += unallocatedPart;
    } else if (nature === 'PRESTATAIRE_PONCTUEL') {
      totalPrestatairesPonctuelsHorsProjet += unallocatedPart;
    } else if (nature === 'AGENCE_PONCTUELLE') {
      totalAgencePonctuelle += unallocatedPart;
    } else if (unallocatedPart > 0) {
      totalAgencePonctuelle += unallocatedPart;
    }
  }

  const totalChargesRecurrentesPayees = recurringTemplatePaid + depensesRecurrentesLog;

  const totalMissionsProjets = missions
    .filter((m) => m.statut === 'VALIDÉE' || m.statut === 'PAYÉE')
    .reduce((s, m) => s + (m.montantNegocie || 0), 0);

  const totalMatiereProjets = orders.reduce((s, o) => s + (o.coutMatiere || 0), 0);
  const totalCoutsProjets = totalDepensesProjetsValidees + totalMissionsProjets + totalMatiereProjets;

  const totalSortiesValidees =
    totalChargesRecurrentesPayees +
    totalMasseSalarialeVersee +
    totalPrestatairesPonctuelsHorsProjet +
    totalAgencePonctuelle +
    totalCoutsProjets;

  const soldeNetTresorerie = totalEntrees - totalSortiesValidees;

  const margeBruteCumuleeProjets = orders
    .filter((o) => o.statut !== 'ANNULÉE' && o.statut !== 'PERDUE')
    .reduce((sum, o) => sum + computeDispatchedProjectFinance(o, depenses, missions).margeBrute, 0);

  return {
    totalEntrees,
    caisseEspeces,
    totalResteAEncaisser,
    totalChargesRecurrentesPayees,
    totalChargesRecurrentesPrevisionnel,
    totalMasseSalarialeVersee,
    masseSalarialePrevueMois,
    totalPrestatairesPonctuelsHorsProjet,
    totalAgencePonctuelle,
    totalCoutsProjets,
    totalDepensesEnAttenteValidation,
    totalSortiesValidees,
    soldeNetTresorerie,
    margeBruteCumuleeProjets,
  };
}

