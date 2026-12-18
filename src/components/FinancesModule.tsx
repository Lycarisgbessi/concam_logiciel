import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Building2,
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  ExternalLink,
  FolderKanban,
  Layers,
  Plus,
  Receipt,
  Repeat,
  Search,
  ShieldAlert,
  Split,
  Users,
  Wallet,
  Wrench,
  X,
} from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import type {
  Depense,
  Encaissement,
  ExpenseNature,
  PaymentMethod,
  RecurringChargeTemplate,
  UniteId,
} from '../types/concam';
import {
  computeDispatchedProjectFinance,
  computeGlobalFinanceSummary,
  EXPENSE_NATURE_META,
  formatGNF,
  generateTransactionReference,
  getExpenseAllocationForOrder,
  getTotalAllocatedToProjects,
  inferExpenseNature,
} from '../utils/businessRules';
import { getUniteForPole } from '../config/unites';
import { UniteScopeFilter, type UniteScope } from './UniteScopeFilter';
import { DispatchDepenseModal, NewDepenseModal } from './FinancesExpenseModals';

type FinanceTab = 'vue' | 'depenses' | 'projets' | 'journal';
type NatureFilter = 'TOUTES' | ExpenseNature;

const NATURE_BADGE_STYLE: Record<ExpenseNature, string> = {
  PROJET: 'bg-blue-50 border-blue-200 text-blue-900',
  PRESTATAIRE_PONCTUEL: 'bg-amber-50 border-amber-200 text-amber-900',
  MASSE_SALARIALE: 'bg-emerald-50 border-emerald-200 text-emerald-900',
  RECURRENTE: 'bg-slate-100 border-slate-300 text-slate-800',
  AGENCE_PONCTUELLE: 'bg-stone-100 border-stone-300 text-stone-800',
};

