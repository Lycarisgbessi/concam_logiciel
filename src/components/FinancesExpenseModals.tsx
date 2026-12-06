import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, Split, X } from 'lucide-react';
import type {
  Depense,
  ExpenseAllocation,
  ExpenseNature,
  Order,
  PaymentMethod,
} from '../types/concam';
import {
  EXPENSE_NATURE_META,
  formatGNF,
  inferExpenseNature,
  normalizeEvenAllocations,
} from '../utils/businessRules';

type DispatchMode = 'HORS_PROJET' | 'UNIQUE' | 'MULTI';

interface NewDepenseModalProps {
  open: boolean;
  onClose: () => void;
  orders: Order[];
  isDirectrice: boolean;
  prefillOrderId?: string | null;
  initialNature?: ExpenseNature;
  onSubmit: (payload: {
    categorie: Depense['categorie'];
    nature: ExpenseNature;
    sousCategorie: string;
    poste: string;
    commandeId?: string;
    allocations?: ExpenseAllocation[];
    fournisseur: string;
    montant: number;
    modePaiement: PaymentMethod;
    factureRef?: string;
    sansFactureDerogation?: boolean;
    motifDerogation?: string;
  }) => void;
}

export const NewDepenseModal: React.FC<NewDepenseModalProps> = ({
  open,
  onClose,
  orders,
  isDirectrice,
  prefillOrderId,
  initialNature = 'PROJET',
  onSubmit,
}) => {
  const [nature, setNature] = useState<ExpenseNature>(initialNature);
  const [sousCategorie, setSousCategorie] = useState<string>(
    EXPENSE_NATURE_META[initialNature].sousCategories[0]
  );
  const [poste, setPoste] = useState('');
  const [fournisseur, setFournisseur] = useState('');
  const [montant, setMontant] = useState('');
  const [modePaiement, setModePaiement] = useState<PaymentMethod>('Orange Money');
  const [factureRef, setFactureRef] = useState('');
  const [sansFacture, setSansFacture] = useState(false);
  const [motifDerog, setMotifDerog] = useState('');
  const [dispatchMode, setDispatchMode] = useState<DispatchMode>('UNIQUE');
  const [singleOrderId, setSingleOrderId] = useState(orders[0]?.id || '');
  const [multiRows, setMultiRows] = useState<Record<string, string>>({});
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    const nextNature: ExpenseNature = prefillOrderId ? 'PROJET' : initialNature;
    setNature(nextNature);
    setSousCategorie(EXPENSE_NATURE_META[nextNature].sousCategories[0]);
    setPoste('');
    setFournisseur('');
    setMontant('');
    setModePaiement('Orange Money');
    setFactureRef('');
    setSansFacture(false);
    setMotifDerog('');
    setError('');

    const defaultOrder = prefillOrderId || orders[0]?.id || '';
    setSingleOrderId(defaultOrder);

    if (prefillOrderId || nextNature === 'PROJET') {
      setDispatchMode(orders.length > 0 ? 'UNIQUE' : 'HORS_PROJET');
    } else {
      setDispatchMode('HORS_PROJET');
    }

    const initMulti: Record<string, string> = {};
    if (orders.length >= 2) {
      initMulti[orders[0].id] = '';
      initMulti[orders[1].id] = '';
    } else if (orders.length === 1) {
      initMulti[orders[0].id] = '';
    }
    setMultiRows(initMulti);
  }, [open, prefillOrderId, initialNature, orders]);

  const totalMontantNum = Math.max(0, Number(montant) || 0);

  const selectedMultiIds = useMemo(
    () => Object.keys(multiRows),
    [multiRows]
  );

  const multiSum = useMemo(
    () =>
      Object.values(multiRows).reduce((s, v) => s + Math.max(0, Number(v) || 0), 0),
    [multiRows]
  );

  if (!open) return null;

  const handleNatureChange = (next: ExpenseNature) => {
    setNature(next);
    setSousCategorie(EXPENSE_NATURE_META[next].sousCategories[0]);
    if (next === 'PROJET' && orders.length > 0 && dispatchMode === 'HORS_PROJET') {
      setDispatchMode('UNIQUE');
      if (!singleOrderId) setSingleOrderId(orders[0].id);
    } else if (
      (next === 'MASSE_SALARIALE' || next === 'RECURRENTE' || next === 'AGENCE_PONCTUELLE') &&
      dispatchMode !== 'HORS_PROJET'
    ) {
      setDispatchMode('HORS_PROJET');
    }
  };

  const toggleMultiOrder = (orderId: string) => {
    setMultiRows((prev) => {
      const next = { ...prev };
      if (orderId in next) {
        delete next[orderId];
      } else {
        next[orderId] = '';
      }
      return next;
    });
  };

  const handleEqualSplit = () => {
    if (selectedMultiIds.length === 0 || totalMontantNum <= 0) return;
    const even = normalizeEvenAllocations(selectedMultiIds, totalMontantNum);
    const next: Record<string, string> = {};
    for (const item of even) {
      next[item.commandeId] = String(item.montant);
    }
    setMultiRows(next);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!poste.trim() || !fournisseur.trim() || totalMontantNum <= 0) {
      setError('Le libellé du poste, le fournisseur et un montant supérieur à 0 GNF sont obligatoires.');
      return;
    }
    if (!factureRef.trim() && !sansFacture) {
      setError('Règle FIN-01 : indiquez une référence de facture (ou utilisez la dérogation Directrice).');
      return;
    }
    if (sansFacture && (!isDirectrice || !motifDerog.trim())) {
      setError('Une dépense sans facture exige une dérogation de la Directrice avec motif.');
      return;
    }

    let allocations: ExpenseAllocation[] | undefined;
    let commandeId: string | undefined;

    if (dispatchMode === 'UNIQUE') {
      if (!singleOrderId) {
        setError('Sélectionnez la commande concernée ou basculez en « Hors projet ».');
        return;
      }
      commandeId = singleOrderId;
      allocations = [{ commandeId: singleOrderId, montant: totalMontantNum, pourcentage: 100 }];
    } else if (dispatchMode === 'MULTI') {
      const built: ExpenseAllocation[] = Object.entries(multiRows)
        .map(([id, val]) => {
          const amt = Math.max(0, Number(val) || 0);
          return {
            commandeId: id,
            montant: amt,
            pourcentage: totalMontantNum > 0 ? Math.round((amt / totalMontantNum) * 100) : 0,
          };
        })
        .filter((a) => a.montant > 0);

      if (built.length === 0) {
        setError('Saisissez les montants ventilés sur au moins une commande.');
        return;
      }
      const sum = built.reduce((s, a) => s + a.montant, 0);
      if (sum !== totalMontantNum) {
        setError(
          `La somme ventilée (${formatGNF(sum)}) doit correspondre exactement au montant total (${formatGNF(totalMontantNum)}).`
        );
        return;
      }
      allocations = built;
      if (built.length === 1) commandeId = built[0].commandeId;
    }

    const categorie: Depense['categorie'] =
      allocations && allocations.length > 0
        ? 'Projet'
        : nature === 'RECURRENTE'
        ? 'Récurrente'
        : 'Générale ponctuelle';

    onSubmit({
      categorie,
      nature,
      sousCategorie,
      poste: poste.trim(),
      commandeId,
      allocations,
      fournisseur: fournisseur.trim(),
      montant: totalMontantNum,
      modePaiement,
      factureRef: factureRef.trim() || undefined,
      sansFactureDerogation: sansFacture,
      motifDerogation: sansFacture ? motifDerog.trim() : undefined,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Enregistrer une dépense structurée"
        className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full max-h-[92vh] overflow-y-auto p-5 space-y-4 shadow-xl text-xs"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="font-display font-bold text-base text-slate-900">
              Enregistrer / imputer une dépense
            </h3>
            <p className="text-slate-500 mt-0.5">
              Classez la dépense dans le bon poste comptable et affectez-la à 0, 1 ou plusieurs projets.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer la fenêtre de dépense"
            className="text-slate-400 hover:text-slate-700 p-1"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* 1. Nature de dépense */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="dep-nature" className="block font-semibold text-slate-700 mb-1">
                Nature comptable de la dépense *
              </label>
              <select
                id="dep-nature"
                value={nature}
                onChange={(e) => handleNatureChange(e.target.value as ExpenseNature)}
                className="w-full border border-slate-300 rounded-lg p-2 bg-white font-medium text-slate-900"
              >
                {(Object.keys(EXPENSE_NATURE_META) as ExpenseNature[]).map((key) => (
                  <option key={key} value={key}>
                    {EXPENSE_NATURE_META[key].label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="dep-souscat" className="block font-semibold text-slate-700 mb-1">
                Sous-catégorie détaillée *
              </label>
              <select
                id="dep-souscat"
                value={sousCategorie}
                onChange={(e) => setSousCategorie(e.target.value)}
                className="w-full border border-slate-300 rounded-lg p-2 bg-white text-slate-900"
              >
                {EXPENSE_NATURE_META[nature].sousCategories.map((sc) => (
                  <option key={sc} value={sc}>
                    {sc}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <p className="text-[11px] text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
            {EXPENSE_NATURE_META[nature].description}
          </p>

          {/* 2. Détails facture */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="dep-poste" className="block font-semibold text-slate-700 mb-1">
                Objet / Libellé précis *
              </label>
              <input
                id="dep-poste"
                type="text"
                value={poste}
                onChange={(e) => setPoste(e.target.value)}
                placeholder="Ex. : Impression bâches grand format ou Plombier locaux"
                className="w-full border border-slate-300 rounded-lg p-2"
              />
            </div>
            <div>
              <label htmlFor="dep-fournisseur" className="block font-semibold text-slate-700 mb-1">
                Fournisseur / Prestataire / Bénéficiaire *
              </label>
              <input
                id="dep-fournisseur"
                type="text"
                value={fournisseur}
                onChange={(e) => setFournisseur(e.target.value)}
                placeholder="Ex. : Imprimerie Nimba ou Mamadou Diallo"
                className="w-full border border-slate-300 rounded-lg p-2"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="dep-montant" className="block font-semibold text-slate-700 mb-1">
                Montant total (GNF) *
              </label>
              <input
                id="dep-montant"
                type="number"
                value={montant}
                onChange={(e) => setMontant(e.target.value)}
                placeholder="Ex. : 1000000"
                className="w-full border border-slate-300 rounded-lg p-2 font-mono-num"
              />
            </div>
            <div>
              <label htmlFor="dep-mode" className="block font-semibold text-slate-700 mb-1">
                Mode de règlement
              </label>
              <select
                id="dep-mode"
                value={modePaiement}
                onChange={(e) => setModePaiement(e.target.value as PaymentMethod)}
                className="w-full border border-slate-300 rounded-lg p-2 bg-white"
              >
                <option>Orange Money</option>
                <option>MTN MoMo</option>
                <option>Virement bancaire</option>
                <option>Chèque</option>
                <option>Espèces</option>
              </select>
            </div>
            <div>
              <label htmlFor="dep-facture" className="block font-semibold text-slate-700 mb-1">
                Référence facture (FIN-01)
              </label>
              <input
                id="dep-facture"
                type="text"
                disabled={sansFacture}
                value={factureRef}
                onChange={(e) => setFactureRef(e.target.value)}
                placeholder="FAC-FOURN-2026-..."
                className="w-full border border-slate-300 rounded-lg p-2 font-mono-num disabled:bg-slate-100"
              />
            </div>
          </div>

          {isDirectrice && (
            <div className="space-y-2">
              <label className="flex items-center gap-2 text-slate-700">
                <input
                  type="checkbox"
                  checked={sansFacture}
                  onChange={(e) => setSansFacture(e.target.checked)}
                />
                Accorder dérogation artisan sans facture (Directrice)
              </label>
              {sansFacture && (
                <div>
                  <label htmlFor="dep-motif" className="block font-semibold text-rose-700 mb-1">
                    Motif obligatoire de la dérogation
                  </label>
                  <input
                    id="dep-motif"
                    type="text"
                    value={motifDerog}
                    onChange={(e) => setMotifDerog(e.target.value)}
                    placeholder="Ex. : Petit artisan de proximité sans facturier — reçu manuel signé"
                    className="w-full border border-rose-300 rounded-lg p-2"
                  />
                </div>
              )}
            </div>
          )}

          {/* 3. Dispatching sur projets */}
          <div className="border border-slate-200 rounded-xl p-3.5 space-y-3 bg-slate-50/70">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <p className="font-semibold text-slate-900 flex items-center gap-1.5">
                  <Split className="w-3.5 h-3.5 text-[#033a5f]" />
                  Dispatching & imputation sur projet(s)
                </p>
                <p className="text-[11px] text-slate-500">
                  Affectez ce coût à une commande, ventilez-le sur plusieurs commandes, ou laissez-le en charge d'agence.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'HORS_PROJET', label: 'Hors projet (Structure)' },
                { id: 'UNIQUE', label: '100 % sur 1 projet' },
                { id: 'MULTI', label: 'Ventiler sur plusieurs' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setDispatchMode(opt.id as DispatchMode)}
                  className={`px-2.5 py-2 rounded-lg border text-[11px] font-semibold transition-colors ${
                    dispatchMode === opt.id
                      ? 'concam-red-gradient shadow-sm shadow-concam-red/30 text-white'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {dispatchMode === 'UNIQUE' && (
              <div>
                <label htmlFor="dep-cmd-unique" className="block font-semibold text-slate-700 mb-1">
                  Commande imputée à 100 %
                </label>
                {orders.length === 0 ? (
                  <p className="text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2">
                    Aucune commande créée pour le moment. Basculez sur « Hors projet » ou créez d'abord une commande.
                  </p>
                ) : (
                  <select
                    id="dep-cmd-unique"
                    value={singleOrderId}
                    onChange={(e) => setSingleOrderId(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg p-2 bg-white"
                  >
                    {orders.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.id} — {o.clientNom} ({o.titre})
                      </option>
                    ))}
                  </select>
                )}
              </div>
            )}

            {dispatchMode === 'MULTI' && (
              <div className="space-y-2.5">
                {orders.length < 1 ? (
                  <p className="text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2">
                    Aucune commande disponible pour la ventilation multi-projets.
                  </p>
                ) : (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] text-slate-600">
                        Cochez les commandes concernées et saisissez la part en GNF :
                      </span>
                      <button
                        type="button"
                        onClick={handleEqualSplit}
                        disabled={selectedMultiIds.length === 0 || totalMontantNum <= 0}
                        className="px-2.5 py-1 rounded border border-slate-300 bg-white text-[#033a5f] font-semibold hover:bg-slate-100 disabled:opacity-40"
                      >
                        Répartir à parts égales
                      </button>
                    </div>
                    <div className="max-h-44 overflow-y-auto divide-y divide-slate-200 border border-slate-200 rounded-lg bg-white">
                      {orders.map((o) => {
                        const checked = o.id in multiRows;
                        const valNum = Math.max(0, Number(multiRows[o.id]) || 0);
                        const pct =
                          totalMontantNum > 0 && checked
                            ? Math.round((valNum / totalMontantNum) * 100)
                            : 0;
                        return (
                          <div
                            key={o.id}
                            className="p-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                          >
                            <label className="flex items-center gap-2 min-w-0 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleMultiOrder(o.id)}
                              />
                              <span className="truncate">
                                <span className="font-mono-num font-bold text-[#033a5f]">{o.id}</span>
                                <span className="text-slate-700 ml-1.5">{o.titre}</span>
                              </span>
                            </label>
                            {checked && (
                              <div className="flex items-center gap-2 shrink-0">
                                <input
                                  type="number"
                                  aria-label={`Montant imputé à ${o.id}`}
                                  value={multiRows[o.id] ?? ''}
                                  onChange={(e) =>
                                    setMultiRows((prev) => ({ ...prev, [o.id]: e.target.value }))
                                  }
                                  placeholder="Montant GNF"
                                  className="w-36 border border-slate-300 rounded px-2 py-1 font-mono-num text-right"
                                />
                                <span className="font-mono-num text-[11px] text-slate-500 w-10 text-right">
                                  {pct} %
                                </span>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                    <div
                      className={`flex items-center justify-between px-3 py-2 rounded-lg border text-[11px] font-mono-num ${
                        totalMontantNum > 0 && multiSum === totalMontantNum
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                          : 'bg-amber-50 border-amber-200 text-amber-900'
                      }`}
                    >
                      <span>
                        Total ventilé : <strong>{formatGNF(multiSum)}</strong> / {formatGNF(totalMontantNum)}
                      </span>
                      <span>
                        {totalMontantNum > 0 && multiSum === totalMontantNum ? (
                          <span className="inline-flex items-center gap-1 font-sans font-semibold">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Équilibré
                          </span>
                        ) : (
                          `Écart : ${formatGNF(totalMontantNum - multiSum)}`
                        )}
                      </span>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50"
            >
              Annuler
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg concam-red-gradient text-white shadow-sm shadow-concam-red/30 font-semibold hover:brightness-110"
            >
              Enregistrer la dépense
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

interface DispatchDepenseModalProps {
  depense: Depense | null;
  orders: Order[];
  onClose: () => void;
  onSave: (depenseId: string, allocations: ExpenseAllocation[]) => void;
}

export const DispatchDepenseModal: React.FC<DispatchDepenseModalProps> = ({
  depense,
  orders,
  onClose,
  onSave,
}) => {
  const [mode, setMode] = useState<DispatchMode>('UNIQUE');
  const [singleOrderId, setSingleOrderId] = useState('');
  const [multiRows, setMultiRows] = useState<Record<string, string>>({});
  const [error, setError] = useState('');

  useEffect(() => {
    if (!depense) return;
    setError('');
    if (depense.allocations && depense.allocations.length > 1) {
      setMode('MULTI');
      const map: Record<string, string> = {};
      for (const a of depense.allocations) {
        map[a.commandeId] = String(a.montant);
      }
      setMultiRows(map);
      setSingleOrderId(depense.allocations[0].commandeId);
    } else if (depense.allocations && depense.allocations.length === 1) {
      setMode('UNIQUE');
      setSingleOrderId(depense.allocations[0].commandeId);
      setMultiRows({ [depense.allocations[0].commandeId]: String(depense.montantReel) });
    } else if (depense.commandeId) {
      setMode('UNIQUE');
      setSingleOrderId(depense.commandeId);
      setMultiRows({ [depense.commandeId]: String(depense.montantReel) });
    } else {
      setMode(orders.length > 0 ? 'UNIQUE' : 'HORS_PROJET');
      setSingleOrderId(orders[0]?.id || '');
      setMultiRows(orders[0] ? { [orders[0].id]: String(depense.montantReel) } : {});
    }
  }, [depense, orders]);

  if (!depense) return null;

  const total = depense.montantReel || 0;
  const nature = inferExpenseNature(depense);
  const selectedIds = Object.keys(multiRows);
  const multiSum = Object.values(multiRows).reduce((s, v) => s + Math.max(0, Number(v) || 0), 0);

  const handleEqualSplit = () => {
    if (selectedIds.length === 0 || total <= 0) return;
    const even = normalizeEvenAllocations(selectedIds, total);
    const next: Record<string, string> = {};
    for (const item of even) {
      next[item.commandeId] = String(item.montant);
    }
    setMultiRows(next);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === 'HORS_PROJET') {
      onSave(depense.id, []);
      onClose();
      return;
    }
    if (mode === 'UNIQUE') {
      if (!singleOrderId) {
        setError('Sélectionnez une commande cible.');
        return;
      }
      onSave(depense.id, [{ commandeId: singleOrderId, montant: total, pourcentage: 100 }]);
      onClose();
      return;
    }

    const built: ExpenseAllocation[] = Object.entries(multiRows)
      .map(([id, val]) => {
        const amt = Math.max(0, Number(val) || 0);
        return {
          commandeId: id,
          montant: amt,
          pourcentage: total > 0 ? Math.round((amt / total) * 100) : 0,
        };
      })
      .filter((a) => a.montant > 0);

    if (built.length === 0) {
      setError('Indiquez au moins un montant ventilé.');
      return;
    }
    const sum = built.reduce((s, a) => s + a.montant, 0);
    if (sum !== total) {
      setError(`La ventilation (${formatGNF(sum)}) doit être égale à ${formatGNF(total)}.`);
      return;
    }
    onSave(depense.id, built);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Dispatcher la dépense sur des projets"
        className="bg-white border border-slate-200 rounded-xl max-w-lg w-full p-5 space-y-4 shadow-xl text-xs"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="font-display font-bold text-base text-slate-900">
              Dispatcher la dépense sur projet(s)
            </h3>
            <p className="text-slate-500 mt-0.5">
              {depense.poste} · {EXPENSE_NATURE_META[nature].shortLabel} ·{' '}
              <span className="font-mono-num font-semibold text-slate-800">{formatGNF(total)}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer le dispatching"
            className="text-slate-400 hover:text-slate-700 p-1"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          {error && (
            <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid grid-cols-3 gap-2">
            {[
              { id: 'HORS_PROJET', label: 'Hors projet' },
              { id: 'UNIQUE', label: '100 % sur 1 projet' },
              { id: 'MULTI', label: 'Ventiler (Multi)' },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setMode(opt.id as DispatchMode)}
                className={`px-2.5 py-2 rounded-lg border text-[11px] font-semibold ${
                  mode === opt.id
                    ? 'concam-red-gradient shadow-sm shadow-concam-red/30 text-white'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {mode === 'UNIQUE' && (
            <div>
              <label htmlFor="disp-single" className="block font-semibold text-slate-700 mb-1">
                Commande qui supporte 100 % de cette dépense
              </label>
              <select
                id="disp-single"
                value={singleOrderId}
                onChange={(e) => setSingleOrderId(e.target.value)}
                className="w-full border border-slate-300 rounded-lg p-2 bg-white"
              >
                {orders.length === 0 ? (
                  <option value="">Aucune commande disponible</option>
                ) : (
                  orders.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.id} — {o.clientNom} ({o.titre})
                    </option>
                  ))
                )}
              </select>
            </div>
          )}

          {mode === 'MULTI' && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-slate-600">Répartition exacte par commande :</span>
                <button
                  type="button"
                  onClick={handleEqualSplit}
                  disabled={selectedIds.length === 0}
                  className="px-2.5 py-1 rounded border border-slate-300 bg-white text-[#033a5f] font-semibold hover:bg-slate-50"
                >
                  Répartir à parts égales
                </button>
              </div>
              <div className="max-h-48 overflow-y-auto divide-y divide-slate-200 border border-slate-200 rounded-lg">
                {orders.map((o) => {
                  const checked = o.id in multiRows;
                  return (
                    <div key={o.id} className="p-2.5 flex items-center justify-between gap-2">
                      <label className="flex items-center gap-2 min-w-0 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setMultiRows((prev) => {
                              const next = { ...prev };
                              if (o.id in next) delete next[o.id];
                              else next[o.id] = '';
                              return next;
                            })
                          }
                        />
                        <span className="truncate">
                          <span className="font-mono-num font-bold text-[#033a5f]">{o.id}</span>{' '}
                          <span className="text-slate-700">{o.titre}</span>
                        </span>
                      </label>
                      {checked && (
                        <input
                          type="number"
                          aria-label={`Part GNF pour ${o.id}`}
                          value={multiRows[o.id] ?? ''}
                          onChange={(e) =>
                            setMultiRows((prev) => ({ ...prev, [o.id]: e.target.value }))
                          }
                          className="w-32 border border-slate-300 rounded px-2 py-1 font-mono-num text-right"
                        />
                      )}
                    </div>
                  );
                })}
              </div>
              <p
                className={`text-[11px] font-mono-num px-2.5 py-1.5 rounded border ${
                  multiSum === total
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-amber-50 border-amber-200 text-amber-900'
                }`}
              >
                Ventilé : {formatGNF(multiSum)} / {formatGNF(total)} (Écart : {formatGNF(total - multiSum)})
              </p>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-lg border border-slate-200"
            >
              Annuler
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 rounded-lg concam-red-gradient text-white shadow-sm shadow-concam-red/30 font-semibold"
            >
              Valider le dispatching
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
