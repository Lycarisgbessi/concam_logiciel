import React, { useState } from 'react';
import { Brush, CalendarClock, Package, Plus, SprayCan } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { CarteResponsable } from './CarteResponsable';
import { formatGNF } from '../utils/businessRules';
import { ProjetPanel } from './MediaModule';
import type { NettoyageMission } from '../types/concam';

const STATUT_STYLE: Record<string, string> = {
  PLANIFIÉE: 'bg-slate-100 text-slate-600',
  'EN COURS': 'bg-sky-50 text-sky-700',
  TERMINÉE: 'bg-amber-50 text-amber-700',
  FACTURÉE: 'bg-purple-50 text-purple-700',
  PAYÉE: 'bg-emerald-50 text-emerald-700',
};
const NEXT_STATUT: Partial<Record<NettoyageMission['statut'], NettoyageMission['statut']>> = {
  'PLANIFIÉE': 'EN COURS',
  'EN COURS': 'TERMINÉE',
  'TERMINÉE': 'FACTURÉE',
  'FACTURÉE': 'PAYÉE',
};

function moisEcoulesDepuis(dateAcquisition: string, ref: Date): number {
  const iso = dateAcquisition.split('/').reverse().join('-');
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 0;
  return Math.max(0, Math.round((ref.getTime() - d.getTime()) / (1000 * 60 * 60 * 24 * 30)));
}

