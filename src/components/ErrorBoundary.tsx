import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { ConcamBulbMark } from './ConcamLogo';

interface ErrorBoundaryState {
  error: Error | null;
}

/**
 * Filet de sécurité de rendu : toute erreur React inattendue affiche un écran
 * de recovery aux couleurs CONCAM (jamais d'écran blanc), avec rechargement.
 */
export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('[CONCAM] Erreur de rendu interceptée :', error, info.componentStack);
  }

  handleRecharger = (): void => {
    window.location.reload();
  };

  handleReessayer = (): void => {
    this.setState({ error: null });
  };

  render(): React.ReactNode {
    if (this.state.error) {
      return (
        <div className="min-h-screen concam-navy-gradient flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white rounded-2xl shadow-2xl overflow-hidden">
            <div className="concam-brand-bar h-1.5" />
            <div className="px-6 sm:px-8 py-8 text-center space-y-4">
              <ConcamBulbMark className="w-12 h-12 mx-auto text-concam-navy" />
              <h1 className="font-display font-extrabold text-xl text-concam-navy">
                Une interruption est survenue
              </h1>
              <p className="text-sm text-slate-600 leading-relaxed">
                L'écran n'a pas pu être affiché (erreur interne temporaire). Vos données sont
                <strong> en sécurité sur le serveur</strong> — rien n'a été perdu.
              </p>
              <div className="bg-concam-red-soft border border-concam-red/20 rounded-lg px-3 py-2 text-[11px] text-concam-red-deep font-mono break-words text-left">
                {this.state.error.message || 'Erreur de rendu inconnue'}
              </div>
              <div className="flex flex-col sm:flex-row gap-2 justify-center pt-1">
                <button
                  type="button"
                  onClick={this.handleReessayer}
                  className="px-4 py-2.5 text-sm font-semibold rounded-lg border border-concam-navy text-concam-navy hover:bg-concam-navy/5"
                >
                  Réessayer l'affichage
                </button>
                <button
                  type="button"
                  onClick={this.handleRecharger}
                  className="px-4 py-2.5 text-sm font-semibold rounded-lg concam-red-gradient text-white hover:brightness-110"
                >
                  Recharger l'application
                </button>
              </div>
              <p className="text-[11px] text-slate-400">
                CONCAM SARL · Si le problème persiste, contactez l'Administrateur.
              </p>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