export const FinancesModule: React.FC = () => {
  const {
    currentUser,
    orders,
    encaissements: rawEncaissements,
    depenses: rawDepenses,
    recurringCharges: rawRecurringCharges,
    employees,
    missions,
    stockMovements,
    openNewEncModal,
    setOpenNewEncModal,
    prefillEncOrderId,
    setPrefillEncOrderId,
    openNewDepModal,
    setOpenNewDepModal,
    prefillDepOrderId,
    setPrefillDepOrderId,
    recordEncaissement,
    createDepense,
    approveDepense,
    dispatchDepenseToProjects,
    payMonthlyPayroll,
    payRecurringCharge,
    addRecurringCharge,
    loadDefaultRecurringPresets,
    setOpenNewOrderWizard,
    setActiveModule,
    setSelectedOrderId,
    showToast,
  } = useAppState();

  const [tab, setTab] = useState<FinanceTab>('vue');

  // ═══ Segmentation par compartiment : la finance est la confluence des unités ═══
  const [uniteScope, setUniteScope] = useState<UniteScope>('tous');
  const orderUnite = React.useCallback(
    (commandeId?: string): UniteId => {
      const o = orders.find((x) => x.id === commandeId);
      return o ? getUniteForPole(o.poleId) : 'agence';
    },
    [orders]
  );
  const uniteDeEnc = (e: Encaissement): UniteId => orderUnite(e.commandeId);
  const uniteDeDep = (d: Depense): UniteId => {
    if (d.allocations && d.allocations.length > 0) return orderUnite(d.allocations[0].commandeId);
    return orderUnite(d.commandeId);
  };
  const encaissements = useMemo(
    () => rawEncaissements.filter((e) => uniteScope === 'tous' || uniteDeEnc(e) === uniteScope),
    [rawEncaissements, uniteScope, orderUnite]
  );
  const depenses = useMemo(
    () => rawDepenses.filter((d) => uniteScope === 'tous' || uniteDeDep(d) === uniteScope),
    [rawDepenses, uniteScope, orderUnite]
  );
  const recurringCharges = useMemo(
    () => (uniteScope === 'tous' || uniteScope === 'agence' ? rawRecurringCharges : []),
    [rawRecurringCharges, uniteScope]
  );
  const countsUnite = useMemo(() => {
    const c: Partial<Record<UniteScope, number>> = { tous: rawEncaissements.length + rawDepenses.length };
    for (const e of rawEncaissements) {
      const u = uniteDeEnc(e);
      c[u] = (c[u] ?? 0) + 1;
    }
    for (const d of rawDepenses) {
      const u = uniteDeDep(d);
      c[u] = (c[u] ?? 0) + 1;
    }
    return c;
  }, [rawEncaissements, rawDepenses, orderUnite]);
  const repartitionUnites = useMemo(() => {
    const unitList: UniteId[] = ['agence', 'production', 'media', 'nettoyage', 'vente_location'];
    return unitList.map((u) => {
      const enc = rawEncaissements.filter((e) => uniteDeEnc(e) === u).reduce((s, e) => s + e.montant, 0);
      const dep = rawDepenses.filter((d) => uniteDeDep(d) === u).reduce((s, d) => s + d.montantReel, 0);
      return { unite: u, enc, dep };
    });
  }, [rawEncaissements, rawDepenses, orderUnite]);
  const [natureFilter, setNatureFilter] = useState<NatureFilter>('TOUTES');
  const [depSearch, setDepSearch] = useState('');
  const [expandedProjectId, setExpandedProjectId] = useState<string | null>(null);
  const [journalFilter, setJournalFilter] = useState<'TOUT' | 'ENTREE' | 'SORTIE'>('TOUT');

  // Encaissement Modal
  const [encModal, setEncModal] = useState(false);
  const [encCmdId, setEncCmdId] = useState(orders[0]?.id || '');
  const [encMontant, setEncMontant] = useState('');
  const [encMode, setEncMode] = useState<PaymentMethod>('Orange Money');
  const [encJustif, setEncJustif] = useState('');
  const [encImput, setEncImput] = useState<Encaissement['typeImputation']>('Acompte');
  const [encError, setEncError] = useState('');

  // Dépense & Dispatching Modals
  const [depModalOpen, setDepModalOpen] = useState(false);
  const [depModalOrderPrefill, setDepModalOrderPrefill] = useState<string | null>(null);
  const [depModalInitialNature, setDepModalInitialNature] = useState<ExpenseNature>('PROJET');
  const [dispatchTarget, setDispatchTarget] = useState<Depense | null>(null);

  // Charge récurrente Modal
  const [recModal, setRecModal] = useState(false);
  const [recPoste, setRecPoste] = useState('');
  const [recCatCharge, setRecCatCharge] = useState(
    EXPENSE_NATURE_META.RECURRENTE.sousCategories[0]
  );
  const [recFournisseur, setRecFournisseur] = useState('');
  const [recMontant, setRecMontant] = useState('');
  const [recPeriodicite, setRecPeriodicite] =
    useState<RecurringChargeTemplate['periodicite']>('Mensuelle');
  const [recMode, setRecMode] = useState<PaymentMethod>('Virement bancaire');
  const [recPiece, setRecPiece] = useState('Facture / Quittance');

  const isDirectrice = currentUser.role === 'directrice';
  const isCompta = currentUser.role === 'comptabilite';
  const isRh = currentUser.role === 'rh';
  const canViewIndividualSalaries = isDirectrice || isRh;

  // Keep default selected order synced
  useEffect(() => {
    if (orders.length === 0) {
      setEncCmdId('');
      return;
    }
    if (!orders.some((o) => o.id === encCmdId)) {
      setEncCmdId(orders[0].id);
    }
  }, [orders, encCmdId]);

  const computeSuggestedEncAmount = (targetOrderId: string) => {
    const order = orders.find((o) => o.id === targetOrderId);
    if (!order) {
      return {
        deposit: 0,
        remaining: 0,
        suggested: '',
        imputation: 'Acompte' as Encaissement['typeImputation'],
      };
    }
    const net = Math.round(order.montantDevis * (1 - (order.remisePourcent || 0) / 100));
    const deposit = Math.round((net * order.acompteExigePourcent) / 100);
    const remaining = Math.max(0, net - order.montantEncaisse);
    if (order.montantEncaisse === 0 && deposit > 0) {
      return {
        deposit,
        remaining,
        suggested: String(deposit),
        imputation: (order.acompteExigePourcent >= 100
          ? 'Solde'
          : 'Acompte') as Encaissement['typeImputation'],
      };
    }
    return {
      deposit,
      remaining,
      suggested: remaining > 0 ? String(remaining) : '',
      imputation: 'Solde' as Encaissement['typeImputation'],
    };
  };

  // Handle assistant / OrderDetailView 1-click redirect to Encaissement modal
  useEffect(() => {
    if (!openNewEncModal) return;
    const targetId = prefillEncOrderId || orders[0]?.id || '';
    setEncCmdId(targetId);
    const info = computeSuggestedEncAmount(targetId);
    setEncMontant(info.suggested);
    setEncImput(info.imputation);
    setEncJustif('');
    setEncError('');
    setTab('vue');
    setEncModal(true);
    setOpenNewEncModal(false);
    setPrefillEncOrderId(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openNewEncModal, prefillEncOrderId, orders]);

  // Handle OrderDetailView 1-click redirect to Imputer une dépense
  useEffect(() => {
    if (!openNewDepModal) return;
    setDepModalOrderPrefill(prefillDepOrderId || orders[0]?.id || null);
    setDepModalInitialNature('PROJET');
    setTab('depenses');
    setDepModalOpen(true);
    setOpenNewDepModal(false);
    setPrefillDepOrderId(null);
  }, [openNewDepModal, prefillDepOrderId, orders, setOpenNewDepModal, setPrefillDepOrderId]);

  const autoGeneratedRef = useMemo(
    () =>
      generateTransactionReference(
        encMode,
        encaissements.map((e) => e.referenceTransaction)
      ),
    [encMode, encaissements]
  );

  const selectedEncOrder = orders.find((o) => o.id === encCmdId);
  const selectedEncAmounts = useMemo(
    () => computeSuggestedEncAmount(encCmdId),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [encCmdId, orders]
  );

  const summary = useMemo(
    () =>
      computeGlobalFinanceSummary({
        orders,
        encaissements,
        depenses,
        recurringCharges,
        employees,
        missions,
      }),
    [orders, encaissements, depenses, recurringCharges, employees, missions]
  );

  // Payment breakdown for Entrées
  const entreesParMode = useMemo(() => {
    const map: Record<string, number> = {};
    for (const e of encaissements) {
      map[e.mode] = (map[e.mode] || 0) + e.montant;
    }
    return Object.entries(map).sort((a, b) => b[1] - a[1]);
  }, [encaissements]);

  // Pillar counts and totals for Dépenses structurées
  const pillarStats = useMemo(() => {
    const counts: Record<ExpenseNature, number> = {
      RECURRENTE: recurringCharges.length,
      MASSE_SALARIALE: 0,
      PRESTATAIRE_PONCTUEL: 0,
      AGENCE_PONCTUELLE: 0,
      PROJET: 0,
    };
    const amounts: Record<ExpenseNature, number> = {
      RECURRENTE: summary.totalChargesRecurrentesPayees,
      MASSE_SALARIALE: summary.totalMasseSalarialeVersee,
      PRESTATAIRE_PONCTUEL: summary.totalPrestatairesPonctuelsHorsProjet,
      AGENCE_PONCTUELLE: summary.totalAgencePonctuelle,
      PROJET: summary.totalCoutsProjets,
    };

    for (const d of depenses) {
      if (d.statut === 'Refusée') continue;
      const n = inferExpenseNature(d);
      counts[n] += 1;
    }
    return { counts, amounts };
  }, [depenses, recurringCharges.length, summary]);

  const filteredDepenses = useMemo(() => {
    const q = depSearch.trim().toLowerCase();
    return depenses.filter((d) => {
      const nat = inferExpenseNature(d);
      if (natureFilter !== 'TOUTES' && nat !== natureFilter) return false;
      if (!q) return true;
      return (
        d.poste.toLowerCase().includes(q) ||
        d.fournisseur.toLowerCase().includes(q) ||
        (d.sousCategorie || '').toLowerCase().includes(q) ||
        (d.factureRef || '').toLowerCase().includes(q) ||
        (d.commandeId || '').toLowerCase().includes(q)
      );
    });
  }, [depenses, natureFilter, depSearch]);

  const paidRecurringRows = useMemo(() => {
    if (natureFilter !== 'TOUTES' && natureFilter !== 'RECURRENTE') return [];
    const q = depSearch.trim().toLowerCase();
    return recurringCharges
      .filter((c) => c.payeCeMois)
      .filter((c) => {
        if (!q) return true;
        return (
          c.poste.toLowerCase().includes(q) ||
          c.fournisseur.toLowerCase().includes(q) ||
          (c.categorieCharge || '').toLowerCase().includes(q) ||
          c.id.toLowerCase().includes(q)
        );
      });
  }, [recurringCharges, natureFilter, depSearch]);

  // Operational expenses eligible to be dispatched/re-checked on projects
  const unallocatedDispatchableExpenses = useMemo(
    () =>
      depenses.filter((d) => {
        if (d.statut === 'Refusée') return false;
        const nat = inferExpenseNature(d);
        if (nat === 'MASSE_SALARIALE' || nat === 'RECURRENTE') return false;
        return getTotalAllocatedToProjects(d) === 0;
      }),
    [depenses]
  );

  // Unified Cashflow Ledger (Entrées + Sorties)
  const cashflowJournal = useMemo(() => {
    const rows: Array<{
      id: string;
      sens: 'ENTREE' | 'SORTIE';
      date: string;
      natureLabel: string;
      libelle: string;
      tiers: string;
      reference: string;
      projet: string;
      montant: number;
    }> = [];

    for (const e of encaissements) {
      rows.push({
        id: `J-ENC-${e.id}`,
        sens: 'ENTREE',
        date: e.date,
        natureLabel: `Encaissement (${e.typeImputation})`,
        libelle: `${e.mode} — ${e.commandeId}`,
        tiers: e.clientNom,
        reference: `${e.recuNumero} / ${e.referenceTransaction}`,
        projet: e.commandeId,
        montant: e.montant,
      });
    }

    for (const d of depenses) {
      if (d.statut !== 'Approuvée Directrice' && d.statut !== 'Payée') continue;
      const nat = inferExpenseNature(d);
      const allocList =
        d.allocations && d.allocations.length > 0
          ? d.allocations.map((a) => `${a.commandeId} (${formatGNF(a.montant)})`).join(', ')
          : d.commandeId || 'Hors projet';
      rows.push({
        id: `J-DEP-${d.id}`,
        sens: 'SORTIE',
        date: d.date,
        natureLabel: EXPENSE_NATURE_META[nat].shortLabel,
        libelle: d.poste,
        tiers: d.fournisseur,
        reference: d.factureRef || 'Dérogation',
        projet: allocList,
        montant: d.montantReel,
      });
    }

    for (const rc of recurringCharges) {
      if (!rc.payeCeMois) continue;
      rows.push({
        id: `J-REC-${rc.id}`,
        sens: 'SORTIE',
        date: 'Ce mois',
        natureLabel: 'Charge récurrente fixe',
        libelle: rc.poste,
        tiers: rc.fournisseur,
        reference: rc.pieceAttendue,
        projet: 'Structure agence',
        montant: rc.montantPayeCeMois || rc.montantPrevisionnel,
      });
    }

    for (const m of missions) {
      if (m.statut !== 'VALIDÉE' && m.statut !== 'PAYÉE') continue;
      rows.push({
        id: `J-MIS-${m.id}`,
        sens: 'SORTIE',
        date: m.deadline,
        natureLabel: 'Prestataire projet (RH)',
        libelle: m.intitule,
        tiers: m.prestataireNom,
        reference: m.factureRef || m.id,
        projet: m.commandeId,
        montant: m.montantNegocie,
      });
    }

    return rows.filter((r) => (journalFilter === 'TOUT' ? true : r.sens === journalFilter));
  }, [encaissements, depenses, recurringCharges, missions, journalFilter]);

  const activeEmployees = useMemo(() => employees.filter((e) => e.actif), [employees]);

  const openEncModalClean = () => {
    const targetId = encCmdId || orders[0]?.id || '';
    setEncCmdId(targetId);
    const info = computeSuggestedEncAmount(targetId);
    setEncMontant(info.suggested);
    setEncImput(info.imputation);
    setEncJustif('');
    setEncError('');
    setEncModal(true);
  };

  const openDepModalWith = (nature: ExpenseNature, orderId?: string | null) => {
    setDepModalInitialNature(nature);
    setDepModalOrderPrefill(orderId ?? null);
    setDepModalOpen(true);
  };

  const handleSaveEncaissement = (e: React.FormEvent) => {
    e.preventDefault();
    if (!encCmdId) {
      setEncError("Veuillez d'abord créer une commande avant d'enregistrer un encaissement.");
      return;
    }
    const val = Number(encMontant);
    if (!val || val <= 0) {
      setEncError('Le montant reçu en GNF doit être supérieur à 0.');
      return;
    }
    recordEncaissement({
      commandeId: encCmdId,
      montant: val,
      mode: encMode,
      referenceTransaction: autoGeneratedRef,
      justificatifNom: encJustif.trim(),
      typeImputation: encImput,
    });
    setEncModal(false);
    setEncMontant('');
    setEncJustif('');
    setEncError('');
  };

  const handleSaveRecurring = (e: React.FormEvent) => {
    e.preventDefault();
    const val = Number(recMontant);
    if (!recPoste.trim() || !recFournisseur.trim() || !val || val <= 0) return;
    addRecurringCharge({
      poste: recPoste.trim(),
      categorieCharge: recCatCharge,
      fournisseur: recFournisseur.trim(),
      periodicite: recPeriodicite,
      montantPrevisionnel: val,
      modePaiement: recMode,
      pieceAttendue: recPiece.trim() || 'Facture / Quittance',
    });
    setRecModal(false);
    setRecPoste('');
    setRecFournisseur('');
    setRecMontant('');
  };

  const exportExpertComptableCSV = () => {
    const header = 'Sens;Nature;Date;Projet_Dispatching;Tiers;Reference;Libelle;Statut;Montant_GNF\n';
    const encRows = encaissements.map(
      (e) =>
        `ENTREE;Encaissement ${e.typeImputation};${e.date};${e.commandeId};${e.clientNom};${e.recuNumero};${e.mode};Validé;${e.montant}`
    );
    const depRows = depenses.map((d) => {
      const nat = EXPENSE_NATURE_META[inferExpenseNature(d)].shortLabel;
      const alloc =
        d.allocations && d.allocations.length > 0
          ? d.allocations.map((a) => `${a.commandeId}:${a.montant}`).join(' | ')
          : d.commandeId || 'HORS_PROJET';
      return `SORTIE;${nat};${d.date};${alloc};${d.fournisseur};${d.factureRef || 'DEROGATION'};${d.poste};${d.statut};-${d.montantReel}`;
    });
    const recRows = recurringCharges
      .filter((r) => r.payeCeMois)
      .map(
        (r) =>
          `SORTIE;Charge récurrente;Ce mois;AGENCE;${r.fournisseur};${r.pieceAttendue};${r.poste};Payée;-${r.montantPayeCeMois || r.montantPrevisionnel}`
      );
    const csv = header + [...encRows, ...depRows, ...recRows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'CONCAM_Export_Expert_Comptable_2026-12.csv';
    a.click();
    URL.revokeObjectURL(url);
    showToast("Export mensuel CSV généré pour l'expert-comptable (FIN-05).");
  };

  const openOrderDetail = (orderId: string) => {
    setSelectedOrderId(orderId);
    setActiveModule('commandes');
  };

  const activeOrders = useMemo(
    () => orders.filter((o) => o.statut !== 'ANNULÉE' && o.statut !== 'PERDUE'),
    [orders]
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#0e9553]">
            Entrées, dépenses structurées & dispatching sur marges projets
          </p>
          <h1 className="text-2xl font-display font-bold text-slate-900 mt-0.5">
            Finances, Trésorerie & Rentabilité
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={exportExpertComptableCSV}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
          >
            <Download className="w-4 h-4" />
            Export expert-comptable
          </button>
          <button
            type="button"
            onClick={() => openDepModalWith('PROJET', null)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-800 hover:bg-slate-50"
          >
            <Plus className="w-4 h-4" />
            Nouvelle dépense
          </button>
          {(isCompta || isDirectrice) && (
            <button
              type="button"
              onClick={openEncModalClean}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg concam-red-gradient text-white shadow-sm shadow-concam-red/30 hover:brightness-110"
            >
              <Receipt className="w-4 h-4" />
              Enregistrer un encaissement
            </button>
          )}
        </div>
      </div>

      {/* Top 4 KPI Strip: Entrées / Sorties / Solde Net / Marge Projets */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Entrées encaissées</span>
            <ArrowUpRight className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-xl font-display font-bold font-mono-num text-emerald-700 mt-1">
            {formatGNF(summary.totalEntrees)}
          </p>
          <p className="text-[11px] text-slate-500 mt-1 font-mono-num">
            {encaissements.length} reçu(s) · Reste clients : {formatGNF(summary.totalResteAEncaisser)}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Dépenses & sorties totales</span>
            <ArrowDownRight className="w-4 h-4 text-rose-600" />
          </div>
          <p className="text-xl font-display font-bold font-mono-num text-slate-900 mt-1">
            {formatGNF(summary.totalSortiesValidees)}
          </p>
          <p className="text-[11px] text-slate-500 mt-1 font-mono-num">
            {summary.totalDepensesEnAttenteValidation > 0
              ? `Dont ${formatGNF(summary.totalDepensesEnAttenteValidation)} en attente`
              : 'Toutes les sorties validées'}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Solde net de trésorerie</span>
            <Wallet className="w-4 h-4 text-[#033a5f]" />
          </div>
          <p
            className={`text-xl font-display font-bold font-mono-num mt-1 ${
              summary.soldeNetTresorerie >= 0 ? 'text-emerald-700' : 'text-rose-700'
            }`}
          >
            {summary.soldeNetTresorerie >= 0 ? '+' : ''}
            {formatGNF(summary.soldeNetTresorerie)}
          </p>
          <p className="text-[11px] text-slate-500 mt-1 font-mono-num">
            Caisse espèces : {formatGNF(summary.caisseEspeces)} (FIN-06)
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Marge brute cumulée projets</span>
            <FolderKanban className="w-4 h-4 text-[#0e9553]" />
          </div>
          <p
            className={`text-xl font-display font-bold font-mono-num mt-1 ${
              summary.margeBruteCumuleeProjets >= 0 ? 'text-[#033a5f]' : 'text-rose-700'
            }`}
          >
            {formatGNF(summary.margeBruteCumuleeProjets)}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            Revenus − (Dépenses dispatchées + Prestataires + Matières)
          </p>
        </div>
      </div>

      {/* Segmentation par compartiment + répartition (confluence des unités) */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
        <UniteScopeFilter value={uniteScope} onChange={setUniteScope} counts={countsUnite} />
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          {repartitionUnites.map((r) => {
            const meta = r.unite === 'agence' ? { court: 'Agence', couleur: '#033a5f' } : ({ court: r.unite === 'production' ? 'Production' : r.unite === 'media' ? 'Média' : r.unite === 'nettoyage' ? 'Nettoyage' : 'Vente-Loc.', couleur: r.unite === 'production' ? '#e76600' : r.unite === 'media' ? '#1995eb' : r.unite === 'nettoyage' ? '#0e9553' : '#7a1096' } as const);
            return (
              <div key={r.unite} className="border border-slate-100 rounded-lg px-3 py-2">
                <p className="text-[10px] font-bold uppercase tracking-wide flex items-center gap-1" style={{ color: meta.couleur }}>
                  <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: meta.couleur }} />
                  {meta.court}
                </p>
                <p className="text-xs mt-1 font-mono-num"><span className="text-emerald-700 font-semibold">+{formatGNF(r.enc)}</span> <span className="text-slate-400">/</span> <span className="text-rose-700 font-semibold">−{formatGNF(r.dep)}</span></p>
              </div>
            );
          })}
        </div>
        <p className="text-[11px] text-slate-500">
          La section finance est la confluence de toutes les unités : chaque ligne est rattachée à son compartiment via la commande liée. Vue condensée = tous les compartiments.
        </p>
      </div>

      {/* Main 4 Sub-tabs */}
      <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl w-fit overflow-x-auto max-w-full">
        {[
          { id: 'vue', label: `Vue globale & Entrées (${encaissements.length})` },
          { id: 'depenses', label: `Dépenses structurées (${depenses.length + recurringCharges.length})` },
          { id: 'projets', label: `Dispatching & Marges (${activeOrders.length})` },
          { id: 'journal', label: `Journal trésorerie (${cashflowJournal.length})` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as FinanceTab)}
            className={`px-3.5 py-2 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 transition-colors ${
              tab === t.id
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* ==================== TAB 1: VUE GLOBALE & ENTRÉES ==================== */}
      {tab === 'vue' && (
        <div className="space-y-6">
          {/* Side-by-side Entrées vs Dépenses structurées */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Ce qui entre */}
            <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-display font-semibold text-base text-slate-900">
                    Ce qui entre (Entrées & créances)
                  </h2>
                  <p className="text-xs text-slate-500">
                    Répartition des encaissements par canal et reste à percevoir auprès des clients
                  </p>
                </div>
                <span className="font-mono-num text-sm font-bold text-emerald-700">
                  {formatGNF(summary.totalEntrees)}
                </span>
              </div>

              <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg text-xs">
                {entreesParMode.length === 0 ? (
                  <p className="p-4 text-slate-500 text-center">
                    Aucun encaissement enregistré pour le moment.
                  </p>
                ) : (
                  entreesParMode.map(([mode, amt]) => (
                    <div key={mode} className="px-3.5 py-2.5 flex items-center justify-between">
                      <span className="font-medium text-slate-800">{mode}</span>
                      <span className="font-mono-num font-semibold text-emerald-700">
                        {formatGNF(amt)}
                      </span>
                    </div>
                  ))
                )}
              </div>

              <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-between text-xs">
                <span className="font-medium text-amber-900">Reste à encaisser sur commandes actives</span>
                <span className="font-mono-num font-bold text-amber-900">
                  {formatGNF(summary.totalResteAEncaisser)}
                </span>
              </div>
            </section>

            {/* Ce qui sort (5 postes structurés) */}
            <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-display font-semibold text-base text-slate-900">
                    Ce qui sort (5 pôles de dépenses)
                  </h2>
                  <p className="text-xs text-slate-500">
                    Cliquez sur un pôle pour consulter ou saisir les dépenses correspondantes
                  </p>
                </div>
                <span className="font-mono-num text-sm font-bold text-slate-900">
                  {formatGNF(summary.totalSortiesValidees)}
                </span>
              </div>

              <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg text-xs">
                {[
                  {
                    nature: 'RECURRENTE' as ExpenseNature,
                    label: '1. Charges récurrentes fixes (Loyer, EDG, Internet...)',
                    amount: summary.totalChargesRecurrentesPayees,
                    sub: `Prévisionnel mensuel : ${formatGNF(summary.totalChargesRecurrentesPrevisionnel)}`,
                  },
                  {
                    nature: 'MASSE_SALARIALE' as ExpenseNature,
                    label: '2. Masse salariale & RH (Salaires, primes, CNSS)',
                    amount: summary.totalMasseSalarialeVersee,
                    sub: `Paie active prévue : ${formatGNF(summary.masseSalarialePrevueMois)}`,
                  },
                  {
                    nature: 'PRESTATAIRE_PONCTUEL' as ExpenseNature,
                    label: '3. Prestataires ponctuels hors projet (Maintenance, conseil)',
                    amount: summary.totalPrestatairesPonctuelsHorsProjet,
                    sub: 'Dispatchables sur projet à tout moment',
                  },
                  {
                    nature: 'AGENCE_PONCTUELLE' as ExpenseNature,
                    label: "4. Dépenses ponctuelles d'agence (Fournitures, frais, impôts)",
                    amount: summary.totalAgencePonctuelle,
                    sub: 'Frais généraux de fonctionnement',
                  },
                  {
                    nature: 'PROJET' as ExpenseNature,
                    label: '5. Coûts imputés aux projets (Dépenses + RH + Matières)',
                    amount: summary.totalCoutsProjets,
                    sub: 'Déduits directement des marges commandes',
                  },
                ].map((row) => (
                  <button
                    key={row.nature}
                    type="button"
                    onClick={() => {
                      if (row.nature === 'PROJET') {
                        setTab('projets');
                      } else {
                        setNatureFilter(row.nature);
                        setTab('depenses');
                      }
                    }}
                    className="w-full text-left px-3.5 py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 truncate">{row.label}</p>
                      <p className="text-[11px] text-slate-500 font-mono-num">{row.sub}</p>
                    </div>
                    <span className="font-mono-num font-bold text-slate-900 shrink-0">
                      {formatGNF(row.amount)}
                    </span>
                  </button>
                ))}
              </div>
            </section>
          </div>

          {/* Tableau complet des Encaissements */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3">
              <div>
                <h2 className="font-display font-semibold text-sm text-slate-900">
                  Registre des encaissements clients
                </h2>
                <p className="text-[11px] text-slate-500">
                  Référence transaction automatique · Reçu numéroté archivé dans Drive
                </p>
              </div>
              {(isCompta || isDirectrice) && (
                <button
                  type="button"
                  onClick={openEncModalClean}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg concam-red-gradient text-white shadow-sm shadow-concam-red/30 hover:brightness-110"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Ajouter encaissement
                </button>
              )}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                    <th className="py-3 px-4">Reçu</th>
                    <th className="py-3 px-3">Date</th>
                    <th className="py-3 px-3">Commande & Client</th>
                    <th className="py-3 px-3">Mode & Référence</th>
                    <th className="py-3 px-3">Imputation</th>
                    <th className="py-3 px-4 text-right">Montant</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {encaissements.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 px-4 text-center text-xs text-slate-500">
                        Aucun encaissement enregistré pour le moment.
                      </td>
                    </tr>
                  ) : (
                    encaissements.map((e) => (
                      <tr key={e.id} className="hover:bg-slate-50">
                        <td className="py-3 px-4 font-mono-num font-bold text-[#033a5f]">
                          {e.recuNumero}
                        </td>
                        <td className="py-3 px-3 font-mono-num text-slate-600">{e.date}</td>
                        <td className="py-3 px-3">
                          <button
                            type="button"
                            onClick={() => openOrderDetail(e.commandeId)}
                            className="font-mono-num font-semibold text-[#033a5f] hover:underline"
                          >
                            {e.commandeId}
                          </button>
                          <span className="text-slate-600 ml-2">{e.clientNom}</span>
                        </td>
                        <td className="py-3 px-3">
                          <span className="font-medium text-slate-800">{e.mode}</span>
                          <p className="font-mono-num text-[11px] text-slate-500">
                            {e.referenceTransaction} · {e.justificatifNom || 'Aucun justificatif joint'}
                          </p>
                        </td>
                        <td className="py-3 px-3 text-slate-700">{e.typeImputation}</td>
                        <td className="py-3 px-4 text-right font-mono-num font-bold text-emerald-700">
                          {formatGNF(e.montant)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ==================== TAB 2: DÉPENSES STRUCTURÉES ==================== */}
      {tab === 'depenses' && (
        <div className="space-y-5">
          {/* 6-button Pillar Selector */}
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-2.5">
            {[
              {
                id: 'TOUTES' as NatureFilter,
                title: 'Toutes les dépenses',
                amount: summary.totalSortiesValidees,
                count: depenses.length + recurringCharges.length,
                icon: Layers,
              },
              {
                id: 'RECURRENTE' as NatureFilter,
                title: 'Charges récurrentes',
                amount: pillarStats.amounts.RECURRENTE,
                count: pillarStats.counts.RECURRENTE,
                icon: Repeat,
              },
              {
                id: 'MASSE_SALARIALE' as NatureFilter,
                title: 'Masse salariale RH',
                amount: pillarStats.amounts.MASSE_SALARIALE,
                count: pillarStats.counts.MASSE_SALARIALE,
                icon: Users,
              },
              {
                id: 'PRESTATAIRE_PONCTUEL' as NatureFilter,
                title: 'Prestataires ponctuels',
                amount: pillarStats.amounts.PRESTATAIRE_PONCTUEL,
                count: pillarStats.counts.PRESTATAIRE_PONCTUEL,
                icon: Wrench,
              },
              {
                id: 'AGENCE_PONCTUELLE' as NatureFilter,
                title: 'Agence ponctuelle',
                amount: pillarStats.amounts.AGENCE_PONCTUELLE,
                count: pillarStats.counts.AGENCE_PONCTUELLE,
                icon: Building2,
              },
              {
                id: 'PROJET' as NatureFilter,
                title: 'Dépenses projets',
                amount: pillarStats.amounts.PROJET,
                count: pillarStats.counts.PROJET,
                icon: FolderKanban,
              },
            ].map((p) => {
              const Icon = p.icon;
              const active = natureFilter === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setNatureFilter(p.id)}
                  className={`text-left p-3 rounded-xl border ${
                    active
                      ? 'concam-red-gradient shadow-sm shadow-concam-red/30 text-white'
                      : 'bg-white border-slate-200 text-slate-900 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <Icon className={`w-4 h-4 ${active ? 'text-[#E3C167]' : 'text-[#033a5f]'}`} />
                    <span
                      className={`font-mono-num text-[11px] ${
                        active ? 'text-slate-200' : 'text-slate-500'
                      }`}
                    >
                      {p.count} él.
                    </span>
                  </div>
                  <p className="text-xs font-semibold mt-2 truncate">{p.title}</p>
                  <p
                    className={`font-mono-num text-xs font-bold mt-0.5 ${
                      active ? 'text-white' : 'text-slate-800'
                    }`}
                  >
                    {formatGNF(p.amount)}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Contextual Panel 1: Charges récurrentes fixes */}
          {natureFilter === 'RECURRENTE' && (
            <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="font-display font-semibold text-base text-slate-900">
                    Charges fixes récurrentes de l'agence (Loyer, EDG/SEG, Internet, Carburant...)
                  </h2>
                  <p className="text-xs text-slate-500">
                    Prévisionnel mensuel :{' '}
                    <span className="font-mono-num font-semibold text-slate-800">
                      {formatGNF(summary.totalChargesRecurrentesPrevisionnel)}
                    </span>{' '}
                    · Payé ce mois :{' '}
                    <span className="font-mono-num font-semibold text-emerald-700">
                      {formatGNF(summary.totalChargesRecurrentesPayees)}
                    </span>
                  </p>
                </div>
                {(isCompta || isDirectrice) && (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={loadDefaultRecurringPresets}
                      className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-[#033a5f] hover:bg-slate-50"
                    >
                      Charger les charges types (Loyer, EDG, Internet...)
                    </button>
                    <button
                      type="button"
                      onClick={() => setRecModal(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg concam-red-gradient text-white shadow-sm shadow-concam-red/30 hover:brightness-110"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Nouvelle charge récurrente
                    </button>
                  </div>
                )}
              </div>

              <div className="divide-y divide-slate-100">
                {recurringCharges.length === 0 ? (
                  <div className="p-8 text-center space-y-3">
                    <p className="text-xs text-slate-500">
                      Aucune charge récurrente paramétrée (loyer, électricité EDG, eau SEG, internet fibre, carburant groupe).
                    </p>
                    {(isCompta || isDirectrice) && (
                      <button
                        type="button"
                        onClick={loadDefaultRecurringPresets}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg concam-red-gradient text-white shadow-sm shadow-concam-red/30 hover:brightness-110"
                      >
                        Charger les charges types CONCAM (5 postes)
                      </button>
                    )}
                  </div>
                ) : (
                  recurringCharges.map((c) => (
                    <div
                      key={c.id}
                      className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs"
                    >
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold text-slate-900">{c.poste}</span>
                          {c.categorieCharge && (
                            <span className="px-2 py-0.5 rounded border border-slate-200 bg-slate-50 text-[11px] text-slate-600">
                              {c.categorieCharge}
                            </span>
                          )}
                        </div>
                        <p className="text-slate-500 mt-0.5">
                          {c.fournisseur} · {c.periodicite} · {c.modePaiement} · Pièce : {c.pieceAttendue}
                        </p>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="font-mono-num font-bold text-slate-900">
                          {formatGNF(c.montantPrevisionnel)}
                        </span>
                        {c.payeCeMois ? (
                          <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                            <Check className="w-3.5 h-3.5" /> Payé ce mois
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => payRecurringCharge(c.id, c.montantPrevisionnel)}
                            className="px-3 py-1.5 rounded-lg concam-red-gradient text-white shadow-sm shadow-concam-red/30 font-semibold hover:brightness-110"
                          >
                            Enregistrer paiement
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </section>
          )}

          {/* Contextual Panel 2: Masse salariale & Paie RH */}
          {natureFilter === 'MASSE_SALARIALE' && (
            <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="font-display font-semibold text-base text-slate-900">
                    Masse salariale & paie mensuelle du personnel
                  </h2>
                  <p className="text-xs text-slate-500">
                    Effectif actif : <span className="font-mono-num font-semibold">{activeEmployees.length}</span> collaborateur(s) ·
                    Enveloppe mensuelle nette :{' '}
                    <span className="font-mono-num font-bold text-[#033a5f]">
                      {formatGNF(summary.masseSalarialePrevueMois)}
                    </span>
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openDepModalWith('MASSE_SALARIALE', null)}
                    className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-800 hover:bg-slate-50"
                  >
                    + Saisir salaire / prime / avance
                  </button>
                  {(isDirectrice || isCompta) && (
                    <button
                      type="button"
                      onClick={payMonthlyPayroll}
                      disabled={activeEmployees.length === 0}
                      className="px-3.5 py-1.5 text-xs font-semibold rounded-lg concam-red-gradient text-white shadow-sm shadow-concam-red/30 hover:brightness-110 disabled:opacity-40"
                    >
                      Décaisser la paie du mois
                    </button>
                  )}
                </div>
              </div>

              {activeEmployees.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  Aucun salarié actif dans le module RH. Ajoutez les collaborateurs dans RH pour calculer et décaisser la paie mensuelle en 1 clic.
                </div>
              ) : canViewIndividualSalaries ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                        <th className="py-2.5 px-4">Collaborateur & Poste</th>
                        <th className="py-2.5 px-3">Pôle</th>
                        <th className="py-2.5 px-3 text-right">Salaire base</th>
                        <th className="py-2.5 px-3 text-right">Primes</th>
                        <th className="py-2.5 px-3 text-right">Avances</th>
                        <th className="py-2.5 px-4 text-right">Net à payer</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {activeEmployees.map((emp) => {
                        const net = Math.max(
                          0,
                          (emp.salaireBaseGNF || 0) + (emp.primesMoisGNF || 0) - (emp.avancesMoisGNF || 0)
                        );
                        return (
                          <tr key={emp.id}>
                            <td className="py-2.5 px-4">
                              <span className="font-semibold text-slate-900">{emp.nom}</span>
                              <span className="text-slate-500 ml-2">· {emp.poste}</span>
                            </td>
                            <td className="py-2.5 px-3 text-slate-600">{emp.poleLabel}</td>
                            <td className="py-2.5 px-3 text-right font-mono-num">{formatGNF(emp.salaireBaseGNF)}</td>
                            <td className="py-2.5 px-3 text-right font-mono-num text-emerald-700">
                              {formatGNF(emp.primesMoisGNF)}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono-num text-amber-700">
                              {formatGNF(emp.avancesMoisGNF)}
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono-num font-bold text-[#033a5f]">
                              {formatGNF(net)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="p-4 bg-slate-50 text-xs text-slate-700">
                  Confidentialité RH-05 : la comptabilité consulte uniquement la masse salariale globale ({activeEmployees.length} salariés ·{' '}
                  <span className="font-mono-num font-bold">{formatGNF(summary.masseSalarialePrevueMois)}</span>) sans accès aux salaires nominatifs.
                </div>
              )}
            </section>
          )}

          {/* Compact shortcut bar when viewing TOUTES and recurring charges remain unpaid */}
          {natureFilter === 'TOUTES' && (
            <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <div className="text-slate-700">
                <span className="font-semibold text-slate-900">Charges récurrentes fixes :</span>{' '}
                {recurringCharges.length === 0 ? (
                  <span>aucune charge configurée (loyer, EDG, internet).</span>
                ) : (
                  <span>
                    <span className="font-mono-num font-semibold">
                      {recurringCharges.filter((c) => !c.payeCeMois).length}
                    </span>{' '}
                    échéance(s) à payer sur {recurringCharges.length} poste(s).
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setNatureFilter('RECURRENTE')}
                className="text-xs font-semibold text-[#033a5f] hover:underline self-start sm:self-auto"
              >
                Gérer les charges fixes &amp; presets →
              </button>
            </div>
          )}

          {/* Unified Expenses Registry */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display font-semibold text-sm text-slate-900">
                  Registre détaillé des dépenses{' '}
                  {natureFilter !== 'TOUTES' ? `— ${EXPENSE_NATURE_META[natureFilter].shortLabel}` : ''}
                </h2>
                <p className="text-[11px] text-slate-500">
                  Facture obligatoire (FIN-01) · Dispatchable sur 1 ou plusieurs projets
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={depSearch}
                    onChange={(e) => setDepSearch(e.target.value)}
                    placeholder="Rechercher poste, fournisseur, CMD..."
                    aria-label="Rechercher une dépense"
                    className="pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg w-60"
                  />
                </div>
                <button
                  type="button"
                  onClick={() =>
                    openDepModalWith(natureFilter === 'TOUTES' ? 'PROJET' : natureFilter, null)
                  }
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg concam-red-gradient text-white shadow-sm shadow-concam-red/30 hover:brightness-110"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Ajouter
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                    <th className="py-3 px-4">Objet & Fournisseur</th>
                    <th className="py-3 px-3">Nature & Sous-catégorie</th>
                    <th className="py-3 px-3">Dispatching / Projet(s)</th>
                    <th className="py-3 px-3">Pièce & Règlement</th>
                    <th className="py-3 px-3">Statut</th>
                    <th className="py-3 px-3 text-right">Montant</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredDepenses.length === 0 && paidRecurringRows.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 px-4 text-center text-xs text-slate-500">
                        Aucune dépense enregistrée dans ce filtre.
                      </td>
                    </tr>
                  ) : (
                    <>
                      {filteredDepenses.map((d) => {
                        const nat = inferExpenseNature(d);
                        const allocs =
                          d.allocations && d.allocations.length > 0
                            ? d.allocations
                            : d.commandeId
                            ? [{ commandeId: d.commandeId, montant: d.montantReel, pourcentage: 100 }]
                            : [];

                        return (
                          <tr key={d.id} className="hover:bg-slate-50 align-top">
                            <td className="py-3 px-4">
                              <p className="font-semibold text-slate-900">{d.poste}</p>
                              <p className="text-[11px] text-slate-500">
                                {d.fournisseur} · Demandé par {d.demandeur} ·{' '}
                                <span className="font-mono-num">{d.date}</span>
                              </p>
                            </td>
                            <td className="py-3 px-3">
                              <span
                                className={`inline-block px-2 py-0.5 rounded border text-[11px] font-semibold ${NATURE_BADGE_STYLE[nat]}`}
                              >
                                {EXPENSE_NATURE_META[nat].shortLabel}
                              </span>
                              {d.sousCategorie && (
                                <p className="text-[11px] text-slate-500 mt-1">{d.sousCategorie}</p>
                              )}
                            </td>
                            <td className="py-3 px-3">
                              {allocs.length === 0 ? (
                                <span className="text-[11px] text-slate-500">Hors projet (agence)</span>
                              ) : (
                                <div className="space-y-0.5">
                                  {allocs.map((a) => (
                                    <div key={a.commandeId} className="flex items-center gap-1.5 text-[11px]">
                                      <button
                                        type="button"
                                        onClick={() => openOrderDetail(a.commandeId)}
                                        className="font-mono-num font-bold text-[#033a5f] hover:underline"
                                      >
                                        {a.commandeId}
                                      </button>
                                      <span className="font-mono-num text-slate-600">
                                        {formatGNF(a.montant)}
                                        {typeof a.pourcentage === 'number' && allocs.length > 1
                                          ? ` (${a.pourcentage} %)`
                                          : ''}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </td>
                            <td className="py-3 px-3">
                              {d.sansFactureDerogation ? (
                                <span className="inline-flex items-center gap-1 text-rose-700 font-medium">
                                  <ShieldAlert className="w-3.5 h-3.5" />
                                  Dérogation
                                </span>
                              ) : (
                                <span className="font-mono-num text-slate-700">{d.factureRef || '—'}</span>
                              )}
                              {d.modePaiement && (
                                <p className="text-[11px] text-slate-500 mt-0.5">{d.modePaiement}</p>
                              )}
                            </td>
                            <td className="py-3 px-3 font-semibold text-slate-800">{d.statut}</td>
                            <td className="py-3 px-3 text-right font-mono-num font-bold text-slate-900">
                              {formatGNF(d.montantReel)}
                            </td>
                            <td className="py-3 px-4 text-right">
                              <div className="flex flex-wrap items-center justify-end gap-1.5">
                                {d.statut !== 'Refusée' && nat !== 'MASSE_SALARIALE' && nat !== 'RECURRENTE' && (
                                  <button
                                    type="button"
                                    onClick={() => setDispatchTarget(d)}
                                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded border border-slate-300 bg-white text-[#033a5f] hover:bg-slate-50"
                                  >
                                    <Split className="w-3 h-3" />
                                    Dispatcher
                                  </button>
                                )}
                                {(d.statut === 'Demandée' ||
                                  (d.statut === 'Validée Comptabilité' && isDirectrice)) &&
                                  (isDirectrice || isCompta) && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        approveDepense(
                                          d.id,
                                          isDirectrice ? 'Approuvée Directrice' : 'Validée Comptabilité'
                                        )
                                      }
                                      className="px-2.5 py-1 text-[11px] font-semibold rounded bg-emerald-600 text-white hover:bg-emerald-700"
                                    >
                                      Approuver
                                    </button>
                                  )}
                                {d.statut === 'Approuvée Directrice' && (isCompta || isDirectrice) && (
                                  <button
                                    type="button"
                                    onClick={() => approveDepense(d.id, 'Payée')}
                                    className="px-2.5 py-1 text-[11px] font-semibold rounded concam-red-gradient text-white shadow-sm shadow-concam-red/30"
                                  >
                                    Marquer payée
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                      {paidRecurringRows.map((c) => (
                        <tr key={`REC-ROW-${c.id}`} className="hover:bg-slate-50 align-top">
                          <td className="py-3 px-4">
                            <p className="font-semibold text-slate-900">{c.poste}</p>
                            <p className="text-[11px] text-slate-500">
                              {c.fournisseur} · Périodicité {c.periodicite} ·{' '}
                              <span className="font-mono-num">{c.id}</span>
                            </p>
                          </td>
                          <td className="py-3 px-3">
                            <span
                              className={`inline-block px-2 py-0.5 rounded border text-[11px] font-semibold ${NATURE_BADGE_STYLE.RECURRENTE}`}
                            >
                              {EXPENSE_NATURE_META.RECURRENTE.shortLabel}
                            </span>
                            {c.categorieCharge && (
                              <p className="text-[11px] text-slate-500 mt-1">{c.categorieCharge}</p>
                            )}
                          </td>
                          <td className="py-3 px-3">
                            <span className="text-[11px] text-slate-500">Hors projet (agence)</span>
                          </td>
                          <td className="py-3 px-3">
                            <span className="text-slate-700">{c.pieceAttendue}</span>
                            <p className="text-[11px] text-slate-500 mt-0.5">{c.modePaiement}</p>
                          </td>
                          <td className="py-3 px-3 font-semibold text-emerald-700">Payée (mensuelle)</td>
                          <td className="py-3 px-3 text-right font-mono-num font-bold text-slate-900">
                            {formatGNF(c.montantPayeCeMois ?? c.montantPrevisionnel)}
                          </td>
                          <td className="py-3 px-4 text-right text-[11px] text-slate-400">
                            Charge fixe réglée
                          </td>
                        </tr>
                      ))}
                    </>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ==================== TAB 3: DISPATCHING & MARGES PAR PROJET ==================== */}
      {tab === 'projets' && (
        <div className="space-y-5">
          {/* 3-Step Visual Dispatching Explainer */}
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <h2 className="font-display font-semibold text-sm text-slate-900">
              Comment les dépenses sont dispatchées et déduites de la marge de chaque projet
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-3 text-xs">
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
                <p className="font-semibold text-[#033a5f]">1. Direct ou ventilé multi-projets</p>
                <p className="text-slate-600">
                  Une dépense peut être affectée à 100 % sur une commande ou partagée en GNF exacts entre plusieurs commandes.
                </p>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
                <p className="font-semibold text-[#033a5f]">2. Agrégation des 3 sources réelles</p>
                <p className="text-slate-600">
                  Chaque projet additionne : Dépenses dispatchées + Missions prestataires RH validées + Sorties matières du Stock.
                </p>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
                <p className="font-semibold text-[#033a5f]">3. Marge nette transparente</p>
                <p className="text-slate-600">
                  Marge brute = Chiffre d'affaires (Facture ou Devis net) − Total des 3 postes de coûts engagés.
                </p>
              </div>
            </div>
          </div>

          {/* Unallocated Operational Expenses Alert */}
          {unallocatedDispatchableExpenses.length > 0 && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-amber-950">
                  {unallocatedDispatchableExpenses.length} dépense(s) ponctuelle(s) ou prestataire(s) actuellement non affectée(s) à un projet
                </p>
              </div>
              <div className="divide-y divide-amber-200/70 bg-white border border-amber-200 rounded-lg text-xs">
                {unallocatedDispatchableExpenses.map((d) => (
                  <div
                    key={d.id}
                    className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div>
                      <span className="font-semibold text-slate-900">{d.poste}</span>
                      <span className="text-slate-500 ml-2">
                        ({d.fournisseur} · {EXPENSE_NATURE_META[inferExpenseNature(d)].shortLabel})
                      </span>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-mono-num font-bold text-slate-900">
                        {formatGNF(d.montantReel)}
                      </span>
                      <button
                        type="button"
                        onClick={() => setDispatchTarget(d)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded concam-red-gradient text-white shadow-sm shadow-concam-red/30 font-semibold hover:brightness-110"
                      >
                        <Split className="w-3 h-3" />
                        Dispatcher sur projet(s)
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Project Margins Table */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                    <th className="py-3 px-4">Commande & Client</th>
                    <th className="py-3 px-3 text-right">Base revenu</th>
                    <th className="py-3 px-3 text-right">Encaissé</th>
                    <th className="py-3 px-3 text-right">Dépenses dispatchées</th>
                    <th className="py-3 px-3 text-right">Prestataires RH</th>
                    <th className="py-3 px-3 text-right">Matières Stock</th>
                    <th className="py-3 px-3 text-right">Marge brute</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {orders.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-8 px-4 text-center text-xs text-slate-500">
                        Aucune commande active pour le calcul du dispatching et des marges.
                      </td>
                    </tr>
                  ) : (
                    orders.map((o) => {
                      const fin = computeDispatchedProjectFinance(o, depenses, missions);
                      const isExpanded = expandedProjectId === o.id;
                      const orderDepLines = depenses.filter(
                        (d) => d.statut !== 'Refusée' && getExpenseAllocationForOrder(d, o.id) > 0
                      );
                      const orderMissions = missions.filter(
                        (m) => m.commandeId === o.id && (m.statut === 'VALIDÉE' || m.statut === 'PAYÉE')
                      );
                      const orderStockExits = stockMovements.filter(
                        (sm) => sm.commandeId === o.id && sm.type === 'Sortie'
                      );

                      return (
                        <React.Fragment key={o.id}>
                          <tr className="hover:bg-slate-50">
                            <td className="py-3 px-4">
                              <div className="flex items-center gap-2">
                                <span className="font-mono-num font-bold text-[#033a5f]">{o.id}</span>
                                <span className="font-medium text-slate-900">{o.titre}</span>
                              </div>
                              <p className="text-[11px] text-slate-500">{o.clientNom}</p>
                            </td>
                            <td className="py-3 px-3 text-right font-mono-num">{formatGNF(fin.baseRevenu)}</td>
                            <td className="py-3 px-3 text-right font-mono-num text-emerald-700">
                              {formatGNF(fin.encaisse)}
                            </td>
                            <td className="py-3 px-3 text-right font-mono-num">
                              <span>{formatGNF(fin.depensesDirectesEtDispatchees)}</span>
                              {fin.depensesEnAttente > 0 && (
                                <p className="text-[10px] text-amber-700">
                                  +{formatGNF(fin.depensesEnAttente)} en attente
                                </p>
                              )}
                            </td>
                            <td className="py-3 px-3 text-right font-mono-num">
                              {formatGNF(fin.coutMissionsExternes)}
                            </td>
                            <td className="py-3 px-3 text-right font-mono-num">
                              {formatGNF(fin.coutMatiereStock)}
                            </td>
                            <td
                              className={`py-3 px-3 text-right font-mono-num font-bold ${
                                fin.margeBrute >= 0 ? 'text-[#033a5f]' : 'text-rose-700'
                              }`}
                            >
                              {formatGNF(fin.margeBrute)} ({fin.tauxMarge} %)
                            </td>
                            <td className="py-3 px-4 text-right">
                              <div className="flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => openDepModalWith('PROJET', o.id)}
                                  className="px-2.5 py-1 text-[11px] font-semibold rounded border border-slate-300 bg-white text-[#033a5f] hover:bg-slate-50"
                                >
                                  + Imputer
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setExpandedProjectId(isExpanded ? null : o.id)}
                                  aria-expanded={isExpanded}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                                >
                                  Détails
                                  {isExpanded ? (
                                    <ChevronUp className="w-3 h-3" />
                                  ) : (
                                    <ChevronDown className="w-3 h-3" />
                                  )}
                                </button>
                              </div>
                            </td>
                          </tr>

                          {isExpanded && (
                            <tr className="bg-slate-50/80">
                              <td colSpan={8} className="px-5 py-4">
                                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 text-xs">
                                  {/* 1. Dépenses imputées / ventilées */}
                                  <div className="bg-white border border-slate-200 rounded-lg p-3 space-y-2">
                                    <p className="font-semibold text-slate-900">
                                      Dépenses directes &amp; ventilées ({orderDepLines.length})
                                    </p>
                                    {orderDepLines.length === 0 ? (
                                      <p className="text-[11px] text-slate-500">Aucune dépense imputée.</p>
                                    ) : (
                                      <div className="space-y-1.5">
                                        {orderDepLines.map((d) => {
                                          const part = getExpenseAllocationForOrder(d, o.id);
                                          const isSplit = d.allocations && d.allocations.length > 1;
                                          return (
                                            <div
                                              key={d.id}
                                              className="flex items-start justify-between gap-2 text-[11px] border-t border-slate-100 pt-1.5"
                                            >
                                              <div className="min-w-0">
                                                <p className="font-medium text-slate-800 truncate">{d.poste}</p>
                                                <p className="text-slate-500">
                                                  {d.fournisseur} · {d.statut}
                                                  {isSplit ? ` (ventilée / ${formatGNF(d.montantReel)})` : ''}
                                                </p>
                                              </div>
                                              <span className="font-mono-num font-bold text-slate-900 shrink-0">
                                                {formatGNF(part)}
                                              </span>
                                            </div>
                                          );
                                        })}
                                      </div>
                                    )}
                                  </div>

                                  {/* 2. Missions prestataires RH */}
                                  <div className="bg-white border border-slate-200 rounded-lg p-3 space-y-2">
                                    <p className="font-semibold text-slate-900">
                                      Prestataires externes RH ({orderMissions.length})
                                    </p>
                                    {orderMissions.length === 0 ? (
                                      <p className="text-[11px] text-slate-500">Aucune mission validée.</p>
                                    ) : (
                                      <div className="space-y-1.5">
                                        {orderMissions.map((m) => (
                                          <div
                                            key={m.id}
                                            className="flex items-start justify-between gap-2 text-[11px] border-t border-slate-100 pt-1.5"
                                          >
                                            <div className="min-w-0">
                                              <p className="font-medium text-slate-800 truncate">{m.intitule}</p>
                                              <p className="text-slate-500">
                                                {m.prestataireNom} · {m.statut}
                                              </p>
                                            </div>
                                            <span className="font-mono-num font-bold text-slate-900 shrink-0">
                                              {formatGNF(m.montantNegocie)}
                                            </span>
                                          </div>
                                        ))}
                                      </div>
                                    )}
                                  </div>

                                  {/* 3. Matières Stock */}
                                  <div className="bg-white border border-slate-200 rounded-lg p-3 space-y-2">
                                    <div className="flex items-center justify-between">
                                      <p className="font-semibold text-slate-900">
                                        Sorties matières Stock ({orderStockExits.length})
                                      </p>
                                      <button
                                        type="button"
                                        onClick={() => openOrderDetail(o.id)}
                                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#033a5f] hover:underline"
                                      >
                                        Ouvrir dossier <ExternalLink className="w-3 h-3" />
                                      </button>
                                    </div>
                                    {orderStockExits.length === 0 ? (
                                      <p className="text-[11px] text-slate-500">Aucune sortie stock liée.</p>
                                    ) : (
                                      <div className="space-y-1.5">
                                        {orderStockExits.map((sm) => (
                                          <div
                                            key={sm.id}
                                            className="flex items-start justify-between gap-2 text-[11px] border-t border-slate-100 pt-1.5"
                                          >
                                            <div className="min-w-0">
                                              <p className="font-medium text-slate-800 truncate">
                                                {sm.articleNom} (×{sm.quantite})
                                              </p>
                                              <p className="text-slate-500">{sm.date}</p>
                                            </div>
                                            <span className="font-mono-num font-bold text-slate-900 shrink-0">
                                              {formatGNF(sm.valeurGNF)}
                                            </span>
                                          </div>
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ==================== TAB 4: JOURNAL TRÉSORERIE & EXPORT ==================== */}
      {tab === 'journal' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display font-semibold text-sm text-slate-900">
                Journal chronologique de trésorerie (Entrées &amp; Sorties validées)
              </h2>
              <p className="text-[11px] text-slate-500">
                Consolidation complète des flux de caisse, banque et Mobile Money
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              {[
                { id: 'TOUT', label: 'Tous les flux' },
                { id: 'ENTREE', label: 'Entrées (+)' },
                { id: 'SORTIE', label: 'Sorties (-)' },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setJournalFilter(f.id as typeof journalFilter)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg border ${
                    journalFilter === f.id
                      ? 'concam-red-gradient shadow-sm shadow-concam-red/30 text-white'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-3">Flux &amp; Nature</th>
                  <th className="py-3 px-3">Libellé &amp; Tiers</th>
                  <th className="py-3 px-3">Affectation / Projet</th>
                  <th className="py-3 px-3">Référence</th>
                  <th className="py-3 px-4 text-right">Montant</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {cashflowJournal.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 px-4 text-center text-xs text-slate-500">
                      Aucun mouvement de trésorerie validé pour le moment.
                    </td>
                  </tr>
                ) : (
                  cashflowJournal.map((row) => (
                    <tr key={row.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4 font-mono-num text-slate-600">{row.date}</td>
                      <td className="py-3 px-3">
                        <span
                          className={`inline-block px-2 py-0.5 rounded border text-[11px] font-semibold ${
                            row.sens === 'ENTREE'
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                              : 'bg-rose-50 border-rose-200 text-rose-800'
                          }`}
                        >
                          {row.sens === 'ENTREE' ? '+ Entrée' : '− Sortie'}
                        </span>
                        <p className="text-[11px] text-slate-500 mt-0.5">{row.natureLabel}</p>
                      </td>
                      <td className="py-3 px-3">
                        <p className="font-semibold text-slate-900">{row.libelle}</p>
                        <p className="text-[11px] text-slate-500">{row.tiers}</p>
                      </td>
                      <td className="py-3 px-3 font-mono-num text-[11px] text-slate-700">{row.projet}</td>
                      <td className="py-3 px-3 font-mono-num text-[11px] text-slate-600">{row.reference}</td>
                      <td
                        className={`py-3 px-4 text-right font-mono-num font-bold ${
                          row.sens === 'ENTREE' ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {row.sens === 'ENTREE' ? '+' : '−'}
                        {formatGNF(row.montant)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ==================== MODAL NOUVEL ENCAISSEMENT ==================== */}
      {encModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4">
          <div
            role="dialog"
            aria-modal="true"
            className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-5 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-slate-900 flex items-center gap-2">
                <Wallet className="w-4 h-4 text-[#033a5f]" />
                Enregistrer un encaissement
              </h3>
              <button
                type="button"
                onClick={() => setEncModal(false)}
                aria-label="Fermer l'encaissement"
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-[11px] text-emerald-800 bg-emerald-50 border border-emerald-200 p-2 rounded">
              Règle FIN-02 : la référence de transaction et le reçu numéroté (REC-2026-...) sont générés automatiquement et archivés dans Drive.
            </p>
            {orders.length === 0 ? (
              <div className="space-y-3 text-xs">
                <p className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-900">
                  Aucune commande enregistrée pour le moment. Créez d'abord une commande avant d'enregistrer un encaissement.
                </p>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEncModal(false)}
                    className="px-3 py-1.5 rounded-lg border border-slate-200"
                  >
                    Fermer
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEncModal(false);
                      setOpenNewOrderWizard(true);
                    }}
                    className="px-3.5 py-1.5 rounded-lg concam-red-gradient text-white shadow-sm shadow-concam-red/30 font-semibold"
                  >
                    Créer une commande
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSaveEncaissement} className="space-y-3 text-xs">
                {encError && <p className="text-rose-600 font-medium">{encError}</p>}
                <div>
                  <label htmlFor="enc-cmd" className="block font-semibold text-slate-700 mb-1">
                    Commande
                  </label>
                  <select
                    id="enc-cmd"
                    value={encCmdId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setEncCmdId(nextId);
                      const info = computeSuggestedEncAmount(nextId);
                      setEncMontant(info.suggested);
                      setEncImput(info.imputation);
                    }}
                    className="w-full border border-slate-300 rounded-lg p-2 bg-white"
                  >
                    {orders.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.id} — {o.clientNom} ({o.titre})
                      </option>
                    ))}
                  </select>
                </div>

                {selectedEncOrder && (
                  <div className="flex flex-wrap items-center gap-2 text-[11px] bg-slate-50 border border-slate-200 rounded-lg p-2">
                    <span className="text-slate-600">Pré-remplir :</span>
                    {selectedEncAmounts.deposit > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setEncMontant(String(selectedEncAmounts.deposit));
                          setEncImput(
                            selectedEncOrder.acompteExigePourcent >= 100 ? 'Solde' : 'Acompte'
                          );
                        }}
                        className="px-2 py-0.5 rounded bg-white border border-slate-300 text-[#033a5f] font-semibold hover:bg-slate-100 font-mono-num"
                      >
                        Acompte ({selectedEncOrder.acompteExigePourcent} %) :{' '}
                        {formatGNF(selectedEncAmounts.deposit)}
                      </button>
                    )}
                    {selectedEncAmounts.remaining > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setEncMontant(String(selectedEncAmounts.remaining));
                          setEncImput('Solde');
                        }}
                        className="px-2 py-0.5 rounded bg-white border border-slate-300 text-emerald-800 font-semibold hover:bg-slate-100 font-mono-num"
                      >
                        Solde : {formatGNF(selectedEncAmounts.remaining)}
                      </button>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="enc-montant" className="block font-semibold text-slate-700 mb-1">
                      Montant reçu (GNF) *
                    </label>
                    <input
                      id="enc-montant"
                      type="number"
                      value={encMontant}
                      onChange={(e) => setEncMontant(e.target.value)}
                      className="w-full border border-slate-300 rounded-lg p-2 font-mono-num"
                    />
                  </div>
                  <div>
                    <label htmlFor="enc-mode" className="block font-semibold text-slate-700 mb-1">
                      Mode de paiement
                    </label>
                    <select
                      id="enc-mode"
                      value={encMode}
                      onChange={(e) => setEncMode(e.target.value as PaymentMethod)}
                      className="w-full border border-slate-300 rounded-lg p-2 bg-white"
                    >
                      <option>Orange Money</option>
                      <option>MTN MoMo</option>
                      <option>Virement bancaire</option>
                      <option>Chèque</option>
                      <option>Espèces</option>
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="enc-ref" className="block font-semibold text-slate-700 mb-1">
                      Référence transaction <span className="font-normal text-slate-500">(auto)</span>
                    </label>
                    <input
                      id="enc-ref"
                      type="text"
                      readOnly
                      value={autoGeneratedRef}
                      aria-label="Référence transaction automatique"
                      className="w-full border border-slate-200 rounded-lg p-2 font-mono-num bg-slate-100 text-slate-700 cursor-default"
                    />
                  </div>
                  <div>
                    <label htmlFor="enc-imput" className="block font-semibold text-slate-700 mb-1">
                      Imputation
                    </label>
                    <select
                      id="enc-imput"
                      value={encImput}
                      onChange={(e) => setEncImput(e.target.value as Encaissement['typeImputation'])}
                      className="w-full border border-slate-300 rounded-lg p-2 bg-white"
                    >
                      <option>Acompte</option>
                      <option>Paiement intermédiaire</option>
                      <option>Solde</option>
                      <option>À imputer</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label htmlFor="enc-justif" className="block font-semibold text-slate-700 mb-1">
                    Justificatif externe{' '}
                    <span className="font-normal text-slate-500">(optionnel — capture / relevé)</span>
                  </label>
                  <input
                    id="enc-justif"
                    type="text"
                    value={encJustif}
                    onChange={(e) => setEncJustif(e.target.value)}
                    placeholder="Optionnel — ex. : capture_mobile_money.jpg ou relevé.pdf"
                    className="w-full border border-slate-300 rounded-lg p-2 font-mono-num"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setEncModal(false)}
                    className="px-3 py-1.5 rounded-lg border border-slate-200"
                  >
                    Annuler
                  </button>
                  <button
                    type="submit"
                    className="px-3.5 py-1.5 rounded-lg concam-red-gradient text-white shadow-sm shadow-concam-red/30 font-semibold"
                  >
                    Valider &amp; générer le reçu
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* ==================== MODAL NOUVELLE DÉPENSE STRUCTURÉE ==================== */}
      <NewDepenseModal
        open={depModalOpen}
        onClose={() => setDepModalOpen(false)}
        orders={orders}
        isDirectrice={isDirectrice}
        prefillOrderId={depModalOrderPrefill}
        initialNature={depModalInitialNature}
        onSubmit={createDepense}
      />

      {/* ==================== MODAL DISPATCHER / VENTILER SUR PROJET(S) ==================== */}
      <DispatchDepenseModal
        depense={dispatchTarget}
        orders={orders}
        onClose={() => setDispatchTarget(null)}
        onSave={dispatchDepenseToProjects}
      />

      {/* ==================== MODAL NOUVELLE CHARGE RÉCURRENTE ==================== */}
      {recModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4">
          <div
            role="dialog"
            aria-modal="true"
            className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-5 space-y-4 shadow-xl text-xs"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-slate-900">
                Nouvelle charge récurrente fixe
              </h3>
              <button
                type="button"
                onClick={() => setRecModal(false)}
                aria-label="Fermer la charge récurrente"
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveRecurring} className="space-y-3">
              <div>
                <label htmlFor="rec-cat" className="block font-semibold text-slate-700 mb-1">
                  Catégorie de charge fixe
                </label>
                <select
                  id="rec-cat"
                  value={recCatCharge}
                  onChange={(e) => setRecCatCharge(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2 bg-white"
                >
                  {EXPENSE_NATURE_META.RECURRENTE.sousCategories.map((sc) => (
                    <option key={sc} value={sc}>
                      {sc}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="rec-poste" className="block font-semibold text-slate-700 mb-1">
                  Poste de charge *
                </label>
                <input
                  id="rec-poste"
                  type="text"
                  value={recPoste}
                  onChange={(e) => setRecPoste(e.target.value)}
                  placeholder="Ex. : Loyer bureau Kaloum"
                  className="w-full border border-slate-300 rounded-lg p-2"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="rec-fourn" className="block font-semibold text-slate-700 mb-1">
                    Fournisseur *
                  </label>
                  <input
                    id="rec-fourn"
                    type="text"
                    value={recFournisseur}
                    onChange={(e) => setRecFournisseur(e.target.value)}
                    placeholder="Ex. : SCI Kaloum"
                    className="w-full border border-slate-300 rounded-lg p-2"
                  />
                </div>
                <div>
                  <label htmlFor="rec-montant" className="block font-semibold text-slate-700 mb-1">
                    Montant prévisionnel (GNF) *
                  </label>
                  <input
                    id="rec-montant"
                    type="number"
                    value={recMontant}
                    onChange={(e) => setRecMontant(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg p-2 font-mono-num"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="rec-per" className="block font-semibold text-slate-700 mb-1">
                    Périodicité
                  </label>
                  <select
                    id="rec-per"
                    value={recPeriodicite}
                    onChange={(e) =>
                      setRecPeriodicite(e.target.value as RecurringChargeTemplate['periodicite'])
                    }
                    className="w-full border border-slate-300 rounded-lg p-2 bg-white"
                  >
                    <option>Mensuelle</option>
                    <option>Trimestrielle</option>
                    <option>Annuelle</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="rec-mode" className="block font-semibold text-slate-700 mb-1">
                    Mode de paiement
                  </label>
                  <select
                    id="rec-mode"
                    value={recMode}
                    onChange={(e) => setRecMode(e.target.value as PaymentMethod)}
                    className="w-full border border-slate-300 rounded-lg p-2 bg-white"
                  >
                    <option>Virement bancaire</option>
                    <option>Orange Money</option>
                    <option>MTN MoMo</option>
                    <option>Chèque</option>
                    <option>Espèces</option>
                  </select>
                </div>
              </div>
              <div>
                <label htmlFor="rec-piece" className="block font-semibold text-slate-700 mb-1">
                  Pièce justificative attendue
                </label>
                <input
                  id="rec-piece"
                  type="text"
                  value={recPiece}
                  onChange={(e) => setRecPiece(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRecModal(false)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={!recPoste.trim() || !recFournisseur.trim() || Number(recMontant) <= 0}
                  className="px-3.5 py-1.5 rounded-lg concam-red-gradient text-white shadow-sm shadow-concam-red/30 font-semibold disabled:opacity-40"
                >
                  Enregistrer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
