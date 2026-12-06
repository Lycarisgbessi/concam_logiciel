import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  FilePlus,
  Folder,
  FolderOpen,
  History,
  Lock,
  Play,
  Plus,
  Receipt,
  ShieldAlert,
  Unlock,
  Upload,
  Wallet,
  X,
} from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { DRIVE_STANDARD_SUBFOLDERS } from '../data/seedData';
import type { Encaissement, JalonCode, PaymentMethod } from '../types/concam';
import {
  areRequiredJalonsValidated,
  calculateExecutionRate,
  checkClosureReadiness,
  checkInvoiceQuoteCoherence,
  computeDispatchedProjectFinance,
  computeHTFromTTC,
  EXPENSE_NATURE_META,
  formatGNF,
  generateTransactionReference,
  getExpenseAllocationForOrder,
  inferExpenseNature,
  validateJ4DepositRequirement,
} from '../utils/businessRules';
import { JalonStatusBadge, OrderStatusBadge } from './StatusBadge';

const PHASES = [
  '0. Contact',
  '1. Enregistrement',
  '2. Affectation',
  '3-7. Jalons',
  '8. Exécution',
  '9. Livraison & Clôture',
];

export const OrderDetailView: React.FC<{ orderId: string; onBack: () => void }> = ({
  orderId,
  onBack,
}) => {
  const {
    orders,
    users,
    encaissements,
    depenses,
    missions,
    stockMovements,
    currentUser,
    auditLog,
    setActiveModule,
    setOpenNewDepModal,
    setPrefillDepOrderId,
    assignOrderExecution,
    validateJalon,
    launchExecution,
    grantDerogation,
    toggleExecutionStep,
    addExecutionStep,
    confirmQualityAndDelivery,
    addRevisionToOrder,
    updateOrderAmountWithV5,
    closeOrder,
    cancelOrLoseOrder,
    addPostClosureFollowup,
    uploadDrivePiece,
    createCommercialDoc,
    recordEncaissement,
    showToast,
  } = useAppState();

  const order = orders.find((o) => o.id === orderId);
  const [activeTab, setActiveTab] = useState<'jalons' | 'drive' | 'finances' | 'timeline'>('jalons');
  const [selectedFolder, setSelectedFolder] = useState<string>('ALL');

  // Inline execution step input
  const [newStepLabel, setNewStepLabel] = useState('');

  // Quick Encaissement Modal (avec référence automatique + justificatif optionnel)
  const [quickEncModal, setQuickEncModal] = useState(false);
  const [qEncMontant, setQEncMontant] = useState('');
  const [qEncMode, setQEncMode] = useState<PaymentMethod>('Orange Money');
  const [qEncImput, setQEncImput] = useState<Encaissement['typeImputation']>('Acompte');
  const [qEncJustif, setQEncJustif] = useState('');

  // Modals
  const [derogationModal, setDerogationModal] = useState(false);
  const [derogationMotif, setDerogationMotif] = useState('');

  const [revisionModal, setRevisionModal] = useState(false);
  const [revDesc, setRevDesc] = useState('');
  const [revDelay, setRevDelay] = useState('Aucun');
  const [revAmount, setRevAmount] = useState('0');

  const [editAmountModal, setEditAmountModal] = useState(false);
  const [newAmountInput, setNewAmountInput] = useState('');
  const [editAmountMotif, setEditAmountMotif] = useState('');

  const [uploadModal, setUploadModal] = useState(false);
  const [upFolder, setUpFolder] = useState('07_LIVRABLES');
  const [upType, setUpType] = useState('Livrable');
  const [upRef, setUpRef] = useState('');
  const [upSize, setUpSize] = useState('1450');

  const [closeModal, setCloseModal] = useState(false);
  const [surveyNote, setSurveyNote] = useState(5);
  const [surveyDelay, setSurveyDelay] = useState('Livré dans les délais');
  const [surveyComment, setSurveyComment] = useState('');

  const [assignModal, setAssignModal] = useState(false);
  const [assignExec, setAssignExec] = useState('');
  const [assignDeadline, setAssignDeadline] = useState('');

  const [earlyExitModal, setEarlyExitModal] = useState(false);
  const [earlyExitType, setEarlyExitType] = useState<'ANNULÉE' | 'PERDUE'>('ANNULÉE');
  const [earlyExitMotif, setEarlyExitMotif] = useState('');

  const [followupNote, setFollowupNote] = useState('');

  // Listen to assistant "Clôturer le dossier" event
  useEffect(() => {
    const handler = (e: Event) => {
      const custom = e as CustomEvent<{ orderId?: string }>;
      if (custom.detail?.orderId === orderId) {
        setCloseModal(true);
      }
    };
    window.addEventListener('concam:open-closure', handler);
    return () => window.removeEventListener('concam:open-closure', handler);
  }, [orderId]);

  const autoQuickRef = useMemo(
    () =>
      generateTransactionReference(
        qEncMode,
        encaissements.map((e) => e.referenceTransaction)
      ),
    [qEncMode, encaissements]
  );

  const orderTimeline = useMemo(
    () => auditLog.filter((a) => a.commandeId === orderId || a.objet === orderId),
    [auditLog, orderId]
  );

  const poleExecutors = useMemo(() => {
    const candidates = users.filter((u) => u.actif && (u.role === 'executant' || u.role === 'chef_pole'));
    const matching = order ? candidates.filter((u) => !u.pole || u.pole === order.poleId) : candidates;
    return matching.length > 0 ? matching : candidates;
  }, [users, order]);

  const completenessItems = useMemo(() => {
    if (!order) return [];
    const files = order.fichiersDrive;
    return order.piecesAttendues.map((label) => {
      const low = label.toLowerCase();
      const matched = files.some((f) => {
        const typeLow = f.type.toLowerCase();
        const refLow = f.reference.toLowerCase();
        if (low.includes('devis') || low.includes('proposition')) {
          return f.sousDossier === '02_J1_PROPPOSITION' || typeLow.includes('devis');
        }
        if (low.includes('facture') && !low.includes('prestataire')) {
          return f.sousDossier === '03_J2_FACTURES' || typeLow.includes('facture');
        }
        if (low.includes('bon de commande')) {
          return f.sousDossier === '04_J3_BONS_COMMANDE' || typeLow.includes('commande');
        }
        if (low.includes('reçu') || low.includes('recu') || low.includes('paiement') || low.includes('acompte')) {
          return f.sousDossier === '05_J4_PAIEMENTS' || typeLow.includes('reçu') || refLow.startsWith('rec');
        }
        if (low.includes('contrat')) {
          return f.sousDossier === '06_J5_CONTRATS' || typeLow.includes('contrat');
        }
        if (low.includes('visuel') || low.includes('bat') || low.includes('maquette') || low.includes('photo') || low.includes('livrable')) {
          return f.sousDossier === '07_LIVRABLES' || typeLow.includes('livrable') || typeLow.includes('visuel');
        }
        if (low.includes('justificatif') || low.includes('dépense') || low.includes('prestataire')) {
          return f.sousDossier === '08_JUSTIFICATIFS_DEPENSES';
        }
        if (low.includes('livraison') || low.includes('pv') || low.includes('parution') || low.includes('procès')) {
          return f.sousDossier === '10_LIVRAISON_CLOTURE' || typeLow.includes('livraison') || typeLow.includes('parution');
        }
        return typeLow.includes(low) || f.nomNormalise.toLowerCase().includes(low);
      });
      return { label, present: matched };
    });
  }, [order]);

  if (!order) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center">
        <p className="text-sm font-medium text-slate-800">Commande introuvable.</p>
        <button type="button" onClick={onBack} className="mt-3 text-xs text-[#033a5f] underline">
          Retour à la liste
        </button>
      </div>
    );
  }

  const executionRate = calculateExecutionRate(order.etapesExecution);
  const margin = computeDispatchedProjectFinance(order, depenses, missions);
  const netAmount = Math.round(order.montantDevis * (1 - (order.remisePourcent || 0) / 100));
  const acompteRequis = Math.round((netAmount * order.acompteExigePourcent) / 100);
  const resteAEncaisser = Math.max(0, netAmount - order.montantEncaisse);
  const allRequiredValidated = areRequiredJalonsValidated(order.jalons);
  const canLaunch = order.derogationActive || allRequiredValidated;
  const closureCheck = checkClosureReadiness(order);
  const hasDeliveryNote = order.fichiersDrive.some(
    (f) => f.sousDossier === '10_LIVRAISON_CLOTURE' || f.type.toLowerCase().includes('livraison')
  );

  const isDirectrice = currentUser.role === 'directrice';
  const isCompta = currentUser.role === 'comptabilite';
  const isExecutant = currentUser.role === 'executant';
  const canSeeFinancials = !isExecutant;
  const canCloseOrder = ['directrice', 'assistante', 'chef_pole', 'comptabilite'].includes(currentUser.role);
  const canAssignExecution = ['directrice', 'chef_pole', 'assistante'].includes(currentUser.role);
  const canEarlyExit = ['directrice', 'assistante', 'commercial'].includes(currentUser.role);
  const canRecordQuickPayment = isDirectrice || isCompta;

  const openQuickPayment = (prefillMode: 'deposit' | 'balance') => {
    const val = prefillMode === 'deposit' && order.montantEncaisse === 0 ? acompteRequis : resteAEncaisser;
    setQEncMontant(String(val > 0 ? val : netAmount));
    setQEncImput(
      prefillMode === 'balance' || order.acompteExigePourcent >= 100 || order.montantEncaisse > 0
        ? 'Solde'
        : 'Acompte'
    );
    setQEncJustif('');
    setQuickEncModal(true);
  };

  const generateQuickDoc = (type: 'DEVIS' | 'FACTURE' | 'CONTRAT' | 'BON_LIVRAISON') => {
    const ht = computeHTFromTTC(netAmount, 18);
    const created = createCommercialDoc({
      type,
      commandeId: order.id,
      montantHT: type === 'BON_LIVRAISON' ? netAmount : ht,
      tvaPourcent: type === 'BON_LIVRAISON' ? 0 : 18,
      designation: order.titre,
    });
    if (type === 'DEVIS' && canValidateJalon('J1')) {
      validateJalon(order.id, 'J1', `${created.numero} généré`);
    } else if (type === 'FACTURE' && canValidateJalon('J2')) {
      validateJalon(order.id, 'J2', `${created.numero} générée`);
    } else if (type === 'CONTRAT' && canValidateJalon('J5')) {
      validateJalon(order.id, 'J5', `${created.numero} généré`);
    }
  };
  const canValidateJalon = (code: JalonCode): boolean => {
    if (isDirectrice) return true;
    if (currentUser.role === 'comptabilite' && (code === 'J2' || code === 'J4')) return true;
    if (currentUser.role === 'commercial' && code === 'J1' && order.remisePourcent <= 5) return true;
    if (currentUser.role === 'assistante' && code === 'J3') return true;
    return false;
  };

  const handleTryValidateJalon = (code: JalonCode) => {
    if (code === 'J2') {
      const coh = checkInvoiceQuoteCoherence(
        order.montantDevis,
        order.remisePourcent,
        order.remiseValideeDirectrice,
        order.montantFacture || netAmount
      );
      if (!coh.coherent && !isDirectrice) {
        showToast(coh.message || 'Incohérence documentaire (Règle V4)', 'error');
        return;
      }
    }
    if (code === 'J4') {
      const depCheck = validateJ4DepositRequirement(
        order.montantDevis,
        order.remisePourcent,
        order.montantEncaisse,
        order.acompteExigePourcent
      );
      if (!depCheck.valid) {
        showToast(depCheck.message || 'Acompte insuffisant (Règle V3)', 'error');
        return;
      }
    }
    validateJalon(order.id, code);
  };

  const handleLaunchClick = () => {
    const res = launchExecution(order.id);
    if (!res.ok && res.reason) {
      showToast(res.reason, 'error');
    }
  };

  const currentPhaseIdx =
    order.phase <= 0
      ? 0
      : order.phase === 1
      ? 1
      : order.phase === 2
      ? 2
      : order.phase >= 3 && order.phase <= 7
      ? 3
      : order.phase === 8
      ? 4
      : 5;

  const visibleDriveFiles =
    selectedFolder === 'ALL'
      ? order.fichiersDrive
      : order.fichiersDrive.filter((f) => f.sousDossier === selectedFolder);

  return (
    <div className="space-y-6">
      {/* Top Back & Title */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={onBack}
            className="p-2 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 mt-0.5 shrink-0"
            aria-label="Retour aux commandes"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="font-mono-num text-sm font-bold text-[#033a5f]">{order.id}</span>
              <OrderStatusBadge statut={order.statut} derogationActive={order.derogationActive} />
              <span className="text-xs text-slate-500">{order.serviceNom}</span>
              <span aria-hidden="true" className="text-slate-300">·</span>
              <span className="text-xs font-medium text-slate-700">{order.poleLabel}</span>
            </div>
            <h1 className="text-xl font-display font-bold text-slate-900 mt-1">{order.titre}</h1>
            <p className="text-xs text-slate-600 mt-0.5">
              Client : <strong>{order.clientNom}</strong> · Quantités : {order.quantites} · Deadline client :{' '}
              <span className={`font-mono-num font-semibold ${order.enRetard ? 'text-rose-700' : 'text-slate-800'}`}>
                {order.deadlineClient}
              </span>
            </p>
          </div>
        </div>

        {/* Primary Action Controls */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {['EN VALIDATION', 'ENREGISTRÉE', 'EN PRÉPARATION', 'PRÊTE À EXÉCUTER'].includes(order.statut) && (
            <>
              <button
                type="button"
                onClick={handleLaunchClick}
                disabled={!canLaunch}
                title={
                  canLaunch
                    ? 'Passer la commande en exécution'
                    : 'Verrou actif (Règle V1) : validez les jalons obligatoires'
                }
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors ${
                  canLaunch
                    ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                    : 'bg-slate-200 text-slate-500 cursor-not-allowed'
                }`}
              >
                {canLaunch ? <Play className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                Lancer l'exécution
              </button>

              {isDirectrice && !allRequiredValidated && !order.derogationActive && (
                <button
                  type="button"
                  onClick={() => {
                    setDerogationMotif('');
                    setDerogationModal(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-rose-300 bg-rose-50 text-rose-800 hover:bg-rose-100"
                >
                  <Unlock className="w-3.5 h-3.5" />
                  Accorder une dérogation (V2)
                </button>
              )}
            </>
          )}

          {executionRate === 100 &&
            !['LIVRÉE', 'CLÔTURÉE', 'ANNULÉE', 'PERDUE'].includes(order.statut) && (
              <button
                type="button"
                onClick={() => confirmQualityAndDelivery(order.id)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Valider contrôle & marquer Livré
              </button>
            )}

          {order.statut !== 'CLÔTURÉE' &&
            order.statut !== 'ANNULÉE' &&
            order.statut !== 'PERDUE' &&
            canCloseOrder &&
            (order.phase >= 8 || ['EN EXÉCUTION', 'À CONFIRMER', 'LIVRÉE'].includes(order.statut)) && (
            <button
              type="button"
              onClick={() => setCloseModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg concam-red-gradient text-white shadow-sm shadow-concam-red/30 hover:brightness-110"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              Clôturer la commande
            </button>
          )}

          {order.statut !== 'CLÔTURÉE' &&
            order.statut !== 'ANNULÉE' &&
            order.statut !== 'PERDUE' &&
            canEarlyExit && (
            <button
              type="button"
              onClick={() => {
                setEarlyExitType('ANNULÉE');
                setEarlyExitMotif('');
                setEarlyExitModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-rose-200 text-rose-800 bg-rose-50 hover:bg-rose-100"
            >
              Sortie anticipée
            </button>
          )}
        </div>
      </div>

      {/* Derogation Red Alert Banner (Règle V2) */}
      {order.derogationActive && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 flex items-start gap-3 text-xs text-rose-900">
          <ShieldAlert className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold">Exécution sans jalons complets (Dérogation Règle V2 active)</p>
            <p className="mt-0.5">
              Accordée par {order.derogationPar} le {order.derogationLe} — Motif : « {order.motifDerogation} ».
              Ce dossier reste signalé en rouge jusqu'à régularisation des jalons manquants.
            </p>
          </div>
        </div>
      )}

      {/* Early exit banner (ANNULÉE / PERDUE) */}
      {(order.statut === 'ANNULÉE' || order.statut === 'PERDUE') && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 flex items-start gap-3 text-xs text-rose-900">
          <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold">Commande {order.statut} (sortie anticipée tracée)</p>
            <p className="mt-0.5">Motif consigné : {order.motifSortieAnticipee || 'Non précisé'}</p>
          </div>
        </div>
      )}

      {/* 9-Phase Chemin Unique Progress Ribbon */}
      <div className="bg-white border border-slate-200 rounded-xl p-4">
        <div className="flex items-center justify-between mb-3">
          <span className="text-xs font-semibold text-slate-900">
            Chemin unique — Cycle de vie en 9 phases
          </span>
          <span className="font-mono-num text-xs font-semibold text-[#033a5f]">
            Taux d'exécution : {executionRate} %
          </span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
          {PHASES.map((label, idx) => {
            const done = idx < currentPhaseIdx || order.statut === 'CLÔTURÉE';
            const active = idx === currentPhaseIdx && order.statut !== 'CLÔTURÉE';
            return (
              <div
                key={label}
                className={`px-3 py-2 rounded-lg border text-xs font-medium flex items-center justify-between ${
                  done
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : active
                    ? 'concam-red-gradient shadow-sm shadow-concam-red/30 text-white'
                    : 'bg-slate-50 border-slate-200 text-slate-500'
                }`}
              >
                <span className="truncate">{label}</span>
                {done && <CheckCircle2 className="w-3.5 h-3.5 shrink-0 ml-1" />}
              </div>
            );
          })}
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl w-fit overflow-x-auto max-w-full">
        {[
          { id: 'jalons', label: 'Jalons & Exécution' },
          { id: 'drive', label: `Dossier Drive (${order.fichiersDrive.length})` },
          ...(canSeeFinancials ? [{ id: 'finances', label: 'Finances & Marge' }] : []),
          { id: 'timeline', label: `Timeline (${orderTimeline.length})` },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id as typeof activeTab)}
            className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
              activeTab === tab.id
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB 1: Jalons J1-J5 & Exécution */}
      {activeTab === 'jalons' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Barrière des 5 jalons */}
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="font-display font-semibold text-base text-slate-900">
                  Barrière des 5 jalons (V1 à V5)
                </h2>
                <p className="text-xs text-slate-500">
                  {canSeeFinancials
                    ? `Acompte gabarit exigé : ${order.acompteExigePourcent} % · Encaissé : ${formatGNF(order.montantEncaisse)}`
                    : 'Jalons requis avant lancement en production'}
                </p>
              </div>
              {order.verrouJalons ? (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded">
                  <Lock className="w-3.5 h-3.5" /> Verrou actif
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded">
                  <Unlock className="w-3.5 h-3.5" /> Verrou levé
                </span>
              )}
            </div>

            <div className="divide-y divide-slate-100">
              {order.jalons.map((j) => (
                <div key={j.code} className="p-4 flex items-start justify-between gap-3 text-xs">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono-num font-bold text-[#033a5f]">{j.code}</span>
                      <span className="font-semibold text-slate-900">{j.intitule}</span>
                      {j.obligatoire && !j.masque && (
                        <span className="text-[11px] font-medium text-rose-700">Obligatoire</span>
                      )}
                    </div>
                    {j.pieceAssociee && <p className="text-slate-600">Pièce : {j.pieceAssociee}</p>}
                    {j.motifBlocage && (
                      <p className="text-rose-700 font-medium">{j.motifBlocage}</p>
                    )}
                    <p className="text-[11px] text-slate-400">
                      Sous-dossier : {j.driveSubfolder}/
                      {j.dateValidation ? ` · Validé le ${j.dateValidation} (${j.validePar})` : ''}
                    </p>
                  </div>

                  <div className="flex flex-col items-end gap-2 shrink-0">
                    <JalonStatusBadge statut={j.statut} />
                    {!j.masque && j.statut !== 'VALIDE' && (
                      <div className="flex flex-wrap items-center justify-end gap-1.5">
                        {j.code === 'J1' && canValidateJalon('J1') && (
                          <button
                            type="button"
                            onClick={() => generateQuickDoc('DEVIS')}
                            className="px-2.5 py-1 text-[11px] font-medium rounded border border-slate-200 bg-white text-[#033a5f] hover:bg-slate-50"
                          >
                            Générer Devis
                          </button>
                        )}
                        {j.code === 'J2' && canValidateJalon('J2') && (
                          <button
                            type="button"
                            onClick={() => generateQuickDoc('FACTURE')}
                            className="px-2.5 py-1 text-[11px] font-medium rounded border border-slate-200 bg-white text-[#033a5f] hover:bg-slate-50"
                          >
                            Générer Facture
                          </button>
                        )}
                        {j.code === 'J4' && canRecordQuickPayment && (
                          <button
                            type="button"
                            onClick={() => openQuickPayment('deposit')}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded bg-emerald-600 text-white hover:bg-emerald-700"
                          >
                            <Receipt className="w-3 h-3" />
                            Enregistrer paiement
                          </button>
                        )}
                        {j.code === 'J5' && canValidateJalon('J5') && (
                          <button
                            type="button"
                            onClick={() => generateQuickDoc('CONTRAT')}
                            className="px-2.5 py-1 text-[11px] font-medium rounded border border-slate-200 bg-white text-[#033a5f] hover:bg-slate-50"
                          >
                            Générer Contrat
                          </button>
                        )}
                        {canValidateJalon(j.code) && (
                          <button
                            type="button"
                            onClick={() => handleTryValidateJalon(j.code)}
                            className="px-2.5 py-1 text-[11px] font-semibold rounded concam-red-gradient text-white shadow-sm shadow-concam-red/30 hover:brightness-110"
                          >
                            Valider {j.code}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Exécution & Révisions */}
          <div className="space-y-6">
            <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
                <div>
                  <h2 className="font-display font-semibold text-base text-slate-900">
                    Exécution et contrôle
                  </h2>
                  <p className="text-xs text-slate-500">
                    Responsable : {order.responsablePole || 'Chef de pôle'} · Exécutant : {order.executantAssigne || 'À affecter'}
                    {order.deadlineInterne ? ` · Deadline interne : ${order.deadlineInterne}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  {canAssignExecution && order.statut !== 'CLÔTURÉE' && (
                    <button
                      type="button"
                      onClick={() => {
                        setAssignExec(order.executantAssigne || poleExecutors[0]?.nom || '');
                        setAssignDeadline(order.deadlineInterne || order.deadlineClient);
                        setAssignModal(true);
                      }}
                      className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 text-[#033a5f] hover:bg-slate-50"
                    >
                      Affecter exécutant
                    </button>
                  )}
                  <span className="font-mono-num text-sm font-bold text-[#033a5f]">{executionRate} %</span>
                </div>
              </div>

              {order.statut === 'PRÊTE À EXÉCUTER' && (
                <div className="px-5 py-3 bg-emerald-50 border-b border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-emerald-900">
                  <span>
                    Tous les jalons requis sont validés. Lancez l'exécution ou confirmez directement la première étape.
                  </span>
                  <button
                    type="button"
                    onClick={handleLaunchClick}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold hover:bg-emerald-700 shrink-0 self-start"
                  >
                    <Play className="w-3.5 h-3.5" />
                    Démarrer l'exécution
                  </button>
                </div>
              )}

              <div className="divide-y divide-slate-100">
                {order.etapesExecution.map((st) => (
                  <div key={st.id} className="p-4 flex items-center justify-between gap-3 text-xs">
                    <div>
                      <p className={`font-medium ${st.confirme ? 'text-emerald-800 line-through' : 'text-slate-900'}`}>
                        {st.libelle}
                      </p>
                      {st.confirme && (
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          Confirmé par {st.confirmePar} le {st.confirmeLe}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      disabled={order.verrouJalons && !order.derogationActive}
                      onClick={() => toggleExecutionStep(order.id, st.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors shrink-0 ${
                        st.confirme
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                          : order.verrouJalons && !order.derogationActive
                          ? 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed'
                          : 'bg-white border-slate-300 text-slate-800 hover:bg-slate-50'
                      }`}
                    >
                      {st.confirme ? 'Confirmée' : 'Confirmer'}
                    </button>
                  </div>
                ))}
              </div>

              {order.statut !== 'CLÔTURÉE' && order.statut !== 'ANNULÉE' && order.statut !== 'PERDUE' && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!newStepLabel.trim()) return;
                    addExecutionStep(order.id, newStepLabel);
                    setNewStepLabel('');
                  }}
                  className="px-4 py-3 bg-slate-50 border-t border-slate-200 flex items-center gap-2 text-xs"
                >
                  <input
                    type="text"
                    value={newStepLabel}
                    onChange={(e) => setNewStepLabel(e.target.value)}
                    placeholder="Ajouter une étape d'exécution ou de contrôle qualité..."
                    className="flex-1 border border-slate-300 rounded-lg px-3 py-1.5 bg-white"
                  />
                  <button
                    type="submit"
                    disabled={!newStepLabel.trim()}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-[#033a5f] font-semibold hover:bg-slate-100 disabled:opacity-40"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Ajouter étape
                  </button>
                </form>
              )}

              {executionRate === 100 && order.statut === 'À CONFIRMER' && (
                <div className="px-5 py-3.5 bg-sky-50 border-t border-sky-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-sky-950">
                  <div>
                    <p className="font-semibold">Contrôle qualité prêt à être validé (100 %)</p>
                    <p className="text-sky-800">
                      Confirmez la qualité finale pour passer la commande au statut LIVRÉE avant clôture.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => confirmQualityAndDelivery(order.id)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 text-white font-semibold hover:bg-emerald-700 shrink-0 self-start"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Valider contrôle & livraison
                  </button>
                </div>
              )}

              {order.statut === 'LIVRÉE' && canCloseOrder && (
                <div className="px-5 py-3.5 bg-emerald-50 border-t border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-emerald-950">
                  <div>
                    <p className="font-semibold">Commande LIVRÉE</p>
                    <p className="text-emerald-800">
                      Vous pouvez maintenant procéder au contrôle final et clôturer la commande.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCloseModal(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg concam-red-gradient text-white shadow-sm shadow-concam-red/30 font-semibold hover:brightness-110 shrink-0 self-start"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Clôturer la commande
                  </button>
                </div>
              )}
            </section>

            {/* Révisions client (5.5) */}
            <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display font-semibold text-base text-slate-900">
                  Révisions client & avenants ({order.revisions.length})
                </h2>
                <button
                  type="button"
                  onClick={() => setRevisionModal(true)}
                  className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 text-[#033a5f] hover:bg-slate-50"
                >
                  + Consigner révision
                </button>
              </div>
              {order.revisions.length === 0 ? (
                <p className="text-xs text-slate-500">Aucune demande de modification enregistrée sur ce dossier.</p>
              ) : (
                <div className="space-y-2">
                  {order.revisions.map((r) => (
                    <div key={r.id} className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-1">
                      <div className="flex items-center justify-between font-semibold text-slate-900">
                        <span>{r.auteur}</span>
                        <span className="font-mono-num text-slate-500">{r.date}</span>
                      </div>
                      <p className="text-slate-700">{r.description}</p>
                      <p className="text-[11px] text-slate-500">
                        Impact délai : {r.impactDelai} · Impact montant : {formatGNF(r.impactMontant)}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Suivi post-clôture & Satisfaction (5.6) */}
            {order.statut === 'CLÔTURÉE' && (
              <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                <h2 className="font-display font-semibold text-base text-slate-900">
                  Satisfaction & Suivis post-clôture (5.6)
                </h2>
                {order.enqueteSatisfaction && (
                  <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-950 space-y-0.5">
                    <p className="font-semibold">
                      Note client : {order.enqueteSatisfaction.noteGlobale} / 5 · {order.enqueteSatisfaction.respectDelai}
                    </p>
                    <p className="text-emerald-800">{order.enqueteSatisfaction.commentaire}</p>
                  </div>
                )}
                <div className="space-y-2">
                  {(order.suivisCloture || []).map((sc) => (
                    <div key={sc.id} className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-0.5">
                      <div className="flex justify-between text-slate-500">
                        <span className="font-semibold text-slate-800">{sc.auteur}</span>
                        <span className="font-mono-num">{sc.date}</span>
                      </div>
                      <p className="text-slate-700">{sc.note}</p>
                    </div>
                  ))}
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!followupNote.trim()) return;
                    addPostClosureFollowup(order.id, followupNote);
                    setFollowupNote('');
                  }}
                  className="flex gap-2 pt-1"
                >
                  <input
                    type="text"
                    value={followupNote}
                    onChange={(e) => setFollowupNote(e.target.value)}
                    placeholder="Consigner un retour client ou suivi de clôture..."
                    className="flex-1 border border-slate-300 rounded-lg px-3 py-1.5 text-xs"
                  />
                  <button
                    type="submit"
                    disabled={!followupNote.trim()}
                    className="px-3 py-1.5 text-xs font-semibold rounded-lg concam-red-gradient text-white shadow-sm shadow-concam-red/30 disabled:opacity-40"
                  >
                    Ajouter suivi
                  </button>
                </form>
              </section>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: Dossier numérisé Google Drive (5.7 & 7.3) */}
      {activeTab === 'drive' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display font-semibold text-sm text-slate-900">
                Arborescence Google Drive
              </h2>
              <ExternalLink className="w-4 h-4 text-slate-400" />
            </div>
            <p className="text-[11px] font-mono-num text-slate-500 break-all">
              CONCAM_Gestion/01_CLIENTS/.../{order.id}/
            </p>
            <div className="space-y-1">
              <button
                type="button"
                onClick={() => setSelectedFolder('ALL')}
                className={`w-full text-left px-2.5 py-2 rounded-lg text-xs font-medium flex items-center justify-between ${
                  selectedFolder === 'ALL' ? 'concam-red-gradient text-white shadow-sm shadow-concam-red/30' : 'hover:bg-slate-50 text-slate-700'
                }`}
              >
                <span className="flex items-center gap-2">
                  <FolderOpen className="w-3.5 h-3.5" />
                  Tous les sous-dossiers
                </span>
                <span className="font-mono-num">{order.fichiersDrive.length}</span>
              </button>
              {DRIVE_STANDARD_SUBFOLDERS.map((sf) => {
                const count = order.fichiersDrive.filter((f) => f.sousDossier === sf.code).length;
                return (
                  <button
                    key={sf.code}
                    type="button"
                    onClick={() => setSelectedFolder(sf.code)}
                    className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs flex items-center justify-between ${
                      selectedFolder === sf.code
                        ? 'concam-red-gradient text-white shadow-sm shadow-concam-red/30'
                        : 'hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    <span className="flex items-center gap-2 truncate">
                      <Folder className="w-3.5 h-3.5 shrink-0" />
                      <span className="font-mono-num truncate">{sf.label}</span>
                    </span>
                    <span className="font-mono-num text-[11px] ml-2">{count}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="font-display font-semibold text-base text-slate-900">
                  Pièces archivées & Complétude du dossier
                </h2>
                <p className="text-xs text-slate-500">
                  Renommage normalisé automatique (TYPE_REF_AAAA-MM-JJ.pdf) et compression &gt; 1 Mo
                </p>
              </div>
              <button
                type="button"
                onClick={() => setUploadModal(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg concam-red-gradient text-white shadow-sm shadow-concam-red/30 hover:brightness-110"
              >
                <Upload className="w-3.5 h-3.5" />
                Importer une pièce
              </button>
            </div>

            {/* Complétude du dossier (5.7) */}
            <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-800">
                  Complétude des pièces attendues ({completenessItems.filter((c) => c.present).length}/{completenessItems.length})
                </span>
                <span className="text-[11px] text-slate-500">Alimente le contrôle de clôture (5.6)</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {completenessItems.map((item) => (
                  <span
                    key={item.label}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded border text-[11px] font-medium ${
                      item.present
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        : 'bg-amber-50 border-amber-200 text-amber-800'
                    }`}
                  >
                    <CheckCircle2 className={`w-3 h-3 ${item.present ? 'text-emerald-600' : 'text-amber-500 opacity-50'}`} />
                    {item.label} : {item.present ? 'Présente' : 'Manquante'}
                  </span>
                ))}
              </div>
            </div>

            <div className="divide-y divide-slate-100 flex-1">
              {visibleDriveFiles.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  Aucune pièce dans ce sous-dossier pour le moment.
                </div>
              ) : (
                visibleDriveFiles.map((f) => (
                  <div key={f.id} className="p-4 flex items-center justify-between gap-4 text-xs">
                    <div className="min-w-0">
                      <p className="font-mono-num font-semibold text-slate-900 truncate">{f.nomNormalise}</p>
                      <p className="text-slate-500 mt-0.5">
                        {f.sousDossier}/ · {f.type} · {f.tailleKo} Ko {f.compresse ? '(compressé auto)' : ''} · Par {f.auteur} le {f.date}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => showToast(`Ouverture Drive : ${f.nomNormalise} (${f.empreinte})`)}
                      className="px-2.5 py-1.5 rounded border border-slate-200 text-[#033a5f] font-medium hover:bg-slate-50 shrink-0"
                    >
                      Consulter
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: Finances & Marge */}
      {activeTab === 'finances' && canSeeFinancials && (() => {
        const orderDepenses = depenses.filter(
          (d) => d.statut !== 'Refusée' && getExpenseAllocationForOrder(d, order.id) > 0
        );
        const orderMissions = missions.filter(
          (m) => m.commandeId === order.id && (m.statut === 'VALIDÉE' || m.statut === 'PAYÉE')
        );
        const orderStockExits = stockMovements.filter(
          (sm) => sm.commandeId === order.id && sm.type === 'Sortie'
        );
        return (
          <div className="space-y-6">
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="font-display font-semibold text-base text-slate-900">
                    Bilan financier &amp; marge opérationnelle du projet
                  </h2>
                  <p className="text-xs text-slate-500">
                    Agrège dépenses directes/ventilées, missions prestataires RH et sorties matières. Toute modification du montant après validation réinitialise J2 et J4 (Règle V5).
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setPrefillDepOrderId(order.id);
                      setOpenNewDepModal(true);
                      setActiveModule('finances');
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg concam-red-gradient text-white shadow-sm shadow-concam-red/30 hover:brightness-110"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Imputer une dépense sur ce projet
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setNewAmountInput(String(order.montantDevis));
                      setEditAmountMotif('');
                      setEditAmountModal(true);
                    }}
                    className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-200 text-slate-800 hover:bg-slate-50"
                  >
                    Modifier le montant (Règle V5)
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                  <p className="text-xs text-slate-500">Devis net ({order.remisePourcent} % remise)</p>
                  <p className="text-lg font-bold font-mono-num text-slate-900 mt-1">{formatGNF(netAmount)}</p>
                </div>
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                  <p className="text-xs text-slate-500">Montant encaissé</p>
                  <p className="text-lg font-bold font-mono-num text-emerald-700 mt-1">{formatGNF(order.montantEncaisse)}</p>
                </div>
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                  <p className="text-xs text-slate-500">Reste à encaisser</p>
                  <p className="text-lg font-bold font-mono-num text-amber-700 mt-1">{formatGNF(resteAEncaisser)}</p>
                </div>
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                  <p className="text-xs text-slate-500">Coûts engagés (3 sources)</p>
                  <p className="text-lg font-bold font-mono-num text-slate-900 mt-1">{formatGNF(margin.coutTotal)}</p>
                  {margin.depensesEnAttente > 0 && (
                    <p className="text-[11px] font-mono-num text-amber-700 mt-0.5">
                      +{formatGNF(margin.depensesEnAttente)} en attente
                    </p>
                  )}
                </div>
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                  <p className="text-xs text-slate-500">Marge brute estimée</p>
                  <p className={`text-lg font-bold font-mono-num mt-1 ${margin.margeBrute >= 0 ? 'text-[#033a5f]' : 'text-rose-700'}`}>
                    {formatGNF(margin.margeBrute)} ({margin.tauxMarge} %)
                  </p>
                </div>
              </div>
            </div>

            {/* Détail des 3 postes de coûts du projet */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-display font-semibold text-sm text-slate-900">
                    1. Dépenses directes &amp; ventilées
                  </h3>
                  <span className="font-mono-num text-xs font-bold text-[#033a5f]">
                    {formatGNF(margin.depensesDirectesEtDispatchees)}
                  </span>
                </div>
                {orderDepenses.length === 0 ? (
                  <p className="text-xs text-slate-500">Aucune dépense imputée à cette commande.</p>
                ) : (
                  <div className="divide-y divide-slate-100 text-xs">
                    {orderDepenses.map((d) => {
                      const part = getExpenseAllocationForOrder(d, order.id);
                      const isSplit = d.allocations && d.allocations.length > 1;
                      const nat = inferExpenseNature(d);
                      return (
                        <div key={d.id} className="py-2.5 flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900">{d.poste}</p>
                            <p className="text-[11px] text-slate-500">
                              {d.fournisseur} · {EXPENSE_NATURE_META[nat].shortLabel} · {d.statut}
                            </p>
                            {isSplit && (
                              <p className="text-[11px] text-[#033a5f] font-medium">
                                Ventilée sur {d.allocations?.length} projets (total facture : {formatGNF(d.montantReel)})
                              </p>
                            )}
                          </div>
                          <span className="font-mono-num font-bold text-slate-900 shrink-0">
                            {formatGNF(part)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-display font-semibold text-sm text-slate-900">
                    2. Prestataires externes (RH)
                  </h3>
                  <span className="font-mono-num text-xs font-bold text-[#033a5f]">
                    {formatGNF(margin.coutMissionsExternes)}
                  </span>
                </div>
                {orderMissions.length === 0 ? (
                  <p className="text-xs text-slate-500">Aucune mission prestataire validée sur cette commande.</p>
                ) : (
                  <div className="divide-y divide-slate-100 text-xs">
                    {orderMissions.map((m) => (
                      <div key={m.id} className="py-2.5 flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900">{m.intitule}</p>
                          <p className="text-[11px] text-slate-500">
                            {m.prestataireNom} · {m.statut}
                          </p>
                        </div>
                        <span className="font-mono-num font-bold text-slate-900 shrink-0">
                          {formatGNF(m.montantNegocie)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-display font-semibold text-sm text-slate-900">
                    3. Sorties matières Stock
                  </h3>
                  <span className="font-mono-num text-xs font-bold text-[#033a5f]">
                    {formatGNF(margin.coutMatiereStock)}
                  </span>
                </div>
                {orderStockExits.length === 0 ? (
                  <p className="text-xs text-slate-500">Aucune sortie de stock imputée à cette commande.</p>
                ) : (
                  <div className="divide-y divide-slate-100 text-xs">
                    {orderStockExits.map((sm) => (
                      <div key={sm.id} className="py-2.5 flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900">
                            {sm.articleNom} (×{sm.quantite})
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {sm.date} · {sm.auteur}
                          </p>
                        </div>
                        <span className="font-mono-num font-bold text-slate-900 shrink-0">
                          {formatGNF(sm.valeurGNF)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          </div>
        );
      })()}

      {/* TAB 4: Timeline d'audit (5.10) */}
      {activeTab === 'timeline' && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-[#033a5f]" />
            <h2 className="font-display font-semibold text-base text-slate-900">
              Timeline complète : « qui fait quoi, comment, avec qui et à quel moment »
            </h2>
          </div>
          {orderTimeline.length === 0 ? (
            <p className="text-xs text-slate-500">Aucune entrée enregistrée sur cette commande.</p>
          ) : (
            <div className="space-y-3">
              {orderTimeline.map((item) => (
                <div key={item.id} className="p-3.5 rounded-lg border border-slate-200 text-xs space-y-1">
                  <div className="flex items-center justify-between text-slate-500">
                    <span className="font-mono-num font-semibold text-[#033a5f]">{item.action}</span>
                    <span className="font-mono-num">{item.horodatage}</span>
                  </div>
                  <p className="text-slate-900 font-medium">{item.phraseNaturelle}</p>
                  {item.motif && <p className="text-rose-700">Motif : {item.motif}</p>}
                  <p className="text-[11px] text-slate-400">{item.contexte}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Modal Dérogation Règle V2 */}
      {derogationModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4">
          <div role="dialog" aria-modal="true" className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-rose-900">
                Accorder une dérogation (Règle V2)
              </h3>
              <button type="button" onClick={() => setDerogationModal(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600">
              Cette action exceptionnelle est réservée à la Directrice. Le dossier {order.id} restera signalé en rouge « Exécution sans jalons complets » jusqu'à régularisation.
            </p>
            <div>
              <label htmlFor="derog-motif" className="block text-xs font-semibold text-slate-800 mb-1">
                Motif obligatoire <span className="text-rose-600">*</span>
              </label>
              <textarea
                id="derog-motif"
                rows={3}
                value={derogationMotif}
                onChange={(e) => setDerogationMotif(e.target.value)}
                placeholder="Ex. : Urgence client institutionnel connu, règlement virement en cours..."
                className="w-full border border-slate-300 rounded-lg p-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-rose-500"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setDerogationModal(false)} className="px-3 py-1.5 text-xs rounded-lg border border-slate-200">
                Annuler
              </button>
              <button
                type="button"
                disabled={!derogationMotif.trim()}
                onClick={() => {
                  grantDerogation(order.id, derogationMotif.trim());
                  setDerogationModal(false);
                }}
                className="px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-rose-600 text-white disabled:opacity-40"
              >
                Lever le verrou par dérogation
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Révision Client */}
      {revisionModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4">
          <div role="dialog" aria-modal="true" className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-5 space-y-4 shadow-xl">
            <h3 className="font-display font-bold text-base text-slate-900">Consigner une révision client</h3>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Description de la demande</label>
                <textarea
                  rows={2}
                  value={revDesc}
                  onChange={(e) => setRevDesc(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2"
                  placeholder="Ex. : Ajout de 500 brochures ou modification maquette..."
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Impact délai</label>
                  <input
                    type="text"
                    value={revDelay}
                    onChange={(e) => setRevDelay(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg p-2"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Impact montant (GNF)</label>
                  <input
                    type="number"
                    value={revAmount}
                    onChange={(e) => setRevAmount(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg p-2 font-mono-num"
                  />
                </div>
              </div>
              {Number(revAmount) !== 0 && (
                <p className="text-amber-800 bg-amber-50 border border-amber-200 p-2 rounded">
                  Attention (Règle V5) : un impact financier réinitialise les jalons J2 et J4.
                </p>
              )}
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setRevisionModal(false)} className="px-3 py-1.5 text-xs rounded-lg border border-slate-200">
                Annuler
              </button>
              <button
                type="button"
                disabled={!revDesc.trim()}
                onClick={() => {
                  const delta = Number(revAmount) || 0;
                  addRevisionToOrder(order.id, {
                    description: revDesc.trim(),
                    impactDelai: revDelay,
                    impactMontant: delta,
                    reouvertureJalons: delta !== 0,
                  });
                  setRevisionModal(false);
                  setRevDesc('');
                  setRevAmount('0');
                }}
                className="px-3.5 py-1.5 text-xs font-semibold rounded-lg concam-red-gradient text-white shadow-sm shadow-concam-red/30 disabled:opacity-40"
              >
                Enregistrer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Modification Montant Règle V5 */}
      {editAmountModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4">
          <div role="dialog" aria-modal="true" className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-5 space-y-4 shadow-xl">
            <h3 className="font-display font-bold text-base text-slate-900">Modifier le montant (Règle V5)</h3>
            <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 p-2.5 rounded-lg">
              Toute modification après validation réinitialise automatiquement J2 et J4 et renotifie la Directrice.
            </p>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Nouveau montant devis (GNF)</label>
                <input
                  type="number"
                  value={newAmountInput}
                  onChange={(e) => setNewAmountInput(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2 font-mono-num"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Motif de la révision</label>
                <input
                  type="text"
                  value={editAmountMotif}
                  onChange={(e) => setEditAmountMotif(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2"
                  placeholder="Ex. : Ajustement quantités validé avec client"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setEditAmountModal(false)} className="px-3 py-1.5 text-xs rounded-lg border border-slate-200">
                Annuler
              </button>
              <button
                type="button"
                disabled={!editAmountMotif.trim() || Number(newAmountInput) <= 0}
                onClick={() => {
                  updateOrderAmountWithV5(order.id, Number(newAmountInput), editAmountMotif.trim());
                  setEditAmountModal(false);
                }}
                className="px-3.5 py-1.5 text-xs font-semibold rounded-lg concam-red-gradient text-white shadow-sm shadow-concam-red/30 disabled:opacity-40"
              >
                Appliquer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Upload Drive */}
      {uploadModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4">
          <div role="dialog" aria-modal="true" className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-5 space-y-4 shadow-xl">
            <h3 className="font-display font-bold text-base text-slate-900 flex items-center gap-2">
              <FilePlus className="w-4 h-4 text-[#033a5f]" />
              Importer une pièce dans Google Drive
            </h3>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Sous-dossier cible</label>
                <select
                  value={upFolder}
                  onChange={(e) => setUpFolder(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2 bg-white"
                >
                  {DRIVE_STANDARD_SUBFOLDERS.map((sf) => (
                    <option key={sf.code} value={sf.code}>
                      {sf.label} ({sf.desc})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Type de pièce</label>
                  <input
                    type="text"
                    value={upType}
                    onChange={(e) => setUpType(e.target.value)}
                    placeholder="Ex. : Bon livraison"
                    className="w-full border border-slate-300 rounded-lg p-2"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Référence</label>
                  <input
                    type="text"
                    value={upRef}
                    onChange={(e) => setUpRef(e.target.value)}
                    placeholder="Ex. : BL-2026-0044"
                    className="w-full border border-slate-300 rounded-lg p-2 font-mono-num"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Taille fichier source (Ko)</label>
                <input
                  type="number"
                  value={upSize}
                  onChange={(e) => setUpSize(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2 font-mono-num"
                />
                {Number(upSize) > 1024 && (
                  <p className="text-[11px] text-emerald-700 mt-1">
                    Fichier &gt; 1 Mo : compression automatique anti-saturation activée.
                  </p>
                )}
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setUploadModal(false)} className="px-3 py-1.5 text-xs rounded-lg border border-slate-200">
                Annuler
              </button>
              <button
                type="button"
                disabled={!upRef.trim()}
                onClick={() => {
                  uploadDrivePiece(order.id, upFolder, upType, upRef.trim(), Number(upSize) || 400);
                  setUploadModal(false);
                  setUpRef('');
                }}
                className="px-3.5 py-1.5 text-xs font-semibold rounded-lg concam-red-gradient text-white shadow-sm shadow-concam-red/30 disabled:opacity-40"
              >
                Archiver sur Drive
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Clôture & Enquête satisfaction (5.6) */}
      {closeModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4">
          <div role="dialog" aria-modal="true" className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-5 space-y-4 shadow-xl">
            <h3 className="font-display font-bold text-base text-slate-900">Contrôle de clôture & Satisfaction</h3>
            {!closureCheck.ready ? (
              <div className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-900 space-y-2.5">
                <p className="font-bold flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-rose-600" />
                  Clôture bloquée (Exigence CMD-06)
                </p>
                <ul className="list-disc pl-4 space-y-0.5">
                  {closureCheck.missingItems.map((m, idx) => (
                    <li key={idx}>{m}</li>
                  ))}
                </ul>
                <div className="flex flex-wrap gap-2 pt-1">
                  {!hasDeliveryNote && (
                    <button
                      type="button"
                      onClick={() => generateQuickDoc('BON_LIVRAISON')}
                      className="px-2.5 py-1.5 rounded-lg concam-red-gradient text-white shadow-sm shadow-concam-red/30 font-semibold hover:brightness-110"
                    >
                      Générer Bon de livraison (BL-)
                    </button>
                  )}
                  {resteAEncaisser > 0 && canRecordQuickPayment && (
                    <button
                      type="button"
                      onClick={() => {
                        setCloseModal(false);
                        openQuickPayment('balance');
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold hover:bg-emerald-700"
                    >
                      Encaisser le solde ({formatGNF(resteAEncaisser)})
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-3 text-xs">
                <p className="text-emerald-700 font-medium bg-emerald-50 border border-emerald-200 p-2.5 rounded-lg">
                  Complétude vérifiée : exécution 100 %, solde encaissé, bon de livraison archivé.
                </p>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">1. Note de satisfaction globale (1 à 5)</label>
                  <select
                    value={surveyNote}
                    onChange={(e) => setSurveyNote(Number(e.target.value))}
                    className="w-full border border-slate-300 rounded-lg p-2 bg-white"
                  >
                    <option value={5}>5 / 5 — Très satisfait</option>
                    <option value={4}>4 / 5 — Satisfait</option>
                    <option value={3}>3 / 5 — Correct</option>
                    <option value={2}>2 / 5 — À améliorer</option>
                    <option value={1}>1 / 5 — Insatisfait</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">2. Respect des délais</label>
                  <select
                    value={surveyDelay}
                    onChange={(e) => setSurveyDelay(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg p-2 bg-white"
                  >
                    <option>Livré dans les délais</option>
                    <option>Léger retard toléré</option>
                    <option>Retard signalé par le client</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">3. Commentaire client</label>
                  <textarea
                    rows={2}
                    value={surveyComment}
                    onChange={(e) => setSurveyComment(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg p-2"
                    placeholder="Retour qualité / remarque..."
                  />
                </div>
              </div>
            )}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setCloseModal(false)} className="px-3 py-1.5 text-xs rounded-lg border border-slate-200">
                Fermer
              </button>
              {closureCheck.ready && (
                <button
                  type="button"
                  onClick={() => {
                    closeOrder(order.id, {
                      noteGlobale: surveyNote,
                      respectDelai: surveyDelay,
                      commentaire: surveyComment || 'RAS',
                    });
                    setCloseModal(false);
                  }}
                  className="px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-emerald-600 text-white"
                >
                  Valider la clôture
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal Affectation Exécutant & Deadline interne (5.5) */}
      {assignModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4">
          <div role="dialog" aria-modal="true" className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-5 space-y-4 shadow-xl text-xs">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-slate-900">
                Affectation & Deadline interne — {order.id}
              </h3>
              <button type="button" onClick={() => setAssignModal(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Exécutant affecté</label>
                <select
                  value={assignExec}
                  onChange={(e) => setAssignExec(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2 bg-white"
                >
                  {poleExecutors.map((u) => (
                    <option key={u.id} value={u.nom}>
                      {u.nom} ({u.roleLabel})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Deadline interne de production</label>
                <input
                  type="text"
                  value={assignDeadline}
                  onChange={(e) => setAssignDeadline(e.target.value)}
                  placeholder="JJ/MM/AAAA"
                  className="w-full border border-slate-300 rounded-lg p-2 font-mono-num"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setAssignModal(false)} className="px-3 py-1.5 rounded-lg border border-slate-200">
                Annuler
              </button>
              <button
                type="button"
                disabled={!assignExec.trim()}
                onClick={() => {
                  assignOrderExecution(order.id, assignExec, assignDeadline || order.deadlineClient);
                  setAssignModal(false);
                }}
                className="px-3.5 py-1.5 rounded-lg concam-red-gradient text-white shadow-sm shadow-concam-red/30 font-semibold disabled:opacity-40"
              >
                Enregistrer l'affectation
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Sortie anticipée (ANNULÉE / PERDUE) */}
      {earlyExitModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4">
          <div role="dialog" aria-modal="true" className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-5 space-y-4 shadow-xl text-xs">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-rose-900">
                Sortie anticipée — {order.id}
              </h3>
              <button type="button" onClick={() => setEarlyExitModal(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-slate-600">
              Les commandes annulées ou perdues conservent un motif obligatoire pour les statistiques commerciales (5.2).
            </p>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Statut de sortie</label>
              <select
                value={earlyExitType}
                onChange={(e) => setEarlyExitType(e.target.value as 'ANNULÉE' | 'PERDUE')}
                className="w-full border border-slate-300 rounded-lg p-2 bg-white"
              >
                <option value="ANNULÉE">ANNULÉE (Annulation client)</option>
                <option value="PERDUE">PERDUE (Devis non retenu)</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Motif obligatoire *</label>
              <textarea
                rows={3}
                value={earlyExitMotif}
                onChange={(e) => setEarlyExitMotif(e.target.value)}
                placeholder="Précisez la raison de l'annulation ou de la perte..."
                className="w-full border border-slate-300 rounded-lg p-2"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setEarlyExitModal(false)} className="px-3 py-1.5 rounded-lg border border-slate-200">
                Annuler
              </button>
              <button
                type="button"
                disabled={!earlyExitMotif.trim()}
                onClick={() => {
                  cancelOrLoseOrder(order.id, earlyExitType, earlyExitMotif.trim());
                  setEarlyExitModal(false);
                }}
                className="px-3.5 py-1.5 rounded-lg bg-rose-600 text-white font-semibold disabled:opacity-40"
              >
                Confirmer {earlyExitType}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Modal Quick Encaissement (J4 / Solde avec référence automatique) */}
      {quickEncModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4">
          <div role="dialog" aria-modal="true" className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-5 space-y-4 shadow-xl text-xs">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-slate-900 flex items-center gap-2">
                <Wallet className="w-4 h-4 text-[#033a5f]" />
                Enregistrer un paiement — {order.id}
              </h3>
              <button type="button" onClick={() => setQuickEncModal(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-[11px] text-emerald-800 bg-emerald-50 border border-emerald-200 p-2 rounded">
              La référence transaction et le reçu REC-2026-... sont générés automatiquement et archivés dans 05_J4_PAIEMENTS/.
            </p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Montant reçu (GNF) *</label>
                <input
                  type="number"
                  value={qEncMontant}
                  onChange={(e) => setQEncMontant(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2 font-mono-num"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Mode de paiement</label>
                <select
                  value={qEncMode}
                  onChange={(e) => setQEncMode(e.target.value as PaymentMethod)}
                  className="w-full border border-slate-300 rounded-lg p-2 bg-white"
                >
                  <option>Orange Money</option>
                  <option>MTN MoMo</option>
                  <option>Virement bancaire</option>
                  <option>Chèque</option>
                  <option>Espèces</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Référence transaction (auto)</label>
                <input
                  type="text"
                  readOnly
                  value={autoQuickRef}
                  className="w-full border border-slate-200 rounded-lg p-2 font-mono-num bg-slate-100 text-slate-700"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Imputation</label>
                <select
                  value={qEncImput}
                  onChange={(e) => setQEncImput(e.target.value as Encaissement['typeImputation'])}
                  className="w-full border border-slate-300 rounded-lg p-2 bg-white"
                >
                  <option>Acompte</option>
                  <option>Paiement intermédiaire</option>
                  <option>Solde</option>
                  <option>À imputer</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Justificatif externe <span className="font-normal text-slate-500">(optionnel)</span>
              </label>
              <input
                type="text"
                value={qEncJustif}
                onChange={(e) => setQEncJustif(e.target.value)}
                placeholder="Optionnel — capture Mobile Money ou relevé"
                className="w-full border border-slate-300 rounded-lg p-2 font-mono-num"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setQuickEncModal(false)} className="px-3 py-1.5 rounded-lg border border-slate-200">
                Annuler
              </button>
              <button
                type="button"
                disabled={Number(qEncMontant) <= 0}
                onClick={() => {
                  recordEncaissement({
                    commandeId: order.id,
                    montant: Number(qEncMontant),
                    mode: qEncMode,
                    referenceTransaction: autoQuickRef,
                    justificatifNom: qEncJustif.trim(),
                    typeImputation: qEncImput,
                  });
                  setQuickEncModal(false);
                }}
                className="px-3.5 py-1.5 rounded-lg concam-red-gradient text-white shadow-sm shadow-concam-red/30 font-semibold disabled:opacity-40"
              >
                Valider & générer reçu
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
