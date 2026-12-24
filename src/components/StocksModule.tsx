import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownUp,
  CheckCircle2,
  ClipboardCheck,
  Package,
  Plus,
  X,
} from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import type { InventoryCycle, Order, StockArticle, StockMovement, UniteId } from '../types/concam';
import { formatGNF } from '../utils/businessRules';
import { TrendingUp } from 'lucide-react';
import { UniteScopeFilter, type UniteScope } from './UniteScopeFilter';

export const StocksModule: React.FC = () => {
  const {
    currentUser,
    stockArticles: rawStockArticles,
    stockMovements: rawStockMovements,
    inventories: rawInventories,
    orders,
    addStockArticle,
    recordStockMovement,
    generateInventorySession,
    submitInventoryCount,
    validateInventorySession,
  } = useAppState();

  // ═══ Segmentation par compartiment : vue condensée ↔ unité précise ═══
  const [uniteScope, setUniteScope] = useState<UniteScope>('tous');
  const compartimentDe = (compartiment?: UniteId): UniteId => compartiment ?? 'production';
  const stockArticles = useMemo(
    () => rawStockArticles.filter((a) => uniteScope === 'tous' || compartimentDe(a.compartiment) === uniteScope),
    [rawStockArticles, uniteScope]
  );
  const stockMovements = useMemo(
    () => rawStockMovements.filter((m) => uniteScope === 'tous' || compartimentDe(m.compartiment) === uniteScope),
    [rawStockMovements, uniteScope]
  );
  const inventories = useMemo(
    () => rawInventories.filter((i) => uniteScope === 'tous' || compartimentDe(i.compartiment) === uniteScope),
    [rawInventories, uniteScope]
  );
  const countsUnite = useMemo(() => {
    const c: Partial<Record<UniteScope, number>> = { tous: rawStockArticles.length };
    for (const a of rawStockArticles) {
      const u = compartimentDe(a.compartiment);
      c[u] = (c[u] ?? 0) + 1;
    }
    return c;
  }, [rawStockArticles]);

  const [tab, setTab] = useState<'catalogue' | 'mouvements' | 'inventaires' | 'mensuel'>('catalogue');
  const [moveModal, setMoveModal] = useState(false);
  const [mvArticleId, setMvArticleId] = useState(stockArticles[0]?.id || '');
  const [mvType, setMvType] = useState<StockMovement['type']>('Sortie');
  const [mvQty, setMvQty] = useState('10');
  const [mvCmdId, setMvCmdId] = useState(orders[0]?.id || '');
  const [mvMotif, setMvMotif] = useState('');

  // New Article Modal
  const [artModal, setArtModal] = useState(false);
  const [artRef, setArtRef] = useState('');
  const [artDesignation, setArtDesignation] = useState('');
  const [artCategorie, setArtCategorie] = useState<StockArticle['categorie']>('Papier & Carton');
  const [artUnite, setArtUnite] = useState<StockArticle['unite']>('rame');
  const [artQty, setArtQty] = useState('20');
  const [artSeuil, setArtSeuil] = useState('5');
  const [artPrix, setArtPrix] = useState('85000');
  const [artCycle, setArtCycle] = useState<InventoryCycle>('Mensuel');
  const [artFournisseur, setArtFournisseur] = useState('');

  // Local inventory count inputs & cycle generation
  const [selectedCycle, setSelectedCycle] = useState<InventoryCycle>('Journalier');
  const [counts, setCounts] = useState<Record<string, { physique: number; motif?: string }>>({});
  const [inventoryError, setInventoryError] = useState('');

  useEffect(() => {
    if (stockArticles.length === 0) {
      setMvArticleId('');
    } else if (!stockArticles.some((a) => a.id === mvArticleId)) {
      setMvArticleId(stockArticles[0].id);
    }
  }, [stockArticles, mvArticleId]);

  useEffect(() => {
    if (orders.length === 0) {
      setMvCmdId('');
    } else if (!orders.some((o) => o.id === mvCmdId)) {
      setMvCmdId(orders[0].id);
    }
  }, [orders, mvCmdId]);

  const totalStockValue = useMemo(
    () => stockArticles.reduce((s, a) => s + a.quantiteActuelle * a.prixUnitaireGNF, 0),
    [stockArticles]
  );
  const criticalItems = useMemo(
    () => stockArticles.filter((a) => a.quantiteActuelle <= a.seuilMini),
    [stockArticles]
  );
  const activeInventoriesCount = useMemo(
    () => inventories.filter((i) => i.statut !== 'Validé').length,
    [inventories]
  );

  const canValidateInventory = ['directrice', 'comptabilite'].includes(currentUser.role);

  const handleSaveArticle = (e: React.FormEvent) => {
    e.preventDefault();
    if (!artDesignation.trim()) return;
    const qty = Math.max(0, Number(artQty) || 0);
    const seuil = Math.max(0, Number(artSeuil) || 0);
    const created = addStockArticle({
      reference: artRef.trim() || `ART-${String(stockArticles.length + 1).padStart(3, '0')}`,
      designation: artDesignation.trim(),
      categorie: artCategorie,
      unite: artUnite,
      quantiteActuelle: qty,
      seuilMini: seuil,
      seuilMaxi: Math.max(qty, seuil * 4, 20),
      consommationMoyenneMois: Math.max(1, seuil),
      prixUnitaireGNF: Math.max(0, Number(artPrix) || 0),
      emplacement: 'Magasin Siège Kaloum',
      fournisseurHabituel: artFournisseur.trim() || 'Fournisseur local Conakry',
      cycleInventaire: artCycle,
    });
    setMvArticleId(created.id);
    setArtModal(false);
    setArtRef('');
    setArtDesignation('');
    setArtFournisseur('');
  };

  const handleSaveMovement = (e: React.FormEvent) => {
    e.preventDefault();
    const qty = Number(mvQty);
    if (!mvArticleId || !qty || qty <= 0 || !mvMotif.trim()) return;
    const ok = recordStockMovement({
      articleId: mvArticleId,
      type: mvType,
      quantite: qty,
      commandeId: mvType === 'Sortie' && mvCmdId ? mvCmdId : undefined,
      motif: mvMotif.trim(),
    });
    if (ok) {
      setMoveModal(false);
      setMvMotif('');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#e76600]">
            Matières & consommables · Valorisation coût matière par projet
          </p>
          <h1 className="text-2xl font-display font-bold text-slate-900 mt-0.5">
            Stocks et inventaires périodiques
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start">
          <button
            type="button"
            onClick={() => setArtModal(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-800 hover:bg-slate-50"
          >
            <Plus className="w-4 h-4" />
            Nouvel article
          </button>
          <button
            type="button"
            onClick={() => setMoveModal(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg concam-red-gradient text-white shadow-sm shadow-concam-red/30 hover:brightness-110"
          >
            <Plus className="w-4 h-4" />
            Enregistrer entrée / sortie
          </button>
        </div>
      </div>

      {/* Segmentation par compartiment */}
      <div className="bg-white border border-slate-200 rounded-xl p-4">
        <UniteScopeFilter value={uniteScope} onChange={setUniteScope} counts={countsUnite} />
        <p className="text-[11px] text-slate-500 mt-2">
          Les stocks sont cloisonnés par unité : Production (matières premières), Nettoyage (produits), Vente-Loc. — basculez vers la vue condensée pour tout voir.
        </p>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Valorisation du stock disponible (STK-05)</p>
          <p className="text-xl font-display font-bold font-mono-num text-[#033a5f] mt-1">
            {formatGNF(totalStockValue)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Articles sous seuil d'alerte</p>
          <p className="text-xl font-display font-bold font-mono-num text-rose-700 mt-1">
            {criticalItems.length} article(s)
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Inventaires périodiques à valider</p>
          <p className="text-xl font-display font-bold font-mono-num text-slate-900 mt-1">
            {activeInventoriesCount} feuille(s)
          </p>
        </div>
      </div>

      {/* Critical Restock Suggestion Banner */}
      {criticalItems.length > 0 && (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950 space-y-1.5">
          <p className="font-bold flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4 text-amber-600" />
            Fiche de ravitaillement suggérée (sous seuil mini)
          </p>
          <div className="flex flex-wrap gap-x-6 gap-y-1">
            {criticalItems.map((a) => (
              <span key={a.id}>
                <strong>{a.designation}</strong> : {a.quantiteActuelle} {a.unite}(s) restant(s) — suggéré :{' '}
                <strong className="font-mono-num text-[#033a5f]">
                  +{Math.max(a.seuilMaxi - a.quantiteActuelle, a.consommationMoyenneMois)} {a.unite}(s)
                </strong>{' '}
                ({a.fournisseurHabituel})
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl w-fit">
        {[
          { id: 'catalogue', label: `Catalogue (${stockArticles.length})`, icon: Package },
          { id: 'mouvements', label: `Mouvements (${stockMovements.length})`, icon: ArrowDownUp },
          { id: 'inventaires', label: `Inventaires périodiques`, icon: ClipboardCheck },
          { id: 'mensuel', label: `Gestion mensuelle`, icon: TrendingUp },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as typeof tab)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg whitespace-nowrap ${
                tab === t.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {tab === 'catalogue' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                  <th className="py-3 px-4">Réf & Désignation</th>
                  <th className="py-3 px-3">Catégorie</th>
                  <th className="py-3 px-3">Cycle inventaire</th>
                  <th className="py-3 px-3 text-right">Stock actuel</th>
                  <th className="py-3 px-3 text-right">Seuil mini</th>
                  <th className="py-3 px-4 text-right">Valorisation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {stockArticles.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 px-4 text-center text-xs text-slate-500">
                      Aucun article en stock. Cliquez sur « Nouvel article » pour créer votre catalogue matière.
                    </td>
                  </tr>
                ) : (
                  stockArticles.map((a) => {
                    const isLow = a.quantiteActuelle <= a.seuilMini;
                    return (
                      <tr key={a.id} className={`hover:bg-slate-50 ${isLow ? 'bg-rose-50/35' : ''}`}>
                        <td className="py-3 px-4">
                          <span className="font-mono-num text-[11px] font-bold text-[#033a5f]">{a.reference}</span>
                          <p className="font-semibold text-slate-900">{a.designation}</p>
                          <p className="text-[11px] text-slate-500">{a.emplacement} · {a.fournisseurHabituel}</p>
                        </td>
                        <td className="py-3 px-3 text-slate-700">{a.categorie}</td>
                        <td className="py-3 px-3 font-medium text-slate-700">{a.cycleInventaire}</td>
                        <td className="py-3 px-3 text-right font-mono-num font-bold">
                          <span className={isLow ? 'text-rose-700' : 'text-slate-900'}>
                            {a.quantiteActuelle} {a.unite}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-right font-mono-num text-slate-500">
                          {a.seuilMini} {a.unite}
                        </td>
                        <td className="py-3 px-4 text-right font-mono-num font-semibold text-slate-900">
                          {formatGNF(a.quantiteActuelle * a.prixUnitaireGNF)}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'mouvements' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-3">Type</th>
                  <th className="py-3 px-3">Article</th>
                  <th className="py-3 px-3">Commande / Motif</th>
                  <th className="py-3 px-3 text-right">Quantité</th>
                  <th className="py-3 px-4 text-right">Coût matière</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {stockMovements.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 px-4 text-center text-xs text-slate-500">
                      Aucun mouvement de stock enregistré.
                    </td>
                  </tr>
                ) : (
                  stockMovements.map((m) => (
                    <tr key={m.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4 font-mono-num text-slate-600">{m.date}</td>
                      <td className="py-3 px-3 font-semibold">
                        <span className={m.type === 'Sortie' ? 'text-amber-700' : 'text-emerald-700'}>
                          {m.type}
                        </span>
                      </td>
                      <td className="py-3 px-3 font-medium text-slate-900">{m.articleNom}</td>
                      <td className="py-3 px-3 text-slate-600">
                        {m.commandeId && <span className="font-mono-num font-semibold text-[#033a5f] mr-2">{m.commandeId}</span>}
                        {m.motif}
                      </td>
                      <td className="py-3 px-3 text-right font-mono-num font-semibold">{m.quantite}</td>
                      <td className="py-3 px-4 text-right font-mono-num">{formatGNF(m.valeurGNF)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'inventaires' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-slate-900">
                Génération des feuilles d'inventaire par cycle (Tableau 9 · STK-02)
              </p>
              <p className="text-[11px] text-slate-500">
                Sélectionnez un cycle pour générer la feuille de comptage avec les quantités théoriques actuelles.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <select
                aria-label="Cycle d'inventaire"
                value={selectedCycle}
                onChange={(e) => setSelectedCycle(e.target.value as InventoryCycle)}
                className="border border-slate-300 rounded-lg px-3 py-1.5 text-xs bg-white font-medium"
              >
                <option value="Journalier">Journalier</option>
                <option value="Hebdomadaire">Hebdomadaire</option>
                <option value="Mensuel">Mensuel</option>
                <option value="Trimestriel">Trimestriel (complet)</option>
              </select>
              <button
                type="button"
                onClick={() => {
                  setInventoryError('');
                  generateInventorySession(selectedCycle);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg concam-red-gradient text-white shadow-sm shadow-concam-red/30 hover:brightness-110 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Générer feuille d'inventaire
              </button>
            </div>
          </div>

          {inventoryError && (
            <div
              role="alert"
              className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-900 flex items-center gap-2 font-medium"
            >
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{inventoryError}</span>
            </div>
          )}

          {inventories.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-xs text-slate-500">
              Aucune feuille d'inventaire générée pour le moment.
            </div>
          ) : (
            inventories.map((inv) => (
            <div key={inv.id} className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-mono-num font-bold text-[#033a5f]">{inv.id}</span>
                    <span className="font-semibold text-slate-800">Cycle {inv.cycle}</span>
                    <span className="text-slate-500">· {inv.date}</span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Saisie : {inv.responsableSaisie} · Statut : <strong>{inv.statut}</strong>
                    {inv.validateur ? ` (Validé par ${inv.validateur})` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {inv.statut !== 'Validé' && (
                    <button
                      type="button"
                      onClick={() => {
                        const res = submitInventoryCount(inv.id, counts);
                        if (!res.ok) {
                          setInventoryError(res.error || 'Motif obligatoire pour tout écart (STK-03).');
                        } else {
                          setInventoryError('');
                        }
                      }}
                      className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 hover:bg-slate-50"
                    >
                      Enregistrer comptage
                    </button>
                  )}
                  {inv.statut === 'À valider' && canValidateInventory && (
                    <button
                      type="button"
                      onClick={() => {
                        setInventoryError('');
                        validateInventorySession(inv.id);
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Valider les écarts
                    </button>
                  )}
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                      <th className="py-2.5 px-4">Article</th>
                      <th className="py-2.5 px-3 text-right">Théorique</th>
                      <th className="py-2.5 px-3 text-right">Physique saisi</th>
                      <th className="py-2.5 px-3 text-right">Écart</th>
                      <th className="py-2.5 px-4">Motif d'écart</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {inv.lignes.map((l) => {
                      const localVal = counts[l.articleId]?.physique ?? l.quantitePhysique;
                      const ecart = localVal - l.quantiteTheorique;
                      return (
                        <tr key={l.articleId}>
                          <td className="py-2.5 px-4 font-medium text-slate-900">{l.designation}</td>
                          <td className="py-2.5 px-3 text-right font-mono-num">{l.quantiteTheorique} {l.unite}</td>
                          <td className="py-2.5 px-3 text-right">
                            <input
                              type="number"
                              disabled={inv.statut === 'Validé'}
                              value={localVal}
                              onChange={(e) =>
                                setCounts((prev) => ({
                                  ...prev,
                                  [l.articleId]: {
                                    ...prev[l.articleId],
                                    physique: Number(e.target.value),
                                  },
                                }))
                              }
                              className="w-20 text-right border border-slate-300 rounded px-2 py-1 font-mono-num"
                            />
                          </td>
                          <td className={`py-2.5 px-3 text-right font-mono-num font-bold ${ecart !== 0 ? 'text-rose-700' : 'text-emerald-700'}`}>
                            {ecart > 0 ? `+${ecart}` : ecart}
                          </td>
                          <td className="py-2.5 px-4">
                            <input
                              type="text"
                              disabled={inv.statut === 'Validé'}
                              value={counts[l.articleId]?.motif ?? l.motifEcart ?? ''}
                              onChange={(e) =>
                                setCounts((prev) => ({
                                  ...prev,
                                  [l.articleId]: {
                                    physique: localVal,
                                    motif: e.target.value,
                                  },
                                }))
                              }
                              placeholder={ecart !== 0 ? 'Motif obligatoire (STK-03)' : 'Aucun écart'}
                              className="w-full border border-slate-200 rounded px-2 py-1"
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
            ))
          )}
        </div>
      )}

      {/* Modal Nouvel Article */}
      {artModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4">
          <div role="dialog" aria-modal="true" className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-5 space-y-4 shadow-xl text-xs">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-slate-900">Nouvel article en stock</h3>
              <button type="button" onClick={() => setArtModal(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveArticle} className="space-y-3">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Référence</label>
                  <input type="text" value={artRef} onChange={(e) => setArtRef(e.target.value)} placeholder="PAP-01" className="w-full border border-slate-300 rounded-lg p-2 font-mono-num" />
                </div>
                <div className="col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">Désignation *</label>
                  <input type="text" value={artDesignation} onChange={(e) => setArtDesignation(e.target.value)} placeholder="Ex. : Papier couché 170g A3" className="w-full border border-slate-300 rounded-lg p-2" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Catégorie</label>
                  <select value={artCategorie} onChange={(e) => setArtCategorie(e.target.value as StockArticle['categorie'])} className="w-full border border-slate-300 rounded-lg p-2 bg-white">
                    <option value="Papier & Carton">Papier & Carton</option>
                    <option value="Encres & Consommables">Encres & Consommables</option>
                    <option value="Bâches & Vinyles">Bâches & Vinyles</option>
                    <option value="Objets vierges">Objets vierges</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Unité</label>
                  <select value={artUnite} onChange={(e) => setArtUnite(e.target.value as StockArticle['unite'])} className="w-full border border-slate-300 rounded-lg p-2 bg-white">
                    <option value="rame">rame</option>
                    <option value="feuille">feuille</option>
                    <option value="rouleau">rouleau</option>
                    <option value="litre">litre</option>
                    <option value="pièce">pièce</option>
                    <option value="kg">kg</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Qté initiale</label>
                  <input type="number" min={0} value={artQty} onChange={(e) => setArtQty(e.target.value)} className="w-full border border-slate-300 rounded-lg p-2 font-mono-num" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Seuil mini</label>
                  <input type="number" min={0} value={artSeuil} onChange={(e) => setArtSeuil(e.target.value)} className="w-full border border-slate-300 rounded-lg p-2 font-mono-num" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Prix unit. (GNF)</label>
                  <input type="number" min={0} value={artPrix} onChange={(e) => setArtPrix(e.target.value)} className="w-full border border-slate-300 rounded-lg p-2 font-mono-num" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Cycle d'inventaire</label>
                  <select value={artCycle} onChange={(e) => setArtCycle(e.target.value as InventoryCycle)} className="w-full border border-slate-300 rounded-lg p-2 bg-white">
                    <option value="Journalier">Journalier</option>
                    <option value="Hebdomadaire">Hebdomadaire</option>
                    <option value="Mensuel">Mensuel</option>
                    <option value="Trimestriel">Trimestriel</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Fournisseur habituel</label>
                  <input type="text" value={artFournisseur} onChange={(e) => setArtFournisseur(e.target.value)} placeholder="Ex. : Papeterie Kaloum" className="w-full border border-slate-300 rounded-lg p-2" />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setArtModal(false)} className="px-3 py-1.5 rounded-lg border border-slate-200">Annuler</button>
                <button type="submit" disabled={!artDesignation.trim()} className="px-3.5 py-1.5 rounded-lg concam-red-gradient text-white shadow-sm shadow-concam-red/30 font-semibold disabled:opacity-40">Ajouter au catalogue</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Mouvement Stock */}
      {moveModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4">
          <div role="dialog" aria-modal="true" className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-slate-900">Mouvement de stock</h3>
              <button type="button" onClick={() => setMoveModal(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-4 h-4" />
              </button>
            </div>
            {stockArticles.length === 0 ? (
              <div className="space-y-3 text-xs">
                <p className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-900">
                  Ajoutez d'abord au moins un article au catalogue avant de saisir une entrée ou sortie.
                </p>
                <div className="flex justify-end gap-2">
                  <button type="button" onClick={() => setMoveModal(false)} className="px-3 py-1.5 rounded-lg border border-slate-200">Fermer</button>
                  <button
                    type="button"
                    onClick={() => {
                      setMoveModal(false);
                      setArtModal(true);
                    }}
                    className="px-3.5 py-1.5 rounded-lg concam-red-gradient text-white shadow-sm shadow-concam-red/30 font-semibold"
                  >
                    Créer un article
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSaveMovement} className="space-y-3 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Article</label>
                  <select value={mvArticleId} onChange={(e) => setMvArticleId(e.target.value)} className="w-full border border-slate-300 rounded-lg p-2 bg-white">
                    {stockArticles.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.designation} ({a.quantiteActuelle} {a.unite})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Type</label>
                    <select value={mvType} onChange={(e) => setMvType(e.target.value as StockMovement['type'])} className="w-full border border-slate-300 rounded-lg p-2 bg-white">
                      <option value="Sortie">Sortie (coût matière projet)</option>
                      <option value="Entrée">Entrée (ravitaillement)</option>
                      <option value="Retour">Retour</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Quantité</label>
                    <input type="number" min={1} value={mvQty} onChange={(e) => setMvQty(e.target.value)} className="w-full border border-slate-300 rounded-lg p-2 font-mono-num" />
                  </div>
                </div>
                {mvType === 'Sortie' && (
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Rattacher à la commande (STK-01)</label>
                    <select value={mvCmdId} onChange={(e) => setMvCmdId(e.target.value)} className="w-full border border-slate-300 rounded-lg p-2 bg-white">
                      {orders.length === 0 ? (
                        <option value="">Aucune commande</option>
                      ) : (
                        orders.map((o) => (
                          <option key={o.id} value={o.id}>{o.id} — {o.clientNom}</option>
                        ))
                      )}
                    </select>
                  </div>
                )}
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Motif *</label>
                  <input type="text" value={mvMotif} onChange={(e) => setMvMotif(e.target.value)} placeholder="Ex. : Tirage complémentaire flyers..." className="w-full border border-slate-300 rounded-lg p-2" />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button type="button" onClick={() => setMoveModal(false)} className="px-3 py-1.5 rounded-lg border border-slate-200">Annuler</button>
                  <button type="submit" disabled={!mvMotif.trim()} className="px-3.5 py-1.5 rounded-lg concam-red-gradient text-white shadow-sm shadow-concam-red/30 font-semibold disabled:opacity-40">Valider</button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* ═══ GESTION MENSUELLE : statistiques d'utilisation par mois, matériel et projet ═══ */}
      {tab === 'mensuel' && (
        <div className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs font-bold text-slate-700 inline-flex items-center gap-1.5 mb-1">
              <TrendingUp className="w-4 h-4 text-concam-royal" /> Gestion mensuelle des stocks — suivi d'utilisation
            </p>
            <p className="text-[11px] text-slate-500">
              Chaque mois, ce que l'unité a consommé : entrées, sorties, valeur mobilisée, et répartition du matériel utilisé par projet/client. Respectez la segmentation en haut de page pour cibler un compartiment.
            </p>
          </div>

          <MonthlyStats movements={stockMovements} articles={stockArticles} orders={orders} />
        </div>
      )}
    </div>
  );
};

/** ═══ STATISTIQUES MENSUELLES D'UTILISATION (exigence Direction) ═══ */
const MonthlyStats: React.FC<{
  movements: StockMovement[];
  articles: StockArticle[];
  orders: Order[];
}> = ({ movements, articles, orders }) => {
  const [mois, setMois] = useState<string>('');

  const parMois = useMemo(() => {
    const map = new Map<string, StockMovement[]>();
    for (const m of movements) {
      // date JJ/MM/AAAA → clé MM/AAAA
      const parts = m.date.split('/');
      if (parts.length !== 3) continue;
      const cle = `${parts[1]}/${parts[2]}`;
      const arr = map.get(cle) ?? [];
      arr.push(m);
      map.set(cle, arr);
    }
    return [...map.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1));
  }, [movements]);

  const moisActif = mois || parMois[0]?.[0] || '';
  const mvs = parMois.find(([cle]) => cle === moisActif)?.[1] ?? [];
  const entrees = mvs.filter((m) => m.type === 'Entrée');
  const sorties = mvs.filter((m) => m.type === 'Sortie');
  const valeurEntrees = entrees.reduce((s, m) => s + m.valeurGNF, 0);
  const valeurSorties = sorties.reduce((s, m) => s + m.valeurGNF, 0);
  const ajustements = mvs.filter((m) => m.type === 'Ajustement');
  const retourArticle = (m: StockMovement) => articles.find((a) => a.id === m.articleId);

  // Utilisation par projet/client (sorties rattachées à une commande)
  const parProjet = useMemo(() => {
    const map = new Map<string, { titre: string; client: string; quantites: { nom: string; qte: number; unite: string; valeur: number }[]; valeur: number }>();
    for (const m of sorties) {
      if (!m.commandeId) continue;
      const o = orders.find((x) => x.id === m.commandeId);
      const entry = map.get(m.commandeId) ?? {
        titre: o?.titre ?? m.commandeId,
        client: o?.clientNom ?? '—',
        quantites: [],
        valeur: 0,
      };
      const deja = entry.quantites.find((q) => q.nom === m.articleNom);
      if (deja) {
        deja.qte += m.quantite;
        deja.valeur += m.valeurGNF;
      } else {
        entry.quantites.push({ nom: m.articleNom, qte: m.quantite, unite: retourArticle(m)?.unite ?? 'unité', valeur: m.valeurGNF });
      }
      entry.valeur += m.valeurGNF;
      map.set(m.commandeId, entry);
    }
    return [...map.entries()];
  }, [sorties, orders]);

  return (
    <div className="space-y-4">
      {/* Sélecteur de mois */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex items-center gap-3 flex-wrap">
        <label className="text-xs font-semibold text-slate-700">Mois :</label>
        <select value={moisActif} onChange={(e) => setMois(e.target.value)} className="border border-slate-300 rounded-lg px-2.5 py-2 text-xs bg-white min-w-[130px]">
          {parMois.map(([cle]) => <option key={cle} value={cle}>{cle}</option>)}
        </select>
        <span className="text-xs text-slate-500">{mvs.length} mouvement(s) sur le mois sélectionné</span>
      </div>

      {mvs.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-400">
          Aucun mouvement ce mois — les statistiques d'utilisation apparaîtront dès les premiers mouvements.
        </div>
      ) : (
        <>
          {/* KPIs du mois */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { label: 'Entrées du mois', value: formatGNF(valeurEntrees), tone: 'text-emerald-700' },
              { label: 'Sorties du mois', value: formatGNF(valeurSorties), tone: 'text-rose-700' },
              { label: 'Consommation nette', value: formatGNF(valeurSorties), tone: 'text-concam-navy' },
              { label: 'Ajustements inventaire', value: String(ajustements.length), tone: 'text-amber-700' },
            ].map((k) => (
              <div key={k.label} className="bg-white border border-slate-200 rounded-xl px-4 py-3">
                <p className="text-[11px] text-slate-500">{k.label}</p>
                <p className={`font-display font-bold text-sm mt-1 ${k.tone}`}>{k.value}</p>
              </div>
            ))}
          </div>

          {/* Utilisation par projet/client */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100">
              <p className="text-xs font-bold text-slate-700">Matériel utilisé par projet / client (sorties rattachées)</p>
            </div>
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-500">
                <tr><th className="text-left px-4 py-2.5">Projet / Commande</th><th className="text-left">Client</th><th className="text-left">Matériel utilisé</th><th className="text-right">Valeur consommée</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {parProjet.length === 0 && (
                  <tr><td colSpan={4} className="px-4 py-5 text-center text-slate-400">Aucune sortie rattachée à un projet ce mois.</td></tr>
                )}
                {parProjet.map(([cmdId, e]) => (
                  <tr key={cmdId}>
                    <td className="px-4 py-2.5 font-mono-num font-semibold text-concam-navy">{cmdId}<span className="block text-[10px] text-slate-400 font-sans font-normal">{e.titre}</span></td>
                    <td className="px-4 text-slate-600">{e.client}</td>
                    <td className="px-4 text-slate-600">{e.quantites.map((q) => `${q.qte} ${q.unite} ${q.nom}`).join(', ')}</td>
                    <td className="px-4 text-right font-mono-num font-semibold">{formatGNF(e.valeur)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
};
