import React, { useEffect, useState } from 'react';
import {
  BookUser,
  CalendarDays,
  CheckSquare,
  DoorOpen,
  Mail,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import type { AgendaEvent, DelegatedTask, MailRecord, ResourceReservation } from '../types/concam';

export const AssistanteModule: React.FC = () => {
  const {
    currentUser,
    agenda,
    mailRecords,
    tasks,
    reservations,
    clients,
    providers,
    users,
    addAgendaEvent,
    addMailRecord,
    toggleMailStatus,
    addDelegatedTask,
    updateTaskStatus,
    deleteTask,
    addReservation,
    showToast,
  } = useAppState();

  const [tab, setTab] = useState<'agenda' | 'courrier' | 'taches' | 'reservations' | 'annuaire'>('agenda');
  const canManageAssistante = ['directrice', 'assistante'].includes(currentUser.role);

  // New Task Modal
  const [taskModal, setTaskModal] = useState(false);
  const [tTitle, setTTitle] = useState('');
  const [tAssignee, setTAssignee] = useState(users[4]?.nom || users[0]?.nom || '');
  const [tPriority, setTPriority] = useState<DelegatedTask['priorite']>('Normale');
  const [tDeadline, setTDeadline] = useState('10/12/2026');

  useEffect(() => {
    if (users.length > 0 && !users.some((u) => u.nom === tAssignee)) {
      setTAssignee(users[0].nom);
    }
  }, [users, tAssignee]);

  // New Mail Modal
  const [mailModal, setMailModal] = useState(false);
  const [mSens, setMSens] = useState<MailRecord['sens']>('Entrant');
  const [mTiers, setMTiers] = useState('');
  const [mObjet, setMObjet] = useState('');

  // New Agenda Modal
  const [agendaModal, setAgendaModal] = useState(false);
  const [aTitre, setATitre] = useState('');
  const [aType, setAType] = useState<AgendaEvent['type']>('Rendez-vous client');
  const [aDate, setADate] = useState('08/12/2026');
  const [aHeure, setAHeure] = useState('10:00');
  const [aLieu, setALieu] = useState('Siège Kaloum');

  // New Reservation Modal
  const [resModal, setResModal] = useState(false);
  const [resResource, setResResource] = useState<ResourceReservation['ressource']>('Salle de réunion Kaloum');
  const [resDate, setResDate] = useState('08/12/2026');
  const [resCreneau, setResCreneau] = useState('14:00 - 16:00');
  const [resMotif, setResMotif] = useState('');
  const [resError, setResError] = useState('');

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#4895c1]">
            Interface Direction ↔ Pôles · Coordination quotidienne
          </p>
          <h1 className="text-2xl font-display font-bold text-slate-900 mt-0.5">
            Espace Assistante de direction
          </h1>
        </div>
        <div className="flex flex-wrap gap-2">
          {canManageAssistante && (
            <>
              <button
                type="button"
                onClick={() => setAgendaModal(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              >
                <Plus className="w-3.5 h-3.5" />
                Rendez-vous
              </button>
              <button
                type="button"
                onClick={() => setMailModal(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              >
                <Plus className="w-3.5 h-3.5" />
                Courrier
              </button>
              <button
                type="button"
                onClick={() => {
                  setResError('');
                  setResModal(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              >
                <Plus className="w-3.5 h-3.5" />
                Réservation
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => setTaskModal(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg concam-red-gradient text-white shadow-sm shadow-concam-red/30 hover:brightness-110"
          >
            <Plus className="w-3.5 h-3.5" />
            Déléguer une tâche
          </button>
        </div>
      </div>

      {/* Sub-tabs */}
      <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl w-fit overflow-x-auto max-w-full">
        {[
          { id: 'agenda', label: `Agenda Direction (${agenda.length})`, icon: CalendarDays },
          { id: 'courrier', label: `Courrier (${mailRecords.length})`, icon: Mail },
          { id: 'taches', label: `Tâches déléguées (${tasks.length})`, icon: CheckSquare },
          { id: 'reservations', label: `Réservations (${reservations.length})`, icon: DoorOpen },
          { id: 'annuaire', label: 'Annuaire partagé', icon: BookUser },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as typeof tab)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 ${
                tab === t.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {tab === 'agenda' && (
        agenda.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-xs text-slate-500">
            Aucun rendez-vous planifié à l'agenda de la Direction.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {agenda.map((evt) => (
              <div key={evt.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-2 text-xs">
                <div className="flex items-center justify-between text-[#033a5f] font-mono-num font-bold">
                  <span>{evt.date} · {evt.heure}</span>
                  <span className="text-[11px] font-sans font-medium text-slate-500">Rappel -{evt.rappelMinutes} min</span>
                </div>
                <h3 className="font-display font-semibold text-sm text-slate-900">{evt.titre}</h3>
                <p className="text-slate-600">{evt.type} · {evt.lieu}</p>
                <p className="text-[11px] text-slate-500 pt-1">Participants : {evt.participants.join(', ')}</p>
              </div>
            ))}
          </div>
        )
      )}

      {tab === 'courrier' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                  <th className="py-3 px-4">Date & Sens</th>
                  <th className="py-3 px-3">Expéditeur / Destinataire</th>
                  <th className="py-3 px-3">Objet</th>
                  <th className="py-3 px-3">Pièce scannée Drive</th>
                  <th className="py-3 px-4">Statut</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {mailRecords.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 px-4 text-center text-xs text-slate-500">
                      Aucun courrier entrant ou sortant enregistré.
                    </td>
                  </tr>
                ) : (
                  mailRecords.map((m) => (
                    <tr key={m.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className="font-mono-num text-slate-600">{m.date}</span>
                        <span className={`ml-2 font-semibold ${m.sens === 'Entrant' ? 'text-[#033a5f]' : 'text-emerald-700'}`}>
                          {m.sens}
                        </span>
                      </td>
                      <td className="py-3 px-3 font-medium text-slate-900">{m.tiers}</td>
                      <td className="py-3 px-3 text-slate-700">{m.objet}</td>
                      <td className="py-3 px-3">
                        <button
                          type="button"
                          onClick={() => showToast(`Ouverture scan courrier : ${m.pieceScannee}`)}
                          className="font-mono-num text-[#033a5f] hover:underline"
                        >
                          {m.pieceScannee}
                        </button>
                      </td>
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          onClick={() => toggleMailStatus(m.id)}
                          className={`px-2.5 py-1 rounded border text-[11px] font-semibold ${
                            m.statut === 'Traité'
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                              : 'bg-amber-50 border-amber-200 text-amber-800 hover:bg-amber-100'
                          }`}
                        >
                          {m.statut}
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'taches' && (
        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
          {tasks.length === 0 ? (
            <p className="p-8 text-center text-xs text-slate-500">
              Aucune tâche déléguée enregistrée.
            </p>
          ) : (
            tasks.map((t) => (
              <div key={t.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs">
                <div>
                  <div className="flex items-center gap-2">
                    <span className={`font-semibold ${t.priorite === 'Haute' ? 'text-rose-700' : 'text-slate-600'}`}>
                      Priorité {t.priorite}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-num text-slate-500">Échéance {t.echeance}</span>
                    {t.commandeId && <span className="font-mono-num text-[#033a5f] font-semibold">· {t.commandeId}</span>}
                  </div>
                  <p className="font-semibold text-sm text-slate-900 mt-1">{t.titre}</p>
                  <p className="text-slate-600">{t.description} — Assignée à <strong>{t.assigneA}</strong></p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <select
                    aria-label={`Statut de ${t.titre}`}
                    value={t.statut}
                    onChange={(e) => updateTaskStatus(t.id, e.target.value as DelegatedTask['statut'])}
                    className="border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs bg-white font-medium"
                  >
                    <option>À faire</option>
                    <option>En cours</option>
                    <option>Faite</option>
                    <option>Annulée</option>
                  </select>
                  {['directrice', 'administrateur', 'assistante'].includes(currentUser.role) && (
                    <button
                      type="button"
                      title="Mettre à la corbeille (30 jours)"
                      aria-label={`Mettre la tâche ${t.titre} à la corbeille`}
                      onClick={() => {
                        if (window.confirm(`Mettre la tâche « ${t.titre} » à la corbeille (restauration possible pendant 30 jours) ?`)) {
                          deleteTask(t.id);
                        }
                      }}
                      className="p-1.5 rounded-lg border border-slate-200 text-slate-400 hover:border-concam-red hover:text-concam-red hover:bg-concam-red-soft transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'reservations' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between bg-white border border-slate-200 rounded-xl px-5 py-3.5">
            <p className="text-xs text-slate-600">
              Salles de réunion et matériel audiovisuel partagés de l'agence.
            </p>
            <button
              type="button"
              onClick={() => {
                setResError('');
                setResModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg concam-red-gradient text-white shadow-sm shadow-concam-red/30 hover:brightness-110"
            >
              <Plus className="w-3.5 h-3.5" />
              Nouvelle réservation
            </button>
          </div>
          {reservations.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-xs text-slate-500">
              Aucune réservation active pour les salles ou équipements.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {reservations.map((r) => (
                <div key={r.id} className="bg-white border border-slate-200 rounded-xl p-5 text-xs space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-display font-semibold text-sm text-slate-900">{r.ressource}</span>
                    <span className="font-mono-num font-semibold text-[#033a5f]">{r.date} · {r.creneau}</span>
                  </div>
                  <p className="text-slate-600">Réservé par : {r.reservePar}</p>
                  <p className="text-slate-500">Motif : {r.motif}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'annuaire' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h2 className="font-display font-semibold text-base text-slate-900">Équipe interne CONCAM</h2>
            <div className="divide-y divide-slate-100 text-xs">
              {users.map((u) => (
                <div key={u.id} className="py-2.5 flex justify-between">
                  <div>
                    <p className="font-semibold text-slate-900">{u.nom}</p>
                    <p className="text-slate-500">{u.roleLabel}</p>
                  </div>
                  <span className="font-mono-num text-slate-600">{u.email}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h2 className="font-display font-semibold text-base text-slate-900">Contacts clients & prestataires</h2>
            {clients.length === 0 && providers.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center">
                Aucun contact client ou prestataire enregistré pour le moment.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 text-xs">
                {clients.slice(0, 6).map((c) => (
                  <div key={c.id} className="py-2.5 flex justify-between">
                    <div>
                      <p className="font-semibold text-slate-900">{c.raisonSociale}</p>
                      <p className="text-slate-500">{c.contacts[0]?.nom}</p>
                    </div>
                    <span className="font-mono-num text-slate-600">{c.contacts[0]?.telephone}</span>
                  </div>
                ))}
                {providers.map((p) => (
                  <div key={p.id} className="py-2.5 flex justify-between">
                    <div>
                      <p className="font-semibold text-slate-900">{p.nom}</p>
                      <p className="text-slate-500">{p.specialite}</p>
                    </div>
                    <span className="font-mono-num text-slate-600">{p.telephone}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modals */}
      {taskModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4">
          <div role="dialog" aria-modal="true" className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-5 space-y-4 shadow-xl text-xs">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-slate-900">Déléguer une tâche</h3>
              <button type="button" onClick={() => setTaskModal(false)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Titre de la tâche *</label>
              <input type="text" value={tTitle} onChange={(e) => setTTitle(e.target.value)} className="w-full border border-slate-300 rounded-lg p-2" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Assignée à</label>
                <select value={tAssignee} onChange={(e) => setTAssignee(e.target.value)} className="w-full border border-slate-300 rounded-lg p-2 bg-white">
                  {users.map((u) => <option key={u.id} value={u.nom}>{u.nom}</option>)}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Priorité</label>
                <select value={tPriority} onChange={(e) => setTPriority(e.target.value as DelegatedTask['priorite'])} className="w-full border border-slate-300 rounded-lg p-2 bg-white">
                  <option>Haute</option>
                  <option>Normale</option>
                  <option>Basse</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Échéance</label>
              <input type="text" value={tDeadline} onChange={(e) => setTDeadline(e.target.value)} className="w-full border border-slate-300 rounded-lg p-2 font-mono-num" />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setTaskModal(false)} className="px-3 py-1.5 rounded-lg border border-slate-200">Annuler</button>
              <button
                type="button"
                disabled={!tTitle.trim()}
                onClick={() => {
                  addDelegatedTask({ titre: tTitle.trim(), description: 'Tâche assignée depuis l\'espace Assistante', assigneA: tAssignee, priorite: tPriority, echeance: tDeadline });
                  setTaskModal(false);
                  setTTitle('');
                }}
                className="px-3.5 py-1.5 rounded-lg concam-red-gradient text-white shadow-sm shadow-concam-red/30 font-semibold disabled:opacity-40"
              >
                Créer
              </button>
            </div>
          </div>
        </div>
      )}

      {mailModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4">
          <div role="dialog" aria-modal="true" className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-5 space-y-4 shadow-xl text-xs">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-slate-900">Enregistrer un courrier</h3>
              <button type="button" onClick={() => setMailModal(false)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Sens</label>
              <select value={mSens} onChange={(e) => setMSens(e.target.value as MailRecord['sens'])} className="w-full border border-slate-300 rounded-lg p-2 bg-white">
                <option>Entrant</option>
                <option>Sortant</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Expéditeur / Destinataire *</label>
              <input type="text" value={mTiers} onChange={(e) => setMTiers(e.target.value)} className="w-full border border-slate-300 rounded-lg p-2" />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Objet *</label>
              <input type="text" value={mObjet} onChange={(e) => setMObjet(e.target.value)} className="w-full border border-slate-300 rounded-lg p-2" />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setMailModal(false)} className="px-3 py-1.5 rounded-lg border border-slate-200">Annuler</button>
              <button
                type="button"
                disabled={!mTiers.trim() || !mObjet.trim()}
                onClick={() => {
                  addMailRecord({ sens: mSens, tiers: mTiers.trim(), objet: mObjet.trim(), destinataireInterne: 'Mme Conté Kadiatou Camara', pieceScannee: `COURRIER_SCAN_${Date.now().toString().slice(-4)}.pdf`, statut: 'En cours' });
                  setMailModal(false);
                  setMTiers('');
                  setMObjet('');
                }}
                className="px-3.5 py-1.5 rounded-lg concam-red-gradient text-white shadow-sm shadow-concam-red/30 font-semibold disabled:opacity-40"
              >
                Archiver
              </button>
            </div>
          </div>
        </div>
      )}

      {agendaModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4">
          <div role="dialog" aria-modal="true" className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-5 space-y-4 shadow-xl text-xs">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-slate-900">Nouveau rendez-vous Direction</h3>
              <button type="button" onClick={() => setAgendaModal(false)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Titre *</label>
              <input type="text" value={aTitre} onChange={(e) => setATitre(e.target.value)} className="w-full border border-slate-300 rounded-lg p-2" />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Type d'événement</label>
              <select value={aType} onChange={(e) => setAType(e.target.value as AgendaEvent['type'])} className="w-full border border-slate-300 rounded-lg p-2 bg-white">
                <option value="Rendez-vous client">Rendez-vous client</option>
                <option value="Réunion interne">Réunion interne</option>
                <option value="Événement à couvrir">Événement à couvrir</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Date</label>
                <input type="text" value={aDate} onChange={(e) => setADate(e.target.value)} className="w-full border border-slate-300 rounded-lg p-2 font-mono-num" />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Heure</label>
                <input type="text" value={aHeure} onChange={(e) => setAHeure(e.target.value)} className="w-full border border-slate-300 rounded-lg p-2 font-mono-num" />
              </div>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Lieu</label>
              <input type="text" value={aLieu} onChange={(e) => setALieu(e.target.value)} className="w-full border border-slate-300 rounded-lg p-2" />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setAgendaModal(false)} className="px-3 py-1.5 rounded-lg border border-slate-200">Annuler</button>
              <button
                type="button"
                disabled={!aTitre.trim()}
                onClick={() => {
                  addAgendaEvent({ titre: aTitre.trim(), type: aType, date: aDate, heure: aHeure, lieu: aLieu, participants: ['Mme Conté Kadiatou Camara', 'Mariama Ciré Diallo'], rappelMinutes: 30 });
                  setAgendaModal(false);
                  setATitre('');
                }}
                className="px-3.5 py-1.5 rounded-lg concam-red-gradient text-white shadow-sm shadow-concam-red/30 font-semibold disabled:opacity-40"
              >
                Ajouter à l'agenda
              </button>
            </div>
          </div>
        </div>
      )}

      {resModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4">
          <div role="dialog" aria-modal="true" className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-5 space-y-4 shadow-xl text-xs">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-slate-900">Nouvelle réservation ressource</h3>
              <button type="button" onClick={() => setResModal(false)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>
            {resError && (
              <p role="alert" className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-900 font-medium">
                {resError}
              </p>
            )}
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Ressource</label>
              <select
                value={resResource}
                onChange={(e) => {
                  setResResource(e.target.value as ResourceReservation['ressource']);
                  setResError('');
                }}
                className="w-full border border-slate-300 rounded-lg p-2 bg-white"
              >
                <option value="Salle de réunion Kaloum">Salle de réunion Kaloum</option>
                <option value="Salle Direction">Salle Direction</option>
                <option value="Projecteur HD Epson">Projecteur HD Epson</option>
                <option value="Sono légère portable">Sono légère portable</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Date</label>
                <input
                  type="text"
                  value={resDate}
                  onChange={(e) => {
                    setResDate(e.target.value);
                    setResError('');
                  }}
                  className="w-full border border-slate-300 rounded-lg p-2 font-mono-num"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Créneau horaire</label>
                <input
                  type="text"
                  value={resCreneau}
                  onChange={(e) => {
                    setResCreneau(e.target.value);
                    setResError('');
                  }}
                  className="w-full border border-slate-300 rounded-lg p-2 font-mono-num"
                />
              </div>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Motif *</label>
              <input
                type="text"
                value={resMotif}
                onChange={(e) => setResMotif(e.target.value)}
                placeholder="Ex. : Présentation client / Briefing pôle..."
                className="w-full border border-slate-300 rounded-lg p-2"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setResModal(false)} className="px-3 py-1.5 rounded-lg border border-slate-200">Annuler</button>
              <button
                type="button"
                disabled={!resMotif.trim()}
                onClick={() => {
                  const res = addReservation({
                    ressource: resResource,
                    date: resDate,
                    creneau: resCreneau,
                    reservePar: currentUser.nom,
                    motif: resMotif.trim(),
                  });
                  if (!res.ok) {
                    setResError(res.error || 'Créneau déjà réservé.');
                    return;
                  }
                  setResModal(false);
                  setResMotif('');
                  setResError('');
                }}
                className="px-3.5 py-1.5 rounded-lg concam-red-gradient text-white shadow-sm shadow-concam-red/30 font-semibold disabled:opacity-40"
              >
                Confirmer réservation
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
