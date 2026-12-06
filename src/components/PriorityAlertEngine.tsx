import React, { useMemo, useState } from 'react';
import {
  AlertOctagon,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Clock,
  Flame,
  Radar,
} from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { formatGNF } from '../utils/businessRules';
import {
  buildPriorityFeed,
  PRIORITY_TIER_META,
  type PriorityItem,
  type PriorityTier,
} from '../utils/priorityEngine';

const TIER_ORDER: PriorityTier[] = ['DEPASSE', 'URGENT', 'DANS_LES_TEMPS', 'POUR_APRES'];

const TIER_STYLES: Record<
  PriorityTier,
  {
    cardBg: string;
    cardActiveRing: string;
    labelColor: string;
    countColor: string;
    tagBg: string;
    icon: React.FC<{ className?: string }>;
  }
> = {
  DEPASSE: {
    cardBg: 'bg-rose-50/70 border-rose-200 hover:bg-rose-50',
    cardActiveRing: 'ring-2 ring-rose-600 border-rose-600 bg-rose-50',
    labelColor: 'text-rose-900',
    countColor: 'text-rose-700',
    tagBg: 'bg-rose-100 text-rose-800 border-rose-200',
    icon: AlertOctagon,
  },
  URGENT: {
    cardBg: 'bg-amber-50/70 border-amber-200 hover:bg-amber-50',
    cardActiveRing: 'ring-2 ring-amber-600 border-amber-600 bg-amber-50',
    labelColor: 'text-amber-900',
    countColor: 'text-amber-700',
    tagBg: 'bg-amber-100 text-amber-800 border-amber-200',
    icon: Flame,
  },
  DANS_LES_TEMPS: {
    cardBg: 'bg-sky-50/60 border-sky-200 hover:bg-sky-50',
    cardActiveRing: 'ring-2 ring-[#033a5f] border-[#033a5f] bg-sky-50',
    labelColor: 'text-slate-900',
    countColor: 'text-[#033a5f]',
    tagBg: 'bg-sky-100 text-[#033a5f] border-sky-200',
    icon: Clock,
  },
  POUR_APRES: {
    cardBg: 'bg-slate-50 border-slate-200 hover:bg-slate-100/70',
    cardActiveRing: 'ring-2 ring-slate-600 border-slate-600 bg-slate-100',
    labelColor: 'text-slate-800',
    countColor: 'text-slate-700',
    tagBg: 'bg-slate-100 text-slate-700 border-slate-200',
    icon: CalendarClock,
  },
};

