import React, { useMemo, useState } from 'react';
import { Banknote, Boxes, ClipboardList, PackagePlus, Plus, TrendingDown, TrendingUp } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { CarteResponsable } from './CarteResponsable';
import { calculateExecutionRate, formatGNF } from '../utils/businessRules';
import type { UniteId } from '../types/concam';

const UNITE: UniteId = 'production';

export const ProductionModule: React.FC = () => {
  const { currentUser, orders, stockArticles, stockMovements, inventories, caisse, uniteProjets, addCaisseMouvement, addStockArticle, recordStockMovement, generateInventorySession, addUniteProjet, updateUniteProjet, assignOrderExecution } = useAppState();
  const [tab, setTab] = useState<'caisse' | 'stocks' | 'inventaires' | 'projets'>('caisse');

  const articles = stockArticles.filter((a) => (a.compartiment ?? 'production') === 'production');
  const mouvements = stockMovements.filter((m) => (m.compartiment ?? 'production') === 'production');
  const invents = inventories.filter((i) => (i.compartiment ?? 'production') === 'production');
  const caisseProd = caisse.filter((c) => c.unite === UNITE);
  const entrees = caisseProd.filter((c) => c.type === 'Entrée').reduce((s, c) => s + c.montant, 0);
  const sorties = caisseProd.filter((c) => c.type === 'Sortie').reduce((s, c) => s + c.montant, 0);
  const commandesActives = orders.filter((o) => o.poleId === 'impression' && !['CLÔTURÉE', 'ANNULÉE', 'PERDUE'].includes(o.statut));
  const projets = uniteProjets.filter((p) => p.unite === UNITE);

  const kpis = useMemo(
    () => [
      { label: 'Solde caisse', value: formatGNF(entrees - sorties), tone: entrees - sorties >= 0 ? 'text-emerald-700' : 'text-rose-700' },
      { label: 'Entrées / Sorties', value: `${formatGNF(entrees)} / ${formatGNF(sorties)}`, tone: 'text-slate-700' },
      { label: 'Commandes actives', value: String(commandesActives.length), tone: 'text-concam-navy' },
      { label: 'Taux exécution moyen', value: `${commandesActives.length ? Math.round(commandesActives.reduce((s, o) => s + calculateExecutionRate(o.etapesExecution), 0) / commandesActives.length) : 0} %`, tone: 'text-concam-orange' },
      { label: 'Articles stock', value: String(articles.length), tone: 'text-slate-700' },
      { label: 'Projets', value: String(projets.filter((p) => p.statut === 'EN COURS').length), tone: 'text-concam-purple' },
    ],
    [entrees, sorties, commandesActives, articles.length, projets]
  );

  // Formulaires
  const [caisseType, setCaisseType] = useState<'Entrée' | 'Sortie'>('Entrée');
  const [caisseMotif, setCaisseMotif] = useState('');
  const [caisseMontant, setCaisseMontant] = useState('');
  const [artDes, setArtDes] = useState('');
  const [artQte, setArtQte] = useState('');
  const [movArticle, setMovArticle] = useState('');
  const [movType, setMovType] = useState<'Entrée' | 'Sortie'>('Sortie');
  const [movQte, setMovQte] = useState('');
  const [movMotif, setMovMotif] = useState('');
  const [projTitre, setProjTitre] = useState('');
  const [projDate, setProjDate] = useState('');

  return (
    <div className="space-y-6">
      <CarteResponsable unite="production" />
      <div>
        <p className="text-xs font-medium text-[#e76600]">Unité de Production · Impression & supports physiques</p>
        <h1 className="text-2xl font-display font-bold text-slate-900 mt-0.5">Atelier de production</h1>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {kpis.map((k) => (
          <div key={k.label} className="bg-white border border-slate-200 rounded-xl px-4 py-3">
            <p className="text-[11px] text-slate-500">{k.label}</p>
            <p className={`font-display font-bold text-sm mt-1 ${k.tone}`}>{k.value}</p>
          </div>
        ))}
      </div>

      <div className="flex gap-2 overflow-x-auto">
        {([['caisse', 'Caisse & reçus'], ['stocks', 'Matières & stocks'], ['inventaires', 'Inventaires'], ['projets', 'Projets unité']] as const).map(([id, label]) => (
          <button key={id} type="button" onClick={() => setTab(id)} className={`px-3.5 py-2 text-xs font-semibold rounded-lg border ${tab === id ? 'concam-red-gradient text-white border-transparent' : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'}`}>{label}</button>
        ))}
      </div>

      {tab === 'caisse' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 grid sm:grid-cols-5 gap-2 items-end">
            <select value={caisseType} onChange={(e) => setCaisseType(e.target.value as 'Entrée' | 'Sortie')} className="border border-slate-300 rounded-lg px-2.5 py-2 text-xs">
              <option>Entrée</option>
              <option>Sortie</option>
            </select>
            <input value={caisseMotif} onChange={(e) => setCaisseMotif(e.target.value)} placeholder="Motif (ex : achat encres)" className="border border-slate-300 rounded-lg px-2.5 py-2 text-xs sm:col-span-2" />
            <input value={caisseMontant} onChange={(e) => setCaisseMontant(e.target.value)} placeholder="Montant GNF" type="number" className="border border-slate-300 rounded-lg px-2.5 py-2 text-xs" />
            <button
              type="button"
              onClick={() => { if (caisseMotif && Number(caisseMontant) > 0) { addCaisseMouvement({ unite: UNITE, type: caisseType, motif: caisseMotif, montant: Number(caisseMontant) }); setCaisseMotif(''); setCaisseMontant(''); } }}
              className="concam-red-gradient text-white rounded-lg px-3 py-2 text-xs font-semibold hover:brightness-110 inline-flex items-center justify-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" /> Enregistrer
            </button>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-500">
                <tr><th className="text-left px-4 py-2.5">Reçu</th><th className="text-left">Type</th><th className="text-left">Motif</th><th className="text-right">Montant</th><th className="text-left">Auteur</th><th className="text-left">Date</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {caisseProd.length === 0 && <tr><td colSpan={6} className="px-4 py-6 text-center text-slate-400">Aucun mouvement — la caisse de production est vierge.</td></tr>}
                {caisseProd.map((c) => (
                  <tr key={c.id}>
                    <td className="px-4 py-2.5 font-mono-num font-semibold text-concam-navy">{c.recuNumero}</td>
                    <td className="px-4">
                      <span className={`inline-flex items-center gap-1 ${c.type === 'Entrée' ? 'text-emerald-700' : 'text-rose-700'}`}>{c.type === 'Entrée' ? <TrendingUp className="w-3.5 h-3.5" /> : <TrendingDown className="w-3.5 h-3.5" />}{c.type}</span>
                    </td>
                    <td className="px-4 text-slate-700">{c.motif}</td>
                    <td className="px-4 text-right font-mono-num font-semibold">{formatGNF(c.montant)}</td>
                    <td className="px-4 text-slate-500">{c.auteur}</td>
                    <td className="px-4 text-slate-500">{c.date}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'stocks' && (
        <div className="space-y-4">
          <div className="grid lg:grid-cols-2 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
              <p className="text-xs font-bold text-slate-700 inline-flex items-center gap-1.5"><PackagePlus className="w-4 h-4 text-concam-orange" /> Nouvelle matière première</p>
              <div className="grid grid-cols-3 gap-2">
                <input value={artDes} onChange={(e) => setArtDes(e.target.value)} placeholder="Désignation" className="border border-slate-300 rounded-lg px-2.5 py-2 text-xs col-span-2" />
                <input value={artQte} onChange={(e) => setArtQte(e.target.value)} placeholder="Qté initiale" type="number" className="border border-slate-300 rounded-lg px-2.5 py-2 text-xs" />
              </div>
              <button
                type="button"
                onClick={() => { if (artDes) { addStockArticle({ compartiment: 'production', reference: `MP-${Date.now().toString().slice(-5)}`, designation: artDes, categorie: 'Papier & Carton', unite: 'unité', quantiteActuelle: Number(artQte) || 0, seuilMini: 5, seuilMaxi: 100, consommationMoyenneMois: 0, emplacement: 'Atelier', fournisseurHabituel: '—', prixUnitaireGNF: 0, cycleInventaire: 'Hebdomadaire' }); setArtDes(''); setArtQte(''); } }}
                className="concam-red-gradient text-white rounded-lg px-3 py-2 text-xs font-semibold hover:brightness-110 w-full"
              >
                Ajouter au stock production
              </button>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
              <p className="text-xs font-bold text-slate-700 inline-flex items-center gap-1.5"><Boxes className="w-4 h-4 text-concam-orange" /> Mouvement de stock</p>
              <div className="grid grid-cols-2 gap-2">
                <select value={movArticle} onChange={(e) => setMovArticle(e.target.value)} className="border border-slate-300 rounded-lg px-2.5 py-2 text-xs">
                  <option value="">— Article —</option>
                  {articles.map((a) => <option key={a.id} value={a.id}>{a.designation} ({a.quantiteActuelle})</option>)}
                </select>
                <select value={movType} onChange={(e) => setMovType(e.target.value as 'Entrée' | 'Sortie')} className="border border-slate-300 rounded-lg px-2.5 py-2 text-xs"><option>Sortie</option><option>Entrée</option></select>
                <input value={movQte} onChange={(e) => setMovQte(e.target.value)} placeholder="Quantité" type="number" className="border border-slate-300 rounded-lg px-2.5 py-2 text-xs" />
                <input value={movMotif} onChange={(e) => setMovMotif(e.target.value)} placeholder="Motif" className="border border-slate-300 rounded-lg px-2.5 py-2 text-xs" />
              </div>
              <button
                type="button"
                onClick={() => { if (movArticle && Number(movQte) > 0) { recordStockMovement({ articleId: movArticle, type: movType, quantite: Number(movQte), motif: movMotif || (movType === 'Sortie' ? 'Sortie atelier' : 'Entrée atelier') }); setMovQte(''); setMovMotif(''); } }}
                className="concam-red-gradient text-white rounded-lg px-3 py-2 text-xs font-semibold hover:brightness-110 w-full"
              >
                Enregistrer le mouvement
              </button>
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-500"><tr><th className="text-left px-4 py-2.5">Désignation</th><th className="text-right">Stock</th><th className="text-left">Unité</th><th className="text-right">Seuil</th><th className="text-left">État</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {articles.length === 0 && <tr><td colSpan={5} className="px-4 py-6 text-center text-slate-400">Aucune matière enregistrée.</td></tr>}
                {articles.map((a) => {
                  const alerte = a.quantiteActuelle <= a.seuilMini;
                  return (
                    <tr key={a.id} className={alerte ? 'bg-rose-50/60' : ''}>
                      <td className="px-4 py-2.5 font-medium text-slate-800">{a.designation}</td>
                      <td className="px-4 text-right font-mono-num font-semibold">{a.quantiteActuelle}</td>
                      <td className="px-4 text-slate-500">{a.unite}</td>
                      <td className="px-4 text-right text-slate-500">{a.seuilMini}</td>
                      <td className="px-4">{alerte ? <span className="text-rose-700 font-semibold">Sous seuil</span> : <span className="text-emerald-700">OK</span>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {invents.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs font-bold text-slate-700 mb-2">Inventaires production</p>
              <div className="space-y-1.5">
                {invents.slice(0, 5).map((i) => (
                  <div key={i.id} className="flex items-center justify-between text-xs border-b border-slate-100 pb-1.5">
                    <span className="font-mono-num text-concam-navy">{i.id}</span>
                    <span className="text-slate-600">{i.cycle} · {i.date}</span>
                    <span className={`font-semibold ${i.statut === 'Validé' ? 'text-emerald-700' : 'text-amber-700'}`}>{i.statut}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'inventaires' && (
        <div className="space-y-4">
          <button type="button" onClick={() => generateInventorySession('Hebdomadaire')} className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg concam-red-gradient text-white hover:brightness-110"><ClipboardList className="w-4 h-4" /> Générer une feuille d'inventaire (hebdo)</button>
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-500"><tr><th className="text-left px-4 py-2.5">Feuille</th><th className="text-left">Cycle</th><th className="text-left">Date</th><th className="text-left">Articles</th><th className="text-left">Statut</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {invents.length === 0 && <tr><td colSpan={5} className="px-4 py-6 text-center text-slate-400">Aucun inventaire généré.</td></tr>}
                {invents.map((i) => (
                  <tr key={i.id}>
                    <td className="px-4 py-2.5 font-mono-num font-semibold text-concam-navy">{i.id}</td>
                    <td className="px-4">{i.cycle}</td>
                    <td className="px-4 text-slate-500">{i.date}</td>
                    <td className="px-4">{i.lignes.length}</td>
                    <td className="px-4"><span className={`font-semibold ${i.statut === 'Validé' ? 'text-emerald-700' : 'text-amber-700'}`}>{i.statut}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'projets' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 grid sm:grid-cols-4 gap-2 items-end">
            <input value={projTitre} onChange={(e) => setProjTitre(e.target.value)} placeholder="Titre du projet (ex : Panneaux DMG)" className="border border-slate-300 rounded-lg px-2.5 py-2 text-xs sm:col-span-2" />
            <input value={projDate} onChange={(e) => setProjDate(e.target.value)} placeholder="Échéance JJ/MM/AAAA" className="border border-slate-300 rounded-lg px-2.5 py-2 text-xs" />
            <button type="button" onClick={() => { if (projTitre) { addUniteProjet({ unite: UNITE, titre: projTitre, datePrevue: projDate || undefined, responsable: currentUser.nom }); setProjTitre(''); setProjDate(''); } }} className="concam-red-gradient text-white rounded-lg px-3 py-2 text-xs font-semibold hover:brightness-110 inline-flex items-center justify-center gap-1"><Plus className="w-3.5 h-3.5" /> Créer</button>
          </div>
          <div className="grid md:grid-cols-2 gap-4">
            {projets.length === 0 && <div className="bg-white border border-slate-200 rounded-xl p-6 text-center text-sm text-slate-400 md:col-span-2">Aucun projet — créez le premier projet de l'unité.</div>}
            {projets.map((p) => (
              <div key={p.id} className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <p className="font-display font-bold text-sm text-slate-900">{p.titre}</p>
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${p.statut === 'TERMINÉ' || p.statut === 'LIVRÉ' ? 'bg-emerald-50 text-emerald-700' : p.statut === 'EN COURS' ? 'bg-sky-50 text-sky-700' : 'bg-slate-100 text-slate-600'}`}>{p.statut}</span>
                </div>
                <p className="text-xs text-slate-500">{p.clientNom ? `Client : ${p.clientNom} · ` : ''}Échéance : {p.datePrevue || '—'} · Resp. {p.responsable}</p>
                <div className="flex items-center gap-2">
                  <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div className="h-full concam-red-gradient rounded-full" style={{ width: `${p.avancement}%` }} />
                  </div>
                  <span className="text-xs font-mono-num font-bold text-slate-700">{p.avancement} %</span>
                </div>
                <div className="flex gap-2">
                  <button type="button" onClick={() => updateUniteProjet(p.id, { avancement: Math.min(100, p.avancement + 25) })} className="px-2.5 py-1 text-[11px] font-semibold rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50">+25 %</button>
                  {p.statut === 'PLANIFIÉ' && <button type="button" onClick={() => updateUniteProjet(p.id, { statut: 'EN COURS' })} className="px-2.5 py-1 text-[11px] font-semibold rounded-lg border border-sky-200 bg-sky-50 text-sky-700">Démarrer</button>}
                  {p.statut === 'EN COURS' && <button type="button" onClick={() => updateUniteProjet(p.id, { statut: 'TERMINÉ', avancement: 100 })} className="px-2.5 py-1 text-[11px] font-semibold rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700">Terminer</button>}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'caisse' && commandesActives.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-bold text-slate-700 mb-2 inline-flex items-center gap-1.5"><Banknote className="w-4 h-4 text-concam-orange" /> Affectation atelier (responsable)</p>
          <div className="space-y-1.5">
            {commandesActives.slice(0, 4).map((o) => (
              <button key={o.id} type="button" onClick={() => assignOrderExecution(o.id, currentUser.nom, o.deadlineClient)} className="w-full flex items-center justify-between text-xs border-b border-slate-100 pb-1.5 hover:bg-slate-50 rounded px-1 py-1">
                <span className="font-mono-num text-concam-navy font-semibold">{o.id}</span>
                <span className="text-slate-600 truncate">{o.titre}</span>
                <span className="text-[11px] text-concam-orange font-semibold">M'affecter</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
