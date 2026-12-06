import type {
  AgendaEvent,
  Client,
  CommercialDocument,
  DelegatedTask,
  Depense,
  Employee,
  InventorySession,
  MailRecord,
  ModuleId,
  Order,
  PendingApproval,
  ProviderMission,
  RecurringChargeTemplate,
  StockArticle,
  UserAccount,
  UserRole,
} from '../types/concam';
import {
  areRequiredJalonsValidated,
  calculateExecutionRate,
  checkClosureReadiness,
  filterOrdersByRLS,
  formatGNF,
  getAccessibleModulesForRole,
  getDaysUntilDate,
} from './businessRules';

export type PriorityTier = 'DEPASSE' | 'URGENT' | 'DANS_LES_TEMPS' | 'POUR_APRES';

export interface PriorityItem {
  id: string;
  tier: PriorityTier;
  categorie:
    | 'Dérogation'
    | 'Commande'
    | 'Validation'
    | 'Facture'
    | 'Tâche'
    | 'Agenda'
    | 'Stock'
    | 'Inventaire'
    | 'RH'
    | 'Prestataire'
    | 'Charge récurrente'
    | 'Courrier';
  titre: string;
  details: string;
  echeanceLabel: string;
  joursRestants: number | null;
  actionLabel: string;
  targetModule: ModuleId;
  targetOrderId?: string;
  targetClientId?: string;
  severityScore: number;
}

export interface PriorityFeedResult {
  items: PriorityItem[];
  countsByTier: Record<PriorityTier, number>;
}

export interface PriorityStateSnapshot {
  clients: Client[];
  orders: Order[];
  documents: CommercialDocument[];
  pendingApprovals: PendingApproval[];
  tasks: DelegatedTask[];
  agenda: AgendaEvent[];
  recurringCharges: RecurringChargeTemplate[];
  stockArticles: StockArticle[];
  inventories: InventorySession[];
  employees: Employee[];
  missions: ProviderMission[];
  mailRecords: MailRecord[];
  depenses: Depense[];
}

export const PRIORITY_TIER_META: Record<
  PriorityTier,
  {
    label: string;
    shortLabel: string;
    description: string;
  }
> = {
  DEPASSE: {
    label: 'Dépassé · À rattraper immédiatement',
    shortLabel: 'Dépassé',
    description: 'Échéances déjà passées, factures en retard ou dérogations actives à régulariser.',
  },
  URGENT: {
    label: "Urgent · À faire aujourd'hui (0–2 j)",
    shortLabel: 'Urgent',
    description: 'Actions dues aujourd’hui ou sous 48 h, validations en attente et ruptures critiques.',
  },
  DANS_LES_TEMPS: {
    label: 'Dans les temps · À planifier (3–7 j)',
    shortLabel: 'Dans les temps',
    description: 'Dossiers et tâches en bonne voie dans les 3 à 7 prochains jours.',
  },
  POUR_APRES: {
    label: 'Pour après · Horizon (> 7 j)',
    shortLabel: 'Pour après',
    description: 'Échéances à plus d’une semaine à garder en visibilité.',
  },
};

function classifyByDays(days: number | null, fallbackTier: PriorityTier = 'DANS_LES_TEMPS'): PriorityTier {
  if (days === null) return fallbackTier;
  if (days < 0) return 'DEPASSE';
  if (days <= 2) return 'URGENT';
  if (days <= 7) return 'DANS_LES_TEMPS';
  return 'POUR_APRES';
}

function formatDaysDeltaLabel(days: number | null, rawDate?: string): string {
  if (days === null) return rawDate || 'Sans échéance';
  if (days < 0) return `Retard ${Math.abs(days)} j (${rawDate})`;
  if (days === 0) return `Aujourd'hui (${rawDate})`;
  if (days === 1) return `Demain (${rawDate})`;
  return `Dans ${days} j (${rawDate})`;
}

