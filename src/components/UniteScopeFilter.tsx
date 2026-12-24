import React from 'react';
import { Layers } from 'lucide-react';
import { UNITES } from '../config/unites';
import type { UniteId } from '../types/concam';

export type UniteScope = UniteId | 'tous';

/**
 * Filtre de segmentation des vues Agence : bascule entre la vue condensée
 * (tous les compartiments) et la vue segmentée d'une unité précise.
 * `counts` alimente les badges de chaque compartiment.
 */
export const UniteScopeFilter: React.FC<{
  value: UniteScope;
  onChange: (scope: UniteScope) => void;
  counts?: Partial<Record<UniteScope, number>>;
  compact?: boolean;
}> = ({ value, onChange, counts, compact = false }) => {
  const pill = (active: boolean, color: string) =>
    `inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition whitespace-nowrap ${
      active
        ? 'text-white border-transparent shadow-sm'
        : 'bg-white border-slate-200 text-slate-600 hover:border-slate-400'
    } ${compact ? 'px-2.5' : ''}`;

  return (
    <div className="flex items-center gap-2 flex-wrap" role="group" aria-label="Segmentation par compartiment">
      <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400 mr-1">
        <Layers className="w-3.5 h-3.5" /> Segmentation
      </span>
      <button
        type="button"
        onClick={() => onChange('tous')}
        className={pill(value === 'tous', '#033a5f')}
        style={value === 'tous' ? { backgroundImage: 'linear-gradient(135deg, #a3161b 0%, #931916 55%, #6f100e 100%)' } : undefined}
      >
        Vue condensée (tout)
        {counts?.['tous'] !== undefined && (
          <span className={`text-[10px] font-bold px-1.5 rounded-full ${value === 'tous' ? 'bg-white/20' : 'bg-slate-100'}`}>{counts['tous']}</span>
        )}
      </button>
      {UNITES.filter((u) => u.id !== 'agence').map((u) => (
        <button
          key={u.id}
          type="button"
          onClick={() => onChange(u.id)}
          className={pill(value === u.id, u.couleur)}
          style={value === u.id ? { backgroundColor: u.couleur } : undefined}
        >
          <span aria-hidden="true" className="w-2 h-2 rounded-full" style={{ backgroundColor: value === u.id ? '#ffffff' : u.couleur }} />
          {u.id === 'production' ? 'Production' : u.id === 'media' ? 'Média' : u.id === 'nettoyage' ? 'Nettoyage' : 'Vente-Loc.'}
          {counts?.[u.id] !== undefined && (
            <span className={`text-[10px] font-bold px-1.5 rounded-full ${value === u.id ? 'bg-white/20' : 'bg-slate-100'}`}>{counts[u.id]}</span>
          )}
        </button>
      ))}
      <button
        type="button"
        onClick={() => onChange('agence')}
        className={pill(value === 'agence', '#033a5f')}
        style={value === 'agence' ? { backgroundColor: '#033a5f' } : undefined}
      >
        Agence (hors unités)
        {counts?.['agence'] !== undefined && (
          <span className={`text-[10px] font-bold px-1.5 rounded-full ${value === 'agence' ? 'bg-white/20' : 'bg-slate-100'}`}>{counts['agence']}</span>
        )}
      </button>
    </div>
  );
};

/** Badge compact d'appartenance à un compartiment (lignes de tableaux). */
export const UniteBadge: React.FC<{ unite: UniteId; label?: string }> = ({ unite, label }) => {
  const meta = UNITES.find((u) => u.id === unite);
  if (!meta) return null;
  return (
    <span
      className="inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded-full"
      style={{ backgroundColor: `${meta.couleur}14`, color: meta.couleur }}
      title={`Compartiment : ${meta.nom}`}
    >
      <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: meta.couleur }} />
      {label ?? meta.court}
    </span>
  );
};
