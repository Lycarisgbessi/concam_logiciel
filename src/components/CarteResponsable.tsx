import React from 'react';
import { ShieldCheck } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { RESPONSABLES_DESIGNES, getUnite } from '../config/unites';
import type { UniteId } from '../types/concam';

/**
 * Carte « Responsable d'unité » affichée en tête du tableau de bord de chaque
 * compartiment (exigence Direction : le responsable identifié dans son interface).
 * Le nom affiché est l'utilisateur actif portant le rôle, sinon le responsable
 * désigné (modifiable dans le paramétrage RH).
 */
export const CarteResponsable: React.FC<{ unite: UniteId }> = ({ unite }) => {
  const { users } = useAppState();
  const meta = getUnite(unite);
  const porteur = users.find((u) => u.actif && u.role === meta.roleResponsable);
  const nom = porteur?.nom ?? RESPONSABLES_DESIGNES[unite] ?? 'À désigner';

  return (
    <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 flex items-center gap-3">
      <span className="w-9 h-9 rounded-full flex items-center justify-center shrink-0" style={{ backgroundColor: `${meta.couleur}18` }}>
        <ShieldCheck className="w-5 h-5" style={{ color: meta.couleur }} />
      </span>
      <div className="min-w-0">
        <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">{meta.titreResponsable}</p>
        <p className="font-display font-bold text-sm truncate" style={{ color: meta.couleur }}>{nom}</p>
      </div>
      <div className="ml-auto text-right shrink-0">
        <p className="text-[10px] text-slate-400">Compartiment</p>
        <p className="text-xs font-semibold text-slate-600">{meta.court}</p>
      </div>
    </div>
  );
};
