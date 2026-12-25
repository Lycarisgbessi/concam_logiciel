import React, { useMemo, useState } from 'react';
import { Globe, MousePointerClick, Users, FileStack, Plus } from 'lucide-react';
import { SITES_MEDIA } from '../config/sitesMedia';
import type { SiteStatistique } from '../types/concam';

/**
 * STATISTIQUES DE VISITES DES SITES WEB — tableau de bord temps réel de
 * l'unité Média-Presse. Les données sont transmises par chaque site via
 * l'API d'ingestion (x-api-key) ; saisie manuelle possible en secours.
 */
export const SitesWebStats: React.FC<{
  siteStats: SiteStatistique[];
  authToken: string | null;
  peutSaisir: boolean;
  onSaisir: (payload: { site: string; visites: number; visiteurs?: number; pagesVues?: number; date?: string; heurePointe?: string }) => void;
}> = ({ siteStats, authToken, peutSaisir, onSaisir }) => {
  const [siteFiltre, setSiteFiltre] = useState<string>('tous');
  const [sDate, setSDate] = useState(new Date().toISOString().slice(0, 10));
  const [champs, setChamps] = useState<Record<string, { v: string; u: string; p: string }>>({});

  const aujourdhui = new Date().toISOString().slice(0, 10);

  const statsParSite = useMemo(
    () =>
      SITES_MEDIA.map((site) => {
        const lignes = siteStats.filter((s) => s.site === site.id).sort((a, b) => (a.date < b.date ? 1 : -1));
        const duJour = lignes.find((s) => s.date === aujourdhui);
        const recentes = lignes.filter((s) => Date.now() - new Date(s.date + 'T00:00:00').getTime() <= 14 * 86400000).reverse();
        const maxRec = Math.max(1, ...recentes.map((s) => s.visites));
        const somme = (jours: number, cle: 'visites' | 'visiteursUniques' | 'pagesVues') =>
          lignes.filter((s) => Date.now() - new Date(s.date + 'T00:00:00').getTime() <= jours * 86400000).reduce((s, x) => s + x[cle], 0);
        return { site, lignes, duJour, recentes, maxRec, visites14: somme(14, 'visites'), uniques14: somme(14, 'visiteursUniques'), pages14: somme(14, 'pagesVues'), visites30: somme(30, 'visites') };
      }),
    [siteStats, aujourdhui]
  );

  const visibles = siteFiltre === 'tous' ? statsParSite : statsParSite.filter((x) => x.site.id === siteFiltre);

  return (
    <div className="space-y-5">
      {/* Filtre de site */}
      <div className="flex items-center gap-2 flex-wrap">
        <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
          <Globe className="w-3.5 h-3.5" /> Sites
        </span>
        <button
          type="button"
          onClick={() => setSiteFiltre('tous')}
          className={`px-3 py-1.5 rounded-lg border text-xs font-semibold ${siteFiltre === 'tous' ? 'concam-red-gradient text-white border-transparent' : 'bg-white border-slate-200 text-slate-600'}`}
        >
          Tous les sites
        </button>
        {SITES_MEDIA.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setSiteFiltre(s.id)}
            className={`px-3 py-1.5 rounded-lg border text-xs font-semibold ${siteFiltre === s.id ? 'concam-red-gradient text-white border-transparent' : 'bg-white border-slate-200 text-slate-600'}`}
          >
            {s.nom}
          </button>
        ))}
      </div>

      {visibles.map(({ site, lignes, duJour, recentes, maxRec, visites14, uniques14, pages14, visites30 }) => {
        const champ = champs[site.id] ?? { v: '', u: '', p: '' };
        const setChamp = (k: 'v' | 'u' | 'p', val: string) => setChamps((c) => ({ ...c, [site.id]: { ...champ, [k]: val } }));
        return (
          <div key={site.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div>
                <p className="font-display font-bold text-sm text-slate-900 inline-flex items-center gap-2">
                  <Globe className="w-4 h-4" style={{ color: '#1995eb' }} />
                  {site.nom}
                  {site.enConstruction && <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-amber-50 text-amber-700">En construction</span>}
                </p>
                <a href={`https://${site.url}`} target="_blank" rel="noreferrer" className="text-[11px] text-concam-royal hover:underline">
                  {site.url}
                </a>
              </div>
              <div className="text-right">
                <p className="text-[10px] text-slate-400 uppercase tracking-wide">Visites aujourd'hui</p>
                <p className="font-display font-bold text-lg text-concam-navy">{duJour?.visites ?? 0}</p>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {[
                { label: 'Visites (14 j)', value: String(visites14) },
                { label: 'Visiteurs uniques (14 j)', value: String(uniques14) },
                { label: 'Pages vues (14 j)', value: String(pages14) },
                { label: 'Visites (30 j)', value: String(visites30) },
              ].map((k) => (
                <div key={k.label} className="border border-slate-100 rounded-lg px-3 py-2">
                  <p className="text-[10px] text-slate-400">{k.label}</p>
                  <p className="font-display font-bold text-sm text-slate-800 mt-0.5">{k.value}</p>
                </div>
              ))}
            </div>

            {/* Mini-graphe 14 jours */}
            {recentes.length > 0 && (
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400 mb-1.5">Visites — 14 derniers jours</p>
                <div className="flex items-end gap-1 h-16">
                  {Array.from({ length: 14 }, (_, i) => {
                    const d = new Date(Date.now() - (13 - i) * 86400000).toISOString().slice(0, 10);
                    const ligne = lignes.find((x) => x.date === d);
                    const v = ligne?.visites ?? 0;
                    const h = Math.max(4, Math.round((v / maxRec) * 60));
                    return (
                      <div key={d} className="flex-1 flex flex-col items-center gap-1" title={`${d} : ${v} visite(s)`}>
                        <div className="w-full rounded-t" style={{ height: h, backgroundColor: v > 0 ? '#1995eb' : '#e2e8f0' }} />
                        <span className="text-[8px] text-slate-400">{d.slice(8)}/{d.slice(5, 7)}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Heures de pointe relevées */}
            {lignes.some((l) => l.heurePointe) && (
              <p className="text-[11px] text-slate-500">
                Heures de pointe relevées : {lignes.filter((l) => l.heurePointe).slice(0, 5).map((l) => `${l.date} → ${l.heurePointe}`).join(' · ')}
              </p>
            )}

            {/* Saisie manuelle de secours */}
            {peutSaisir && (
              <div className="border border-dashed border-slate-300 rounded-lg p-3 space-y-2">
                <p className="text-[11px] font-bold text-slate-600">Saisie manuelle de secours (site non encore intégré à l'API)</p>
                <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 items-end">
                  <input type="date" value={sDate} onChange={(e) => setSDate(e.target.value)} className="border border-slate-300 rounded-lg px-2 py-1.5 text-xs" aria-label="Date des statistiques" />
                  <input value={champ.v} onChange={(e) => setChamp('v', e.target.value)} placeholder="Visites" type="number" className="border border-slate-300 rounded-lg px-2 py-1.5 text-xs" />
                  <input value={champ.u} onChange={(e) => setChamp('u', e.target.value)} placeholder="Visiteurs" type="number" className="border border-slate-300 rounded-lg px-2 py-1.5 text-xs" />
                  <input value={champ.p} onChange={(e) => setChamp('p', e.target.value)} placeholder="Pages vues" type="number" className="border border-slate-300 rounded-lg px-2 py-1.5 text-xs" />
                  <button
                    type="button"
                    onClick={() => {
                      if (Number(champ.v) > 0 || Number(champ.u) > 0 || Number(champ.p) > 0) {
                        onSaisir({ site: site.id, visites: Number(champ.v) || 0, visiteurs: Number(champ.u) || 0, pagesVues: Number(champ.p) || 0, date: sDate });
                        setChamps((c) => ({ ...c, [site.id]: { v: '', u: '', p: '' } }));
                      }
                    }}
                    className="px-2.5 py-1.5 text-xs font-semibold rounded-lg concam-red-gradient text-white hover:brightness-110 inline-flex items-center justify-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> Enregistrer
                  </button>
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};
