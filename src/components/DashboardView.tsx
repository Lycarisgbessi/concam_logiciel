import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  Check,
  Clock,
  FileWarning,
  FolderCheck,
  HardDrive,
  Lock,
  ShieldAlert,
  TrendingUp,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import type { Order, PendingApproval } from '../types/concam';
import {
  calculateExecutionRate,
  computeDispatchedProjectFinance,
  computeGlobalFinanceSummary,
  filterOrdersByRLS,
  formatGNF,
  getDaysUntilDate,
} from '../utils/businessRules';
import { OrderStatusBadge } from './StatusBadge';
import { PriorityAlertEngine } from './PriorityAlertEngine';

export const DashboardView: React.FC = () => {
  const {
    currentUser,
    orders,
    clients,
    documents,
    pendingApprovals,
    handleApprovalDecision,
    auditLog,
    stockArticles,
    employees,
    missions,
    recurringCharges,
    depenses,
    encaissements,
    agenda,
    tasks,
    mailRecords,
    setActiveModule,
    setSelectedOrderId,
    setSelectedClientId,
    setOpenNewOrderWizard,
    toggleExecutionStep,
    payRecurringCharge,
    updateTaskStatus,
    driveQuotaInfo,
  } = useAppState();

  // Directrice filters for "Santé des commandes"
  const [filterPole, setFilterPole] = useState<string>('ALL');
  const [filterStatus, setFilterStatus] = useState<string>('ALL');
  const [onlyUrgent, setOnlyUrgent] = useState<boolean>(false);

  // Decision motif modal for Refuser / Différer
  const [motifModal, setMotifModal] = useState<{
    approval: PendingApproval;
    decision: 'Refusé' | 'Différé';
  } | null>(null);
  const [motifText, setMotifText] = useState('');

  const rlsOrders = useMemo(() => filterOrdersByRLS(orders, currentUser), [orders, currentUser]);

  const pendingList = useMemo(
    () => pendingApprovals.filter((p) => p.statut === 'En attente'),
    [pendingApprovals]
  );

  // Financial aggregates
  const totalFactureMois = useMemo(
    () => orders.reduce((acc, o) => acc + (o.montantFacture || 0), 0),
    [orders]
  );
  const totalEncaisseMois = useMemo(
    () => orders.reduce((acc, o) => acc + (o.montantEncaisse || 0), 0),
    [orders]
  );
  const globalFinanceSummary = useMemo(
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
  const totalResteAEncaisser = useMemo(
    () =>
      orders.reduce((acc, o) => {
        const net = Math.round(o.montantDevis * (1 - (o.remisePourcent || 0) / 100));
        return acc + Math.max(0, net - o.montantEncaisse);
      }, 0),
    [orders]
  );
  const avgExecutionRate = useMemo(() => {
    const active = orders.filter((o) => o.statut !== 'ANNULÉE' && o.statut !== 'PERDUE');
    if (active.length === 0) return 0;
    const sum = active.reduce((acc, o) => acc + calculateExecutionRate(o.etapesExecution), 0);
    return Math.round(sum / active.length);
  }, [orders]);
  const activeOrdersCount = useMemo(
    () => orders.filter((o) => !['CLÔTURÉE', 'ANNULÉE', 'PERDUE'].includes(o.statut)).length,
    [orders]
  );

  const filteredHealthOrders = useMemo(() => {
    return orders
      .filter((o) => (filterPole === 'ALL' ? true : o.poleId === filterPole))
      .filter((o) => (filterStatus === 'ALL' ? true : o.statut === filterStatus))
      .filter((o) => (!onlyUrgent ? true : o.enRetard || o.derogationActive || o.verrouJalons))
      .sort((a, b) => {
        const score = (x: Order) =>
          (x.derogationActive ? 4 : 0) + (x.enRetard ? 3 : 0) + (x.verrouJalons ? 2 : 0);
        return score(b) - score(a);
      });
  }, [orders, filterPole, filterStatus, onlyUrgent]);

  const criticalStocks = useMemo(
    () => stockArticles.filter((s) => s.quantiteActuelle <= s.seuilMini),
    [stockArticles]
  );
  const expiringContracts = useMemo(
    () =>
      employees.filter((e) => {
        const days = e.dateEcheance
          ? (getDaysUntilDate(e.dateEcheance) ?? e.joursAvantEcheance)
          : e.joursAvantEcheance;
        return typeof days === 'number' && days <= 30;
      }),
    [employees]
  );

  const goToOrder = (orderId: string) => {
    setActiveModule('commandes');
    setSelectedOrderId(orderId);
  };

  // ==================== VUE PERMANENTE DE LA DIRECTRICE (5.9) ====================
  if (currentUser.role === 'directrice') {
    return (
      <div className="space-y-6">
        {/* Header summary */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-concam-red">
              Vue permanente de la Direction · CONCAM SARL
            </p>
            <h1 className="text-2xl font-display font-bold text-slate-900 mt-0.5">
              Poste de pilotage — {currentUser.nom}
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-600">
            <span className="whitespace-nowrap">{activeOrdersCount} commande(s) active(s)</span>
            <span aria-hidden="true">·</span>
            <span className="font-medium text-amber-700 whitespace-nowrap">{pendingList.length} validations en attente</span>
            <span aria-hidden="true">·</span>
            <span className="whitespace-nowrap">Quota Drive : {driveQuotaInfo.percent} %</span>
          </div>
        </div>

        {/* Bloc 5 : Indicateurs permanents (Top KPI strip) */}
        <section aria-label="Indicateurs permanents" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs font-medium text-slate-500">Chiffre d'affaires facturé</p>
            <p className="text-xl font-display font-bold font-mono-num text-slate-900 mt-1">
              {formatGNF(totalFactureMois)}
            </p>
            <p className="text-xs text-slate-500 mt-1.5">
              Reste global à encaisser : <span className="font-mono-num font-semibold text-amber-700">{formatGNF(totalResteAEncaisser)}</span>
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs font-medium text-slate-500">Total encaissé</p>
            <p className="text-xl font-display font-bold font-mono-num text-emerald-700 mt-1">
              {formatGNF(totalEncaisseMois)}
            </p>
            <p className="text-xs text-slate-500 mt-1.5">
              {encaissements.length} règlements justifiés avec reçu
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs font-medium text-slate-500">Sorties & charges totales</p>
            <p className="text-xl font-display font-bold font-mono-num text-slate-900 mt-1">
              {formatGNF(globalFinanceSummary.totalSortiesValidees)}
            </p>
            <p className="text-xs text-slate-500 mt-1.5">
              Coûts projets : <span className="font-mono-num font-semibold text-slate-700">{formatGNF(globalFinanceSummary.totalCoutsProjets)}</span>
              {' · '}
              Marge projets : <span className="font-mono-num font-semibold text-[#033a5f]">{formatGNF(globalFinanceSummary.margeBruteCumuleeProjets)}</span>
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs font-medium text-slate-500">Taux d'exécution moyen</p>
            <p className="text-xl font-display font-bold font-mono-num text-[#033a5f] mt-1">
              {avgExecutionRate} %
            </p>
            <p className="text-xs text-slate-500 mt-1.5">
              {orders.filter((o) => o.derogationActive).length} dérogation(s) · {orders.filter((o) => o.enRetard).length} retard(s)
            </p>
          </div>
        </section>

        {/* Moteur de priorisation 4 niveaux */}
        <PriorityAlertEngine />

        {/* Blocs 1 & 3 : À valider aujourd'hui + Alertes prioritaires */}
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          {/* Bloc 1 : À valider aujourd'hui */}
          <section className="xl:col-span-2 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h2 className="font-display font-semibold text-base text-slate-900">
                  À valider aujourd'hui
                </h2>
                <p className="text-xs text-slate-500">
                  Décisions en attente : jalons, remises, dépenses, missions, inventaires et RH
                </p>
              </div>
              <span className="font-mono-num text-xs font-semibold px-2.5 py-1 rounded bg-amber-50 border border-amber-200 text-amber-800 whitespace-nowrap shrink-0">
                {pendingList.length} en attente
              </span>
            </div>

            <div className="divide-y divide-slate-100">
              {pendingList.length === 0 ? (
                <div className="p-8 text-center">
                  <FolderCheck className="w-8 h-8 text-emerald-600 mx-auto mb-2" />
                  <p className="text-sm font-medium text-slate-900">Aucune validation en attente</p>
                  <p className="text-xs text-slate-500 mt-1">Toutes les demandes du jour ont été arbitrées.</p>
                </div>
              ) : (
                pendingList.map((item) => (
                  <div
                    key={item.id}
                    className="p-4 hover:bg-slate-50/70 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 text-xs text-slate-500">
                        <span className="font-semibold text-[#033a5f]">{item.type}</span>
                        <span aria-hidden="true">·</span>
                        <span>{item.demandeur}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-num">{item.dateDemande}</span>
                      </div>
                      <p className="text-sm font-semibold text-slate-900">{item.titre}</p>
                      <p className="text-xs text-slate-600">{item.details}</p>
                      {typeof item.montantGNF === 'number' && (
                        <p className="text-xs font-mono-num font-semibold text-slate-800">
                          Montant concerné : {formatGNF(item.montantGNF)}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {item.commandeId && (
                        <button
                          type="button"
                          onClick={() => goToOrder(item.commandeId!)}
                          className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                        >
                          Dossier
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleApprovalDecision(item.id, 'Validé')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 whitespace-nowrap"
                      >
                        <Check className="w-3.5 h-3.5" />
                        Valider
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMotifModal({ approval: item, decision: 'Différé' });
                          setMotifText('');
                        }}
                        className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100 whitespace-nowrap"
                      >
                        Différer
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMotifModal({ approval: item, decision: 'Refusé' });
                          setMotifText('');
                        }}
                        className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-rose-200 bg-rose-50 text-rose-800 hover:bg-rose-100 whitespace-nowrap"
                      >
                        Refuser
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>

          {/* Bloc 3 : Alertes prioritaires */}
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="font-display font-semibold text-base text-slate-900">
                Alertes prioritaires
              </h2>
              <AlertTriangle className="w-4 h-4 text-rose-600" />
            </div>

            <div className="p-4 space-y-3 text-xs">
              {orders
                .filter((o) => o.derogationActive)
                .map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => goToOrder(o.id)}
                    className="w-full text-left p-3 rounded-lg bg-rose-50 border border-rose-200 hover:bg-rose-100/70 transition-colors"
                  >
                    <div className="flex items-center justify-between font-semibold text-rose-900">
                      <span className="flex items-center gap-1.5">
                        <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0" />
                        Exécution sans jalons complets
                      </span>
                      <span className="font-mono-num">{o.id}</span>
                    </div>
                    <p className="text-rose-800 mt-1">{o.titre} — {o.motifDerogation}</p>
                  </button>
                ))}

              {orders
                .filter((o) => o.enRetard && !o.derogationActive)
                .map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => goToOrder(o.id)}
                    className="w-full text-left p-3 rounded-lg bg-amber-50 border border-amber-200 hover:bg-amber-100/70 transition-colors"
                  >
                    <div className="flex items-center justify-between font-semibold text-amber-900">
                      <span className="flex items-center gap-1.5">
                        <Clock className="w-4 h-4 text-amber-600 shrink-0" />
                        Deadline proche / dépassée
                      </span>
                      <span className="font-mono-num">{o.deadlineClient}</span>
                    </div>
                    <p className="text-amber-800 mt-1">{o.id} · {o.titre}</p>
                  </button>
                ))}

              {criticalStocks.length > 0 && (
                <button
                  type="button"
                  onClick={() => setActiveModule('stocks')}
                  className="w-full text-left p-3 rounded-lg bg-slate-50 border border-slate-200 hover:bg-slate-100 transition-colors"
                >
                  <p className="font-semibold text-slate-900">
                    Stocks sous seuil mini ({criticalStocks.length} articles)
                  </p>
                  <p className="text-slate-600 mt-0.5">
                    {criticalStocks.map((s) => `${s.designation} (${s.quantiteActuelle} ${s.unite})`).join(' · ')}
                  </p>
                </button>
              )}

              {expiringContracts.length > 0 && (
                <button
                  type="button"
                  onClick={() => setActiveModule('rh')}
                  className="w-full text-left p-3 rounded-lg bg-slate-50 border border-slate-200 hover:bg-slate-100 transition-colors"
                >
                  <p className="font-semibold text-slate-900">
                    Échéances RH à J-30 ({expiringContracts.length} contrats)
                  </p>
                  <p className="text-slate-600 mt-0.5">
                    {expiringContracts
                      .map((e) => {
                        const days = e.dateEcheance
                          ? (getDaysUntilDate(e.dateEcheance) ?? e.joursAvantEcheance)
                          : e.joursAvantEcheance;
                        return `${e.nom} (${e.typeContrat}, J-${days})`;
                      })
                      .join(' · ')}
                  </p>
                </button>
              )}

              <button
                type="button"
                onClick={() => setActiveModule('administration')}
                className="w-full text-left p-3 rounded-lg bg-slate-50 border border-slate-200 hover:bg-slate-100 transition-colors flex items-center justify-between"
              >
                <div>
                  <p className="font-semibold text-slate-900">Quota Google Drive : {driveQuotaInfo.percent} %</p>
                  <p className="text-slate-600 mt-0.5">
                    {driveQuotaInfo.usedGbLabel} Go utilisés sur {driveQuotaInfo.totalGbLabel} Go ·{' '}
                    {driveQuotaInfo.percent >= 90
                      ? 'Seuil critique 90 % dépassé'
                      : driveQuotaInfo.percent >= 80
                      ? 'Seuil alerte 80 % atteint'
                      : 'Stockage sous seuil'}
                  </p>
                </div>
                <HardDrive
                  className={`w-4 h-4 shrink-0 ${
                    driveQuotaInfo.alertLevel === 'critical'
                      ? 'text-rose-600'
                      : driveQuotaInfo.alertLevel === 'warning'
                      ? 'text-amber-600'
                      : 'text-emerald-600'
                  }`}
                />
              </button>
            </div>
          </section>
        </div>

        {/* Bloc 2 : Santé des commandes */}
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <h2 className="font-display font-semibold text-base text-slate-900">
                Santé des commandes
              </h2>
              <p className="text-xs text-slate-500">
                État temps réel des dossiers, jalons validés/manquants, pièces, montants et marges
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filtrer par pôle"
                value={filterPole}
                onChange={(e) => setFilterPole(e.target.value)}
                className="text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white text-slate-700"
              >
                <option value="ALL">Tous les pôles</option>
                <option value="impression">Pôle impression</option>
                <option value="evenementiel">Pôle événementiel</option>
                <option value="magazine">Pôle magazine</option>
                <option value="web">Pôle web & digital</option>
              </select>

              <select
                aria-label="Filtrer par statut"
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className="text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white text-slate-700"
              >
                <option value="ALL">Tous les statuts</option>
                <option value="EN VALIDATION">EN VALIDATION</option>
                <option value="PRÊTE À EXÉCUTER">PRÊTE À EXÉCUTER</option>
                <option value="EN EXÉCUTION">EN EXÉCUTION</option>
                <option value="À CONFIRMER">À CONFIRMER</option>
                <option value="CLÔTURÉE">CLÔTURÉE</option>
              </select>

              <button
                type="button"
                onClick={() => setOnlyUrgent(!onlyUrgent)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                  onlyUrgent
                    ? 'bg-rose-50 border-rose-200 text-rose-800'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                Urgences / Dérogations
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                  <th className="py-2.5 px-4">Commande & Client</th>
                  <th className="py-2.5 px-3">Pôle</th>
                  <th className="py-2.5 px-3">Statut & Verrou</th>
                  <th className="py-2.5 px-3">Jalons</th>
                  <th className="py-2.5 px-3">Exécution</th>
                  <th className="py-2.5 px-3">Deadline</th>
                  <th className="py-2.5 px-3 text-right">Montant / Encaissé</th>
                  <th className="py-2.5 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredHealthOrders.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-8 px-4 text-center text-slate-500">
                      Aucune commande enregistrée pour le moment. Créez un client puis enregistrez une commande pour suivre sa progression ici.
                    </td>
                  </tr>
                ) : (
                  filteredHealthOrders.map((o) => {
                    const rate = calculateExecutionRate(o.etapesExecution);
                    const net = Math.round(o.montantDevis * (1 - (o.remisePourcent || 0) / 100));
                    const reste = Math.max(0, net - o.montantEncaisse);
                    const requiredJalons = o.jalons.filter((j) => j.obligatoire && !j.masque);
                    const validCount = requiredJalons.filter((j) => j.statut === 'VALIDE').length;
                    const margin = computeDispatchedProjectFinance(o, depenses, missions);

                    return (
                      <tr
                        key={o.id}
                        className={`hover:bg-slate-50/80 transition-colors ${
                          o.derogationActive ? 'bg-rose-50/40' : ''
                        }`}
                      >
                        <td className="py-3 px-4">
                          <div className="font-mono-num font-semibold text-[#033a5f]">{o.id}</div>
                          <div className="font-medium text-slate-900 mt-0.5 max-w-xs truncate">{o.titre}</div>
                          <div className="text-[11px] text-slate-500">{o.clientNom}</div>
                        </td>
                        <td className="py-3 px-3 text-slate-700 whitespace-nowrap">{o.poleLabel}</td>
                        <td className="py-3 px-3">
                          <OrderStatusBadge statut={o.statut} derogationActive={o.derogationActive} />
                        </td>
                        <td className="py-3 px-3 font-mono-num">
                          <span className={validCount === requiredJalons.length ? 'text-emerald-700 font-semibold' : 'text-amber-700 font-semibold'}>
                            {validCount}/{requiredJalons.length}
                          </span>
                          <span className="text-slate-400 ml-1">requis</span>
                        </td>
                        <td className="py-3 px-3">
                          <div className="flex items-center gap-2">
                            <div className="w-16 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full ${rate === 100 ? 'bg-emerald-600' : 'bg-[#033a5f]'}`}
                                style={{ width: `${rate}%` }}
                              />
                            </div>
                            <span className="font-mono-num text-slate-700">{rate} %</span>
                          </div>
                        </td>
                        <td className="py-3 px-3 font-mono-num whitespace-nowrap">
                          <span className={o.enRetard ? 'text-rose-700 font-semibold' : 'text-slate-700'}>
                            {o.deadlineClient}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-right font-mono-num whitespace-nowrap">
                          <div className="font-semibold text-slate-900">{formatGNF(net)}</div>
                          <div className="text-[11px] text-slate-500">
                            Reste : <span className={reste > 0 ? 'text-amber-700 font-medium' : 'text-emerald-700'}>{formatGNF(reste)}</span>
                            {' · '}Marge {margin.tauxMarge} %
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => goToOrder(o.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 text-[#033a5f] hover:bg-slate-100 whitespace-nowrap"
                          >
                            Ouvrir
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Bloc 4 : Journal du jour */}
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h2 className="font-display font-semibold text-base text-slate-900">
                Journal du jour — Traçabilité temps réel
              </h2>
              <p className="text-xs text-slate-500">
                Qui fait quoi, comment, avec qui et à quel moment (écriture seule)
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveModule('administration')}
              className="text-xs font-medium text-[#033a5f] hover:underline"
            >
              Voir le journal complet
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {auditLog.length === 0 ? (
              <p className="px-5 py-6 text-xs text-slate-500 text-center">
                Aucune action journalisée pour l’instant. Chaque opération effectuée apparaîtra ici en temps réel.
              </p>
            ) : (
              auditLog.slice(0, 5).map((entry) => (
                <div key={entry.id} className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                  <p className="text-slate-800">{entry.phraseNaturelle}</p>
                  <span className="font-mono-num text-[11px] text-slate-400 shrink-0">{entry.contexte}</span>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Modal Motif Refus / Différé */}
        {motifModal && (
          <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4">
            <div role="dialog" aria-modal="true" className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-5 space-y-4 shadow-xl">
              <div className="flex items-center justify-between">
                <h3 className="font-display font-bold text-base text-slate-900">
                  {motifModal.decision === 'Refusé' ? 'Motif du refus obligatoire' : 'Motif du report'}
                </h3>
                <button
                  type="button"
                  onClick={() => setMotifModal(null)}
                  className="p-1 rounded text-slate-400 hover:text-slate-700"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs text-slate-600">{motifModal.approval.titre}</p>
              <div>
                <label htmlFor="decision-motif" className="block text-xs font-medium text-slate-700 mb-1">
                  Motif (consigné dans le journal d'audit)
                </label>
                <textarea
                  id="decision-motif"
                  rows={3}
                  value={motifText}
                  onChange={(e) => setMotifText(e.target.value)}
                  placeholder="Précisez le motif de votre décision..."
                  className="w-full border border-slate-300 rounded-lg p-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-concam-sky"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setMotifModal(null)}
                  className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50"
                >
                  Annuler
                </button>
                <button
                  type="button"
                  disabled={!motifText.trim()}
                  onClick={() => {
                    handleApprovalDecision(motifModal.approval.id, motifModal.decision, motifText.trim());
                    setMotifModal(null);
                  }}
                  className="px-3.5 py-1.5 text-xs font-semibold rounded-lg concam-red-gradient text-white shadow-sm shadow-concam-red/30 disabled:opacity-40"
                >
                  Confirmer
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ==================== VUES TABLEAUX DE BORD PAR PROFIL (6.8 & E2) ====================
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-concam-red">
            Espace {currentUser.roleLabel} {currentUser.poleLabel ? `· ${currentUser.poleLabel}` : ''}
          </p>
          <h1 className="text-2xl font-display font-bold text-slate-900 mt-0.5">
            Bonjour, {currentUser.nom}
          </h1>
        </div>
        {['assistante', 'commercial'].includes(currentUser.role) && (
          <button
            type="button"
            onClick={() => setOpenNewOrderWizard(true)}
            className="px-4 py-2 text-xs font-semibold rounded-lg concam-red-gradient text-white shadow-sm shadow-concam-red/30 hover:brightness-110 self-start"
          >
            + Enregistrer une commande
          </button>
        )}
      </div>

      {/* Moteur de priorisation 4 niveaux pour tous les profils */}
      <PriorityAlertEngine />

      {/* Chef de pôle & Exécutant Dashboard */}
      {(currentUser.role === 'chef_pole' || currentUser.role === 'executant') && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs text-slate-500">Commandes de mon pôle (RLS)</p>
              <p className="text-2xl font-display font-bold font-mono-num text-[#033a5f] mt-1">
                {rlsOrders.length}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs text-slate-500">En exécution / prêtes</p>
              <p className="text-2xl font-display font-bold font-mono-num text-sky-700 mt-1">
                {rlsOrders.filter((o) => o.statut === 'EN EXÉCUTION' || o.statut === 'PRÊTE À EXÉCUTER').length}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs text-slate-500">Retards ou urgences</p>
              <p className="text-2xl font-display font-bold font-mono-num text-rose-700 mt-1">
                {rlsOrders.filter((o) => o.enRetard).length}
              </p>
            </div>
          </div>

          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="font-display font-semibold text-base text-slate-900">
                File d'activité du pôle — Confirmations d'exécution
              </h2>
              <span className="text-xs text-slate-500">
                Les commandes hors de votre pôle sont masquées (RLS)
              </span>
            </div>
            <div className="divide-y divide-slate-100">
              {rlsOrders.length === 0 ? (
                <p className="p-6 text-xs text-slate-500 text-center">
                  Aucune commande affectée à votre pôle pour le moment.
                </p>
              ) : (
                rlsOrders.map((o) => {
                  const rate = calculateExecutionRate(o.etapesExecution);
                  const nextStep = o.etapesExecution.find((s) => !s.confirme);
                  return (
                    <div key={o.id} className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono-num text-xs font-bold text-[#033a5f]">{o.id}</span>
                          <OrderStatusBadge statut={o.statut} derogationActive={o.derogationActive} />
                          <span className="text-xs text-slate-500">Deadline : <strong className={o.enRetard ? 'text-rose-700' : ''}>{o.deadlineClient}</strong></span>
                        </div>
                        <p className="text-sm font-semibold text-slate-900">{o.titre}</p>
                        <p className="text-xs text-slate-600">
                          Client : {o.clientNom} · Exécutant : {o.executantAssigne || 'À affecter'} · Avancement : <span className="font-mono-num font-semibold">{rate} %</span>
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {nextStep && !o.verrouJalons && (
                          <button
                            type="button"
                            onClick={() => toggleExecutionStep(o.id, nextStep.id)}
                            className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 whitespace-nowrap"
                          >
                            Confirmer : {nextStep.libelle}
                          </button>
                        )}
                        {o.verrouJalons && (
                          <span className="inline-flex items-center gap-1 text-xs text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-1.5 rounded-lg">
                            <Lock className="w-3.5 h-3.5" />
                            En attente des jalons
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => goToOrder(o.id)}
                          className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50"
                        >
                          Ouvrir
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </section>
        </div>
      )}

      {/* Commercial Dashboard */}
      {currentUser.role === 'commercial' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs text-slate-500">Prospects à qualifier</p>
              <p className="text-2xl font-display font-bold font-mono-num text-slate-900 mt-1">
                {clients.filter((c) => c.segment === 'prospect').length}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs text-slate-500">Devis en attente</p>
              <p className="text-2xl font-display font-bold font-mono-num text-amber-700 mt-1">
                {documents.filter((d) => d.type === 'DEVIS' && d.statut !== 'ACCEPTÉ').length}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs text-slate-500">Portefeuille encaissé</p>
              <p className="text-xl font-display font-bold font-mono-num text-emerald-700 mt-1">
                {formatGNF(totalEncaisseMois)}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs text-slate-500">Reste à relancer</p>
              <p className="text-xl font-display font-bold font-mono-num text-rose-700 mt-1">
                {formatGNF(totalResteAEncaisser)}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display font-semibold text-base text-slate-900">Pipeline & Prospects</h2>
                <button type="button" onClick={() => setActiveModule('crm')} className="text-xs text-[#033a5f] font-medium hover:underline">
                  Ouvrir le CRM
                </button>
              </div>
              {clients.filter((c) => c.segment === 'prospect' || c.segment === 'recurrent').length === 0 ? (
                <p className="text-xs text-slate-500 py-4 text-center">Aucun prospect ou client récurrent enregistré.</p>
              ) : (
                clients.filter((c) => c.segment === 'prospect' || c.segment === 'recurrent').slice(0, 4).map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setActiveModule('crm');
                      setSelectedClientId(c.id);
                    }}
                    className="w-full text-left p-3 rounded-lg border border-slate-200 hover:bg-slate-50 flex items-center justify-between gap-3"
                  >
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{c.raisonSociale}</p>
                      <p className="text-xs text-slate-500">{c.prochaineAction || c.echeancierRecurrent || c.secteur}</p>
                    </div>
                    <span className="text-xs font-medium text-[#033a5f] shrink-0 capitalize">{c.segment}</span>
                  </button>
                ))
              )}
            </section>

            <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display font-semibold text-base text-slate-900">Commandes récentes</h2>
                <button type="button" onClick={() => setActiveModule('commandes')} className="text-xs text-[#033a5f] font-medium hover:underline">
                  Toutes les commandes
                </button>
              </div>
              {orders.length === 0 ? (
                <p className="text-xs text-slate-500 py-4 text-center">Aucune commande enregistrée.</p>
              ) : (
                orders.slice(0, 4).map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => goToOrder(o.id)}
                    className="w-full text-left p-3 rounded-lg border border-slate-200 hover:bg-slate-50 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <span className="font-mono-num text-xs font-semibold text-[#033a5f] mr-2">{o.id}</span>
                      <span className="text-xs font-medium text-slate-900 truncate">{o.titre}</span>
                      <p className="text-xs text-slate-500 mt-0.5">{o.clientNom}</p>
                    </div>
                    <OrderStatusBadge statut={o.statut} derogationActive={o.derogationActive} />
                  </button>
                ))
              )}
            </section>
          </div>
        </div>
      )}

      {/* Comptabilité Dashboard */}
      {currentUser.role === 'comptabilite' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs text-slate-500">Encaissements enregistrés</p>
              <p className="text-xl font-display font-bold font-mono-num text-emerald-700 mt-1">
                {formatGNF(totalEncaisseMois)}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs text-slate-500">Factures impayées / partielles</p>
              <p className="text-xl font-display font-bold font-mono-num text-rose-700 mt-1">
                {formatGNF(totalResteAEncaisser)}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs text-slate-500">Charges récurrentes à payer</p>
              <p className="text-2xl font-display font-bold font-mono-num text-amber-700 mt-1">
                {recurringCharges.filter((c) => !c.payeCeMois).length}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs text-slate-500">Dépenses à traiter</p>
              <p className="text-2xl font-display font-bold font-mono-num text-slate-900 mt-1">
                {depenses.filter((d) => d.statut === 'Demandée').length}
              </p>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display font-semibold text-base text-slate-900">
                Échéancier mensuel « À payer » — Charges récurrentes
              </h2>
              <button type="button" onClick={() => setActiveModule('finances')} className="text-xs text-[#033a5f] font-medium hover:underline">
                Ouvrir le module Finances
              </button>
            </div>
            <div className="divide-y divide-slate-100">
              {recurringCharges.length === 0 ? (
                <p className="py-6 text-xs text-slate-500 text-center">Aucune charge récurrente paramétrée pour l’instant.</p>
              ) : (
                recurringCharges.map((ch) => (
                  <div key={ch.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                    <div>
                      <p className="font-semibold text-slate-900">{ch.poste}</p>
                      <p className="text-slate-500">{ch.fournisseur} · Pièce attendue : {ch.pieceAttendue}</p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-mono-num font-semibold text-slate-900">{formatGNF(ch.montantPrevisionnel)}</span>
                      {ch.payeCeMois ? (
                        <span className="text-emerald-700 font-medium">Payé ce mois</span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => payRecurringCharge(ch.id, ch.montantPrevisionnel)}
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
          </div>
        </div>
      )}

      {/* Assistante de direction Dashboard */}
      {currentUser.role === 'assistante' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display font-semibold text-base text-slate-900 flex items-center gap-2">
                <Calendar className="w-4 h-4 text-[#033a5f]" />
                Agenda partagé de la Direction
              </h2>
              <button type="button" onClick={() => setActiveModule('assistante')} className="text-xs text-[#033a5f] font-medium hover:underline">
                Gérer l'agenda
              </button>
            </div>
            {agenda.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center">Aucun rendez-vous planifié.</p>
            ) : (
              agenda.map((evt) => (
                <div key={evt.id} className="p-3 rounded-lg border border-slate-200 text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-900">{evt.titre}</span>
                    <span className="font-mono-num text-[#033a5f] font-semibold">{evt.date} · {evt.heure}</span>
                  </div>
                  <p className="text-slate-600">{evt.type} · {evt.lieu}</p>
                </div>
              ))
            )}
          </section>

          <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display font-semibold text-base text-slate-900">
                Tâches déléguées & Courriers en cours ({mailRecords.filter((m) => m.statut === 'En cours').length})
              </h2>
              <button type="button" onClick={() => setActiveModule('assistante')} className="text-xs text-[#033a5f] font-medium hover:underline">
                Espace Assistante
              </button>
            </div>
            {tasks.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center">Aucune tâche déléguée enregistrée.</p>
            ) : (
              tasks.map((t) => (
                <div key={t.id} className="p-3 rounded-lg border border-slate-200 text-xs flex items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold text-slate-900">{t.titre}</p>
                    <p className="text-slate-500">Assigné à : {t.assigneA} · Échéance {t.echeance}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => updateTaskStatus(t.id, t.statut === 'Faite' ? 'En cours' : 'Faite')}
                    className={`px-2.5 py-1 rounded border text-xs font-medium ${
                      t.statut === 'Faite'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {t.statut}
                  </button>
                </div>
              ))
            )}
          </section>
        </div>
      )}

      {/* RH Dashboard */}
      {currentUser.role === 'rh' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs text-slate-500">Effectif permanent actif</p>
              <p className="text-2xl font-display font-bold font-mono-num text-[#033a5f] mt-1">{employees.length}</p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs text-slate-500">Contrats / Essais à échéance ≤ 30 j</p>
              <p className="text-2xl font-display font-bold font-mono-num text-amber-700 mt-1">{expiringContracts.length}</p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs text-slate-500">Missions prestataires actives</p>
              <p className="text-2xl font-display font-bold font-mono-num text-slate-900 mt-1">{missions.length}</p>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display font-semibold text-base text-slate-900">Alertes échéances contrats (J-30 / J-15)</h2>
              <button type="button" onClick={() => setActiveModule('rh')} className="text-xs text-[#033a5f] font-medium hover:underline">
                Ouvrir le module RH
              </button>
            </div>
            {expiringContracts.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center">Aucune échéance de contrat à signaler dans les 30 prochains jours.</p>
            ) : (
              expiringContracts.map((e) => {
                const days = e.dateEcheance
                  ? (getDaysUntilDate(e.dateEcheance) ?? e.joursAvantEcheance)
                  : e.joursAvantEcheance;
                return (
                  <div key={e.id} className="p-3 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-between text-xs">
                    <div>
                      <p className="font-semibold text-amber-950">{e.nom} — {e.poste}</p>
                      <p className="text-amber-800">{e.typeContrat} · Fin prévue le {e.dateEcheance}</p>
                    </div>
                    <span className="font-mono-num font-bold text-rose-700">J-{days}</span>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Administrateur Dashboard */}
      {currentUser.role === 'administrateur' && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <button
            type="button"
            onClick={() => setActiveModule('administration')}
            className="bg-white border border-slate-200 rounded-xl p-5 text-left hover:border-[#033a5f] transition-colors"
          >
            <Users className="w-5 h-5 text-[#033a5f] mb-2" />
            <h2 className="font-display font-semibold text-base text-slate-900">Comptes & Sécurité MFA</h2>
            <p className="text-xs text-slate-500 mt-1">Gérer les 8 profils nominatifs, la matrice RBAC et les connexions.</p>
          </button>
          <button
            type="button"
            onClick={() => setActiveModule('administration')}
            className="bg-white border border-slate-200 rounded-xl p-5 text-left hover:border-[#033a5f] transition-colors"
          >
            <HardDrive
              className={`w-5 h-5 mb-2 ${
                driveQuotaInfo.alertLevel === 'critical'
                  ? 'text-rose-600'
                  : driveQuotaInfo.alertLevel === 'warning'
                  ? 'text-amber-600'
                  : 'text-emerald-600'
              }`}
            />
            <h2 className="font-display font-semibold text-base text-slate-900">
              Quota Google Drive ({driveQuotaInfo.percent} %)
            </h2>
            <p className="text-xs text-slate-500 mt-1">Surveiller l'arborescence CONCAM_Gestion et la compression auto.</p>
          </button>
          <button
            type="button"
            onClick={() => setActiveModule('administration')}
            className="bg-white border border-slate-200 rounded-xl p-5 text-left hover:border-[#033a5f] transition-colors"
          >
            <FileWarning className="w-5 h-5 text-emerald-700 mb-2" />
            <h2 className="font-display font-semibold text-base text-slate-900">Journal d'audit ({auditLog.length})</h2>
            <p className="text-xs text-slate-500 mt-1">Consulter et exporter les traces horodatées en écriture seule.</p>
          </button>
        </div>
      )}
    </div>
  );
};