export function buildPriorityFeed(
  state: PriorityStateSnapshot,
  currentUser: UserAccount,
  referenceDate: Date = new Date()
): PriorityFeedResult {
  const items: PriorityItem[] = [];
  const accessible = getAccessibleModulesForRole(currentUser.role);
  const visibleOrders = filterOrdersByRLS(state.orders, currentUser);

  // 1. Commandes actives (RLS-filtrées)
  for (const order of visibleOrders) {
    if (order.statut === 'CLÔTURÉE' || order.statut === 'ANNULÉE' || order.statut === 'PERDUE') {
      continue;
    }
    const deadlineTarget = order.deadlineInterne || order.deadlineClient;
    const days = getDaysUntilDate(deadlineTarget, referenceDate);
    const execRate = calculateExecutionRate(order.etapesExecution);

    // Dérogation active -> toujours DÉPASSÉ (à régulariser)
    if (order.derogationActive) {
      items.push({
        id: `PRIO-DEROG-${order.id}`,
        tier: 'DEPASSE',
        categorie: 'Dérogation',
        titre: `Régulariser dérogation V2 : ${order.id} (${order.clientNom})`,
        details: `${order.titre} — ${order.motifDerogation || 'Jalons incomplets à régulariser'}`,
        echeanceLabel: formatDaysDeltaLabel(days, deadlineTarget),
        joursRestants: days,
        actionLabel: 'Régulariser',
        targetModule: 'commandes',
        targetOrderId: order.id,
        severityScore: 1000 + (days !== null && days < 0 ? Math.abs(days) : 0),
      });
      continue;
    }

    let tier = classifyByDays(days, 'DANS_LES_TEMPS');
    if (order.enRetard && tier !== 'DEPASSE') {
      tier = 'DEPASSE';
    }
    // Commande prête à exécuter ou à confirmer depuis bientôt -> au moins URGENT si 0..2j ou si 100% prêt à livrer/clôturer
    if (tier !== 'DEPASSE' && (order.statut === 'À CONFIRMER' || order.statut === 'LIVRÉE')) {
      tier = 'URGENT';
    }

    const nextHint =
      order.statut === 'EN VALIDATION'
        ? 'Valider les jalons obligatoires'
        : order.statut === 'PRÊTE À EXÉCUTER'
        ? "Lancer l'exécution dans le pôle"
        : order.statut === 'EN EXÉCUTION'
        ? `Avancement ${execRate} % — confirmer les étapes`
        : order.statut === 'À CONFIRMER'
        ? 'Contrôle qualité 100 % — confirmer la livraison'
        : 'Archiver BL et clôturer la commande';

    items.push({
      id: `PRIO-ORD-${order.id}`,
      tier,
      categorie: 'Commande',
      titre: `${order.id} · ${order.titre}`,
      details: `${order.clientNom} · Statut : ${order.statut} · ${nextHint}`,
      echeanceLabel: formatDaysDeltaLabel(days, deadlineTarget),
      joursRestants: days,
      actionLabel: 'Ouvrir',
      targetModule: 'commandes',
      targetOrderId: order.id,
      severityScore:
        (tier === 'DEPASSE' ? 850 : tier === 'URGENT' ? 600 : tier === 'DANS_LES_TEMPS' ? 300 : 100) +
        (days !== null ? Math.max(-30, Math.min(30, -days)) : 0),
    });
  }

  // 2. Validations Direction en attente (Directrice)
  if (currentUser.role === 'directrice') {
    for (const appr of state.pendingApprovals) {
      if (appr.statut !== 'En attente') continue;
      const days = getDaysUntilDate(appr.dateDemande.slice(0, 10), referenceDate);
      const isDelayed = days !== null && days <= -2;
      const tier: PriorityTier = isDelayed ? 'DEPASSE' : 'URGENT';
      items.push({
        id: `PRIO-APPR-${appr.id}`,
        tier,
        categorie: 'Validation',
        titre: `Validation requise : ${appr.titre}`,
        details: `${appr.type} · Demandé par ${appr.demandeur}`,
        echeanceLabel: isDelayed ? `En attente depuis ${Math.abs(days!)} j` : `Demandé le ${appr.dateDemande.slice(0, 10)}`,
        joursRestants: days,
        actionLabel: appr.commandeId ? 'Voir dossier' : 'Arbitrer',
        targetModule: appr.commandeId ? 'commandes' : 'dashboard',
        targetOrderId: appr.commandeId,
        severityScore: isDelayed ? 920 : 720,
      });
    }
  }

  // 3. Factures impayées / envoyées (Finances / Documents)
  if (accessible.includes('documents') || accessible.includes('finances')) {
    for (const doc of state.documents) {
      if (
        (doc.type === 'FACTURE' || doc.type === 'FACTURE_ACOMPTE') &&
        (doc.statut === 'IMPAYÉ' || doc.statut === 'ENVOYÉ')
      ) {
        const days = getDaysUntilDate(doc.dateEcheance, referenceDate);
        const tier = doc.statut === 'IMPAYÉ' && (days === null || days < 0) ? 'DEPASSE' : classifyByDays(days, 'URGENT');
        items.push({
          id: `PRIO-DOC-${doc.id}`,
          tier,
          categorie: 'Facture',
          titre: `Facture ${doc.numero} (${doc.clientNom}) — ${formatGNF(doc.montantTTC)}`,
          details: `${doc.commandeId} · Statut : ${doc.statut} · ${doc.relancesEnvoyees} relance(s)`,
          echeanceLabel: formatDaysDeltaLabel(days, doc.dateEcheance || doc.dateEmission),
          joursRestants: days,
          actionLabel: 'Encaisser',
          targetModule: accessible.includes('finances') ? 'finances' : 'documents',
          targetOrderId: doc.commandeId,
          severityScore: tier === 'DEPASSE' ? 880 : 620,
        });
      }
    }
  }

  // 4. Charges récurrentes & Dépenses en attente (Finances)
  if (accessible.includes('finances')) {
    for (const ch of state.recurringCharges) {
      if (ch.payeCeMois) continue;
      items.push({
        id: `PRIO-REC-${ch.id}`,
        tier: 'DANS_LES_TEMPS',
        categorie: 'Charge récurrente',
        titre: `Charge mensuelle à régler : ${ch.poste}`,
        details: `${ch.fournisseur} · ${formatGNF(ch.montantPrevisionnel)} (${ch.periodicite})`,
        echeanceLabel: 'Échéance du mois en cours',
        joursRestants: 5,
        actionLabel: 'Payer',
        targetModule: 'finances',
        severityScore: 340,
      });
    }

    for (const dep of state.depenses) {
      if (dep.statut === 'Demandée' || dep.statut === 'Validée Comptabilité') {
        items.push({
          id: `PRIO-DEP-${dep.id}`,
          tier: dep.statut === 'Validée Comptabilité' ? 'URGENT' : 'DANS_LES_TEMPS',
          categorie: 'Validation',
          titre: `Dépense « ${dep.poste} » (${formatGNF(dep.montantReel)})`,
          details: `${dep.fournisseur} · Statut : ${dep.statut}`,
          echeanceLabel: dep.date,
          joursRestants: 1,
          actionLabel: 'Traiter',
          targetModule: 'finances',
          severityScore: dep.statut === 'Validée Comptabilité' ? 580 : 320,
        });
      } else if (dep.statut === 'Approuvée Directrice') {
        items.push({
          id: `PRIO-DEP-${dep.id}`,
          tier: 'DANS_LES_TEMPS',
          categorie: 'Validation',
          titre: `À décaisser : « ${dep.poste} » (${formatGNF(dep.montantReel)})`,
          details: `${dep.fournisseur} · Approuvée Directrice, règlement à confirmer`,
          echeanceLabel: dep.date,
          joursRestants: 3,
          actionLabel: 'Décaisser',
          targetModule: 'finances',
          severityScore: 250,
        });
      }
    }
  }

  // 5. Stocks sous seuil critique & Inventaires à valider
  if (accessible.includes('stocks')) {
    for (const art of state.stockArticles) {
      if (art.quantiteActuelle <= art.seuilMini) {
        const isZero = art.quantiteActuelle === 0;
        items.push({
          id: `PRIO-STK-${art.id}`,
          tier: isZero ? 'DEPASSE' : 'URGENT',
          categorie: 'Stock',
          titre: `Réapprovisionner : ${art.designation}`,
          details: `Stock actuel : ${art.quantiteActuelle} ${art.unite}(s) ≤ seuil mini (${art.seuilMini})`,
          echeanceLabel: isZero ? 'Rupture totale' : 'Sous seuil critique',
          joursRestants: isZero ? -1 : 0,
          actionLabel: 'Mouvement stock',
          targetModule: 'stocks',
          severityScore: isZero ? 940 : 680,
        });
      }
    }
    for (const inv of state.inventories) {
      if (inv.statut !== 'Validé') {
        items.push({
          id: `PRIO-INV-${inv.id}`,
          tier: 'URGENT',
          categorie: 'Inventaire',
          titre: `Inventaire ${inv.cycle} ${inv.id} (${inv.statut})`,
          details: `Saisi par ${inv.responsableSaisie} · ${inv.lignes.length} article(s)`,
          echeanceLabel: inv.date,
          joursRestants: 0,
          actionLabel: 'Contrôler',
          targetModule: 'stocks',
          severityScore: 640,
        });
      }
    }
  }

  // 6. RH : Échéances contrats & Missions prestataires
  if (accessible.includes('rh')) {
    for (const emp of state.employees) {
      if (!emp.actif || !emp.dateEcheance) continue;
      const days = getDaysUntilDate(emp.dateEcheance, referenceDate);
      const effectiveDays = days !== null ? days : emp.joursAvantEcheance ?? null;
      if (effectiveDays === null) continue;
      const tier: PriorityTier =
        effectiveDays < 0
          ? 'DEPASSE'
          : effectiveDays <= 15
          ? 'URGENT'
          : effectiveDays <= 30
          ? 'DANS_LES_TEMPS'
          : 'POUR_APRES';
      items.push({
        id: `PRIO-RH-${emp.id}`,
        tier,
        categorie: 'RH',
        titre: `Échéance contrat ${emp.typeContrat} : ${emp.nom}`,
        details: `${emp.poste} (${emp.poleLabel})`,
        echeanceLabel: formatDaysDeltaLabel(effectiveDays, emp.dateEcheance),
        joursRestants: effectiveDays,
        actionLabel: 'Gérer contrat',
        targetModule: 'rh',
        severityScore: tier === 'DEPASSE' ? 910 : tier === 'URGENT' ? 670 : 280,
      });
    }

    for (const mis of state.missions) {
      if (mis.statut === 'PAYÉE') continue;
      const days = getDaysUntilDate(mis.deadline, referenceDate);
      const tier = classifyByDays(days, 'DANS_LES_TEMPS');
      items.push({
        id: `PRIO-MIS-${mis.id}`,
        tier,
        categorie: 'Prestataire',
        titre: `Mission ${mis.prestataireNom} — ${mis.commandeId}`,
        details: `${mis.intitule} · ${formatGNF(mis.montantNegocie)} · Statut : ${mis.statut}`,
        echeanceLabel: formatDaysDeltaLabel(days, mis.deadline),
        joursRestants: days,
        actionLabel: 'Suivre mission',
        targetModule: 'rh',
        severityScore: tier === 'DEPASSE' ? 830 : tier === 'URGENT' ? 590 : 260,
      });
    }
  }

  // 7. Assistante : Tâches déléguées, Agenda & Courriers en cours
  if (accessible.includes('assistante')) {
    for (const t of state.tasks) {
      if (t.statut === 'Faite' || t.statut === 'Annulée') continue;
      const days = getDaysUntilDate(t.echeance, referenceDate);
      let tier = classifyByDays(days, 'DANS_LES_TEMPS');
      if (t.priorite === 'Haute' && tier === 'DANS_LES_TEMPS') {
        tier = 'URGENT';
      }
      items.push({
        id: `PRIO-TSK-${t.id}`,
        tier,
        categorie: 'Tâche',
        titre: t.titre,
        details: `Assignée à ${t.assigneA}${t.commandeId ? ` · ${t.commandeId}` : ''}`,
        echeanceLabel: formatDaysDeltaLabel(days, t.echeance),
        joursRestants: days,
        actionLabel: 'Voir tâche',
        targetModule: 'assistante',
        targetOrderId: t.commandeId,
        severityScore: (tier === 'DEPASSE' ? 840 : tier === 'URGENT' ? 610 : 290) + (t.priorite === 'Haute' ? 40 : 0),
      });
    }

    for (const evt of state.agenda) {
      const days = getDaysUntilDate(evt.date, referenceDate);
      const tier = classifyByDays(days, 'POUR_APRES');
      items.push({
        id: `PRIO-AG-${evt.id}`,
        tier,
        categorie: 'Agenda',
        titre: `${evt.type} : ${evt.titre}`,
        details: `${evt.lieu} · ${evt.heure}${evt.clientNom ? ` · ${evt.clientNom}` : ''}`,
        echeanceLabel: formatDaysDeltaLabel(days, evt.date),
        joursRestants: days,
        actionLabel: 'Agenda',
        targetModule: 'assistante',
        severityScore: tier === 'DEPASSE' ? 790 : tier === 'URGENT' ? 560 : 240,
      });
    }

    for (const mail of state.mailRecords) {
      if (mail.statut !== 'En cours') continue;
      const days = getDaysUntilDate(mail.date, referenceDate);
      const tier: PriorityTier = days !== null && days < -1 ? 'DEPASSE' : 'URGENT';
      items.push({
        id: `PRIO-MAIL-${mail.id}`,
        tier,
        categorie: 'Courrier',
        titre: `Courrier ${mail.sens.toLowerCase()} à traiter : ${mail.tiers}`,
        details: mail.objet,
        echeanceLabel: formatDaysDeltaLabel(days, mail.date),
        joursRestants: days,
        actionLabel: 'Courrier',
        targetModule: 'assistante',
        severityScore: tier === 'DEPASSE' ? 810 : 570,
      });
    }
  }

  // Sort strictly by tier order then descending severityScore
  const tierRank: Record<PriorityTier, number> = {
    DEPASSE: 0,
    URGENT: 1,
    DANS_LES_TEMPS: 2,
    POUR_APRES: 3,
  };

  items.sort((a, b) => {
    const rankDiff = tierRank[a.tier] - tierRank[b.tier];
    if (rankDiff !== 0) return rankDiff;
    return b.severityScore - a.severityScore;
  });

  const countsByTier: Record<PriorityTier, number> = {
    DEPASSE: 0,
    URGENT: 0,
    DANS_LES_TEMPS: 0,
    POUR_APRES: 0,
  };
  for (const item of items) {
    countsByTier[item.tier] += 1;
  }

  return { items, countsByTier };
}

