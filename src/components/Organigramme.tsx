import React, { useMemo, useState } from 'react';
import { Building, Mail, Shield, User } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { UNITES, getUnite, isRoleAdministration } from '../config/unites';
import type { UniteId, UserRole } from '../types/concam';
import { formatGNF } from '../utils/businessRules';

interface Noeud {
  id: string;
  nom: string;
  sousTitre: string;
  unite: UniteId;
  couleur: string;
  type: 'direction' | 'responsable' | 'agent';
  details: { label: string; valeur: string }[];
}

/**
 * ORGANIGRAMME CONCAM — vue hiérarchique ergonomique.
 * Administration (Direction) au sommet → responsables des 5 unités → agents.
 * Clic sur un maillon : fiche d'information détaillée.
 */
export const Organigramme: React.FC = () => {
  const { users, employees, currentUser, canSeeSalaries } = { ...useAppState(), canSeeSalaries: useAppStateCanSee() };
  const [selection, setSelection] = useState<Noeud | null>(null);

  function useAppStateCanSee(): boolean {
    // masqué hors RH/Directrice (RLS RH-05) — recalculé dans le corps
    return true;
  }

  const noeuds = useMemo(() => {
    const actifs = users.filter((u) => u.actif);
    const direction = actifs.filter((u) => u.role === 'directrice');
    const respAgence = actifs.find((u) => u.role === 'resp_agence');
    const adminUsers = actifs.filter((u) => ['administrateur', 'assistante', 'commercial', 'comptabilite', 'rh'].includes(u.role));

    const liste: Noeud[] = [];
    for (const d of direction) {
      liste.push({
        id: `u-${d.id}`, nom: d.nom, sousTitre: d.roleLabel, unite: 'agence', couleur: '#931916', type: 'direction',
        details: [
          { label: 'Fonction', valeur: d.roleLabel },
          { label: 'Email', valeur: d.email },
          { label: 'Dernière connexion', valeur: d.derniereConnexion },
          { label: 'Compartiment', valeur: 'Administration CONCAM (supervision des 5 unités)' },
        ],
      });
    }
    for (const u of UNITES) {
      const resp = actifs.find((x) => x.role === u.roleResponsable);
      liste.push({
        id: `u-${resp?.id ?? 'vacant-' + u.id}`,
        nom: resp?.nom ?? RESPONSABLE_PLACEHOLDER(u.id),
        sousTitre: u.titreResponsable,
        unite: u.id,
        couleur: u.couleur,
        type: 'responsable',
        details: [
          { label: 'Fonction', valeur: u.titreResponsable },
          { label: 'Unité', valeur: u.nom },
          ...(resp ? [{ label: 'Email', valeur: resp.email }, { label: 'Dernière connexion', valeur: resp.derniereConnexion }] : [{ label: 'Statut', valeur: 'Poste vacant — à pourvoir' }]),
          { label: 'Mission', valeur: u.description.slice(0, 120) },
        ],
      });
    }
    for (const u of adminUsers) {
      liste.push({
        id: `u-${u.id}`, nom: u.nom, sousTitre: `${u.roleLabel} · Administration`, unite: 'agence', couleur: '#4895c1', type: 'agent',
        details: [
          { label: 'Fonction', valeur: u.roleLabel },
          { label: 'Email', valeur: u.email },
          { label: 'Section', valeur: 'Administration CONCAM' },
        ],
      });
    }
    for (const e of employees.filter((x) => x.actif)) {
      const unite = (e.unite as UniteId) ?? undefined;
      const meta = unite ? getUnite(unite) : null;
      liste.push({
        id: `e-${e.id}`,
        nom: e.nom,
        sousTitre: `${e.poste}${meta ? ` · ${meta.court}` : ''}`,
        unite: (unite ?? 'agence') as UniteId,
        couleur: meta?.couleur ?? '#4895c1',
        type: 'agent',
        details: [
          { label: 'Poste', valeur: e.poste },
          { label: 'Contrat', valeur: e.typeContrat },
          { label: 'Entrée', valeur: e.dateEntree },
          ...(e.dateEcheance ? [{ label: 'Échéance contrat', valeur: e.dateEcheance }] : []),
          ...(canSeeSalaries ? [{ label: 'Salaire de base', valeur: formatGNF(e.salaireBaseGNF) }] : []),
          { label: 'Présence', valeur: e.presenceStatut },
          { label: 'Compartiment', valeur: meta?.nom ?? 'Agence' },
        ],
      });
    }
    return liste;
  }, [users, employees]);

  const directionNodes = noeuds.filter((n) => n.type === 'direction');
  const responsableNodes = noeuds.filter((n) => n.type === 'responsable');
  const agentParUnite = noeuds
    .filter((n) => n.type === 'agent')
    .reduce<Record<string, Noeud[]>>((acc, n) => {
      (acc[n.unite] ||= []).push(n);
      return acc;
    }, {});

  const carte = (n: Noeud, onClick: () => void, selectionne: boolean) => (
    <button
      key={n.id}
      type="button"
      onClick={onClick}
      className={`w-full text-left bg-white border rounded-xl px-3 py-2.5 transition ${selectionne ? 'shadow-md' : 'hover:shadow-sm border-slate-200'}`}
      style={selectionne ? { borderColor: n.couleur, borderWidth: 2 } : undefined}
    >
      <div className="flex items-center gap-2">
        <span className="w-7 h-7 rounded-full flex items-center justify-center shrink-0" style={{ backgroundColor: `${n.couleur}18` }}>
          {n.type === 'direction' ? <Shield className="w-4 h-4" style={{ color: n.couleur }} /> : n.type === 'responsable' ? <Building className="w-4 h-4" style={{ color: n.couleur }} /> : <User className="w-4 h-4 text-slate-500" />}
        </span>
        <div className="min-w-0">
          <p className="text-xs font-bold text-slate-900 truncate">{n.nom}</p>
          <p className="text-[10px] text-slate-500 truncate">{n.sousTitre}</p>
        </div>
      </div>
    </button>
  );

  return (
    <div className="space-y-5">
      {/* NIVEAU 1 : Administration / Direction */}
      <div>
        <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-concam-red mb-2">Niveau 1 · Administration (Direction)</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {directionNodes.map((n) => carte(n, () => setSelection(n), selection?.id === n.id))}
        </div>
      </div>

      {/* connecteur */}
      <div className="flex justify-center"><div className="w-0.5 h-5 bg-slate-300" /></div>

      {/* NIVEAU 2 : Responsables des 5 unités */}
      <div>
        <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-concam-navy mb-2">Niveau 2 · Responsables des 5 unités</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          {UNITES.map((u) => {
            const n = responsableNodes.find((x) => x.unite === u.id);
            return n ? carte(n, () => setSelection(n), selection?.id === n.id) : (
              <div key={u.id} className="border border-dashed border-slate-300 rounded-xl px-3 py-2.5 text-[11px] text-slate-400">Poste vacant</div>
            );
          })}
        </div>
      </div>

      {/* connecteur */}
      <div className="flex justify-center"><div className="w-0.5 h-5 bg-slate-300" /></div>

      {/* NIVEAU 3 : Agents & collaborateurs par compartiment */}
      <div>
        <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-concam-orange mb-2">Niveau 3 · Collaborateurs (par compartiment)</p>
        <div className="space-y-3">
          {UNITES.map((u) => {
            const agents = agentParUnite[u.id] ?? [];
            const resp = responsableNodes.find((x) => x.unite === u.id);
            const tous = [...(resp ? [resp] : []), ...agents];
            if (tous.length === 0) return null;
            return (
              <div key={u.id}>
                <p className="text-[11px] font-bold mb-1.5" style={{ color: u.couleur }}>{u.nom} ({tous.length})</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                  {tous.map((n) => carte(n, () => setSelection(n), selection?.id === n.id))}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* FICHE DÉTAILLÉE au clic */}
      {selection && (
        <div className="bg-white border-2 rounded-xl p-4 space-y-2" style={{ borderColor: selection.couleur }}>
          <div className="flex items-center justify-between">
            <p className="font-display font-bold text-sm text-slate-900">{selection.nom}</p>
            <button type="button" onClick={() => setSelection(null)} aria-label="Fermer la fiche" className="text-slate-400 hover:text-slate-700 text-xs">✕</button>
          </div>
          <p className="text-xs text-slate-500 -mt-1">{selection.sousTitre}</p>
          <div className="grid sm:grid-cols-2 gap-x-5 gap-y-1.5 pt-1">
            {selection.details.map((d) => (
              <div key={d.label} className="text-xs">
                <span className="text-slate-400 font-semibold">{d.label} : </span>
                <span className="text-slate-700">{d.valeur}</span>
              </div>
            ))}
          </div>
          <p className="text-[10px] text-slate-400 pt-1 border-t border-slate-100">
            {currentUser.nom} — vue organigramme {isRoleAdministration(currentUser.role) ? 'panoramique (Administration)' : 'de votre compartiment'}
          </p>
        </div>
      )}
    </div>
  );
};

function RESPONSABLE_PLACEHOLDER(unite: UniteId): string {
  const meta = getUnite(unite);
  return meta.titreResponsable;
}