export const NettoyageModule: React.FC = () => {
  const { currentUser, stockArticles, missionsNettoyage, equipements, uniteProjets, addNettoyageMission, advanceNettoyageMission, addEquipement, reformerEquipement, addStockArticle, addUniteProjet, updateUniteProjet } = useAppState();
  const [tab, setTab] = useState<'missions' | 'equipements' | 'stocks' | 'projets'>('missions');

  const missions = missionsNettoyage;
  const payees = missions.filter((m) => m.statut === 'PAYÉE');
  const equipementsNet = equipements.filter((e) => e.unite === 'nettoyage');
  const ref = new Date();
  const amortMensuel = equipementsNet.filter((e) => e.etat !== 'Réformé').reduce((s, e) => s + e.prixAchat / e.dureeAmortissementMois, 0);
  const articles = stockArticles.filter((a) => (a.compartiment ?? 'production') === 'nettoyage');
  const projets = uniteProjets.filter((p) => p.unite === 'nettoyage');

  const [mSite, setMSite] = useState('');
  const [mType, setMType] = useState<NettoyageMission['typeMission']>('Bureaux');
  const [mTaille, setMTaille] = useState('');
  const [mMontant, setMMontant] = useState('');
  const [eNom, setENom] = useState('');
  const [ePrix, setEPrix] = useState('');
  const [eDuree, setEDuree] = useState('36');

  return (
    <div className="space-y-6">
      <CarteResponsable unite="nettoyage" />
      <div>
        <p className="text-xs font-medium text-[#0e9553]">Unité Nettoyage · Prestations, produits & matériel</p>
        <h1 className="text-2xl font-display font-bold text-slate-900 mt-0.5">Gestion du nettoyage</h1>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          { label: 'Missions totales', value: String(missions.length), tone: 'text-slate-700' },
          { label: 'Missions payées', value: String(payees.length), tone: 'text-emerald-700' },
          { label: 'CA missions payées', value: formatGNF(payees.reduce((s, m) => s + m.montant, 0)), tone: 'text-concam-green' },
          { label: 'Équipements actifs', value: String(equipementsNet.filter((e) => e.etat === 'Actif').length), tone: 'text-slate-700' },
          { label: 'Amortissement / mois', value: formatGNF(amortMensuel), tone: 'text-concam-navy' },
          { label: 'Produits sous seuil', value: String(articles.filter((a) => a.quantiteActuelle <= a.seuilMini).length), tone: 'text-rose-700' },
        ].map((k) => (
          <div key={k.label} className="bg-white border border-slate-200 rounded-xl px-4 py-3">
            <p className="text-[11px] text-slate-500">{k.label}</p>
            <p className={`font-display font-bold text-sm mt-1 ${k.tone}`}>{k.value}</p>
          </div>
        ))}
      </div>

      <div className="flex gap-2 overflow-x-auto">
        {([['missions', 'Missions'], ['equipements', 'Matériel & amortissements'], ['stocks', 'Produits'], ['projets', 'Projets unité']] as const).map(([id, label]) => (
          <button key={id} type="button" onClick={() => setTab(id)} className={`px-3.5 py-2 text-xs font-semibold rounded-lg border ${tab === id ? 'concam-red-gradient text-white border-transparent' : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'}`}>{label}</button>
        ))}
      </div>

      {tab === 'missions' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 grid sm:grid-cols-5 gap-2 items-end">
            <input value={mSite} onChange={(e) => setMSite(e.target.value)} placeholder="Site / adresse" className="border border-slate-300 rounded-lg px-2.5 py-2 text-xs" />
            <select value={mType} onChange={(e) => setMType(e.target.value as NettoyageMission['typeMission'])} className="border border-slate-300 rounded-lg px-2.5 py-2 text-xs">
              {(['Bureaux', 'Domicile', 'Grand nettoyage', 'Après travaux', 'Autre'] as const).map((t) => <option key={t}>{t}</option>)}
            </select>
            <input value={mTaille} onChange={(e) => setMTaille(e.target.value)} placeholder="Taille (ex : 200 m²)" className="border border-slate-300 rounded-lg px-2.5 py-2 text-xs" />
            <input value={mMontant} onChange={(e) => setMMontant(e.target.value)} placeholder="Montant GNF" type="number" className="border border-slate-300 rounded-lg px-2.5 py-2 text-xs" />
            <button type="button" onClick={() => { if (mSite) { addNettoyageMission({ site: mSite, typeMission: mType, taille: mTaille || undefined, montant: Number(mMontant) || 0, agents: [currentUser.nom] }); setMSite(''); setMTaille(''); setMMontant(''); } }} className="concam-red-gradient text-white rounded-lg px-3 py-2 text-xs font-semibold hover:brightness-110 inline-flex items-center justify-center gap-1"><Plus className="w-3.5 h-3.5" /> Planifier</button>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-500"><tr><th className="text-left px-4 py-2.5">Site</th><th className="text-left">Type</th><th className="text-left">Taille</th><th className="text-left">Agents</th><th className="text-right">Montant</th><th className="text-left">Statut</th><th className="text-left">Reçu</th><th /></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {missions.length === 0 && <tr><td colSpan={8} className="px-4 py-6 text-center text-slate-400">Aucune mission planifiée.</td></tr>}
                {missions.map((m) => (
                  <tr key={m.id}>
                    <td className="px-4 py-2.5 font-medium text-slate-800">{m.site}</td>
                    <td className="px-4 text-slate-600">{m.typeMission}</td>
                    <td className="px-4 text-slate-500">{m.taille || '—'}</td>
                    <td className="px-4 text-slate-600">{m.agents.join(', ') || '—'}</td>
                    <td className="px-4 text-right font-mono-num font-semibold">{formatGNF(m.montant)}</td>
                    <td className="px-4"><span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${STATUT_STYLE[m.statut]}`}>{m.statut}</span></td>
                    <td className="px-4 font-mono-num text-slate-500">{m.recuNumero || '—'}</td>
                    <td className="px-4">
                      {NEXT_STATUT[m.statut] && (
                        <button type="button" onClick={() => advanceNettoyageMission(m.id, NEXT_STATUT[m.statut]!)} className="px-2 py-1 text-[11px] font-semibold rounded-lg border border-sky-200 bg-sky-50 text-sky-700 hover:bg-sky-100 whitespace-nowrap">→ {NEXT_STATUT[m.statut]}</button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'equipements' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 grid sm:grid-cols-5 gap-2 items-end">
            <input value={eNom} onChange={(e) => setENom(e.target.value)} placeholder="Équipement (ex : Autolaveuse Kärcher)" className="border border-slate-300 rounded-lg px-2.5 py-2 text-xs sm:col-span-2" />
            <input value={ePrix} onChange={(e) => setEPrix(e.target.value)} placeholder="Prix d'achat GNF" type="number" className="border border-slate-300 rounded-lg px-2.5 py-2 text-xs" />
            <input value={eDuree} onChange={(e) => setEDuree(e.target.value)} placeholder="Amortiss. (mois)" type="number" className="border border-slate-300 rounded-lg px-2.5 py-2 text-xs" />
            <button type="button" onClick={() => { if (eNom && Number(ePrix) > 0) { addEquipement({ unite: 'nettoyage', nom: eNom, categorie: 'Matériel de nettoyage', prixAchat: Number(ePrix), dureeAmortissementMois: Number(eDuree) || 36, dateAcquisition: new Date().toLocaleDateString('fr-FR') }); setENom(''); setEPrix(''); } }} className="concam-red-gradient text-white rounded-lg px-3 py-2 text-xs font-semibold hover:brightness-110 inline-flex items-center justify-center gap-1"><Plus className="w-3.5 h-3.5" /> Enregistrer</button>
          </div>
          <div className="grid md:grid-cols-2 gap-4">
            {equipementsNet.length === 0 && <div className="bg-white border border-slate-200 rounded-xl p-6 text-center text-sm text-slate-400 md:col-span-2">Aucun matériel enregistré.<Brush className="inline w-4 h-4 ml-1" /></div>}
            {equipementsNet.map((e) => {
              const mois = moisEcoulesDepuis(e.dateAcquisition, ref);
              const amorti = Math.min(e.prixAchat, Math.round((e.prixAchat * mois) / e.dureeAmortissementMois));
              const residuel = e.prixAchat - amorti;
              const fini = mois >= e.dureeAmortissementMois;
              return (
                <div key={e.id} className={`bg-white border rounded-xl p-4 space-y-2 ${fini && e.etat === 'Actif' ? 'border-amber-300 bg-amber-50/40' : 'border-slate-200'}`}>
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-display font-bold text-sm text-slate-900 inline-flex items-center gap-1.5"><SprayCan className="w-4 h-4 text-concam-green" /> {e.nom}</p>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${e.etat === 'Actif' ? 'bg-emerald-50 text-emerald-700' : e.etat === 'À renouveler' ? 'bg-amber-50 text-amber-700' : 'bg-slate-100 text-slate-500'}`}>{e.etat}</span>
                  </div>
                  <p className="text-xs text-slate-500">Acquis le {e.dateAcquisition} · {e.dureeAmortissementMois} mois · {e.factureRef ? `Facture ${e.factureRef}` : 'Sans facture'}</p>
                  <div className="grid grid-cols-3 gap-2 text-xs">
                    <div><p className="text-slate-400 text-[10px]">Prix</p><p className="font-mono-num font-semibold">{formatGNF(e.prixAchat)}</p></div>
                    <div><p className="text-slate-400 text-[10px]">Cumul amorti</p><p className="font-mono-num">{formatGNF(amorti)}</p></div>
                    <div><p className="text-slate-400 text-[10px]">Valeur résiduelle</p><p className="font-mono-num font-semibold text-concam-navy">{formatGNF(residuel)}</p></div>
                  </div>
                  {fini && e.etat === 'Actif' && (
                    <button type="button" onClick={() => reformerEquipement(e.id, 'À renouveler')} className="w-full px-2.5 py-1.5 text-[11px] font-semibold rounded-lg border border-amber-300 bg-amber-50 text-amber-800 inline-flex items-center justify-center gap-1"><CalendarClock className="w-3.5 h-3.5" /> Amortissement terminé — marquer à renouveler</button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {tab === 'stocks' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 grid sm:grid-cols-3 gap-2 items-end">
            <input id="net-prod-nom" placeholder="Produit (ex : Détergent 5L)" className="border border-slate-300 rounded-lg px-2.5 py-2 text-xs sm:col-span-2" />
            <input id="net-prod-qte" placeholder="Quantité" type="number" className="border border-slate-300 rounded-lg px-2.5 py-2 text-xs" />
            <button type="button" onClick={() => {
              const nom = (document.getElementById('net-prod-nom') as HTMLInputElement)?.value;
              const qte = Number((document.getElementById('net-prod-qte') as HTMLInputElement)?.value);
              if (nom) { addStockArticle({ compartiment: 'nettoyage', reference: `PDT-${Date.now().toString().slice(-5)}`, designation: nom, categorie: 'Produits de nettoyage', unite: 'unité', quantiteActuelle: qte || 0, seuilMini: 3, seuilMaxi: 50, consommationMoyenneMois: 0, emplacement: 'Réserve nettoyage', fournisseurHabituel: '—', prixUnitaireGNF: 0, cycleInventaire: 'Mensuel' }); }
            }} className="concam-red-gradient text-white rounded-lg px-3 py-2 text-xs font-semibold hover:brightness-110 inline-flex items-center justify-center gap-1"><Package className="w-3.5 h-3.5" /> Ajouter produit</button>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-500"><tr><th className="text-left px-4 py-2.5">Produit</th><th className="text-right">Stock</th><th className="text-right">Seuil</th><th className="text-left">État</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {articles.length === 0 && <tr><td colSpan={4} className="px-4 py-6 text-center text-slate-400">Aucun produit enregistré.</td></tr>}
                {articles.map((a) => (
                  <tr key={a.id} className={a.quantiteActuelle <= a.seuilMini ? 'bg-rose-50/60' : ''}>
                    <td className="px-4 py-2.5 font-medium text-slate-800">{a.designation}</td>
                    <td className="px-4 text-right font-mono-num font-semibold">{a.quantiteActuelle}</td>
                    <td className="px-4 text-right text-slate-500">{a.seuilMini}</td>
                    <td className="px-4">{a.quantiteActuelle <= a.seuilMini ? <span className="text-rose-700 font-semibold">Réapprovisionner</span> : <span className="text-emerald-700">OK</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'projets' && <ProjetPanel unite="nettoyage" projets={projets} onAdd={addUniteProjet} onUpdate={updateUniteProjet} auteur={currentUser.nom} />}
    </div>
  );
};
