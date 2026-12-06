import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileEdit,
  Lock,
  PlayCircle,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import type { JalonStatus, OrderStatus } from '../types/concam';
import { getOrderStatusBadgeClasses } from '../utils/businessRules';

export const OrderStatusBadge: React.FC<{
  statut: OrderStatus;
  derogationActive?: boolean;
}> = ({ statut, derogationActive }) => {
  if (derogationActive) {
    return (
      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 text-xs font-medium rounded border bg-rose-50 border-rose-300 text-rose-800 whitespace-nowrap shrink-0">
        <ShieldAlert className="w-3.5 h-3.5 text-rose-600 shrink-0" />
        Exécution sans jalons complets
      </span>
    );
  }

  const classes = getOrderStatusBadgeClasses(statut);

  const getIcon = () => {
    switch (statut) {
      case 'CLÔTURÉE':
      case 'LIVRÉE':
        return <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />;
      case 'EN EXÉCUTION':
      case 'PRÊTE À EXÉCUTER':
        return <PlayCircle className="w-3.5 h-3.5 shrink-0" />;
      case 'EN VALIDATION':
      case 'À CONFIRMER':
      case 'EN PRÉPARATION':
        return <Clock className="w-3.5 h-3.5 shrink-0" />;
      case 'ANNULÉE':
      case 'PERDUE':
        return <XCircle className="w-3.5 h-3.5 shrink-0" />;
      default:
        return <FileEdit className="w-3.5 h-3.5 shrink-0" />;
    }
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 text-xs font-medium rounded border whitespace-nowrap shrink-0 ${classes.bg} ${classes.text}`}
    >
      {getIcon()}
      {statut}
    </span>
  );
};

export const JalonStatusBadge: React.FC<{ statut: JalonStatus }> = ({ statut }) => {
  switch (statut) {
    case 'VALIDE':
      return (
        <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 whitespace-nowrap">
          <CheckCircle2 className="w-3.5 h-3.5" />
          Validé
        </span>
      );
    case 'EN_ATTENTE':
      return (
        <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 whitespace-nowrap">
          <Clock className="w-3.5 h-3.5" />
          En attente
        </span>
      );
    case 'A_REVALIDER':
      return (
        <span className="inline-flex items-center gap-1 text-xs font-medium text-rose-700 whitespace-nowrap">
          <AlertTriangle className="w-3.5 h-3.5" />
          À revalider (V5)
        </span>
      );
    case 'REFUSE':
      return (
        <span className="inline-flex items-center gap-1 text-xs font-medium text-rose-700 whitespace-nowrap">
          <XCircle className="w-3.5 h-3.5" />
          Refusé
        </span>
      );
    case 'MASQUE':
      return (
        <span className="inline-flex items-center gap-1 text-xs text-slate-400 whitespace-nowrap">
          Masqué par gabarit
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 whitespace-nowrap">
          <Lock className="w-3.5 h-3.5 text-slate-400" />
          À faire
        </span>
      );
  }
};
