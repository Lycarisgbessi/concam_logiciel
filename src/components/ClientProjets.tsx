import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, FileText, ReceiptText, ShoppingCart, FileSignature } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { calculateExecutionRate, computeDispatchedProjectFinance, formatGNF } from '../utils/businessRules';
import { getUniteForPole } from '../config/unites';
import { UniteBadge } from './UniteScopeFilter';

/**
 * PROFIL CLIENT — Projets du client dans l'unité.
 * Chaque commande = un « projet » avec toute sa trace : bon de commande,
 * commande enregistrée, factures pro forma, factures, reçus, état des paiements
 * (payé / dû / reste) et état d'exécution du travail.
 */
export const ClientProjets: React.FC<{ clientId: string }> = ({ clientId }) => {
  const { orders, documents, encaissements, currentUser } = useAppState();
  const [ouverts, setOuverts] = useState<Record<string, boolean>>({});

  const projets = useMemo(
    () =>
      orders
        .filter((o) => o.clientId === clientId)
        .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)),
    [orders, clientId]
  );

  const docsDe = (commandeId: string, type?: string) =>
    documents.filter((d) => d.commandeId === commandeId && (!type || d.type === type));

  const encaissementsDe = (commandeId: string) =>
    encaissements.filter((e) => e.commandeId === commandeId);

  if (projets.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-6 text-center text-sm text-slate-400">
        Aucun projet enregistré pour ce client — les commandes créeront automatiquement leurs dossiers projets (bon de commande, facture pro forma, factures, reçus).
      </div>
    );
  }

  const canSeeAmounts = currentUser.role !== 'executant';

  return (
    <div className="space-y-3">
      {projets.map((o, idx) => {
        const open = ouverts[o.id] ?? idx === 0;
        const bcs = docsDe(o.id, 'BON_COMMANDE');
        const proformas = docsDe(o.id, 'PRO_FORMA');
        const devis = docsDe(o.id, 'DEVIS');
        const factures = docsDe(o.id, 'FACTURE').concat(docsDe(o.id, 'FACTURE_ACOMPTE'));
        const recus = docsDe(o.id, 'RECU');
        const encs = encaissementsDe(o.id);
        const totalPaye = encs.reduce((s, e) => s + e.montant, 0);
        const net = Math.round(o.montantDevis * (1 - (o.remisePourcent || 0) / 100));
        const reste = Math.max(0, net - totalPaye);
        const solde = reste <= 0;
        const taux = calculateExecutionRate(o.etapesExecution);
        const fin = computeDispatchedProjectFinance(o, [], []);
        const actif = !['CLÔTURÉE', 'ANNULÉE', 'PERDUE'].includes(o.statut);

        const DocLine: React.FC<{ label: string; items: typeof documents; icon: React.ReactNode }> = ({ label, items, icon }) => (
          <div className="flex items-start gap-2 text-xs">
            <span className="text-slate-400 mt-0.5">{icon}</span>
            <div className="min-w-0">
              <span className="font-semibold text-slate-600">{label} :</span>{' '}
              {items.length === 0 ? (
                <span className="text-slate-400">aucun</span>
              ) : (
                items.map((d) => (
                  <span key={d.id} className="inline-flex items-center gap-1 mr-2">
                    <span className="font-mono-num font-semibold text-concam-navy">{d.numero}</span>
                    <span className={`text-[10px] font-semibold px-1 rounded ${d.statut === 'PAYÉ' ? 'bg-emerald-50 text-emerald-700' : d.statut === 'IMPAYÉ' ? 'bg-rose-50 text-rose-700' : 'bg-slate-100 text-slate-600'}`}>{d.statut}</span>
                  </span>
                ))
              )}
            </div>
          </div>
        );

        return (
          <div key={o.id} className={`bg-white border rounded-xl overflow-hidden ${actif ? 'border-slate-200' : 'border-slate-200 opacity-75'}`}>
            <button
              type="button"
              onClick={() => setOuverts((v) => ({ ...v, [o.id]: !open }))}
              className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left hover:bg-slate-50"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                {open ? <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" /> : <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />}
                <div className="min-w-0">
                  <p className="font-display font-bold text-sm text-slate-900 truncate">
                    Projet {idx + 1} · {o.titre}
                  </p>
                  <p className="text-[11px] text-slate-500 font-mono-num">{o.id} · {o.serviceNom}</p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0 flex-wrap justify-end">
                <UniteBadge unite={getUniteForPole(o.poleId)} />
                {canSeeAmounts && (
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${solde ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
                    {solde ? 'Soldé' : `Dû : ${formatGNF(reste)}`}
                  </span>
                )}
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${o.statut === 'CLÔTURÉE' ? 'bg-emerald-50 text-emerald-700' : o.statut === 'EN EXÉCUTION' ? 'bg-sky-50 text-sky-700' : 'bg-slate-100 text-slate-600'}`}>{o.statut}</span>
              </div>
            </button>

            {open && (
              <div className="px-4 pb-4 space-y-3 border-t border-slate-100 pt-3">
                {/* Traçabilité documentaire du projet */}
                <div className="grid sm:grid-cols-2 gap-x-6 gap-y-2">
                  <DocLine label="Bon de commande" items={bcs} icon={<ShoppingCart className="w-3.5 h-3.5" />} />
                  <DocLine label="Commande" items={[{ id: o.id, numero: o.id } as never]} icon={<FileSignature className="w-3.5 h-3.5" />} />
                  <DocLine label="Factures pro forma" items={proformas} icon={<FileText className="w-3.5 h-3.5" />} />
                  <DocLine label="Devis" items={devis} icon={<FileText className="w-3.5 h-3.5" />} />
                  <DocLine label="Factures" items={factures} icon={<FileText className="w-3.5 h-3.5" />} />
                  <DocLine label="Reçus de paiement" items={recus} icon={<ReceiptText className="w-3.5 h-3.5" />} />
                </div>

                {/* Paiements détaillés */}
                {canSeeAmounts && (
                  <div className="bg-slate-50 border border-slate-100 rounded-lg p-3 space-y-1.5">
                    {encs.length === 0 ? (
                      <p className="text-xs text-slate-400">Aucun paiement enregistré — reste à payer : {formatGNF(reste)}</p>
                    ) : (
                      encs.map((e) => (
                        <div key={e.id} className="flex items-center justify-between text-xs">
                          <span className="text-slate-600">
                            <span className="font-mono-num font-semibold text-concam-navy">{e.recuNumero}</span> · {e.typeImputation} · {e.mode} · {e.date}
                          </span>
                          <span className="font-mono-num font-semibold text-emerald-700">+{formatGNF(e.montant)}</span>
                        </div>
                      ))
                    )}
                    <div className="grid grid-cols-3 gap-2 pt-1.5 border-t border-slate-200">
                      <div><p className="text-[10px] text-slate-400">Net devis</p><p className="font-mono-num font-bold text-slate-800">{formatGNF(net)}</p></div>
                      <div><p className="text-[10px] text-slate-400">Payé</p><p className="font-mono-num font-bold text-emerald-700">{formatGNF(totalPaye)}</p></div>
                      <div><p className="text-[10px] text-slate-400">Reste dû</p><p className={`font-mono-num font-bold ${reste > 0 ? 'text-rose-700' : 'text-emerald-700'}`}>{formatGNF(reste)}</p></div>
                    </div>
                    <p className="text-[10px] text-slate-400">Coût total projet (dépenses + prestataires + matières) : {formatGNF(fin.coutTotal)} · Marge : {formatGNF(fin.margeBrute)}</p>
                  </div>
                )}

                {/* Exécution */}
                <div className="flex items-center gap-2">
                  <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div className={`h-full rounded-full ${taux === 100 ? 'bg-emerald-600' : 'concam-red-gradient'}`} style={{ width: `${taux}%` }} />
                  </div>
                  <span className="text-xs font-mono-num font-bold text-slate-700">Exécution {taux} %</span>
                  {o.enRetard && <span className="text-[10px] font-bold text-rose-700">En retard</span>}
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};
