import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Building,
  ExternalLink,
  Mail,
  MessageSquare,
  Phone,
  Plus,
  Search,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import type { Client, ClientSegment, PaymentMethod, UniteId } from '../types/concam';
import {
  calculateExecutionRate,
  computeDispatchedProjectFinance,
  findPotentialClientDuplicates,
  formatGNF,
} from '../utils/businessRules';
import { getUniteForPole } from '../config/unites';
import { UniteScopeFilter, UniteBadge, type UniteScope } from './UniteScopeFilter';
import { ClientProjets } from './ClientProjets';
import { OrderStatusBadge } from './StatusBadge';

export const CrmModule: React.FC = () => {
  const {
    clients,
    orders,
    depenses,
    missions,
    selectedClientId,
    setSelectedClientId,
    setActiveModule,
    setSelectedOrderId,
    openNewClientModal,
    setOpenNewClientModal,
    addClient,
    mergeClientDuplicate,
    updateProspectStatus,
    logClientRelance,
    deleteClient,
    currentUser,
    showToast,
  } = useAppState();

  const [query, setQuery] = useState('');
  const [segmentFilter, setSegmentFilter] = useState<'ALL' | ClientSegment>('ALL');
  const [uniteScope, setUniteScope] = useState<UniteScope>('tous');

  /** Compartiment de suivi d'un client : celui de sa dernière commande (Agence si aucune). */
  const uniteDeClient = React.useCallback(
    (c: Client): UniteId => {
      const cOrders = orders
        .filter((o) => o.clientId === c.id)
        .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
      return cOrders[0] ? getUniteForPole(cOrders[0].poleId) : 'agence';
    },
    [orders]
  );

  // New Client Modal
  const [newClientModal, setNewClientModal] = useState(false);

  useEffect(() => {
    if (openNewClientModal) {
      setNewClientModal(true);
      setOpenNewClientModal(false);
    }
  }, [openNewClientModal, setOpenNewClientModal]);
  const [raisonSociale, setRaisonSociale] = useState('');
  const [sigle, setSigle] = useState('');
  const [secteur, setSecteur] = useState('');
  const [adresse, setAdresse] = useState('');
  const [segment, setSegment] = useState<ClientSegment>('ponctuel');
  const [modePaiement, setModePaiement] = useState<PaymentMethod>('Orange Money');
  const [contactNom, setContactNom] = useState('');
  const [contactFonction, setContactFonction] = useState('');
  const [contactTel, setContactTel] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [conditions, setConditions] = useState('Acompte 50 % à la commande');
  const [formError, setFormError] = useState('');

  // Prospect tracking inline state
  const [prospectStatusInput, setProspectStatusInput] = useState<NonNullable<Client['statutProspect']>>('À qualifier');
  const [prospectActionInput, setProspectActionInput] = useState('');
  const [prospectLossMotif, setProspectLossMotif] = useState('');
  const [editingProspectId, setEditingProspectId] = useState<string | null>(null);

  // Relance 1-click modal
  const [relanceTarget, setRelanceTarget] = useState<{ clientId: string; clientNom: string; reste: number } | null>(null);
  const [relanceCanal, setRelanceCanal] = useState<'WhatsApp' | 'Email'>('WhatsApp');
  const [relanceMsg, setRelanceMsg] = useState('');

  const potentialDuplicates = useMemo(
    () => findPotentialClientDuplicates(clients, raisonSociale, contactTel),
    [clients, raisonSociale, contactTel]
  );

  const clientMetrics = useMemo(() => {
    const map: Record<
      string,
      { count: number; factures: number; encaisse: number; reste: number; tauxMoyen: number; marge: number }
    > = {};
    clients.forEach((c) => {
      const cOrders = orders.filter((o) => o.clientId === c.id);
      const factures = cOrders.reduce((s, o) => s + o.montantFacture, 0);
      const encaisse = cOrders.reduce((s, o) => s + o.montantEncaisse, 0);
      const reste = cOrders.reduce((s, o) => {
        const net = Math.round(o.montantDevis * (1 - (o.remisePourcent || 0) / 100));
        return s + Math.max(0, net - o.montantEncaisse);
      }, 0);
      const couts = cOrders.reduce(
        (s, o) => s + computeDispatchedProjectFinance(o, depenses, missions).coutTotal,
        0
      );
      const tauxMoyen =
        cOrders.length > 0
          ? Math.round(
              cOrders.reduce((s, o) => s + calculateExecutionRate(o.etapesExecution), 0) /
                cOrders.length
            )
          : 0;
      map[c.id] = {
        count: cOrders.length,
        factures,
        encaisse,
        reste,
        tauxMoyen,
        marge: factures - couts,
      };
    });
    return map;
  }, [clients, orders, depenses, missions]);

  const filteredClients = useMemo(() => {
    const q = query.trim().toLowerCase();
    return clients.filter((c) => {
      const matchSeg = segmentFilter === 'ALL' || c.segment === segmentFilter;
      const matchUnite = uniteScope === 'tous' || uniteDeClient(c) === uniteScope;
      const matchQuery =
        !q ||
        c.raisonSociale.toLowerCase().includes(q) ||
        (c.sigle && c.sigle.toLowerCase().includes(q)) ||
        c.secteur.toLowerCase().includes(q) ||
        c.contacts.some((ct) => ct.nom.toLowerCase().includes(q) || ct.telephone.includes(q));
      return matchSeg && matchUnite && matchQuery;
    });
  }, [clients, query, segmentFilter, uniteScope, orders]);

  // NB : ce hook DOIT rester avant tout retour anticipé (vue Dossier) — violation d'ordre des hooks sinon (React #300).
  const countsUnite = useMemo(() => {
    const c: Partial<Record<UniteScope, number>> = { tous: clients.length };
    for (const cl of clients) {
      const u = uniteDeClient(cl);
      c[u] = (c[u] ?? 0) + 1;
    }
    return c;
  }, [clients, uniteDeClient]);

  const selectedClient = clients.find((c) => c.id === selectedClientId);

  const openRelance = (clientId: string, clientNom: string, reste: number) => {
    setRelanceTarget({ clientId, clientNom, reste });
    setRelanceCanal('WhatsApp');
    setRelanceMsg(
      `Bonjour ${clientNom}, sauf erreur de notre part, un solde de ${formatGNF(reste)} reste en attente de règlement auprès de CONCAM SARL. Merci de nous confirmer votre échéance.`
    );
  };

  const handleCreateClient = (e: React.FormEvent) => {
    e.preventDefault();
    if (!raisonSociale.trim() || !contactNom.trim() || !contactTel.trim()) {
      setFormError('La raison sociale, le nom du contact et le téléphone sont obligatoires.');
      return;
    }
    const created = addClient({
      raisonSociale: raisonSociale.trim(),
      sigle: sigle.trim() || undefined,
      secteur: secteur.trim() || 'Entreprise',
      adresse: adresse.trim() || 'Conakry, Guinée',
      modePaiementHabituel: modePaiement,
      conditionsCommerciales: conditions,
      segment,
      statutProspect: segment === 'prospect' ? 'À qualifier' : undefined,
      commercialReferent: 'Mamadou Alpha Bah',
      notesInternes: '',
      contacts: [
        {
          id: `CT-${Date.now()}`,
          nom: contactNom.trim(),
          fonction: contactFonction.trim() || 'Contact principal',
          telephone: contactTel.trim(),
          email: contactEmail.trim() || 'contact@entreprise.gn',
        },
      ],
    });
    setNewClientModal(false);
    setRaisonSociale('');
    setSigle('');
    setSecteur('');
    setContactNom('');
    setContactTel('');
    setContactEmail('');
    setFormError('');
    setSelectedClientId(created.id);
  };

  // ==================== DOSSIER CLIENT GLOBAL (5.8) ====================
  if (selectedClient) {
    const cOrders = orders.filter((o) => o.clientId === selectedClient.id);
    const m = clientMetrics[selectedClient.id];
    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <button
              type="button"
              onClick={() => setSelectedClientId(null)}
              className="p-2 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              aria-label="Retour au CRM"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <span className="font-mono-num font-semibold text-[#033a5f]">{selectedClient.codeDrive}</span>
                <span aria-hidden="true">·</span>
                <span className="capitalize font-medium text-slate-700">
                  {selectedClient.segment === 'recurrent'
                    ? 'Client récurrent'
                    : selectedClient.segment === 'ponctuel'
                    ? 'Client ponctuel'
                    : 'Prospect'}
                </span>
              </div>
              <h1 className="text-2xl font-display font-bold text-slate-900 mt-0.5">
                {selectedClient.raisonSociale}
              </h1>
              <p className="text-xs text-slate-600 mt-0.5">
                {selectedClient.secteur} · {selectedClient.adresse} · Référent : {selectedClient.commercialReferent}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => showToast(`Ouverture dossier Google Drive : ${selectedClient.codeDrive}`)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Dossier Drive
            </button>
            <button
              type="button"
              onClick={() => openRelance(selectedClient.id, selectedClient.raisonSociale, m.reste)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg concam-red-gradient text-white shadow-sm shadow-concam-red/30 hover:brightness-110"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              Relancer en 1 clic
            </button>
          </div>
        </div>

        {/* Valeur vie client */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs text-slate-500">Commandes</p>
            <p className="text-xl font-bold font-mono-num text-slate-900 mt-1">{m.count}</p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs text-slate-500">Total facturé</p>
            <p className="text-lg font-bold font-mono-num text-slate-900 mt-1">{formatGNF(m.factures)}</p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs text-slate-500">Total encaissé</p>
            <p className="text-lg font-bold font-mono-num text-emerald-700 mt-1">{formatGNF(m.encaisse)}</p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs text-slate-500">Reste à encaisser</p>
            <p className="text-lg font-bold font-mono-num text-amber-700 mt-1">{formatGNF(m.reste)}</p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs text-slate-500">Taux exécution moyen</p>
            <p className="text-xl font-bold font-mono-num text-[#033a5f] mt-1">{m.tauxMoyen} %</p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Contacts & Conditions */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h2 className="font-display font-semibold text-base text-slate-900">Contacts & Conditions</h2>
            <div className="space-y-2.5">
              {selectedClient.contacts.map((ct) => (
                <div key={ct.id} className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-1">
                  <p className="font-semibold text-slate-900">{ct.nom}</p>
                  <p className="text-slate-500">{ct.fonction}</p>
                  <p className="flex items-center gap-1.5 text-slate-700 font-mono-num">
                    <Phone className="w-3 h-3" /> {ct.telephone}
                  </p>
                  <p className="flex items-center gap-1.5 text-slate-700">
                    <Mail className="w-3 h-3" /> {ct.email}
                  </p>
                </div>
              ))}
            </div>
            <div className="text-xs space-y-1.5 pt-2 border-t border-slate-100">
              <p><span className="text-slate-500">Conditions :</span> {selectedClient.conditionsCommerciales}</p>
              <p><span className="text-slate-500">Paiement habituel :</span> {selectedClient.modePaiementHabituel}</p>
              {selectedClient.echeancierRecurrent && (
                <p className="text-[#033a5f] font-medium">Échéancier : {selectedClient.echeancierRecurrent}</p>
              )}
              {selectedClient.notesInternes && (
                <p className="text-slate-600 italic">Note : {selectedClient.notesInternes}</p>
              )}
            </div>

            {(selectedClient.segment === 'prospect' || selectedClient.statutProspect) && (
              <div className="pt-3 border-t border-slate-200 space-y-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <h3 className="font-semibold text-slate-900">Suivi du prospect (Phase 0)</h3>
                  {editingProspectId !== selectedClient.id && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingProspectId(selectedClient.id);
                        setProspectStatusInput(selectedClient.statutProspect || 'À qualifier');
                        setProspectActionInput(selectedClient.prochaineAction || '');
                        setProspectLossMotif(selectedClient.motifPerte || '');
                      }}
                      className="text-[#033a5f] font-medium hover:underline"
                    >
                      Mettre à jour
                    </button>
                  )}
                </div>
                {editingProspectId === selectedClient.id ? (
                  <div className="space-y-2 bg-slate-50 p-3 rounded-lg border border-slate-200">
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Statut</label>
                      <select
                        value={prospectStatusInput}
                        onChange={(e) =>
                          setProspectStatusInput(e.target.value as NonNullable<Client['statutProspect']>)
                        }
                        className="w-full border border-slate-300 rounded-lg p-1.5 bg-white"
                      >
                        <option value="À qualifier">À qualifier</option>
                        <option value="Proposition à venir">Proposition à venir</option>
                        <option value="Converti">Converti en client</option>
                        <option value="Perdu">Perdu</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Prochaine action planifiée</label>
                      <input
                        type="text"
                        value={prospectActionInput}
                        onChange={(e) => setProspectActionInput(e.target.value)}
                        placeholder="Ex. : Relance devis le 10/12"
                        className="w-full border border-slate-300 rounded-lg p-1.5"
                      />
                    </div>
                    {prospectStatusInput === 'Perdu' && (
                      <div>
                        <label className="block font-medium text-rose-800 mb-1">Motif de perte obligatoire *</label>
                        <input
                          type="text"
                          value={prospectLossMotif}
                          onChange={(e) => setProspectLossMotif(e.target.value)}
                          placeholder="Budget, concurrent, report..."
                          className="w-full border border-rose-300 rounded-lg p-1.5"
                        />
                      </div>
                    )}
                    <div className="flex justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setEditingProspectId(null)}
                        className="px-2.5 py-1 rounded border border-slate-200 bg-white"
                      >
                        Annuler
                      </button>
                      <button
                        type="button"
                        disabled={prospectStatusInput === 'Perdu' && !prospectLossMotif.trim()}
                        onClick={() => {
                          updateProspectStatus(
                            selectedClient.id,
                            prospectStatusInput,
                            prospectActionInput.trim(),
                            prospectStatusInput === 'Perdu' ? prospectLossMotif.trim() : undefined
                          );
                          setEditingProspectId(null);
                        }}
                        className="px-2.5 py-1 rounded concam-red-gradient text-white shadow-sm shadow-concam-red/30 font-semibold disabled:opacity-40"
                      >
                        Enregistrer
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="p-3 rounded-lg bg-amber-50/70 border border-amber-200 space-y-1 text-slate-800">
                    <p>
                      <span className="text-slate-500">Statut :</span>{' '}
                      <strong>{selectedClient.statutProspect || 'À qualifier'}</strong>
                    </p>
                    {selectedClient.prochaineAction && (
                      <p>
                        <span className="text-slate-500">Prochaine action :</span> {selectedClient.prochaineAction}
                      </p>
                    )}
                    {selectedClient.motifPerte && (
                      <p className="text-rose-700">
                        <span>Motif de perte :</span> {selectedClient.motifPerte}
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Historique des commandes & Relances */}
          <div className="lg:col-span-2 space-y-6">
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200">
                <h2 className="font-display font-semibold text-base text-slate-900">
                  Historique chronologique des commandes
                </h2>
              </div>
              {cOrders.length === 0 ? (
                <p className="p-6 text-xs text-slate-500">Aucune commande enregistrée pour ce client/prospect.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {cOrders.map((o) => (
                    <div key={o.id} className="p-4 flex items-center justify-between gap-4 text-xs">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono-num font-bold text-[#033a5f]">{o.id}</span>
                          <OrderStatusBadge statut={o.statut} derogationActive={o.derogationActive} />
                        </div>
                        <p className="font-semibold text-slate-900 mt-1">{o.titre}</p>
                        <p className="text-slate-500">Échéance : {o.deadlineClient}</p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-mono-num font-semibold text-slate-900">
                          {formatGNF(Math.round(o.montantDevis * (1 - (o.remisePourcent || 0) / 100)))}
                        </p>
                        {o.remisePourcent > 0 && (
                          <p className="text-[11px] text-slate-500 font-mono-num">
                            Remise {o.remisePourcent} % incluse
                          </p>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setActiveModule('commandes');
                            setSelectedOrderId(o.id);
                          }}
                          className="text-[#033a5f] font-medium hover:underline mt-1"
                        >
                          Ouvrir la commande
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* ═══ PROFIL CLIENT — PROJETS & TRAÇABILITÉ COMPLÈTE ═══ */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display font-semibold text-base text-slate-900">
                  Projets du client — traçabilité par projet
                </h2>
                <span className="text-[11px] text-slate-400">
                  Chaque commande constitue un projet : bon de commande, pro forma, factures, reçus, paiements & exécution
                </span>
              </div>
              <ClientProjets clientId={selectedClient.id} />
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <h2 className="font-display font-semibold text-base text-slate-900">
                Historique des relances ({selectedClient.relances.length})
              </h2>
              {selectedClient.relances.length === 0 ? (
                <p className="text-xs text-slate-500">Aucune relance enregistrée.</p>
              ) : (
                <div className="space-y-2">
                  {selectedClient.relances.map((r) => (
                    <div key={r.id} className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs flex justify-between gap-3">
                      <div>
                        <span className="font-semibold text-[#033a5f]">{r.canal}</span> · {r.objet}
                        <p className="text-[11px] text-slate-500 mt-0.5">Par {r.auteur}</p>
                      </div>
                      <span className="font-mono-num text-slate-500 shrink-0">{r.date}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ==================== LISTE CRM & PORTEFEUILLE ====================
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#1c88e0]">Point d'entrée du chemin unique · Mémoire commerciale</p>
          <h1 className="text-2xl font-display font-bold text-slate-900 mt-0.5">
            CRM et portefeuille clients
          </h1>
        </div>
        <button
          type="button"
          onClick={() => setNewClientModal(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg concam-red-gradient text-white shadow-sm shadow-concam-red/30 hover:brightness-110 self-start"
        >
          <UserPlus className="w-4 h-4" />
          Nouvelle fiche client
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <UniteScopeFilter value={uniteScope} onChange={setUniteScope} counts={countsUnite} />
        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Rechercher par nom, secteur, contact ou téléphone..."
              className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-concam-sky"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
            {[
              { id: 'ALL', label: 'Tous' },
              { id: 'recurrent', label: 'Clients récurrents' },
              { id: 'ponctuel', label: 'Ponctuels' },
              { id: 'prospect', label: 'Prospects' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSegmentFilter(tab.id as typeof segmentFilter)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  segmentFilter === tab.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Clients Table with inline portfolio KPIs (CRM-03) */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                <th className="py-3 px-4">Client / Prospect</th>
                <th className="py-3 px-3">Segment</th>
                <th className="py-3 px-3">Contact principal</th>
                <th className="py-3 px-3 text-right">Cmds / Taux</th>
                <th className="py-3 px-3 text-right">Facturé / Encaissé</th>
                <th className="py-3 px-3 text-right">Reste à encaisser</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filteredClients.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 px-4 text-center text-xs text-slate-500">
                    {clients.length === 0
                      ? 'Aucun client ni prospect enregistré. Cliquez sur « Nouvelle fiche client » pour démarrer.'
                      : 'Aucun client ne correspond à votre recherche ou filtre.'}
                  </td>
                </tr>
              ) : (
                filteredClients.map((c) => {
                  const m = clientMetrics[c.id];
                  const mainContact = c.contacts[0];
                  return (
                    <tr key={c.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                        <Building className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        {c.raisonSociale}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-1.5 flex-wrap">
                        <UniteBadge unite={uniteDeClient(c)} />
                        <span>{c.secteur} · {c.commercialReferent}</span>
                      </div>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <span
                        className={`font-medium ${
                          c.segment === 'recurrent'
                            ? 'text-emerald-700'
                            : c.segment === 'prospect'
                            ? 'text-amber-700'
                            : 'text-slate-700'
                        }`}
                      >
                        {c.segment === 'recurrent'
                          ? 'Récurrent'
                          : c.segment === 'ponctuel'
                          ? 'Ponctuel'
                          : 'Prospect'}
                      </span>
                    </td>
                    <td className="py-3 px-3">
                      {mainContact && (
                        <>
                          <p className="font-medium text-slate-800">{mainContact.nom}</p>
                          <p className="font-mono-num text-[11px] text-slate-500">{mainContact.telephone}</p>
                        </>
                      )}
                    </td>
                    <td className="py-3 px-3 text-right font-mono-num whitespace-nowrap">
                      <span className="font-semibold text-slate-900">{m.count}</span>
                      <span className="text-slate-400"> · {m.tauxMoyen} %</span>
                    </td>
                    <td className="py-3 px-3 text-right font-mono-num whitespace-nowrap">
                      <div className="text-slate-900 font-medium">{formatGNF(m.factures)}</div>
                      <div className="text-[11px] text-emerald-700">{formatGNF(m.encaisse)}</div>
                    </td>
                    <td className="py-3 px-3 text-right font-mono-num font-semibold whitespace-nowrap">
                      <span className={m.reste > 0 ? 'text-rose-700' : 'text-slate-500'}>
                        {formatGNF(m.reste)}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                      {m.reste > 0 && (
                        <button
                          type="button"
                          onClick={() => openRelance(c.id, c.raisonSociale, m.reste)}
                          className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100"
                        >
                          Relancer
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setSelectedClientId(c.id)}
                        className="px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 text-[#033a5f] hover:bg-slate-100"
                      >
                        Dossier
                      </button>
                      {['directrice', 'administrateur', 'assistante'].includes(currentUser.role) && (
                        <button
                          type="button"
                          title="Mettre à la corbeille (30 jours)"
                          aria-label={`Mettre ${c.raisonSociale} à la corbeille`}
                          onClick={() => {
                            if (window.confirm(`Mettre la fiche « ${c.raisonSociale} » à la corbeille (restauration possible pendant 30 jours) ?`)) {
                              deleteClient(c.id);
                            }
                          }}
                          className="px-2 py-1.5 text-xs rounded-lg border border-slate-200 text-slate-400 hover:border-concam-red hover:text-concam-red hover:bg-concam-red-soft transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Création Fiche Client avec détection de doublons (CRM-01 / CRM-06) */}
      {newClientModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4 overflow-y-auto">
          <div role="dialog" aria-modal="true" className="bg-white border border-slate-200 rounded-xl max-w-lg w-full p-6 space-y-4 shadow-xl my-auto">
            <div className="flex items-center justify-between">
              <h2 className="font-display font-bold text-lg text-slate-900">Nouvelle fiche client / prospect</h2>
              <button type="button" onClick={() => setNewClientModal(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            {potentialDuplicates.length > 0 && (
              <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-2">
                <p className="font-bold flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-amber-600" />
                  Doublon potentiel détecté (CRM-06)
                </p>
                <div className="space-y-2">
                  {potentialDuplicates.map((dup) => (
                    <div
                      key={dup.id}
                      className="p-2 rounded bg-white/80 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <span className="font-semibold text-slate-900">{dup.raisonSociale}</span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedClientId(dup.id);
                            setNewClientModal(false);
                          }}
                          className="px-2.5 py-1 rounded border border-slate-200 bg-white text-[#033a5f] font-medium hover:bg-slate-50"
                        >
                          Ouvrir la fiche
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            mergeClientDuplicate(
                              dup.id,
                              {
                                nom: contactNom,
                                fonction: contactFonction,
                                telephone: contactTel,
                                email: contactEmail,
                              },
                              conditions
                            );
                            setSelectedClientId(dup.id);
                            setNewClientModal(false);
                            setRaisonSociale('');
                            setContactNom('');
                            setContactTel('');
                            setContactEmail('');
                          }}
                          className="px-2.5 py-1 rounded concam-red-gradient text-white shadow-sm shadow-concam-red/30 font-semibold hover:brightness-110"
                        >
                          Fusionner contact
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <form onSubmit={handleCreateClient} className="space-y-3 text-xs">
              {formError && <p className="text-rose-600 font-medium">{formError}</p>}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">Raison sociale *</label>
                  <input
                    type="text"
                    value={raisonSociale}
                    onChange={(e) => setRaisonSociale(e.target.value)}
                    placeholder="Ex. : Orange Guinée SA"
                    className="w-full border border-slate-300 rounded-lg px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Sigle</label>
                  <input
                    type="text"
                    value={sigle}
                    onChange={(e) => setSigle(e.target.value)}
                    placeholder="Ex. : OGUI"
                    className="w-full border border-slate-300 rounded-lg px-3 py-2"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Segment</label>
                  <select
                    value={segment}
                    onChange={(e) => setSegment(e.target.value as ClientSegment)}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 bg-white"
                  >
                    <option value="prospect">Prospect</option>
                    <option value="ponctuel">Client ponctuel</option>
                    <option value="recurrent">Client récurrent</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Secteur d'activité</label>
                  <input
                    type="text"
                    value={secteur}
                    onChange={(e) => setSecteur(e.target.value)}
                    placeholder="Ex. : Télécommunications"
                    className="w-full border border-slate-300 rounded-lg px-3 py-2"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Nom du contact principal *</label>
                  <input
                    type="text"
                    value={contactNom}
                    onChange={(e) => setContactNom(e.target.value)}
                    placeholder="Ex. : Fatoumata Binta Diallo"
                    className="w-full border border-slate-300 rounded-lg px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Téléphone / WhatsApp *</label>
                  <input
                    type="text"
                    value={contactTel}
                    onChange={(e) => setContactTel(e.target.value)}
                    placeholder="+224 622 ..."
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono-num"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Email</label>
                  <input
                    type="email"
                    value={contactEmail}
                    onChange={(e) => setContactEmail(e.target.value)}
                    placeholder="contact@client.gn"
                    className="w-full border border-slate-300 rounded-lg px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Mode paiement habituel</label>
                  <select
                    value={modePaiement}
                    onChange={(e) => setModePaiement(e.target.value as PaymentMethod)}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 bg-white"
                  >
                    <option>Orange Money</option>
                    <option>MTN MoMo</option>
                    <option>Virement bancaire</option>
                    <option>Chèque</option>
                    <option>Espèces</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Adresse (Conakry / Guinée)</label>
                <input
                  type="text"
                  value={adresse}
                  onChange={(e) => setAdresse(e.target.value)}
                  placeholder="Quartier, Commune, Conakry"
                  className="w-full border border-slate-300 rounded-lg px-3 py-2"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Conditions commerciales</label>
                <input
                  type="text"
                  value={conditions}
                  onChange={(e) => setConditions(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setNewClientModal(false)}
                  className="px-3.5 py-2 rounded-lg border border-slate-200 text-slate-700"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg concam-red-gradient text-white shadow-sm shadow-concam-red/30 font-semibold"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Créer fiche & dossier Drive
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Relance en 1 clic (CRM-04) */}
      {relanceTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4">
          <div role="dialog" aria-modal="true" className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-slate-900">
                Relance 1-clic — {relanceTarget.clientNom}
              </h3>
              <button type="button" onClick={() => setRelanceTarget(null)} className="text-slate-400 hover:text-slate-700">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex gap-2">
              {(['WhatsApp', 'Email'] as const).map((canal) => (
                <button
                  key={canal}
                  type="button"
                  onClick={() => setRelanceCanal(canal)}
                  className={`flex-1 py-2 text-xs font-semibold rounded-lg border ${
                    relanceCanal === canal
                      ? 'concam-red-gradient shadow-sm shadow-concam-red/30 text-white'
                      : 'bg-white border-slate-200 text-slate-700'
                  }`}
                >
                  {canal}
                </button>
              ))}
            </div>
            <textarea
              rows={4}
              value={relanceMsg}
              onChange={(e) => setRelanceMsg(e.target.value)}
              className="w-full border border-slate-300 rounded-lg p-2.5 text-xs"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setRelanceTarget(null)} className="px-3 py-1.5 text-xs rounded-lg border border-slate-200">
                Annuler
              </button>
              <button
                type="button"
                onClick={() => {
                  logClientRelance(relanceTarget.clientId, relanceCanal, `Relance solde ${formatGNF(relanceTarget.reste)}`);
                  setRelanceTarget(null);
                }}
                className="px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-emerald-600 text-white"
              >
                Envoyer & tracer la relance
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
