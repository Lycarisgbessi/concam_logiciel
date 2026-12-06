import React, { useMemo } from 'react';
import {
  ArrowRight,
  Check,
  Compass,
  EyeOff,
  UserCheck,
} from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { getAccessibleModulesForRole } from '../utils/businessRules';
import { getWorkflowGuidance } from '../utils/priorityEngine';

const ROLE_DISPLAY_LABELS: Record<string, string> = {
  directrice: 'Directrice',
  comptabilite: 'Comptabilité',
  commercial: 'Commercial',
  assistante: 'Assistante',
  chef_pole: 'Chef de pôle',
  executant: 'Exécutant',
  rh: 'RH',
  administrateur: 'Admin',
};

export const WorkflowAssistantBanner: React.FC = () => {
  const {
    showWorkflowAssistant,
    setShowWorkflowAssistant,
    activeModule,
    selectedOrderId,
    clients,
    orders,
    documents,
    currentUser,
    authUser,
    switchUserRole,
    setActiveModule,
    setSelectedOrderId,
    setOpenNewClientModal,
    setOpenNewOrderWizard,
    setPrefillEncOrderId,
    setOpenNewEncModal,
    createCommercialDoc,
    validateJalon,
    launchExecution,
    toggleExecutionStep,
    confirmQualityAndDelivery,
    showToast,
  } = useAppState();

  const guidance = useMemo(
    () =>
      getWorkflowGuidance(
        { clients, orders, documents },
        currentUser,
        { activeModule, selectedOrderId }
      ),
    [clients, orders, documents, currentUser, activeModule, selectedOrderId]
  );

  if (!showWorkflowAssistant) return null;

  const accessibleModules = getAccessibleModulesForRole(currentUser.role);
  const canSwitchProfile = authUser?.role === 'directrice' || authUser?.role === 'administrateur';
  const canExecutePrimaryAction =
    guidance.actionType !== 'NONE' && accessibleModules.includes(guidance.targetModule);

  const targetOrder = guidance.targetOrderId
    ? orders.find((o) => o.id === guidance.targetOrderId)
    : undefined;

  const handlePrimaryAction = () => {
    switch (guidance.actionType) {
      case 'OPEN_NEW_CLIENT':
        setActiveModule('crm');
        setOpenNewClientModal(true);
        break;
      case 'OPEN_NEW_ORDER':
        setOpenNewOrderWizard(true);
        break;
      case 'OPEN_ORDER':
        if (guidance.targetOrderId) {
          setActiveModule('commandes');
          setSelectedOrderId(guidance.targetOrderId);
        }
        break;
      case 'OPEN_FINANCES_ENC':
        if (guidance.targetOrderId) {
          setPrefillEncOrderId(guidance.targetOrderId);
        }
        setActiveModule('finances');
        setOpenNewEncModal(true);
        break;
      case 'CREATE_DEVIS':
        if (targetOrder) {
          const remise = targetOrder.remisePourcent || 0;
          const net = Math.round(targetOrder.montantDevis * (1 - remise / 100));
          const existingDevis = documents.find(
            (d) => d.commandeId === targetOrder.id && d.type === 'DEVIS'
          );
          if (remise > 5 && !targetOrder.remiseValideeDirectrice) {
            if (currentUser.role === 'directrice') {
              const doc =
                existingDevis ||
                createCommercialDoc({
                  type: 'DEVIS',
                  commandeId: targetOrder.id,
                  montantHT: net,
                  tvaPourcent: 0,
                  designation: `${targetOrder.titre} (Remise ${remise} % approuvée)`,
                });
              validateJalon(targetOrder.id, 'J1', `${doc.numero} (Remise ${remise} % validée)`);
            } else {
              showToast(
                `Remise de ${remise} % > 5 % : passez au profil Directrice pour approuver J1.`,
                'warning'
              );
            }
          } else {
            const doc =
              existingDevis ||
              createCommercialDoc({
                type: 'DEVIS',
                commandeId: targetOrder.id,
                montantHT: net,
                tvaPourcent: 0,
                designation: targetOrder.titre,
              });
            validateJalon(targetOrder.id, 'J1', doc.numero);
          }
        }
        break;
      case 'CREATE_FACTURE':
        if (targetOrder) {
          const remise = targetOrder.remisePourcent || 0;
          const net = Math.round(targetOrder.montantDevis * (1 - remise / 100));
          const existingFac = documents.find(
            (d) =>
              d.commandeId === targetOrder.id &&
              (d.type === 'FACTURE' || d.type === 'FACTURE_ACOMPTE')
          );
          const doc =
            existingFac ||
            createCommercialDoc({
              type: 'FACTURE',
              commandeId: targetOrder.id,
              montantHT: net,
              tvaPourcent: 0,
              designation: `${targetOrder.titre} — Facture client`,
            });
          validateJalon(targetOrder.id, 'J2', doc.numero);
        }
        break;
      case 'LAUNCH_EXECUTION':
        if (targetOrder) {
          const res = launchExecution(targetOrder.id);
          if (!res.ok && res.reason) {
            showToast(res.reason, 'error');
          }
        }
        break;
      case 'CONFIRM_NEXT_STEP':
        if (targetOrder) {
          const nextStep = targetOrder.etapesExecution.find((s) => !s.confirme);
          if (nextStep) {
            toggleExecutionStep(targetOrder.id, nextStep.id);
          }
        }
        break;
      case 'CONFIRM_QUALITY':
        if (targetOrder) {
          confirmQualityAndDelivery(targetOrder.id);
        }
        break;
      case 'CREATE_BL':
        if (targetOrder) {
          createCommercialDoc({
            type: 'BON_LIVRAISON',
            commandeId: targetOrder.id,
            montantHT: 0,
            tvaPourcent: 0,
            designation: `Bon de livraison émargé — ${targetOrder.titre}`,
          });
        }
        break;
      case 'OPEN_CLOSURE':
        if (targetOrder) {
          window.dispatchEvent(
            new CustomEvent('concam:open-closure', { detail: { orderId: targetOrder.id } })
          );
        }
        break;
      case 'SWITCH_TO_MODULE':
        setActiveModule(guidance.targetModule);
        break;
      default:
        break;
    }
  };

  return (
    <section
      aria-label="Assistant de parcours pas à pas"
      className="mb-5 bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden"
    >
      {/* Top 6-step progress strip */}
      <div className="px-4 py-2.5 bg-[#022c4c] text-white flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold">
          <Compass className="w-4 h-4 text-[#fa8003] shrink-0" />
          <span>Assistant de parcours guidé</span>
          <span className="font-mono-num text-[11px] text-slate-300 font-normal">
            · Étape {guidance.etapeActuelle}/{guidance.totalEtapes}
          </span>
        </div>

        <button
          type="button"
          onClick={() => setShowWorkflowAssistant(false)}
          className="inline-flex items-center gap-1 text-[11px] text-slate-300 hover:text-white"
        >
          <EyeOff className="w-3.5 h-3.5" />
          Masquer le guide
        </button>
      </div>

      {/* Step nodes */}
      <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 overflow-x-auto">
        <div className="flex items-center gap-1.5 min-w-max">
          {guidance.etapesParcours.map((node, idx) => (
            <React.Fragment key={node.stepNumber}>
              <div
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium border ${
                  node.done
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : node.current
                    ? 'concam-red-gradient shadow-sm shadow-concam-red/30 text-white font-semibold'
                    : 'bg-white border-slate-200 text-slate-500'
                }`}
              >
                {node.done && <Check className="w-3 h-3 text-emerald-600 shrink-0" />}
                <span>{node.label}</span>
              </div>
              {idx < guidance.etapesParcours.length - 1 && (
                <span aria-hidden="true" className="text-slate-300 text-xs">
                  →
                </span>
              )}
            </React.Fragment>
          ))}
        </div>
      </div>

      {/* Current instruction + 1-click CTA */}
      <div className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-semibold text-[#e76600]">Que faire maintenant ?</span>
            <span aria-hidden="true" className="text-slate-300">
              ·
            </span>
            <span className="text-slate-600">
              Profil recommandé : <strong className="text-slate-900">{guidance.profilResponsable}</strong>
            </span>
          </div>
          <h3 className="font-display font-bold text-sm sm:text-base text-slate-900">
            {guidance.titre}
          </h3>
          <p className="text-xs text-slate-600 leading-relaxed max-w-3xl">
            {guidance.explicationSimple}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {canSwitchProfile && guidance.recommendedRole && guidance.recommendedRole !== currentUser.role && (
            <button
              type="button"
              onClick={() => switchUserRole(guidance.recommendedRole!)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100 whitespace-nowrap"
            >
              <UserCheck className="w-3.5 h-3.5 shrink-0" />
              Basculer vers {ROLE_DISPLAY_LABELS[guidance.recommendedRole] || guidance.recommendedRole}
            </button>
          )}
          {canExecutePrimaryAction && (
            <button
              type="button"
              onClick={handlePrimaryAction}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg concam-red-gradient text-white shadow-sm shadow-concam-red/30 hover:brightness-110 transition-colors whitespace-nowrap"
            >
              <span>{guidance.prochaineActionLabel}</span>
              <ArrowRight className="w-3.5 h-3.5 shrink-0" />
            </button>
          )}
        </div>
      </div>
    </section>
  );
};
