import React, { useMemo, useState } from 'react';
import { ArrowRight, Plus, Search } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import {
  calculateExecutionRate,
  filterOrdersByRLS,
  formatGNF,
} from '../utils/businessRules';
import { OrderDetailView } from './OrderDetailView';
import { OrderStatusBadge } from './StatusBadge';
import { UniteScopeFilter, UniteBadge, type UniteScope } from './UniteScopeFilter';
import { getUniteForPole } from '../config/unites';
import type { UniteId } from '../types/concam';

export const OrdersModule: React.FC = () => {
  const {
    orders,
    currentUser,
    selectedOrderId,
    setSelectedOrderId,
    setOpenNewOrderWizard,
  } = useAppState();

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [uniteScope, setUniteScope] = useState<UniteScope>('tous');

  const visibleOrders = useMemo(() => filterOrdersByRLS(orders, currentUser), [orders, currentUser]);

  const uniteDe = (o: (typeof orders)[number]): UniteId => getUniteForPole(o.poleId);

  const counts = useMemo(() => {
    const c: Partial<Record<UniteScope, number>> = { tous: visibleOrders.length };
    for (const o of visibleOrders) {
      const u = uniteDe(o);
      c[u] = (c[u] ?? 0) + 1;
    }
    return c;
  }, [visibleOrders]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return visibleOrders.filter((o) => {
      const matchStatus = statusFilter === 'ALL' || o.statut === statusFilter;
      const matchUnite = uniteScope === 'tous' || uniteDe(o) === uniteScope;
      const matchQuery =
        !q ||
        o.id.toLowerCase().includes(q) ||
        o.titre.toLowerCase().includes(q) ||
        o.clientNom.toLowerCase().includes(q) ||
        o.poleLabel.toLowerCase().includes(q);
      return matchStatus && matchUnite && matchQuery;
    });
  }, [visibleOrders, query, statusFilter, uniteScope]);

  if (selectedOrderId) {
    return (
      <OrderDetailView
        orderId={selectedOrderId}
        onBack={() => setSelectedOrderId(null)}
      />
    );
  }

  const canCreate = ['directrice', 'assistante', 'commercial'].includes(currentUser.role);
  const canSeeAmounts = currentUser.role !== 'executant';

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#7a1096]">Module pivot · Le chemin unique</p>
          <h1 className="text-2xl font-display font-bold text-slate-900 mt-0.5">
            Commandes et suivi de projets
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            {visibleOrders.length} commande(s) accessible(s) pour votre profil ({currentUser.roleLabel})
          </p>
        </div>
        {canCreate && (
          <button
            type="button"
            onClick={() => setOpenNewOrderWizard(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg concam-red-gradient text-white shadow-sm shadow-concam-red/30 hover:brightness-110 self-start"
          >
            <Plus className="w-4 h-4" />
            Enregistrer une commande
          </button>
        )}
      </div>

      {/* Filters Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <UniteScopeFilter value={uniteScope} onChange={setUniteScope} counts={counts} />
        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filtrer par référence CMD-..., client, pôle ou intitulé..."
              className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-concam-sky"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
            {['ALL', 'EN VALIDATION', 'PRÊTE À EXÉCUTER', 'EN EXÉCUTION', 'À CONFIRMER', 'LIVRÉE', 'CLÔTURÉE'].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  statusFilter === st
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {st === 'ALL' ? 'Toutes' : st}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Orders List */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <p className="text-sm font-semibold text-slate-900">Aucune commande ne correspond à vos filtres</p>
            <p className="text-xs text-slate-500">Modifiez votre recherche ou enregistrez une nouvelle commande.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                  <th className="py-3 px-4">Référence</th>
                  <th className="py-3 px-3">Client & Prestation</th>
                  <th className="py-3 px-3">Pôle exécutant</th>
                  <th className="py-3 px-3">Statut</th>
                  <th className="py-3 px-3">Exécution</th>
                  <th className="py-3 px-3">Deadline</th>
                  {canSeeAmounts && <th className="py-3 px-3 text-right">Devis net</th>}
                  <th className="py-3 px-4 text-right">Dossier</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filtered.map((o) => {
                  const rate = calculateExecutionRate(o.etapesExecution);
                  const net = Math.round(o.montantDevis * (1 - (o.remisePourcent || 0) / 100));
                  return (
                    <tr key={o.id} className={`hover:bg-slate-50 ${o.derogationActive ? 'bg-rose-50/35' : ''}`}>
                      <td className="py-3 px-4 font-mono-num font-bold text-[#033a5f] whitespace-nowrap">
                        {o.id}
                      </td>
                      <td className="py-3 px-3">
                        <p className="font-semibold text-slate-900">{o.titre}</p>
                        <p className="text-[11px] text-slate-500">
                          {o.clientNom} · {o.serviceNom}
                        </p>
                      </td>
                      <td className="py-3 px-3 text-slate-700 whitespace-nowrap">
                        <UniteBadge unite={uniteDe(o)} />
                        <span className="block text-[11px] mt-0.5">{o.poleLabel}</span>
                      </td>
                      <td className="py-3 px-3">
                        <OrderStatusBadge statut={o.statut} derogationActive={o.derogationActive} />
                      </td>
                      <td className="py-3 px-3 font-mono-num whitespace-nowrap">
                        {rate} %
                      </td>
                      <td className="py-3 px-3 font-mono-num whitespace-nowrap">
                        <span className={o.enRetard ? 'text-rose-700 font-semibold' : 'text-slate-700'}>
                          {o.deadlineClient}
                        </span>
                      </td>
                      {canSeeAmounts && (
                        <td className="py-3 px-3 text-right font-mono-num font-semibold text-slate-900 whitespace-nowrap">
                          {formatGNF(net)}
                        </td>
                      )}
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => setSelectedOrderId(o.id)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 text-[#033a5f] hover:bg-slate-100"
                        >
                          Ouvrir
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
