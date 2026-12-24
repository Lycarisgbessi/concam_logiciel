import React, { useState } from 'react';
import { ArrowLeftRight, Boxes, Plus, ShoppingCart, Tag, Undo2 } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { CarteResponsable } from './CarteResponsable';
import { formatGNF } from '../utils/businessRules';
import { ProjetPanel } from './MediaModule';

const UNITES_INTERNES = [
  { id: 'production', label: 'Unité Production' },
  { id: 'media', label: 'Unité Média' },
  { id: 'nettoyage', label: 'Unité Nettoyage' },
] as const;

export const VenteLocationModule: React.FC = () => {
  const { currentUser, clients, catalogue, transactions, uniteProjets, addCatalogueItem, addVlxTransaction, returnLocation, addUniteProjet, updateUniteProjet } = useAppState();
  const [tab, setTab] = useState<'catalogue' | 'transactions' | 'projets'>('catalogue');

  const itemsVente = catalogue.filter((c) => c.mode === 'Vente');
  const itemsLocation = catalogue.filter((c) => c.mode === 'Location');
  const locationsActives = transactions.filter((t) => t.type === 'Location' && t.statut === 'LOUÉ');
  const ventesInternes = transactions.filter((t) => t.interne);
  const projets = uniteProjets.filter((p) => p.unite === 'vente_location');

  const [cNom, setCNom] = useState('');
  const [cMode, setCMode] = useState<'Vente' | 'Location'>('Vente');
  const [cPrix, setCPrix] = useState('');
  const [cPrixLoc, setCPrixLoc] = useState('');
  const [cQte, setCQte] = useState('1');
  const [tItemId, setTItemId] = useState('');
  const [tDest, setTDest] = useState('');
  const [tQte, setTQte] = useState('1');
  const [tJours, setTJours] = useState('1');
  const [tInterne, setTInterne] = useState(false);

  return (
    <div className="space-y-6">
      <CarteResponsable unite="vente_location" />
      <div>
        <p className="text-xs font-medium text-[#7a1096]">Unité Vente & Location · Responsable logistique</p>
        <h1 className="text-2xl font-display font-bold text-slate-900 mt-0.5">Catalogue & mouvements</h1>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          { label: 'Articles vente', value: String(itemsVente.length), tone: 'text-slate-700' },
          { label: 'Articles location', value: String(itemsLocation.length), tone: 'text-concam-purple' },
          { label: 'Locations actives', value: String(locationsActives.length), tone: locationsActives.length ? 'text-concam-orange' : 'text-slate-400' },
          { label: 'Ventes totales', value: String(transactions.filter((t) => t.type === 'Vente').length), tone: 'text-emerald-700' },
          { label: 'Ventes internes', value: String(ventesInternes.length), tone: 'text-concam-sky' },
          { label: 'Projets en cours', value: String(projets.filter((p) => p.statut === 'EN COURS').length), tone: 'text-slate-700' },
        ].map((k) => (
          <div key={k.label} className="bg-white border border-slate-200 rounded-xl px-4 py-3">
            <p className="text-[11px] text-slate-500">{k.label}</p>
            <p className={`font-display font-bold text-sm mt-1 ${k.tone}`}>{k.value}</p>
          </div>
        ))}
      </div>

      <div className="flex gap-2 overflow-x-auto">
        {([['catalogue', 'Catalogue'], ['transactions', 'Ventes & locations'], ['projets', 'Projets unité']] as const).map(([id, label]) => (
          <button key={id} type="button" onClick={() => setTab(id)} className={`px-3.5 py-2 text-xs font-semibold rounded-lg border ${tab === id ? 'concam-red-gradient text-white border-transparent' : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'}`}>{label}</button>
        ))}
      </div>

      {tab === 'catalogue' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 grid sm:grid-cols-6 gap-2 items-end">
            <input value={cNom} onChange={(e) => setCNom(e.target.value)} placeholder="Article (ex : Sono légère)" className="border border-slate-300 rounded-lg px-2.5 py-2 text-xs sm:col-span-2" />
            <select value={cMode} onChange={(e) => setCMode(e.target.value as 'Vente' | 'Location')} className="border border-slate-300 rounded-lg px-2.5 py-2 text-xs"><option>Vente</option><option>Location</option></select>
            {cMode === 'Vente'
              ? <input value={cPrix} onChange={(e) => setCPrix(e.target.value)} placeholder="Prix vente GNF" type="number" className="border border-slate-300 rounded-lg px-2.5 py-2 text-xs" />
              : <input value={cPrixLoc} onChange={(e) => setCPrixLoc(e.target.value)} placeholder="Prix / jour GNF" type="number" className="border border-slate-300 rounded-lg px-2.5 py-2 text-xs" />}
            <input value={cQte} onChange={(e) => setCQte(e.target.value)} placeholder="Stock" type="number" className="border border-slate-300 rounded-lg px-2.5 py-2 text-xs" />
            <button type="button" onClick={() => { if (cNom) { addCatalogueItem({ nom: cNom, categorie: 'Matériel', mode: cMode, prixVente: cMode === 'Vente' ? Number(cPrix) || 0 : undefined, prixLocationJour: cMode === 'Location' ? Number(cPrixLoc) || 0 : undefined, quantiteStock: Number(cQte) || 1, seuilMini: 1 }); setCNom(''); setCQte('1'); } }} className="concam-red-gradient text-white rounded-lg px-3 py-2 text-xs font-semibold hover:brightness-110 inline-flex items-center justify-center gap-1"><Plus className="w-3.5 h-3.5" /> Ajouter</button>
          </div>
          <div className="grid md:grid-cols-2 gap-4">
            {catalogue.length === 0 && <div className="bg-white border border-slate-200 rounded-xl p-6 text-center text-sm text-slate-400 md:col-span-2">Catalogue vide — ajoutez les articles à vendre ou louer.</div>}
            {catalogue.map((c) => (
              <div key={c.id} className="bg-white border border-slate-200 rounded-xl p-4">
                <div className="flex items-start justify-between gap-2">
                  <p className="font-display font-bold text-sm text-slate-900">{c.nom}</p>
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full inline-flex items-center gap-1 ${c.mode === 'Vente' ? 'bg-emerald-50 text-emerald-700' : 'bg-purple-50 text-purple-700'}`}>{c.mode === 'Vente' ? <ShoppingCart className="w-3 h-3" /> : <Tag className="w-3 h-3" />}{c.mode}</span>
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  {c.mode === 'Vente' ? `Prix : ${formatGNF(c.prixVente || 0)}` : `Location : ${formatGNF(c.prixLocationJour || 0)} / jour`}
                  {c.etatLocation ? ` · ${c.etatLocation}` : ''} · Stock {c.quantiteStock}
                </p>
                {c.quantiteStock <= c.seuilMini && <p className="text-[11px] text-rose-700 font-semibold mt-1">Stock sous le seuil — réapprovisionner.</p>}
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'transactions' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
            <p className="text-xs font-bold text-slate-700 inline-flex items-center gap-1.5"><ArrowLeftRight className="w-4 h-4 text-concam-purple" /> Nouvelle opération</p>
            <div className="grid sm:grid-cols-6 gap-2 items-end">
              <select value={tItemId} onChange={(e) => setTItemId(e.target.value)} className="border border-slate-300 rounded-lg px-2.5 py-2 text-xs sm:col-span-2">
                <option value="">— Article du catalogue —</option>
                {catalogue.map((c) => <option key={c.id} value={c.id}>{c.nom} ({c.mode})</option>)}
              </select>
              <input value={tDest} onChange={(e) => setTDest(e.target.value)} placeholder="Client / unité" list="vlx-dest" className="border border-slate-300 rounded-lg px-2.5 py-2 text-xs" />
              <datalist id="vlx-dest">
                {UNITES_INTERNES.map((u) => <option key={u.id} value={u.label} />)}
                {clients.map((c) => <option key={c.id} value={c.raisonSociale} />)}
              </datalist>
              <input value={tQte} onChange={(e) => setTQte(e.target.value)} placeholder="Qté" type="number" className="border border-slate-300 rounded-lg px-2.5 py-2 text-xs" />
              <input value={tJours} onChange={(e) => setTJours(e.target.value)} placeholder="Jours (location)" type="number" className="border border-slate-300 rounded-lg px-2.5 py-2 text-xs" />
              <label className="inline-flex items-center gap-1.5 text-xs text-slate-600">
                <input type="checkbox" checked={tInterne} onChange={(e) => setTInterne(e.target.checked)} /> Vente interne
              </label>
            </div>
            <button
              type="button"
              onClick={() => { if (tItemId && tDest) { addVlxTransaction({ type: catalogue.find((c) => c.id === tItemId)?.mode === 'Location' ? 'Location' : 'Vente', itemId: tItemId, quantite: Number(tQte) || 1, destinataire: tDest, interne: tInterne, jours: Number(tJours) || 1 }); setTDest(''); setTQte('1'); setTInterne(false); } }}
              className="concam-red-gradient text-white rounded-lg px-3 py-2 text-xs font-semibold hover:brightness-110"
            >
              Enregistrer l'opération
            </button>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-500"><tr><th className="text-left px-4 py-2.5">Type</th><th className="text-left">Article</th><th className="text-left">Destinataire</th><th className="text-right">Montant</th><th className="text-left">Statut</th><th className="text-left">Reçu</th><th /></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {transactions.length === 0 && <tr><td colSpan={7} className="px-4 py-6 text-center text-slate-400">Aucune opération enregistrée.</td></tr>}
                {transactions.map((t) => (
                  <tr key={t.id}>
                    <td className="px-4 py-2.5"><span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${t.type === 'Vente' ? 'bg-emerald-50 text-emerald-700' : 'bg-purple-50 text-purple-700'}`}>{t.type}</span></td>
                    <td className="px-4 text-slate-800 font-medium">{t.itemNom} × {t.quantite}</td>
                    <td className="px-4 text-slate-600">{t.destinataire}{t.interne && <span className="ml-1 text-[10px] font-semibold text-concam-sky">(interne)</span>}</td>
                    <td className="px-4 text-right font-mono-num font-semibold">{formatGNF(t.montant)}</td>
                    <td className="px-4"><span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${t.statut === 'RENDU' || t.statut === 'VENDU' ? 'bg-emerald-50 text-emerald-700' : t.statut === 'LOUÉ' ? 'bg-amber-50 text-amber-700' : 'bg-slate-100 text-slate-600'}`}>{t.statut}</span></td>
                    <td className="px-4 font-mono-num text-slate-500">{t.recuNumero || '—'}</td>
                    <td className="px-4">
                      {t.type === 'Location' && t.statut === 'LOUÉ' && (
                        <button type="button" onClick={() => returnLocation(t.id)} className="px-2 py-1 text-[11px] font-semibold rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 inline-flex items-center gap-1 whitespace-nowrap"><Undo2 className="w-3 h-3" /> Retour</button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'projets' && <ProjetPanel unite="vente_location" projets={projets} onAdd={addUniteProjet} onUpdate={updateUniteProjet} auteur={currentUser.nom} />}
    </div>
  );
};
