/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { AppStateProvider, useAppState } from './context/AppStateContext';
import { ConcamBulbMark } from './components/ConcamLogo';
import { AuthGate } from './components/AuthGate';
import { WorkspaceShell } from './components/WorkspaceShell';
import { ErrorBoundary } from './components/ErrorBoundary';
import { DashboardView } from './components/DashboardView';
import { CrmModule } from './components/CrmModule';
import { OrdersModule } from './components/OrdersModule';
import { DocumentsModule } from './components/DocumentsModule';
import { FinancesModule } from './components/FinancesModule';
import { StocksModule } from './components/StocksModule';
import { RhModule } from './components/RhModule';
import { AssistanteModule } from './components/AssistanteModule';
import { AdminModule } from './components/AdminModule';
import { NewOrderWizard } from './components/NewOrderWizard';
import { ProductionModule } from './components/ProductionModule';
import { MediaModule } from './components/MediaModule';
import { NettoyageModule } from './components/NettoyageModule';
import { VenteLocationModule } from './components/VenteLocationModule';
import { PerformanceModule } from './components/PerformanceModule';
import { MessagerieModule } from './components/MessagerieModule';

const ActiveModuleContent: React.FC = () => {
  const { activeModule } = useAppState();

  switch (activeModule) {
    case 'dashboard':
      return <DashboardView />;
    case 'crm':
      return <CrmModule />;
    case 'commandes':
      return <OrdersModule />;
    case 'documents':
      return <DocumentsModule />;
    case 'finances':
      return <FinancesModule />;
    case 'stocks':
      return <StocksModule />;
    case 'rh':
      return <RhModule />;
    case 'assistante':
      return <AssistanteModule />;
    case 'administration':
      return <AdminModule />;
    case 'production':
      return <ProductionModule />;
    case 'media':
      return <MediaModule />;
    case 'nettoyage':
      return <NettoyageModule />;
    case 'vente_location':
      return <VenteLocationModule />;
    case 'performance':
      return <PerformanceModule />;
    case 'messagerie':
      return <MessagerieModule />;
    default:
      return <DashboardView />;
  }
};

const RootRouter: React.FC = () => {
  const { authStatus } = useAppState();

  if (authStatus === 'checking') {
    return (
      <div className="min-h-screen concam-navy-gradient flex items-center justify-center p-4">
        <div className="text-center space-y-4">
          <div className="relative inline-flex">
            <ConcamBulbMark className="w-16 h-16 text-white animate-pulse" />
          </div>
          <div className="concam-brand-bar h-1.5 w-32 mx-auto rounded-full" />
          <p className="text-xs font-medium text-concam-cream/70">
            Chargement de CONCAM Gestion...
          </p>
        </div>
      </div>
    );
  }

  if (authStatus === 'unauthenticated') {
    return <AuthGate />;
  }

  return (
    <>
      <WorkspaceShell>
        <ActiveModuleContent />
      </WorkspaceShell>
      <NewOrderWizard />
    </>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <AppStateProvider>
        <ErrorBoundary>
          <RootRouter />
        </ErrorBoundary>
      </AppStateProvider>
    </ErrorBoundary>
  );
}
