import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, TrendingUp } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { buildPerformanceReports } from '../utils/performance';
import { getUniteOfUser } from '../utils/stateEngine';
import { isRoleAgence } from '../config/unites';
import { formatGNF } from '../utils/businessRules';

export const PerformanceModule: React.FC = () => {
  const snapshotPartial = useAppState();
  const { currentUser } = snapshotPartial;
  const agence = isRoleAgence(currentUser.role);
  const monUnite = getUniteOfUser(currentUser);

  const reports = useMemo(
    () => buildPerformanceReports(snapshotPartial as never, new Date()),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      snapshotPartial.orders,
      snapshotPartial.caisse,
      snapshotPartial.parutions,
      snapshotPartial.mediaVentes,
      snapshotPartial.missionsNettoyage,
      snapshotPartial.equipements,
      snapshotPartial.catalogue,
      snapshotPartial.transactions,
      snapshotPartial.uniteProjets,
      snapshotPartial.stockArticles,
      snapshotPartial.encaissements,
      snapshotPartial.depenses,
    ]
  );

  const visibles = agence ? reports : reports.filter((r) => r.unite === monUnite);
  const [selected, setSelected] = useState<string>('agence');
  const active = visibles.find((r) => r.unite === selected) ?? visibles[0];

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-medium text-[#fa8003]">Assistant d'analyse · Suivi des performances par compartiment</p>
        <h1 className="text-2xl font-display font-bold text-slate-900 mt-0.5">Performance des unités</h1>
        <p className="text-xs text-slate-500 mt-1">
          {agence
            ? 'Vue panoramique de la tour de contrôle : analyse critique et financière de chaque unité.'
            : `Analyse critique et financière de votre unité (${monUnite}).`}
        </p>
      </div>

      <div className="flex gap-2 overflow-x-auto">
        {visibles.map((r) => (
          <button
            key={r.unite}
            type="button"
            onClick={() => setSelected(r.unite)}
            className={`px-3.5 py-2 text-xs font-semibold rounded-lg border whitespace-nowrap ${active?.unite === r.unite ? 'text-white border-transparent' : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'}`}
            style={active?.unite === r.unite ? { backgroundColor: r.couleur } : undefined}
          >
            {r.court}
          </button>
        ))}
      </div>

      {active && (
        <div className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <p className="font-display font-bold text-sm" style={{ color: active.couleur }}>{active.nom}</p>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 mt-3">
              {active.kpis.map((k) => (
                <div key={k.label} className="border border-slate-100 rounded-lg px-3 py-2.5">
                  <p className="text-[11px] text-slate-500">{k.label}</p>
                  <p className={`font-display font-bold text-sm mt-0.5 ${k.tone === 'good' ? 'text-emerald-700' : k.tone === 'bad' ? 'text-rose-700' : k.tone === 'warn' ? 'text-amber-700' : 'text-slate-800'}`}>{k.value}</p>
                </div>
              ))}
            </div>
            <div className="grid sm:grid-cols-3 gap-3 mt-4 text-xs">
              <div className="rounded-lg bg-slate-50 border border-slate-100 px-3 py-2.5">
                <p className="text-slate-400 text-[10px] font-bold uppercase tracking-wide">Entrées caisse</p>
                <p className="font-mono-num font-semibold text-emerald-700 mt-0.5">{formatGNF(active.financier.entrees)}</p>
              </div>
              <div className="rounded-lg bg-slate-50 border border-slate-100 px-3 py-2.5">
                <p className="text-slate-400 text-[10px] font-bold uppercase tracking-wide">Sorties caisse</p>
                <p className="font-mono-num font-semibold text-rose-700 mt-0.5">{formatGNF(active.financier.sorties)}</p>
              </div>
              <div className="rounded-lg bg-slate-50 border border-slate-100 px-3 py-2.5">
                <p className="text-slate-400 text-[10px] font-bold uppercase tracking-wide">Solde caisse</p>
                <p className={`font-mono-num font-bold mt-0.5 ${active.financier.solde >= 0 ? 'text-concam-navy' : 'text-rose-700'}`}>{formatGNF(active.financier.solde)}</p>
              </div>
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            <div className="bg-white border border-emerald-200 rounded-xl p-4">
              <p className="text-xs font-bold text-emerald-800 inline-flex items-center gap-1.5 mb-2"><CheckCircle2 className="w-4 h-4" /> Points forts & analyse</p>
              {active.pointsForts.length === 0 ? (
                <p className="text-xs text-slate-400">Pas encore assez de données pour dégager des points forts — continuez à alimenter l'unité.</p>
              ) : (
                <ul className="space-y-1.5">
                  {active.pointsForts.map((p, i) => <li key={i} className="text-xs text-slate-700 flex gap-2"><TrendingUp className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />{p}</li>)}
                </ul>
              )}
            </div>
            <div className="bg-white border border-rose-200 rounded-xl p-4">
              <p className="text-xs font-bold text-rose-800 inline-flex items-center gap-1.5 mb-2"><AlertTriangle className="w-4 h-4" /> Éléments manquants & alertes</p>
              {active.alertes.length === 0 ? (
                <p className="text-xs text-slate-400">Aucun élément manquant détecté — unité complète et à jour.</p>
              ) : (
                <ul className="space-y-1.5">
                  {active.alertes.map((a, i) => <li key={i} className="text-xs text-slate-700 flex gap-2"><AlertTriangle className="w-3.5 h-3.5 text-rose-600 shrink-0 mt-0.5" />{a}</li>)}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
