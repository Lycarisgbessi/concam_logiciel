import React, { useState } from 'react';
import { BookOpen, Megaphone, Newspaper, Plus, TrendingUp } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { CarteResponsable } from './CarteResponsable';
import { SitesWebStats } from './SitesWebStats';
import { formatGNF } from '../utils/businessRules';
import type { MediaParution } from '../types/concam';

const SUPPORT_LABELS: Record<string, string> = {
  reussite_magazine: 'Réussite Magazine',
  info_pro: 'Info Pro',
  site_web: 'Site web',
  reseaux_sociaux: 'Réseaux sociaux',
};
const PRESTATION_LABELS: Record<string, string> = {
  insertion_pub: 'Insertion publicitaire',
  redaction_article: 'Rédaction article',
  interview: 'Interview',
  espace_web: 'Espace web',
  abonnement: 'Abonnement',
  vente_exemplaire: 'Vente exemplaire',
};
const STATUT_STYLE: Record<string, string> = {
  PLANIFIÉE: 'bg-slate-100 text-slate-600',
  PUBLIÉE: 'bg-sky-50 text-sky-700',
  FACTURÉE: 'bg-amber-50 text-amber-700',
  PAYÉE: 'bg-emerald-50 text-emerald-700',
  ANNULÉE: 'bg-rose-50 text-rose-700',
};
const NEXT_STATUT: Partial<Record<MediaParution['statut'], MediaParution['statut']>> = {
  'PLANIFIÉE': 'PUBLIÉE',
  'PUBLIÉE': 'FACTURÉE',
  'FACTURÉE': 'PAYÉE',
};

