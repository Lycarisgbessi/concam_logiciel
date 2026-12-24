import React, { useState, useEffect } from 'react';
import { ArrowLeft, ArrowRight, Check, FolderPlus, Save, ShieldCheck, UserPlus, X } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { formatGNF } from '../utils/businessRules';

const DRAFT_STORAGE_KEY = 'concam_new_order_draft_v1';

interface DraftData {
  step: number;
  clientId: string;
  serviceId: string;
  titre: string;
  descriptionBesoin: string;
  quantites: string;
  delaiSouhaite: string;
  montantDevis: string;
  remisePourcent: string;
}

export const NewOrderWizard: React.FC = () => {
  const {
    openNewOrderWizard,
    setOpenNewOrderWizard,
    clients,
    serviceFamilies,
    authToken,
    addClient,
    createOrder,
    setActiveModule,
    setSelectedOrderId,
  } = useAppState();

  const [step, setStep] = useState(1);
  const [clientId, setClientId] = useState(clients[0]?.id || '');
  const [serviceId, setServiceId] = useState(serviceFamilies[1]?.id || serviceFamilies[0]?.id || '');
  const [titre, setTitre] = useState('');
  const [descriptionBesoin, setDescriptionBesoin] = useState('');
  const [quantites, setQuantites] = useState('');
  const [delaiSouhaite, setDelaiSouhaite] = useState('15/12/2026');
  const [montantDevis, setMontantDevis] = useState('');
  const [remisePourcent, setRemisePourcent] = useState('0');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [draftRestored, setDraftRestored] = useState(false);

  // Quick inline client creation when starting from clean slate
  const [showQuickClient, setShowQuickClient] = useState(false);
  const [qcRaisonSociale, setQcRaisonSociale] = useState('');
  const [qcContactNom, setQcContactNom] = useState('');
  const [qcTel, setQcTel] = useState('');

  // ═══ IMPORT BON DE COMMANDE (fichier numérique → extraction → pré-remplissage) ═══
  const [bcFichier, setBcFichier] = useState<{ nom: string; base64: string } | null>(null);
  const [bcEnCours, setBcEnCours] = useState(false);
  const [bcSuggestions, setBcSuggestions] = useState<string | null>(null);

  // Sync default clientId when clients list updates
  useEffect(() => {
    if (clients.length === 0) {
      setClientId('');
      setShowQuickClient(true);
    } else if (!clients.some((c) => c.id === clientId)) {
      setClientId(clients[0].id);
      setShowQuickClient(false);
    }
  }, [clients, clientId]);

  // Restore saved local draft on open (Exigence E8)
  useEffect(() => {
    if (!openNewOrderWizard) return;
    try {
      const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
      if (raw) {
        const parsed: DraftData = JSON.parse(raw);
        if (parsed.titre || parsed.descriptionBesoin || parsed.montantDevis) {
          setStep(parsed.step || 1);
          setClientId(parsed.clientId || clients[0]?.id || '');
          setServiceId(parsed.serviceId || serviceFamilies[0]?.id || '');
          setTitre(parsed.titre || '');
          setDescriptionBesoin(parsed.descriptionBesoin || '');
          setQuantites(parsed.quantites || '');
          setDelaiSouhaite(parsed.delaiSouhaite || '15/12/2026');
          setMontantDevis(parsed.montantDevis || '');
          setRemisePourcent(parsed.remisePourcent || '0');
          setDraftRestored(true);
        }
      }
    } catch {
      // Ignore storage error
    }
  }, [openNewOrderWizard, clients, serviceFamilies]);

  // Auto-save draft locally on every field change (Exigence E8)
  useEffect(() => {
    if (!openNewOrderWizard) return;
    try {
      const payload: DraftData = {
        step,
        clientId,
        serviceId,
        titre,
        descriptionBesoin,
        quantites,
        delaiSouhaite,
        montantDevis,
        remisePourcent,
      };
      localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage error
    }
  }, [openNewOrderWizard, step, clientId, serviceId, titre, descriptionBesoin, quantites, delaiSouhaite, montantDevis, remisePourcent]);

  if (!openNewOrderWizard) return null;

  const selectedClient = clients.find((c) => c.id === clientId);
  const selectedService = serviceFamilies.find((s) => s.id === serviceId);
  const numericMontant = Number(montantDevis) || 0;
  const numericRemise = Math.min(50, Math.max(0, Number(remisePourcent) || 0));
  const netMontant = Math.round(numericMontant * (1 - numericRemise / 100));

  const handleQuickCreateClient = () => {
    if (!qcRaisonSociale.trim() || !qcContactNom.trim() || !qcTel.trim()) {
      setErrors((prev) => ({
        ...prev,
        clientId: 'Renseignez la raison sociale, le contact et le téléphone du client.',
      }));
      return;
    }
    const created = addClient({
      raisonSociale: qcRaisonSociale.trim(),
      secteur: 'Entreprise',
      adresse: 'Conakry, Guinée',
      modePaiementHabituel: 'Orange Money',
      conditionsCommerciales: 'Acompte 50 % à la commande',
      segment: 'ponctuel',
      commercialReferent: 'Mamadou Alpha Bah',
      notesInternes: '',
      contacts: [
        {
          id: `CT-${Date.now()}`,
          nom: qcContactNom.trim(),
          fonction: 'Contact principal',
          telephone: qcTel.trim(),
          email: 'contact@client.gn',
        },
      ],
    });
    setClientId(created.id);
    setShowQuickClient(false);
    setQcRaisonSociale('');
    setQcContactNom('');
    setQcTel('');
    setErrors((prev) => {
      const next = { ...prev };
      delete next.clientId;
      return next;
    });
  };

  const validateCurrentStep = (): boolean => {
    const errs: Record<string, string> = {};
    if (step === 1 && !clientId) {
      errs.clientId = 'Veuillez créer ou sélectionner un client dans la liste.';
    }
    if (step === 2 && !serviceId) {
      errs.serviceId = 'Veuillez choisir une famille de services du catalogue.';
    }
    if (step === 3) {
      if (!titre.trim()) errs.titre = 'L\'intitulé de la commande est obligatoire.';
      if (!descriptionBesoin.trim()) errs.descriptionBesoin = 'La description détaillée du besoin est obligatoire.';
      if (!quantites.trim()) errs.quantites = 'Les quantités ou le format sont obligatoires.';
    }
    if (step === 4) {
      if (!delaiSouhaite.trim()) errs.delaiSouhaite = 'La date de livraison souhaitée est obligatoire.';
      if (!numericMontant || numericMontant <= 0) {
        errs.montantDevis = 'Le budget indicatif / montant devis en GNF doit être supérieur à 0.';
      }
    }
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleNext = () => {
    if (validateCurrentStep()) {
      setStep((s) => Math.min(5, s + 1));
    }
  };

  const resetAndClose = () => {
    setErrors({});
    setOpenNewOrderWizard(false);
  };

  const clearDraft = () => {
    localStorage.removeItem(DRAFT_STORAGE_KEY);
    setStep(1);
    setTitre('');
    setDescriptionBesoin('');
    setQuantites('');
    setMontantDevis('');
    setRemisePourcent('0');
    setDraftRestored(false);
    setErrors({});
  };

  const handleSubmit = () => {
    if (!validateCurrentStep()) return;
    const created = createOrder({
      clientId,
      serviceId,
      titre: titre.trim(),
      descriptionBesoin: descriptionBesoin.trim(),
      quantites: quantites.trim(),
      delaiSouhaite: delaiSouhaite.trim(),
      montantDevis: numericMontant,
      remisePourcent: numericRemise,
      bonCommandeNom: bcFichier?.nom,
    });
    if (!created) return;
    localStorage.removeItem(DRAFT_STORAGE_KEY);
    setTitre('');
    setDescriptionBesoin('');
    setQuantites('');
    setMontantDevis('');
    setRemisePourcent('0');
    setBcFichier(null);
    setBcSuggestions(null);
    setStep(1);
    setDraftRestored(false);
    setOpenNewOrderWizard(false);
    setActiveModule('commandes');
    setSelectedOrderId(created.id);
  };

  /** IMPORT BON DE COMMANDE : lit le fichier numérique, extrait les infos côté serveur, pré-remplit le wizard. */
  const importerBonDeCommande = async (file: File) => {
    setBcEnCours(true);
    setBcSuggestions(null);
    try {
      const buf = new Uint8Array(await file.arrayBuffer());
      let binary = '';
      for (let i = 0; i < buf.length; i += 0x8000) binary += String.fromCharCode(...buf.subarray(i, i + 0x8000));
      const base64 = btoa(binary);
      const res = await fetch('/api/orders/parse-bc', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({ filename: file.name, base64 }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBcSuggestions(`Échec : ${data.error || 'lecture impossible.'}`);
        return;
      }
      const s = data.suggestions || {};
      if (s.clientNom) {
        const c = clients.find((x) => x.raisonSociale.toLowerCase().includes(String(s.clientNom).toLowerCase()));
        if (c) setClientId(c.id);
      }
      if (s.montant) setMontantDevis(String(s.montant));
      if (s.date) setDelaiSouhaite(s.date);
      if (s.reference) setTitre((t) => t || `Commande ${s.reference}`);
      setBcFichier({ nom: file.name, base64 });
      setBcSuggestions(
        `Bon de commande analysé ✓ — réf. ${s.reference || 'non détectée'}, montant ${s.montant ? Number(s.montant).toLocaleString('fr-FR') : 'non détecté'} GNF, date ${s.date || 'non détectée'}. Vérifiez et complétez les champs avant création.`
      );
    } catch (e) {
      setBcSuggestions(`Échec de lecture : ${e instanceof Error ? e.message : 'erreur inconnue'}.`);
    } finally {
      setBcEnCours(false);
    }
  };

  const STEPS = [
    { num: 1, label: 'Client' },
    { num: 2, label: 'Service & Routage' },
    { num: 3, label: 'Besoin & Quantités' },
    { num: 4, label: 'Délai & Budget' },
    { num: 5, label: 'Confirmation' },
  ];

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="wizard-title"
        className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full shadow-2xl overflow-hidden my-auto"
      >
        {/* Bande multicolore officielle CONCAM */}
        <div className="concam-brand-bar h-1.5" aria-hidden="true" />
        {/* Modal Header */}
        <div className="px-6 py-4 concam-navy-gradient text-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img
              src="/assets/brand/logo-concam.jpg"
              alt=""
              aria-hidden="true"
              className="w-8 h-8 rounded-lg ring-1 ring-white/20 hidden sm:block"
            />
            <div>
              <p className="text-[11px] text-concam-coral font-semibold">
                Phase 1 du Chemin Unique · Formulaire guidé
              </p>
              <h2 id="wizard-title" className="text-lg font-display font-bold">
                Enregistrer une nouvelle commande
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={resetAndClose}
            aria-label="Fermer l'assistant"
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Stepper Bar */}
        <div className="px-6 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2 overflow-x-auto">
          {STEPS.map((s) => (
            <div
              key={s.num}
              className={`flex items-center gap-2 text-xs whitespace-nowrap ${
                step === s.num
                  ? 'font-semibold text-[#033a5f]'
                  : step > s.num
                  ? 'text-emerald-700 font-medium'
                  : 'text-slate-400'
              }`}
            >
              <span
                className={`w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-bold ${
                  step === s.num
                    ? 'concam-red-gradient text-white shadow-sm shadow-concam-red/30'
                    : step > s.num
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-200 text-slate-600'
                }`}
              >
                {step > s.num ? <Check className="w-3 h-3" /> : s.num}
              </span>
              <span className={step === s.num ? 'inline' : 'hidden sm:inline'}>{s.label}</span>
            </div>
          ))}
        </div>

        {/* Local Draft Banner (E8) */}
        <div className="px-6 py-2 bg-emerald-50/70 border-b border-emerald-100 flex items-center justify-between text-[11px] text-emerald-800">
          <span className="flex items-center gap-1.5">
            <Save className="w-3.5 h-3.5" />
            {draftRestored
              ? 'Brouillon restauré automatiquement suite à la dernière saisie.'
              : 'Protection coupure : votre saisie est sauvegardée localement en temps réel.'}
          </span>
          {(titre || descriptionBesoin || montantDevis) && (
            <button type="button" onClick={clearDraft} className="underline hover:text-emerald-950">
              Réinitialiser
            </button>
          )}
        </div>

        {/* Step Content */}
        <div className="p-6 space-y-5">
          {step === 1 && (
            <div className="space-y-4">
              {clients.length > 0 && (
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label htmlFor="wizard-client" className="block text-xs font-semibold text-slate-800">
                      1. Sélectionner le client <span className="text-rose-600">*</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowQuickClient((v) => !v)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#033a5f] hover:underline"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      {showQuickClient ? 'Masquer création rapide' : 'Nouveau client rapide'}
                    </button>
                  </div>
                  {/* ═══ IMPORT BON DE COMMANDE NUMÉRIQUE ═══ */}
                  <div className="border border-dashed border-concam-royal/50 rounded-lg p-2.5 mb-2 bg-concam-sky/5">
                    <p className="text-[11px] font-semibold text-slate-700 mb-1.5">
                      Bon de commande client ? Importez-le : le système extrait les informations et pré-remplit la commande.
                    </p>
                    <input
                      type="file"
                      accept=".pdf,.txt,.csv"
                      onChange={(e) => { const f = e.target.files?.[0]; if (f) importerBonDeCommande(f); e.target.value = ''; }}
                      className="w-full text-[11px] text-slate-600 file:mr-2 file:px-2.5 file:py-1 file:rounded-lg file:border-0 file:bg-concam-navy file:text-white file:text-[11px] file:font-semibold file:cursor-pointer"
                    />
                    {bcEnCours && <p className="text-[11px] text-concam-royal mt-1.5">Analyse du bon de commande en cours…</p>}
                    {bcSuggestions && <p className="text-[11px] text-concam-green font-medium mt-1.5">{bcSuggestions}</p>}
                    {bcFichier && <p className="text-[10px] text-slate-500 mt-1">Pièce archivée à la création : 04_J3_BONS_COMMANDE/ — {bcFichier.nom}</p>}
                  </div>
                  <select
                    id="wizard-client"
                    value={clientId}
                    onChange={(e) => setClientId(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-concam-sky"
                  >
                    {clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.raisonSociale} ({c.segment === 'recurrent' ? 'Client récurrent' : c.segment === 'ponctuel' ? 'Ponctuel' : 'Prospect'})
                      </option>
                    ))}
                  </select>
                  {errors.clientId && <p className="text-xs text-rose-600 mt-1">{errors.clientId}</p>}
                </div>
              )}

              {(clients.length === 0 || showQuickClient) && (
                <div className="p-4 rounded-xl bg-amber-50/70 border border-amber-200 space-y-3 text-xs">
                  <div className="flex items-center justify-between">
                    <p className="font-semibold text-slate-900 flex items-center gap-1.5">
                      <UserPlus className="w-4 h-4 text-[#033a5f]" />
                      {clients.length === 0
                        ? 'Aucun client enregistré — Créez votre premier client ici :'
                        : 'Créer rapidement un nouveau client'}
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Raison sociale *</label>
                      <input
                        type="text"
                        value={qcRaisonSociale}
                        onChange={(e) => setQcRaisonSociale(e.target.value)}
                        placeholder="Ex. : Nimba Mining SA"
                        className="w-full border border-slate-300 rounded-lg px-2.5 py-2 bg-white"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Contact principal *</label>
                      <input
                        type="text"
                        value={qcContactNom}
                        onChange={(e) => setQcContactNom(e.target.value)}
                        placeholder="Ex. : Ibrahima Sow"
                        className="w-full border border-slate-300 rounded-lg px-2.5 py-2 bg-white"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Téléphone *</label>
                      <input
                        type="text"
                        value={qcTel}
                        onChange={(e) => setQcTel(e.target.value)}
                        placeholder="+224 622 ..."
                        className="w-full border border-slate-300 rounded-lg px-2.5 py-2 bg-white font-mono-num"
                      />
                    </div>
                  </div>
                  {clients.length === 0 && errors.clientId && (
                    <p className="text-xs text-rose-600">{errors.clientId}</p>
                  )}
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={handleQuickCreateClient}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg concam-red-gradient text-white shadow-sm shadow-concam-red/30 font-semibold hover:brightness-110"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Enregistrer ce client & continuer
                    </button>
                  </div>
                </div>
              )}

              {selectedClient && (
                <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-1.5">
                  <p className="font-semibold text-slate-900">{selectedClient.raisonSociale}</p>
                  <p className="text-slate-600">
                    Dossier Drive parent : <span className="font-mono-num text-[#033a5f]">{selectedClient.codeDrive}</span>
                  </p>
                  <p className="text-slate-600">Conditions : {selectedClient.conditionsCommerciales}</p>
                  <p className="text-slate-600">Mode de paiement habituel : {selectedClient.modePaiementHabituel}</p>
                </div>
              )}
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div>
                <label htmlFor="wizard-service" className="block text-xs font-semibold text-slate-800 mb-1.5">
                  2. Famille de services (détermine le pôle et le gabarit de jalons) <span className="text-rose-600">*</span>
                </label>
                <select
                  id="wizard-service"
                  value={serviceId}
                  onChange={(e) => setServiceId(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-concam-sky"
                >
                  {serviceFamilies.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.numero}. {s.nom}
                    </option>
                  ))}
                </select>
                {errors.serviceId && <p className="text-xs text-rose-600 mt-1">{errors.serviceId}</p>}
              </div>

              {selectedService && (
                <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-900">Routage automatique proposé :</span>
                    <span className="font-semibold text-[#033a5f]">{selectedService.poleLabel}</span>
                  </div>
                  <p className="text-slate-600">Prestations : {selectedService.prestationsTypiques}</p>
                  <div className="flex flex-wrap items-center gap-3 pt-1 text-slate-700">
                    <span>
                      Jalons obligatoires :{' '}
                      <strong className="font-mono-num">{selectedService.jalonsObligatoires.join(', ')}</strong>
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      Acompte exigé : <strong className="font-mono-num">{selectedService.acomptePourcent} %</strong>
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500">{selectedService.remarqueGabarit}</p>
                </div>
              )}
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <div>
                <label htmlFor="wizard-titre" className="block text-xs font-semibold text-slate-800 mb-1">
                  Intitulé court de la commande <span className="text-rose-600">*</span>
                </label>
                <input
                  id="wizard-titre"
                  type="text"
                  value={titre}
                  onChange={(e) => setTitre(e.target.value)}
                  placeholder="Ex. : 2 000 flyers A5 recto/verso quadri"
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-concam-sky"
                />
                {errors.titre && <p className="text-xs text-rose-600 mt-1">{errors.titre}</p>}
              </div>

              <div>
                <label htmlFor="wizard-besoin" className="block text-xs font-semibold text-slate-800 mb-1">
                  Description détaillée du besoin & spécifications <span className="text-rose-600">*</span>
                </label>
                <textarea
                  id="wizard-besoin"
                  rows={3}
                  value={descriptionBesoin}
                  onChange={(e) => setDescriptionBesoin(e.target.value)}
                  placeholder="Précisez le papier, finitions, lieu d'événement, format ou références..."
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-concam-sky"
                />
                {errors.descriptionBesoin && (
                  <p className="text-xs text-rose-600 mt-1">{errors.descriptionBesoin}</p>
                )}
              </div>

              <div>
                <label htmlFor="wizard-qte" className="block text-xs font-semibold text-slate-800 mb-1">
                  Quantités / Volume <span className="text-rose-600">*</span>
                </label>
                <input
                  id="wizard-qte"
                  type="text"
                  value={quantites}
                  onChange={(e) => setQuantites(e.target.value)}
                  placeholder="Ex. : 2 000 exemplaires / 120 participants"
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-concam-sky"
                />
                {errors.quantites && <p className="text-xs text-rose-600 mt-1">{errors.quantites}</p>}
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="wizard-delai" className="block text-xs font-semibold text-slate-800 mb-1">
                    Date de livraison souhaitée (JJ/MM/AAAA) <span className="text-rose-600">*</span>
                  </label>
                  <input
                    id="wizard-delai"
                    type="text"
                    value={delaiSouhaite}
                    onChange={(e) => setDelaiSouhaite(e.target.value)}
                    placeholder="JJ/MM/AAAA"
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm font-mono-num focus:outline-none focus:ring-2 focus:ring-concam-sky"
                  />
                  {errors.delaiSouhaite && (
                    <p className="text-xs text-rose-600 mt-1">{errors.delaiSouhaite}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="wizard-remise" className="block text-xs font-semibold text-slate-800 mb-1">
                    Remise commerciale (%)
                  </label>
                  <input
                    id="wizard-remise"
                    type="number"
                    min={0}
                    max={50}
                    value={remisePourcent}
                    onChange={(e) => setRemisePourcent(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm font-mono-num focus:outline-none focus:ring-2 focus:ring-concam-sky"
                  />
                  {numericRemise > 5 && (
                    <p className="text-[11px] text-amber-700 mt-1">
                      Remise &gt; 5 % : soumise à validation de la Directrice sur J1.
                    </p>
                  )}
                </div>
              </div>

              <div>
                <label htmlFor="wizard-montant" className="block text-xs font-semibold text-slate-800 mb-1">
                  Montant indicatif / Devis en GNF <span className="text-rose-600">*</span>
                </label>
                <input
                  id="wizard-montant"
                  type="number"
                  min={0}
                  step={5000}
                  value={montantDevis}
                  onChange={(e) => setMontantDevis(e.target.value)}
                  placeholder="Ex. : 1500000"
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm font-mono-num focus:outline-none focus:ring-2 focus:ring-concam-sky"
                />
                {errors.montantDevis && (
                  <p className="text-xs text-rose-600 mt-1">{errors.montantDevis}</p>
                )}
                {numericMontant > 0 && (
                  <p className="text-xs text-slate-600 mt-1.5">
                    Montant net après remise : <strong className="font-mono-num text-[#033a5f]">{formatGNF(netMontant)}</strong>
                    {selectedService && (
                      <> · Acompte requis ({selectedService.acomptePourcent} %) : <strong className="font-mono-num">{formatGNF((netMontant * selectedService.acomptePourcent) / 100)}</strong></>
                    )}
                  </p>
                )}
              </div>
            </div>
          )}

          {step === 5 && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5 text-xs">
                <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                  <span className="font-semibold text-slate-900">Récapitulatif avant création</span>
                  <span className="font-mono-num text-[#033a5f] font-semibold">Statut initial : EN VALIDATION</span>
                </div>
                <div className="grid grid-cols-2 gap-y-2 gap-x-4">
                  <div>
                    <span className="text-slate-500 block">Client</span>
                    <span className="font-semibold text-slate-900">{selectedClient?.raisonSociale}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Pôle exécutant</span>
                    <span className="font-semibold text-[#033a5f]">{selectedService?.poleLabel}</span>
                  </div>
                  <div className="col-span-2">
                    <span className="text-slate-500 block">Commande</span>
                    <span className="font-semibold text-slate-900">{titre} ({quantites})</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Date de livraison</span>
                    <span className="font-mono-num font-semibold text-slate-900">{delaiSouhaite}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Net devis</span>
                    <span className="font-mono-num font-semibold text-slate-900">{formatGNF(netMontant)}</span>
                  </div>
                </div>
              </div>

              <div className="p-3.5 rounded-lg bg-sky-50 border border-sky-200 text-xs text-sky-900 flex items-start gap-2.5">
                <FolderPlus className="w-4 h-4 text-sky-700 mt-0.5 shrink-0" />
                <div>
                  <p className="font-semibold">Création automatique du dossier Google Drive</p>
                  <p className="text-sky-800 mt-0.5">
                    L'enregistrement génère un identifiant unique <span className="font-mono-num">CMD-2026-...</span> et les 10 sous-dossiers normalisés (01_FICHE_COMMANDE à 10_LIVRAISON_CLOTURE).
                  </p>
                </div>
              </div>

              <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-amber-700 mt-0.5 shrink-0" />
                <p>
                  Le verrou de jalons (Règle V1) bloquera le passage en exécution tant que les jalons{' '}
                  <strong className="font-mono-num">{selectedService?.jalonsObligatoires.join(', ')}</strong> ne seront pas validés.
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Footer Controls */}
        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
          <button
            type="button"
            onClick={() => (step === 1 ? resetAndClose() : setStep((s) => s - 1))}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            {step === 1 ? 'Annuler' : 'Précédent'}
          </button>

          {step < 5 ? (
            <button
              type="button"
              onClick={handleNext}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg concam-red-gradient text-white shadow-sm shadow-concam-red/30 hover:brightness-110"
            >
              Suivant
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleSubmit}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700"
            >
              <Check className="w-3.5 h-3.5" />
              Créer la commande et le dossier Drive
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