export const PriorityAlertEngine: React.FC = () => {
  const {
    currentUser,
    clients,
    orders,
    documents,
    pendingApprovals,
    tasks,
    agenda,
    recurringCharges,
    stockArticles,
    inventories,
    employees,
    missions,
    mailRecords,
    depenses,
    setActiveModule,
    setSelectedOrderId,
    setSelectedClientId,
    setPrefillEncOrderId,
    setOpenNewEncModal,
  } = useAppState();

  const [selectedTier, setSelectedTier] = useState<'ALL' | PriorityTier>('ALL');

  const feed = useMemo(
    () =>
      buildPriorityFeed(
        {
          clients,
          orders,
          documents,
          pendingApprovals,
          tasks,
          agenda,
          recurringCharges,
          stockArticles,
          inventories,
          employees,
          missions,
          mailRecords,
          depenses,
        },
        currentUser
      ),
    [
      clients,
      orders,
      documents,
      pendingApprovals,
      tasks,
      agenda,
      recurringCharges,
      stockArticles,
      inventories,
      employees,
      missions,
      mailRecords,
      depenses,
      currentUser,
    ]
  );

  const visibleItems = useMemo(
    () => (selectedTier === 'ALL' ? feed.items : feed.items.filter((i) => i.tier === selectedTier)),
    [feed.items, selectedTier]
  );

  const handleItemAction = (item: PriorityItem) => {
    if (item.categorie === 'Facture' && item.targetModule === 'finances' && item.targetOrderId) {
      setPrefillEncOrderId(item.targetOrderId);
      setActiveModule('finances');
      setOpenNewEncModal(true);
      return;
    }
    setActiveModule(item.targetModule);
    if (item.targetOrderId && item.targetModule === 'commandes') {
      setSelectedOrderId(item.targetOrderId);
    } else {
      setSelectedOrderId(null);
    }
    if (item.targetClientId && item.targetModule === 'crm') {
      setSelectedClientId(item.targetClientId);
    }
  };

  return (
    <section
      aria-label="Moteur d'alertes et de priorisation"
      className="bg-white border border-slate-200 rounded-xl overflow-hidden"
    >
      <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-lg bg-[#022c4c] text-[#fa8003] flex items-center justify-center shrink-0">
            <Radar className="w-4 h-4" />
          </div>
          <div>
            <h2 className="font-display font-semibold text-base text-slate-900">
              Moteur de priorisation & plan d’action du jour
            </h2>
            <p className="text-xs text-slate-500">
              Classement rigoureux par urgence et échéance : quoi rattraper, traiter aujourd’hui, préparer ou planifier.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          {selectedTier !== 'ALL' && (
            <button
              type="button"
              onClick={() => setSelectedTier('ALL')}
              className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50"
            >
              Tout afficher ({feed.items.length})
            </button>
          )}
          <span className="font-mono-num text-xs font-semibold text-slate-700 bg-slate-100 border border-slate-200 px-2.5 py-1 rounded-md whitespace-nowrap">
            {feed.items.length} action(s) suivie(s)
          </span>
        </div>
      </div>

      {/* 4-tier selector cards */}
      <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-slate-50/70 border-b border-slate-200">
        {TIER_ORDER.map((tier) => {
          const meta = PRIORITY_TIER_META[tier];
          const style = TIER_STYLES[tier];
          const Icon = style.icon;
          const count = feed.countsByTier[tier];
          const isSelected = selectedTier === tier;

          return (
            <button
              key={tier}
              type="button"
              onClick={() => setSelectedTier(isSelected ? 'ALL' : tier)}
              className={`text-left p-3.5 rounded-lg border transition-all ${
                isSelected ? style.cardActiveRing : style.cardBg
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${style.labelColor}`}>
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  {meta.shortLabel}
                </span>
                <span className={`font-display text-xl font-bold font-mono-num ${style.countColor}`}>
                  {count}
                </span>
              </div>
              <p className="text-[11px] text-slate-600 mt-1.5 leading-snug">{meta.description}</p>
            </button>
          );
        })}
      </div>

      {/* Prioritized action feed */}
      <div className="divide-y divide-slate-100">
        {visibleItems.length === 0 ? (
          <div className="p-8 text-center">
            <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto mb-2" />
            <p className="text-sm font-semibold text-slate-900">
              {feed.items.length === 0
                ? 'Aucune alerte ni tâche en attente pour le moment'
                : `Aucun élément classé « ${PRIORITY_TIER_META[selectedTier as PriorityTier]?.shortLabel} »`}
            </p>
            <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
              {feed.items.length === 0
                ? 'Votre espace est vierge. Utilisez l’assistant de parcours ci-dessus pour créer votre premier client et lancer une commande test.'
                : 'Sélectionnez un autre niveau de priorité ou affichez toutes les actions.'}
            </p>
          </div>
        ) : (
          visibleItems.slice(0, 12).map((item) => {
            const style = TIER_STYLES[item.tier];
            const meta = PRIORITY_TIER_META[item.tier];
            return (
              <div
                key={item.id}
                className="px-5 py-3.5 hover:bg-slate-50/70 transition-colors flex flex-col md:flex-row md:items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <span className={`font-semibold px-2 py-0.5 rounded border ${style.tagBg}`}>
                      {meta.shortLabel}
                    </span>
                    <span className="font-semibold text-[#033a5f]">{item.categorie}</span>
                    <span aria-hidden="true" className="text-slate-300">
                      ·
                    </span>
                    <span className="font-mono-num font-medium text-slate-600">{item.echeanceLabel}</span>
                  </div>
                  <p className="text-sm font-semibold text-slate-900 truncate">{item.titre}</p>
                  <p className="text-xs text-slate-600">{item.details}</p>
                </div>

                <button
                  type="button"
                  onClick={() => handleItemAction(item)}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg concam-red-gradient text-white shadow-sm shadow-concam-red/30 hover:brightness-110 shrink-0 self-start md:self-center whitespace-nowrap"
                >
                  {item.actionLabel}
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })
        )}
      </div>
      {visibleItems.length > 12 && (
        <div className="px-5 py-2.5 bg-slate-50 border-t border-slate-200 text-[11px] text-slate-500 flex items-center justify-between">
          <span>
            Affichage des 12 actions les plus critiques sur {visibleItems.length} au total.
          </span>
          <span className="font-mono-num">
            {formatGNF(0).replace('0 ', '')} Suivi temps réel actif
          </span>
        </div>
      )}
    </section>
  );
};