export const MediaModule: React.FC = () => {
  const { currentUser, clients, parutions, mediaVentes, caisse, uniteProjets, siteStats, commandesWeb, authToken, addMediaParution, advanceMediaParution, addMediaVente, addCaisseMouvement, addUniteProjet, updateUniteProjet, ingesterStats, convertirCommandeWeb, archiverCommandeWeb } = useAppState();
  const [tab, setTab] = useState<'sites' | 'parutions' | 'ventes' | 'web' | 'caisse' | 'projets'>('sites');

  const caisseMed = caisse.filter((c) => c.unite === 'media');
  const solde = caisseMed.filter((c) => c.type === 'Entrée').reduce((s, c) => s + c.montant, 0) - caisseMed.filter((c) => c.type === 'Sortie').reduce((s, c) => s + c.montant, 0);
  const insertions = parutions.filter((p) => p.prestation === 'insertion_pub');
  const interviews = parutions.filter((p) => p.prestation === 'interview');
  const exemplaires = mediaVentes.reduce((s, v) => s + v.quantite, 0);
  const projets = uniteProjets.filter((p) => p.unite === 'media');

  // Formulaire parution
  const [pSupport, setPSupport] = useState<MediaParution['support']>('reussite_magazine');
  const [pPrest, setPPrest] = useState<MediaParution['prestation']>('insertion_pub');
  const [pTitre, setPTitre] = useState('');
  const [pClient, setPClient] = useState('');
  const [pMontant, setPMontant] = useState('');
  // Formulaire vente
  const [vQte, setVQte] = useState('1');
  const [vPrix, setVPrix] = useState('25000');
  const [vClient, setVClient] = useState('');

  return (
    <div className="space-y-6">
      <CarteResponsable unite="media" />
      <div>
        <p className="text-xs font-medium text-[#1995eb]">Unité Média-Presse · Réussite Magazine · Info Pro · Web</p>
        <h1 className="text-2xl font-display font-bold text-slate-900 mt-0.5">Régie média & parutions</h1>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          { label: 'Solde caisse média', value: formatGNF(solde), tone: solde >= 0 ? 'text-emerald-700' : 'text-rose-700' },
          { label: 'Parutions', value: String(parutions.length), tone: 'text-slate-700' },
          { label: 'Insertions pub', value: String(insertions.length), tone: 'text-concam-sky' },
          { label: 'Interviews', value: String(interviews.length), tone: 'text-concam-purple' },
          { label: 'Exemplaires vendus', value: String(exemplaires), tone: 'text-concam-orange' },
          { label: 'Projets en cours', value: String(projets.filter((p) => p.statut === 'EN COURS').length), tone: 'text-slate-700' },
        ].map((k) => (
          <div key={k.label} className="bg-white border border-slate-200 rounded-xl px-4 py-3">
            <p className="text-[11px] text-slate-500">{k.label}</p>
            <p className={`font-display font-bold text-sm mt-1 ${k.tone}`}>{k.value}</p>
          </div>
        ))}
      </div>

      <div className="flex gap-2 overflow-x-auto">
        {([['sites', '🌐 Sites web & visites'], ['parutions', 'Parutions & espaces'], ['ventes', 'Ventes magazine'], ['web', 'Commandes web'], ['caisse', 'Caisse unité'], ['projets', 'Projets unité']] as const).map(([id, label]) => (
          <button key={id} type="button" onClick={() => setTab(id)} className={`px-3.5 py-2 text-xs font-semibold rounded-lg border ${tab === id ? 'concam-red-gradient text-white border-transparent' : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'}`}>{label}</button>
        ))}
      </div>

      {tab === 'sites' && (
        <SitesWebStats siteStats={siteStats} authToken={authToken} peutSaisir={['directrice', 'administrateur', 'resp_media'].includes(currentUser.role)} onSaisir={ingesterStats} />
      )}

      {tab === 'parutions' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 grid sm:grid-cols-6 gap-2 items-end">
            <select value={pSupport} onChange={(e) => setPSupport(e.target.value as MediaParution['support'])} className="border border-slate-300 rounded-lg px-2.5 py-2 text-xs">
              {Object.entries(SUPPORT_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
            <select value={pPrest} onChange={(e) => setPPrest(e.target.value as MediaParution['prestation'])} className="border border-slate-300 rounded-lg px-2.5 py-2 text-xs">
              {Object.entries(PRESTATION_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
            <input value={pTitre} onChange={(e) => setPTitre(e.target.value)} placeholder="Titre / annonceur" className="border border-slate-300 rounded-lg px-2.5 py-2 text-xs" />
            <input value={pClient} onChange={(e) => setPClient(e.target.value)} placeholder="Client" list="media-clients" className="border border-slate-300 rounded-lg px-2.5 py-2 text-xs" />
            <datalist id="media-clients">{clients.map((c) => <option key={c.id} value={c.raisonSociale} />)}</datalist>
            <input value={pMontant} onChange={(e) => setPMontant(e.target.value)} placeholder="Montant GNF" type="number" className="border border-slate-300 rounded-lg px-2.5 py-2 text-xs" />
            <button type="button" onClick={() => { if (pTitre) { addMediaParution({ support: pSupport, prestation: pPrest, titre: pTitre, clientNom: pClient || undefined, montant: Number(pMontant) || 0 }); setPTitre(''); setPClient(''); setPMontant(''); } }} className="concam-red-gradient text-white rounded-lg px-3 py-2 text-xs font-semibold hover:brightness-110 inline-flex items-center justify-center gap-1"><Plus className="w-3.5 h-3.5" /> Planifier</button>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-500"><tr><th className="text-left px-4 py-2.5">Titre</th><th className="text-left">Support</th><th className="text-left">Prestation</th><th className="text-left">Client</th><th className="text-right">Montant</th><th className="text-left">Statut</th><th className="text-left">Facture / Reçu</th><th /></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {parutions.length === 0 && <tr><td colSpan={8} className="px-4 py-6 text-center text-slate-400">Aucune parution planifiée.</td></tr>}
                {parutions.map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-2.5 font-medium text-slate-800">{p.titre}</td>
                    <td className="px-4 text-slate-600">{SUPPORT_LABELS[p.support]}</td>
                    <td className="px-4 text-slate-600">{PRESTATION_LABELS[p.prestation]}</td>
                    <td className="px-4 text-slate-600">{p.clientNom || '—'}</td>
                    <td className="px-4 text-right font-mono-num font-semibold">{formatGNF(p.montant)}</td>
                    <td className="px-4"><span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${STATUT_STYLE[p.statut]}`}>{p.statut}</span></td>
                    <td className="px-4 font-mono-num text-slate-500">{p.factureNumero || p.recuNumero || '—'}</td>
                    <td className="px-4">
                      {NEXT_STATUT[p.statut] && (
                        <button type="button" onClick={() => advanceMediaParution(p.id, NEXT_STATUT[p.statut]!)} className="px-2 py-1 text-[11px] font-semibold rounded-lg border border-sky-200 bg-sky-50 text-sky-700 hover:bg-sky-100 whitespace-nowrap">
                          → {NEXT_STATUT[p.statut]}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'ventes' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 grid sm:grid-cols-4 gap-2 items-end">
            <input value={vClient} onChange={(e) => setVClient(e.target.value)} placeholder="Acheteur" className="border border-slate-300 rounded-lg px-2.5 py-2 text-xs" />
            <input value={vQte} onChange={(e) => setVQte(e.target.value)} placeholder="Exemplaires" type="number" className="border border-slate-300 rounded-lg px-2.5 py-2 text-xs" />
            <input value={vPrix} onChange={(e) => setVPrix(e.target.value)} placeholder="Prix unitaire" type="number" className="border border-slate-300 rounded-lg px-2.5 py-2 text-xs" />
            <button type="button" onClick={() => { if (Number(vQte) > 0) { addMediaVente({ support: 'reussite_magazine', quantite: Number(vQte), prixUnitaire: Number(vPrix) || 0, clientNom: vClient || 'Client comptoir' }); setVClient(''); setVQte('1'); } }} className="concam-red-gradient text-white rounded-lg px-3 py-2 text-xs font-semibold hover:brightness-110 inline-flex items-center justify-center gap-1"><BookOpen className="w-3.5 h-3.5" /> Vendre</button>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-500"><tr><th className="text-left px-4 py-2.5">Reçu</th><th className="text-left">Acheteur</th><th className="text-right">Exemplaires</th><th className="text-right">Prix unit.</th><th className="text-right">Montant</th><th className="text-left">Date</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {mediaVentes.length === 0 && <tr><td colSpan={6} className="px-4 py-6 text-center text-slate-400">Aucune vente enregistrée.</td></tr>}
                {mediaVentes.map((v) => (
                  <tr key={v.id}>
                    <td className="px-4 py-2.5 font-mono-num font-semibold text-concam-navy">{v.recuNumero}</td>
                    <td className="px-4 text-slate-700">{v.clientNom}</td>
                    <td className="px-4 text-right">{v.quantite}</td>
                    <td className="px-4 text-right font-mono-num">{formatGNF(v.prixUnitaire)}</td>
                    <td className="px-4 text-right font-mono-num font-semibold">{formatGNF(v.montant)}</td>
                    <td className="px-4 text-slate-500">{v.date}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'caisse' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 grid sm:grid-cols-4 gap-2 items-end">
            <select id="media-caisse-type" onChange={(e) => {}} className="hidden" />
            <input id="media-caisse-motif" placeholder="Motif" className="border border-slate-300 rounded-lg px-2.5 py-2 text-xs sm:col-span-2" />
            <input id="media-caisse-montant" placeholder="Montant GNF" type="number" className="border border-slate-300 rounded-lg px-2.5 py-2 text-xs" />
            <button
              type="button"
              onClick={() => {
                const motif = (document.getElementById('media-caisse-motif') as HTMLInputElement)?.value;
                const montant = Number((document.getElementById('media-caisse-montant') as HTMLInputElement)?.value);
                const type = ((document.getElementById('media-caisse-type') as HTMLSelectElement)?.value as 'Entrée' | 'Sortie') || 'Sortie';
                if (motif && montant > 0) { addCaisseMouvement({ unite: 'media', type, motif, montant }); }
              }}
              className="concam-red-gradient text-white rounded-lg px-3 py-2 text-xs font-semibold hover:brightness-110 inline-flex items-center justify-center gap-1"
            >
              <TrendingUp className="w-3.5 h-3.5" /> Enregistrer une sortie
            </button>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-500"><tr><th className="text-left px-4 py-2.5">Reçu</th><th className="text-left">Type</th><th className="text-left">Motif</th><th className="text-right">Montant</th><th className="text-left">Date</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {caisseMed.length === 0 && <tr><td colSpan={5} className="px-4 py-6 text-center text-slate-400">Caisse média vierge.</td></tr>}
                {caisseMed.map((c) => (
                  <tr key={c.id}>
                    <td className="px-4 py-2.5 font-mono-num font-semibold text-concam-navy">{c.recuNumero}</td>
                    <td className="px-4"><span className={c.type === 'Entrée' ? 'text-emerald-700' : 'text-rose-700'}>{c.type}</span></td>
                    <td className="px-4 text-slate-700">{c.motif}</td>
                    <td className="px-4 text-right font-mono-num font-semibold">{formatGNF(c.montant)}</td>
                    <td className="px-4 text-slate-500">{c.date}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ═══ COMMANDES WEB (reçues des sites) ═══ */}
      {tab === 'web' && (
        <div className="space-y-4">
          <div className="bg-concam-sky/10 border border-concam-sky/30 rounded-xl p-4 text-xs text-slate-700">
            Les commandes passées sur <strong>reussitemagazine.info</strong>, <strong>infopro.net</strong> et les autres sites du groupe arrivent ici automatiquement. Convertissez-les en commandes officielles pour activer le chemin unique (jalons + facture pro forma automatique).
          </div>
          <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-500">
                <tr><th className="text-left px-4 py-2.5">Reçu le</th><th className="text-left">Site</th><th className="text-left">Service</th><th className="text-left">Client</th><th className="text-left">Contact</th><th className="text-right">Montant</th><th className="text-left">Statut</th><th className="text-right">Actions</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {commandesWeb.length === 0 && (
                  <tr><td colSpan={8} className="px-4 py-6 text-center text-slate-400">Aucune commande web — elles apparaîtront ici dès qu'un site transmettra une commande via l'API d'ingestion.</td></tr>
                )}
                {commandesWeb.map((c) => {
                  const convertie = c.statut === 'CONVERTIE';
                  return (
                    <tr key={c.id} className={c.statut === 'NOUVELLE' ? 'bg-concam-sky/5' : ''}>
                      <td className="px-4 py-2.5 text-slate-500 whitespace-nowrap">{c.recuLe}</td>
                      <td className="px-4 text-slate-700">{c.site === 'reussite' ? 'Réussite Mag.' : c.site === 'infopro' ? 'Info Pro' : c.site}</td>
                      <td className="px-4 font-medium text-slate-800">{c.service}</td>
                      <td className="px-4 text-slate-700">
                        {c.clientNom}
                        {c.clientTel && <span className="block text-[10px] text-slate-400">{c.clientTel}</span>}
                      </td>
                      <td className="px-4 text-slate-500">{c.clientEmail || '—'}</td>
                      <td className="px-4 text-right font-mono-num font-semibold">{formatGNF(c.montant)}</td>
                      <td className="px-4">
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${c.statut === 'NOUVELLE' ? 'bg-sky-50 text-sky-700' : c.statut === 'CONVERTIE' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>{c.statut}</span>
                      </td>
                      <td className="px-4 text-right space-x-1.5 whitespace-nowrap">
                        {c.statut === 'NOUVELLE' && (
                          <button
                            type="button"
                            title="Convertir en commande officielle (chemin unique)"
                            onClick={() => convertirCommandeWeb(c.id, 'SRV-07')}
                            className="px-2 py-1 text-[11px] font-semibold rounded-lg concam-red-gradient text-white hover:brightness-110"
                          >
                            Convertir
                          </button>
                        )}
                        {c.commandeId && <span className="font-mono-num text-[11px] text-concam-navy font-semibold">{c.commandeId}</span>}
                        {c.statut !== 'ARCHIVÉE' && (
                          <button
                            type="button"
                            title="Archiver sans conversion"
                            onClick={() => archiverCommandeWeb(c.id)}
                            className="px-2 py-1 text-[11px] rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50"
                          >
                            Archiver
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'projets' && (
        <ProjetPanel unite="media" projets={projets} onAdd={addUniteProjet} onUpdate={updateUniteProjet} auteur={currentUser.nom} />
      )}
    </div>
  );
};

/** Panneau projets réutilisé par les modules d'unité. */
export const ProjetPanel: React.FC<{
  unite: 'production' | 'media' | 'nettoyage' | 'vente_location';
  projets: ReturnType<typeof useAppState>['uniteProjets'];
  onAdd: ReturnType<typeof useAppState>['addUniteProjet'];
  onUpdate: ReturnType<typeof useAppState>['updateUniteProjet'];
  auteur: string;
}> = ({ unite, projets, onAdd, onUpdate, auteur }) => {
  const [titre, setTitre] = useState('');
  const [echeance, setEcheance] = useState('');
  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-xl p-4 grid sm:grid-cols-3 gap-2 items-end">
        <input value={titre} onChange={(e) => setTitre(e.target.value)} placeholder="Titre du projet" className="border border-slate-300 rounded-lg px-2.5 py-2 text-xs sm:col-span-2" />
        <input value={echeance} onChange={(e) => setEcheance(e.target.value)} placeholder="Échéance JJ/MM/AAAA" className="border border-slate-300 rounded-lg px-2.5 py-2 text-xs" />
        <button type="button" onClick={() => { if (titre) { onAdd({ unite, titre, datePrevue: echeance || undefined, responsable: auteur }); setTitre(''); setEcheance(''); } }} className="concam-red-gradient text-white rounded-lg px-3 py-2 text-xs font-semibold hover:brightness-110 inline-flex items-center justify-center gap-1"><Newspaper className="w-3.5 h-3.5" /> Créer</button>
      </div>
      <div className="grid md:grid-cols-2 gap-4">
        {projets.length === 0 && <div className="bg-white border border-slate-200 rounded-xl p-6 text-center text-sm text-slate-400 md:col-span-2">Aucun projet — créez le premier projet de l'unité <Megaphone className="inline w-4 h-4" />.</div>}
        {projets.map((p) => (
          <div key={p.id} className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <p className="font-display font-bold text-sm text-slate-900">{p.titre}</p>
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${p.statut === 'TERMINÉ' || p.statut === 'LIVRÉ' ? 'bg-emerald-50 text-emerald-700' : p.statut === 'EN COURS' ? 'bg-sky-50 text-sky-700' : 'bg-slate-100 text-slate-600'}`}>{p.statut}</span>
            </div>
            <p className="text-xs text-slate-500">Échéance : {p.datePrevue || '—'} · Resp. {p.responsable}</p>
            <div className="flex items-center gap-2">
              <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden"><div className="h-full concam-red-gradient rounded-full" style={{ width: `${p.avancement}%` }} /></div>
              <span className="text-xs font-mono-num font-bold text-slate-700">{p.avancement} %</span>
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={() => onUpdate(p.id, { avancement: Math.min(100, p.avancement + 25) })} className="px-2.5 py-1 text-[11px] font-semibold rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50">+25 %</button>
              {p.statut === 'PLANIFIÉ' && <button type="button" onClick={() => onUpdate(p.id, { statut: 'EN COURS' })} className="px-2.5 py-1 text-[11px] font-semibold rounded-lg border border-sky-200 bg-sky-50 text-sky-700">Démarrer</button>}
              {p.statut === 'EN COURS' && <button type="button" onClick={() => onUpdate(p.id, { statut: 'TERMINÉ', avancement: 100 })} className="px-2.5 py-1 text-[11px] font-semibold rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700">Terminer</button>}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