// ==================== ASSISTANT D'ORIENTATION PAS À PAS ====================

export interface WorkflowStepNode {
  stepNumber: number;
  label: string;
  done: boolean;
  current: boolean;
}

export interface WorkflowGuidanceResult {
  etapeActuelle: number;
  totalEtapes: number;
  titre: string;
  explicationSimple: string;
  profilResponsable: string;
  recommendedRole?: UserRole;
  prochaineActionLabel: string;
  actionType:
    | 'OPEN_NEW_CLIENT'
    | 'OPEN_NEW_ORDER'
    | 'OPEN_ORDER'
    | 'SWITCH_TO_MODULE'
    | 'OPEN_FINANCES_ENC'
    | 'CREATE_DEVIS'
    | 'CREATE_FACTURE'
    | 'LAUNCH_EXECUTION'
    | 'CONFIRM_NEXT_STEP'
    | 'CONFIRM_QUALITY'
    | 'CREATE_BL'
    | 'OPEN_CLOSURE'
    | 'NONE';
  targetModule: ModuleId;
  targetOrderId?: string;
  etapesParcours: WorkflowStepNode[];
}

export function getWorkflowGuidance(
  state: {
    clients: Client[];
    orders: Order[];
    documents: CommercialDocument[];
  },
  currentUser: UserAccount,
  context?: {
    activeModule?: ModuleId;
    selectedOrderId?: string | null;
  }
): WorkflowGuidanceResult {
  const buildNodes = (activeStep: number, allDone = false): WorkflowStepNode[] => {
    const labels = [
      '1. Client',
      '2. Commande',
      '3. Devis & Facture',
      '4. Paiement (J4)',
      '5. Exécution & Contrôle',
      '6. Livraison & Clôture',
    ];
    return labels.map((label, idx) => {
      const stepNumber = idx + 1;
      return {
        stepNumber,
        label,
        done: allDone || stepNumber < activeStep,
        current: !allDone && stepNumber === activeStep,
      };
    });
  };

  const accessible = getAccessibleModulesForRole(currentUser.role);
  const isExecutant = currentUser.role === 'executant';

  if (!accessible.includes('commandes')) {
    return {
      etapeActuelle: 1,
      totalEtapes: 6,
      titre: 'Espace RH & Prestataires',
      explicationSimple:
        'Votre profil accède au suivi du personnel, des présences, des échéances de contrats et du répertoire des prestataires externes.',
      profilResponsable: 'Responsable RH / Directrice',
      prochaineActionLabel: context?.activeModule === 'rh' ? 'Suivi RH actif' : 'Ouvrir le module RH',
      actionType: context?.activeModule === 'rh' ? 'NONE' : 'SWITCH_TO_MODULE',
      targetModule: 'rh',
      etapesParcours: buildNodes(1),
    };
  }

  if (!accessible.includes('crm') && state.orders.length === 0) {
    return {
      etapeActuelle: 5,
      totalEtapes: 6,
      titre: 'Aucune commande assignée sur votre pôle',
      explicationSimple:
        'Les dossiers clients et les commandes des autres pôles sont masqués par le cloisonnement (RLS). Consultez votre file de tâches ou contactez votre chef de pôle.',
      profilResponsable: isExecutant ? 'Exécutant' : 'Chef de pôle',
      prochaineActionLabel: context?.activeModule === 'commandes' ? 'Suivi du pôle actif' : 'Voir mon pôle',
      actionType: context?.activeModule === 'commandes' ? 'NONE' : 'SWITCH_TO_MODULE',
      targetModule: 'commandes',
      etapesParcours: buildNodes(5),
    };
  }

  // Cas 1 : Base vierge — aucun client
  if (state.clients.length === 0) {
    return {
      etapeActuelle: 1,
      totalEtapes: 6,
      titre: 'Étape 1 sur 6 : Créer votre premier client',
      explicationSimple:
        'Tout commence ici. Créez d’abord une fiche client dans le CRM (ou directement lors d’une nouvelle commande) : cela génère automatiquement son dossier Google Drive.',
      profilResponsable: 'Commercial / Assistante / Directrice',
      recommendedRole: ['commercial', 'assistante', 'directrice'].includes(currentUser.role)
        ? undefined
        : 'commercial',
      prochaineActionLabel: 'Créer mon premier client',
      actionType: 'OPEN_NEW_CLIENT',
      targetModule: 'crm',
      etapesParcours: buildNodes(1),
    };
  }

  // Cas 2 : Des clients existent, mais aucune commande
  if (state.orders.length === 0) {
    return {
      etapeActuelle: 2,
      totalEtapes: 6,
      titre: 'Étape 2 sur 6 : Enregistrer votre première commande',
      explicationSimple:
        'Parfait, votre client est prêt ! Enregistrez maintenant une commande en 5 petits écrans : le logiciel prépare automatiquement le pôle exécutant, les jalons et les 10 sous-dossiers Drive.',
      profilResponsable: 'Commercial / Assistante / Directrice',
      recommendedRole: ['commercial', 'assistante', 'directrice'].includes(currentUser.role)
        ? undefined
        : 'commercial',
      prochaineActionLabel: 'Enregistrer une commande',
      actionType: 'OPEN_NEW_ORDER',
      targetModule: 'commandes',
      etapesParcours: buildNodes(2),
    };
  }

  const visibleOrders = filterOrdersByRLS(state.orders, currentUser);
  if (visibleOrders.length === 0) {
    return {
      etapeActuelle: 5,
      totalEtapes: 6,
      titre: 'Aucune commande assignée sur votre pôle',
      explicationSimple:
        'Les commandes actives des autres pôles sont masquées par le cloisonnement (RLS). Consultez votre file de tâches ou contactez votre chef de pôle.',
      profilResponsable: 'Chef de pôle / Exécutant',
      prochaineActionLabel: 'Voir mon pôle',
      actionType: context?.activeModule === 'commandes' ? 'NONE' : 'SWITCH_TO_MODULE',
      targetModule: 'commandes',
      etapesParcours: buildNodes(5),
    };
  }

  // Identifier la commande active (celle sélectionnée dans les commandes visibles RLS ou la plus récente non clôturée)
  const selectedOrder = context?.selectedOrderId
    ? visibleOrders.find((o) => o.id === context.selectedOrderId)
    : undefined;
  const activeOrder =
    selectedOrder ||
    visibleOrders.find((o) => o.statut !== 'CLÔTURÉE' && o.statut !== 'ANNULÉE' && o.statut !== 'PERDUE') ||
    visibleOrders[0];

  if (activeOrder.statut === 'CLÔTURÉE') {
    return {
      etapeActuelle: 6,
      totalEtapes: 6,
      titre: `Parcours terminé sur ${activeOrder.id}`,
      explicationSimple:
        'Cette commande est livrée, encaissée à 100 % et clôturée avec enquête de satisfaction. Vous pouvez créer une nouvelle commande ou consulter les marges en Finances.',
      profilResponsable: 'Toute l’équipe',
      prochaineActionLabel: 'Nouvelle commande',
      actionType: 'OPEN_NEW_ORDER',
      targetModule: 'commandes',
      targetOrderId: activeOrder.id,
      etapesParcours: buildNodes(6, true),
    };
  }

  const j1 = activeOrder.jalons.find((j) => j.code === 'J1');
  const j2 = activeOrder.jalons.find((j) => j.code === 'J2');
  const j3 = activeOrder.jalons.find((j) => j.code === 'J3');
  const j4 = activeOrder.jalons.find((j) => j.code === 'J4');
  const j5 = activeOrder.jalons.find((j) => j.code === 'J5');

  const isSelectedOrderOpen = context?.activeModule === 'commandes' && context?.selectedOrderId === activeOrder.id;

  // Étape 3 : Devis (J1), Facture (J2), ou pièces obligatoires J3/J5 avant paiement
  if (j1 && j1.obligatoire && !j1.masque && j1.statut !== 'VALIDE') {
    const needDirectorDiscount = activeOrder.remisePourcent > 5 && !activeOrder.remiseValideeDirectrice;
    return {
      etapeActuelle: 3,
      totalEtapes: 6,
      titre: `Étape 3 sur 6 : Valider le Devis (J1) sur ${activeOrder.id}`,
      explicationSimple: needDirectorDiscount
        ? `La remise de ${activeOrder.remisePourcent} % dépasse 5 % : la Directrice doit approuver J1 (ou le devis) avant de passer à la facture.`
        : `Générez ou validez le devis (J1) sur le dossier ${activeOrder.id} pour confirmer la proposition commerciale au client.`,
      profilResponsable: needDirectorDiscount ? 'Directrice' : 'Commercial / Directrice',
      recommendedRole: needDirectorDiscount && currentUser.role !== 'directrice' ? 'directrice' : undefined,
      prochaineActionLabel: isSelectedOrderOpen ? 'Générer & valider Devis (J1)' : `Ouvrir ${activeOrder.id}`,
      actionType: isSelectedOrderOpen ? 'CREATE_DEVIS' : 'OPEN_ORDER',
      targetModule: 'commandes',
      targetOrderId: activeOrder.id,
      etapesParcours: buildNodes(3),
    };
  }

  if (j2 && j2.obligatoire && !j2.masque && j2.statut !== 'VALIDE') {
    return {
      etapeActuelle: 3,
      totalEtapes: 6,
      titre: `Étape 3 sur 6 : Émettre la Facture (J2) sur ${activeOrder.id}`,
      explicationSimple:
        'Le devis est validé. Émettez maintenant la facture client (J2) pour permettre à la comptabilité d’encaisser l’acompte.',
      profilResponsable: 'Comptabilité / Directrice',
      recommendedRole: !['comptabilite', 'directrice'].includes(currentUser.role) ? 'comptabilite' : undefined,
      prochaineActionLabel: isSelectedOrderOpen ? 'Émettre Facture (J2)' : `Ouvrir ${activeOrder.id}`,
      actionType: isSelectedOrderOpen ? 'CREATE_FACTURE' : 'OPEN_ORDER',
      targetModule: 'commandes',
      targetOrderId: activeOrder.id,
      etapesParcours: buildNodes(3),
    };
  }

  // Étape 4 : Paiement J4 (ou J3/J5 requis)
  if (j4 && j4.obligatoire && !j4.masque && j4.statut !== 'VALIDE') {
    const net = Math.round(activeOrder.montantDevis * (1 - (activeOrder.remisePourcent || 0) / 100));
    const acompteRequis = Math.round((net * activeOrder.acompteExigePourcent) / 100);
    const manquant = Math.max(0, acompteRequis - activeOrder.montantEncaisse);
    return {
      etapeActuelle: 4,
      totalEtapes: 6,
      titre: isExecutant
        ? `Étape 4 sur 6 : En attente du règlement client (J4) sur ${activeOrder.id}`
        : `Étape 4 sur 6 : Enregistrer l’acompte (J4) — ${formatGNF(manquant)}`,
      explicationSimple: isExecutant
        ? `La comptabilité doit confirmer le règlement de l’acompte client (J4) sur ${activeOrder.id} avant de déverrouiller la production.`
        : `Saisissez l’encaissement du client (au moins ${activeOrder.acompteExigePourcent} %, soit ${formatGNF(acompteRequis)}). La référence de transaction est générée automatiquement et le justificatif est optionnel.`,
      profilResponsable: 'Comptabilité / Directrice',
      recommendedRole: !['comptabilite', 'directrice'].includes(currentUser.role) ? 'comptabilite' : undefined,
      prochaineActionLabel: 'Enregistrer l’encaissement',
      actionType: 'OPEN_FINANCES_ENC',
      targetModule: 'finances',
      targetOrderId: activeOrder.id,
      etapesParcours: buildNodes(4),
    };
  }

  if (
    (j3 && j3.obligatoire && !j3.masque && j3.statut !== 'VALIDE') ||
    (j5 && j5.obligatoire && !j5.masque && j5.statut !== 'VALIDE')
  ) {
    const missingCode = j3 && j3.obligatoire && !j3.masque && j3.statut !== 'VALIDE' ? 'J3 (Bon de commande)' : 'J5 (Contrat signé)';
    return {
      etapeActuelle: 4,
      totalEtapes: 6,
      titre: `Étape 4 sur 6 : Valider ${missingCode} sur ${activeOrder.id}`,
      explicationSimple: `Ce service demande le jalon ${missingCode} avant de déverrouiller la production. Validez-le directement sur le dossier de la commande.`,
      profilResponsable: 'Directrice / Assistante',
      recommendedRole: !['directrice', 'assistante'].includes(currentUser.role) ? 'directrice' : undefined,
      prochaineActionLabel: `Ouvrir ${activeOrder.id}`,
      actionType: 'OPEN_ORDER',
      targetModule: 'commandes',
      targetOrderId: activeOrder.id,
      etapesParcours: buildNodes(4),
    };
  }

  // Étape 5 : Exécution et Contrôle
  const allJalonsOk = activeOrder.derogationActive || areRequiredJalonsValidated(activeOrder.jalons);
  const execRate = calculateExecutionRate(activeOrder.etapesExecution);

  if (allJalonsOk && (activeOrder.statut === 'EN VALIDATION' || activeOrder.statut === 'PRÊTE À EXÉCUTER')) {
    return {
      etapeActuelle: 5,
      totalEtapes: 6,
      titre: `Étape 5 sur 6 : Lancer l’exécution sur ${activeOrder.id}`,
      explicationSimple:
        'Tous les jalons sont validés ! Cliquez sur « Lancer l’exécution » pour démarrer la production et cocher les étapes de contrôle.',
      profilResponsable: 'Chef de pôle / Directrice / Exécutant',
      prochaineActionLabel: isSelectedOrderOpen ? 'Lancer l’exécution maintenant' : `Ouvrir ${activeOrder.id}`,
      actionType: isSelectedOrderOpen ? 'LAUNCH_EXECUTION' : 'OPEN_ORDER',
      targetModule: 'commandes',
      targetOrderId: activeOrder.id,
      etapesParcours: buildNodes(5),
    };
  }

  if (activeOrder.statut === 'EN EXÉCUTION' && execRate < 100) {
    const nextStep = activeOrder.etapesExecution.find((s) => !s.confirme);
    return {
      etapeActuelle: 5,
      totalEtapes: 6,
      titre: `Étape 5 sur 6 : Confirmer les étapes d’exécution (${execRate} %)`,
      explicationSimple: nextStep
        ? `Prochaine tâche de production/contrôle à confirmer : « ${nextStep.libelle} ».`
        : 'Confirmez toutes les étapes de la liste de contrôle pour atteindre 100 %.',
      profilResponsable: 'Exécutant / Chef de pôle / Directrice',
      prochaineActionLabel: isSelectedOrderOpen && nextStep ? `Confirmer : ${nextStep.libelle}` : `Ouvrir ${activeOrder.id}`,
      actionType: isSelectedOrderOpen && nextStep ? 'CONFIRM_NEXT_STEP' : 'OPEN_ORDER',
      targetModule: 'commandes',
      targetOrderId: activeOrder.id,
      etapesParcours: buildNodes(5),
    };
  }

  // Étape 6 : Contrôle qualité, Solde, BL & Clôture
  if (activeOrder.statut === 'À CONFIRMER' || (activeOrder.statut === 'EN EXÉCUTION' && execRate === 100)) {
    return {
      etapeActuelle: 6,
      totalEtapes: 6,
      titre: `Étape 6 sur 6 : Valider le contrôle qualité & livraison (${activeOrder.id})`,
      explicationSimple:
        'Toutes les étapes de production sont à 100 %. Validez le contrôle qualité final pour passer la commande au statut « LIVRÉE ».',
      profilResponsable: 'Chef de pôle / Directrice / Assistante',
      prochaineActionLabel: isSelectedOrderOpen ? 'Valider le contrôle & marquer Livré' : `Ouvrir ${activeOrder.id}`,
      actionType: isSelectedOrderOpen ? 'CONFIRM_QUALITY' : 'OPEN_ORDER',
      targetModule: 'commandes',
      targetOrderId: activeOrder.id,
      etapesParcours: buildNodes(6),
    };
  }

  const closure = checkClosureReadiness(activeOrder);
  const net = Math.round(activeOrder.montantDevis * (1 - (activeOrder.remisePourcent || 0) / 100));
  if (activeOrder.montantEncaisse < net) {
    const reste = net - activeOrder.montantEncaisse;
    return {
      etapeActuelle: 6,
      totalEtapes: 6,
      titre: isExecutant
        ? `Étape 6 sur 6 : En attente du règlement du solde (${activeOrder.id})`
        : `Étape 6 sur 6 : Encaisser le solde (${formatGNF(reste)})`,
      explicationSimple: isExecutant
        ? `La commande ${activeOrder.id} est livrée. La comptabilité doit enregistrer le règlement du solde client avant la clôture.`
        : `La commande ${activeOrder.id} est livrée. Pour pouvoir la clôturer, enregistrez le règlement du solde restant (${formatGNF(reste)}).`,
      profilResponsable: 'Comptabilité / Directrice',
      recommendedRole: !['comptabilite', 'directrice'].includes(currentUser.role) ? 'comptabilite' : undefined,
      prochaineActionLabel: 'Encaisser le solde',
      actionType: 'OPEN_FINANCES_ENC',
      targetModule: 'finances',
      targetOrderId: activeOrder.id,
      etapesParcours: buildNodes(6),
    };
  }

  const hasBL = activeOrder.fichiersDrive.some((f) => f.sousDossier === '10_LIVRAISON_CLOTURE');
  if (!hasBL) {
    return {
      etapeActuelle: 6,
      totalEtapes: 6,
      titre: `Étape 6 sur 6 : Générer le Bon de livraison (${activeOrder.id})`,
      explicationSimple:
        'Le solde est réglé. Générez le Bon de livraison (BL) dans le sous-dossier 10_LIVRAISON_CLOTURE/ afin de débloquer la clôture.',
      profilResponsable: 'Assistante / Chef de pôle / Directrice',
      prochaineActionLabel: isSelectedOrderOpen ? 'Générer Bon de livraison' : `Ouvrir ${activeOrder.id}`,
      actionType: isSelectedOrderOpen ? 'CREATE_BL' : 'OPEN_ORDER',
      targetModule: 'commandes',
      targetOrderId: activeOrder.id,
      etapesParcours: buildNodes(6),
    };
  }

  if (closure.ready) {
    return {
      etapeActuelle: 6,
      totalEtapes: 6,
      titre: `Étape 6 sur 6 : Clôturer la commande ${activeOrder.id}`,
      explicationSimple:
        'Tout est complet (exécution 100 %, solde encaissé, BL archivé). Finalisez avec l’enquête de satisfaction client !',
      profilResponsable: 'Directrice / Assistante / Chef de pôle',
      prochaineActionLabel: isSelectedOrderOpen ? 'Clôturer la commande' : `Ouvrir ${activeOrder.id}`,
      actionType: isSelectedOrderOpen ? 'OPEN_CLOSURE' : 'OPEN_ORDER',
      targetModule: 'commandes',
      targetOrderId: activeOrder.id,
      etapesParcours: buildNodes(6),
    };
  }

  return {
    etapeActuelle: 5,
    totalEtapes: 6,
    titre: `Poursuivre le dossier ${activeOrder.id}`,
    explicationSimple: `Consultez le dossier ${activeOrder.id} pour vérifier les pièces ou jalons restants.`,
    profilResponsable: 'Chef de pôle / Directrice',
    prochaineActionLabel: `Ouvrir ${activeOrder.id}`,
    actionType: 'OPEN_ORDER',
    targetModule: 'commandes',
    targetOrderId: activeOrder.id,
    etapesParcours: buildNodes(5),
  };
}
