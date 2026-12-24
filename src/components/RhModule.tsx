import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Briefcase,
  CheckCircle2,
  Lock,
  Network,
  Plus,
  Users,
  X,
} from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import type { Employee, PoleId, UniteId } from '../types/concam';
import { formatGNF, getDaysUntilDate } from '../utils/businessRules';
import { getUniteForPole } from '../config/unites';
import { UniteScopeFilter, UniteBadge, type UniteScope } from './UniteScopeFilter';
import { Organigramme } from './Organigramme';

export const RhModule: React.FC = () => {
  const {
    currentUser,
    employees: rawEmployees,
    providers,
    missions,
    orders,
    addEmployee,
    addProvider,
    createProviderMission,
    advanceMissionStatus,
    updateEmployeePresence,
    generateEmployeeContract,
    showToast,
  } = useAppState();

  // ═══ Segmentation par compartiment : organigramme condensé ↔ unité ═══
  const [uniteScope, setUniteScope] = useState<UniteScope>('tous');
  const uniteDeEmployee = (e: Employee): UniteId => (e.unite as UniteId) ?? getUniteForPole(e.poleId);
  const employees = React.useMemo(
    () => rawEmployees.filter((e) => uniteScope === 'tous' || uniteDeEmployee(e) === uniteScope),
    [rawEmployees, uniteScope]
  );
  const countsUnite = React.useMemo(() => {
    const c: Partial<Record<UniteScope, number>> = { tous: rawEmployees.length };
    for (const e of rawEmployees) {
      const u = uniteDeEmployee(e);
      c[u] = (c[u] ?? 0) + 1;
    }
    return c;
  }, [rawEmployees]);

  const [tab, setTab] = useState<'organigramme' | 'employes' | 'prestataires'>('organigramme');
  const [missionModal, setMissionModal] = useState(false);
  const [mProviderId, setMProviderId] = useState(providers[0]?.id || '');
  const [mCmdId, setMCmdId] = useState(orders[0]?.id || '');
  const [mTitle, setMTitle] = useState('');
  const [mAmount, setMAmount] = useState('');
  const [mDeadline, setMDeadline] = useState('12/12/2026');

  // New Employee Modal
  const [empModal, setEmpModal] = useState(false);
  const [eNom, setENom] = useState('');
  const [ePoste, setEPoste] = useState('');
  const [ePoleId, setEPoleId] = useState<PoleId>('creation');
  const [eContrat, setEContrat] = useState<Employee['typeContrat']>('CDI');
  const [eSalaire, setESalaire] = useState('3500000');

  const POLE_LABELS: Record<PoleId, string> = {
    strategie_commercial: 'Stratégie & Commercial',
    impression: 'Pôle impression',
    evenementiel: 'Pôle événementiel',
    creation: 'Pôle création',
    web: 'Pôle web & digital',
    presse: 'Pôle presse',
    magazine: 'Pôle magazine',
  };

  // New Provider Modal
  const [provModal, setProvModal] = useState(false);
  const [pNom, setPNom] = useState('');
  const [pSpec, setPSpec] = useState('');
  const [pTel, setPTel] = useState('');
  const [pTarif, setPTarif] = useState('Forfait sur devis');
  const [pContratCadre, setPContratCadre] = useState(false);

  const [contractModalEmp, setContractModalEmp] = useState<Employee | null>(null);
  const [contractType, setContractType] = useState<Employee['typeContrat']>('CDI');

  useEffect(() => {
    if (providers.length === 0) {
      setMProviderId('');
    } else if (!providers.some((p) => p.id === mProviderId)) {
      setMProviderId(providers[0].id);
    }
  }, [providers, mProviderId]);

  useEffect(() => {
    if (orders.length === 0) {
      setMCmdId('');
    } else if (!orders.some((o) => o.id === mCmdId)) {
      setMCmdId(orders[0].id);
    }
  }, [orders, mCmdId]);

  // Exigence RH-05 & Chapitre 7.5 : Informations salariales visibles uniquement RH et Directrice
  const canSeeSalaries = currentUser.role === 'directrice' || currentUser.role === 'rh';
  const canManageRh = canSeeSalaries;
  const isDirectrice = currentUser.role === 'directrice';
  const isCompta = currentUser.role === 'comptabilite';

  const handleSaveEmployee = (e: React.FormEvent) => {
    e.preventDefault();
    if (!eNom.trim() || !ePoste.trim()) return;
    addEmployee({
      nom: eNom.trim(),
      poste: ePoste.trim(),
      poleId: ePoleId,
      poleLabel: POLE_LABELS[ePoleId],
      unite: getUniteForPole(ePoleId),
      typeContrat: eContrat,
      dateEntree: new Date().toLocaleDateString('fr-FR'),
      salaireBaseGNF: Number(eSalaire) || 0,
      primesMoisGNF: 0,
      avancesMoisGNF: 0,
      presenceStatut: 'Présent',
    });
    setEmpModal(false);
    setENom('');
    setEPoste('');
  };

  const handleSaveProvider = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pNom.trim() || !pSpec.trim()) return;
    const created = addProvider({
      nom: pNom.trim(),
      specialite: pSpec.trim(),
      telephone: pTel.trim() || '+224 620 00 00 00',
      conditionsTarifaires: pTarif.trim() || 'Sur devis',
      contratCadre: pContratCadre,
    });
    setMProviderId(created.id);
    setProvModal(false);
    setPNom('');
    setPSpec('');
    setPTel('');
    setPContratCadre(false);
  };

  const handleCreateMission = (e: React.FormEvent) => {
    e.preventDefault();
    const prov = providers.find((p) => p.id === mProviderId);
    if (!prov || !mTitle.trim() || Number(mAmount) <= 0) return;
    createProviderMission({
      prestataireId: prov.id,
      prestataireNom: prov.nom,
      commandeId: mCmdId,
      intitule: mTitle.trim(),
      montantNegocie: Number(mAmount),
      deadline: mDeadline,
    });
    setMissionModal(false);
    setMTitle('');
    setMAmount('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#ff4951]">
            Traitement différencié : Employés stables vs Prestataires à la tâche
          </p>
          <h1 className="text-2xl font-display font-bold text-slate-900 mt-0.5">
            Ressources humaines et prestataires
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start">
          {canManageRh && (
            <button
              type="button"
              onClick={() => setEmpModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-800 hover:bg-slate-50"
            >
              <Plus className="w-4 h-4" />
              Nouvel employé
            </button>
          )}
          <button
            type="button"
            onClick={() => setProvModal(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-800 hover:bg-slate-50"
          >
            <Plus className="w-4 h-4" />
            Nouveau prestataire
          </button>
          <button
            type="button"
            onClick={() => setMissionModal(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg concam-red-gradient text-white shadow-sm shadow-concam-red/30 hover:brightness-110"
          >
            <Plus className="w-4 h-4" />
            Nouvelle mission prestataire
          </button>
        </div>
      </div>

      {!canSeeSalaries && (
        <div className="p-3.5 rounded-xl bg-slate-100 border border-slate-200 text-xs text-slate-700 flex items-center gap-2">
          <Lock className="w-4 h-4 text-slate-500 shrink-0" />
          <span>
            Confidentialité RLS (Exigence RH-05) : les rémunérations, primes et avances sont masquées pour le profil <strong>{currentUser.roleLabel}</strong> (accès réservé RH et Directrice).
          </span>
        </div>
      )}

      {/* Segmentation de l'organigramme par compartiment */}
      <div className="bg-white border border-slate-200 rounded-xl p-4">
        <UniteScopeFilter value={uniteScope} onChange={setUniteScope} counts={countsUnite} />
        <p className="text-[11px] text-slate-500 mt-2">
          Organigramme segmenté : chaque collaborateur est rattaché à son compartiment (Agence, Production, Média, Nettoyage, Vente-Loc.) selon son pôle.
        </p>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl w-fit">
        <button
          type="button"
          onClick={() => setTab('organigramme')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg ${
            tab === 'organigramme' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Network className="w-3.5 h-3.5" />
          Organigramme
        </button>
        <button
          type="button"
          onClick={() => setTab('employes')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg ${
            tab === 'employes' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          Personnel stable ({employees.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('prestataires')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg ${
            tab === 'prestataires' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Briefcase className="w-3.5 h-3.5" />
          Prestataires & Missions ({missions.length})
        </button>
      </div>

      {/* ═══ ORGANIGRAMME ERGONOMIQUE INTERACTIF (exigence Direction) ═══ */}
      {tab === 'organigramme' && (
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-5">
          <Organigramme />
        </div>
      )}

      {tab === 'employes' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                  <th className="py-3 px-4">Employé & Poste</th>
                  <th className="py-3 px-3">Pôle</th>
                  <th className="py-3 px-3">Contrat & Échéance</th>
                  <th className="py-3 px-3">Présence</th>
                  <th className="py-3 px-3">Dossier Drive RH</th>
                  {canSeeSalaries && <th className="py-3 px-3 text-right">Rémunération (Restreint)</th>}
                  {canManageRh && <th className="py-3 px-4 text-right">Action RH</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {employees.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 px-4 text-center text-xs text-slate-500">
                      Aucun collaborateur enregistré dans la fiche du personnel.
                    </td>
                  </tr>
                ) : (
                  employees.map((e) => {
                    const daysLeft = e.dateEcheance
                      ? (getDaysUntilDate(e.dateEcheance) ?? e.joursAvantEcheance)
                      : e.joursAvantEcheance;
                    const hasAlert = typeof daysLeft === 'number' && daysLeft <= 30;
                    return (
                      <tr key={e.id} className={`hover:bg-slate-50 ${hasAlert ? 'bg-amber-50/40' : ''}`}>
                        <td className="py-3 px-4">
                          <p className="font-semibold text-slate-900">{e.nom}</p>
                          <p className="text-[11px] text-slate-500">{e.poste}</p>
                        </td>
                        <td className="py-3 px-3 text-slate-700 whitespace-nowrap">
                          <UniteBadge unite={uniteDeEmployee(e)} />
                          <span className="block text-[11px] mt-0.5">{e.poleLabel}</span>
                        </td>
                        <td className="py-3 px-3">
                          <span className="font-semibold text-slate-800">{e.typeContrat}</span>
                          {e.dateEcheance && (
                            <p className="text-[11px] font-mono-num text-rose-700 flex items-center gap-1 mt-0.5">
                              <AlertTriangle className="w-3 h-3" />
                              Fin {e.dateEcheance} ({typeof daysLeft === 'number' ? `J-${daysLeft}` : 'échéance'})
                            </p>
                          )}
                        </td>
                        <td className="py-3 px-3">
                          {canManageRh ? (
                            <select
                              aria-label={`Présence de ${e.nom}`}
                              value={e.presenceStatut}
                              onChange={(ev) =>
                                updateEmployeePresence(e.id, ev.target.value as Employee['presenceStatut'])
                              }
                              className="border border-slate-200 rounded-lg px-2 py-1 text-xs bg-white font-medium text-slate-800"
                            >
                              <option value="Présent">Présent</option>
                              <option value="Congé">Congé</option>
                              <option value="Mission">Mission</option>
                              <option value="Absent">Absent</option>
                            </select>
                          ) : (
                            <span className="font-medium text-emerald-700">{e.presenceStatut}</span>
                          )}
                        </td>
                        <td className="py-3 px-3">
                          <button
                            type="button"
                            onClick={() => showToast(`Dossier Drive ${e.codeDrive} : ${e.piecesDossier.join(', ')}`)}
                            className="font-mono-num text-[11px] text-[#033a5f] hover:underline"
                          >
                            {e.codeDrive} ({e.piecesDossier.length} pièces)
                          </button>
                        </td>
                        {canSeeSalaries && (
                          <td className="py-3 px-3 text-right font-mono-num">
                            <div className="font-semibold text-slate-900">{formatGNF(e.salaireBaseGNF)}</div>
                            <div className="text-[11px] text-slate-500">
                              Primes : {formatGNF(e.primesMoisGNF)} · Avances : {formatGNF(e.avancesMoisGNF)}
                            </div>
                          </td>
                        )}
                        {canManageRh && (
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => {
                                setContractModalEmp(e);
                                setContractType(e.typeContrat);
                              }}
                              className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-[#033a5f] font-medium hover:bg-slate-100"
                            >
                              Générer contrat
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'prestataires' && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200">
              <h2 className="font-display font-semibold text-base text-slate-900">
                Missions prestataires rattachées aux commandes (RH-03 / RH-04)
              </h2>
              <p className="text-xs text-slate-500">
                Le paiement d'un prestataire est impossible avant validation de sa mission par la Direction.
              </p>
            </div>
            <div className="divide-y divide-slate-100">
              {missions.length === 0 ? (
                <p className="p-8 text-center text-xs text-slate-500">
                  Aucune mission prestataire enregistrée pour le moment.
                </p>
              ) : (
                missions.map((m) => (
                  <div key={m.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono-num font-bold text-[#033a5f]">{m.commandeId}</span>
                        <span className="font-semibold text-slate-900">{m.prestataireNom}</span>
                        <span className="text-slate-500">· Deadline {m.deadline}</span>
                      </div>
                      <p className="text-slate-700 mt-1">{m.intitule}</p>
                      <p className="font-mono-num font-semibold text-slate-900 mt-0.5">
                        Montant négocié : {formatGNF(m.montantNegocie)}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`px-2.5 py-1 rounded border text-[11px] font-semibold ${
                          m.statut === 'PAYÉE' || m.statut === 'VALIDÉE'
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                            : 'bg-amber-50 border-amber-200 text-amber-800'
                        }`}
                      >
                        {m.statut}
                      </span>

                      {m.statut !== 'VALIDÉE' && m.statut !== 'PAYÉE' && isDirectrice && (
                        <button
                          type="button"
                          onClick={() => advanceMissionStatus(m.id, 'VALIDÉE')}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold hover:bg-emerald-700"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Valider mission
                        </button>
                      )}

                      {m.statut !== 'PAYÉE' && (isDirectrice || isCompta) && (
                        <button
                          type="button"
                          onClick={() => advanceMissionStatus(m.id, 'PAYÉE')}
                          title={
                            m.statut !== 'VALIDÉE'
                              ? 'Règle RH-04 : validation Directrice requise avant paiement'
                              : 'Marquer la mission comme payée'
                          }
                          className={`px-3 py-1.5 rounded-lg border font-medium ${
                            m.statut === 'VALIDÉE'
                              ? 'border-slate-200 text-slate-700 hover:bg-slate-50'
                              : 'border-slate-200 text-slate-400 bg-slate-50 hover:bg-slate-100'
                          }`}
                        >
                          Payer
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h2 className="font-display font-semibold text-base text-slate-900">
              Répertoire des prestataires externes ({providers.length})
            </h2>
            {providers.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center">
                Aucun prestataire externe enregistré. Cliquez sur « Nouveau prestataire » pour en ajouter un.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {providers.map((p) => (
                  <div key={p.id} className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
                    <p className="font-semibold text-slate-900">{p.nom}</p>
                    <p className="text-slate-600">{p.specialite}</p>
                    <p className="font-mono-num text-slate-500">{p.telephone}</p>
                    <p className="text-[11px] text-slate-500 pt-1">{p.conditionsTarifaires}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal Nouvel Employé */}
      {empModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4">
          <div role="dialog" aria-modal="true" className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-5 space-y-4 shadow-xl text-xs">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-slate-900">Ajouter un collaborateur</h3>
              <button type="button" onClick={() => setEmpModal(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveEmployee} className="space-y-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Nom complet *</label>
                <input type="text" value={eNom} onChange={(e) => setENom(e.target.value)} placeholder="Ex. : Amadou Diallo" className="w-full border border-slate-300 rounded-lg p-2" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Poste *</label>
                  <input type="text" value={ePoste} onChange={(e) => setEPoste(e.target.value)} placeholder="Ex. : Infographiste" className="w-full border border-slate-300 rounded-lg p-2" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Pôle</label>
                  <select value={ePoleId} onChange={(e) => setEPoleId(e.target.value as PoleId)} className="w-full border border-slate-300 rounded-lg p-2 bg-white">
                    {Object.entries(POLE_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>{label}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Contrat</label>
                  <select value={eContrat} onChange={(e) => setEContrat(e.target.value as Employee['typeContrat'])} className="w-full border border-slate-300 rounded-lg p-2 bg-white">
                    <option value="CDI">CDI</option>
                    <option value="CDD">CDD</option>
                    <option value="Période d'essai">Période d'essai</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Salaire de base (GNF)</label>
                  <input type="number" value={eSalaire} onChange={(e) => setESalaire(e.target.value)} className="w-full border border-slate-300 rounded-lg p-2 font-mono-num" />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setEmpModal(false)} className="px-3 py-1.5 rounded-lg border border-slate-200">Annuler</button>
                <button type="submit" disabled={!eNom.trim() || !ePoste.trim()} className="px-3.5 py-1.5 rounded-lg concam-red-gradient text-white shadow-sm shadow-concam-red/30 font-semibold disabled:opacity-40">Enregistrer</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Nouveau Prestataire */}
      {provModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4">
          <div role="dialog" aria-modal="true" className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-5 space-y-4 shadow-xl text-xs">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-slate-900">Nouveau prestataire externe</h3>
              <button type="button" onClick={() => setProvModal(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveProvider} className="space-y-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Nom / Raison sociale *</label>
                <input type="text" value={pNom} onChange={(e) => setPNom(e.target.value)} placeholder="Ex. : Studio Guinée Photo" className="w-full border border-slate-300 rounded-lg p-2" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Spécialité *</label>
                  <input type="text" value={pSpec} onChange={(e) => setPSpec(e.target.value)} placeholder="Ex. : Photographie / Sono" className="w-full border border-slate-300 rounded-lg p-2" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Téléphone</label>
                  <input type="text" value={pTel} onChange={(e) => setPTel(e.target.value)} placeholder="+224 622 ..." className="w-full border border-slate-300 rounded-lg p-2 font-mono-num" />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Conditions tarifaires</label>
                <input type="text" value={pTarif} onChange={(e) => setPTarif(e.target.value)} className="w-full border border-slate-300 rounded-lg p-2" />
              </div>
              <label className="flex items-center gap-2 text-slate-700 cursor-pointer">
                <input type="checkbox" checked={pContratCadre} onChange={(e) => setPContratCadre(e.target.checked)} className="rounded border-slate-300" />
                <span>Contrat-cadre annuel actif</span>
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setProvModal(false)} className="px-3 py-1.5 rounded-lg border border-slate-200">Annuler</button>
                <button type="submit" disabled={!pNom.trim() || !pSpec.trim()} className="px-3.5 py-1.5 rounded-lg concam-red-gradient text-white shadow-sm shadow-concam-red/30 font-semibold disabled:opacity-40">Enregistrer</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Nouvelle Mission */}
      {missionModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4">
          <div role="dialog" aria-modal="true" className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-slate-900">Créer une mission prestataire</h3>
              <button type="button" onClick={() => setMissionModal(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-4 h-4" />
              </button>
            </div>
            {providers.length === 0 ? (
              <div className="space-y-3 text-xs">
                <p className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-900">
                  Créez d'abord un prestataire externe avant d'attribuer une mission.
                </p>
                <div className="flex justify-end gap-2">
                  <button type="button" onClick={() => setMissionModal(false)} className="px-3 py-1.5 rounded-lg border border-slate-200">Fermer</button>
                  <button
                    type="button"
                    onClick={() => {
                      setMissionModal(false);
                      setProvModal(true);
                    }}
                    className="px-3.5 py-1.5 rounded-lg concam-red-gradient text-white shadow-sm shadow-concam-red/30 font-semibold"
                  >
                    Créer un prestataire
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleCreateMission} className="space-y-3 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Prestataire</label>
                  <select value={mProviderId} onChange={(e) => setMProviderId(e.target.value)} className="w-full border border-slate-300 rounded-lg p-2 bg-white">
                    {providers.map((p) => (
                      <option key={p.id} value={p.id}>{p.nom} ({p.specialite})</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Commande associée</label>
                  <select value={mCmdId} onChange={(e) => setMCmdId(e.target.value)} className="w-full border border-slate-300 rounded-lg p-2 bg-white">
                    {orders.length === 0 ? (
                      <option value="">Hors commande</option>
                    ) : (
                      orders.map((o) => (
                        <option key={o.id} value={o.id}>{o.id} — {o.titre}</option>
                      ))
                    )}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Périmètre / Intitulé *</label>
                  <input type="text" value={mTitle} onChange={(e) => setMTitle(e.target.value)} placeholder="Ex. : Reportage photo & vidéo événement" className="w-full border border-slate-300 rounded-lg p-2" />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Montant négocié (GNF) *</label>
                    <input type="number" value={mAmount} onChange={(e) => setMAmount(e.target.value)} className="w-full border border-slate-300 rounded-lg p-2 font-mono-num" />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Deadline</label>
                    <input type="text" value={mDeadline} onChange={(e) => setMDeadline(e.target.value)} className="w-full border border-slate-300 rounded-lg p-2 font-mono-num" />
                  </div>
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button type="button" onClick={() => setMissionModal(false)} className="px-3 py-1.5 rounded-lg border border-slate-200">Annuler</button>
                  <button type="submit" disabled={!mTitle.trim() || Number(mAmount) <= 0} className="px-3.5 py-1.5 rounded-lg concam-red-gradient text-white shadow-sm shadow-concam-red/30 font-semibold disabled:opacity-40">Créer la mission</button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Modal Génération Contrat Employé */}
      {contractModalEmp && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4">
          <div role="dialog" aria-modal="true" className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-5 space-y-4 shadow-xl text-xs">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-slate-900">
                Générer contrat — {contractModalEmp.nom}
              </h3>
              <button type="button" onClick={() => setContractModalEmp(null)} className="text-slate-400 hover:text-slate-700">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-slate-600">
              Le contrat généré depuis le modèle sera automatiquement archivé dans le dossier Drive RH{' '}
              <span className="font-mono-num font-semibold text-[#033a5f]">{contractModalEmp.codeDrive}</span>.
            </p>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Modèle de contrat</label>
              <select
                value={contractType}
                onChange={(e) => setContractType(e.target.value as Employee['typeContrat'])}
                className="w-full border border-slate-300 rounded-lg p-2 bg-white"
              >
                <option value="CDI">CDI (Contrat à durée indéterminée)</option>
                <option value="CDD">CDD (Contrat à durée déterminée)</option>
                <option value="Période d'essai">Période d'essai</option>
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setContractModalEmp(null)} className="px-3 py-1.5 rounded-lg border border-slate-200">
                Annuler
              </button>
              <button
                type="button"
                onClick={() => {
                  generateEmployeeContract(contractModalEmp.id, contractType);
                  setContractModalEmp(null);
                }}
                className="px-3.5 py-1.5 rounded-lg concam-red-gradient text-white shadow-sm shadow-concam-red/30 font-semibold"
              >
                Générer & archiver
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
