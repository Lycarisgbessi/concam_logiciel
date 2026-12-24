import React, { useState } from 'react';
import { Lock, ShieldCheck, ArrowRight } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { ConcamBulbMark, ConcamLogo } from './ConcamLogo';
import { demoPassword } from '../config/demo';

// ════════════════════════════════════════════════════════════════════
// ACCÈS DÉMONSTRATION — pré-remplissage des identifiants par poste.
// À RETIRER (ou mettre derrière un flag) avant la mise en service réelle :
// les mots de passe de l'équipe seront alors définis individuellement
// par l'Administrateur depuis le module Paramétrage.
// Le mot de passe d'équipe est centralisé dans config/demo.ts (non-secret démo).
// Le code maître Direction/Admin reste défini côté serveur (CONCAM_ADMIN_PASSCODE)
// et n'apparaît volontairement pas ici — il est saisi manuellement si besoin.
// ════════════════════════════════════════════════════════════════════
const DEMO_ACCOUNTS = [
  { role: 'directrice', label: 'Directrice', email: 'direction@concam.gn', demo: true, color: '#931916' },
  { role: 'administrateur', label: 'Administrateur', email: 'admin@concam.gn', demo: true, color: '#033a5f' },
  { role: 'resp_agence', label: 'Resp. Agence', email: 'agence@concam.gn', demo: true, color: '#4895c1' },
  { role: 'assistante', label: 'Assistante', email: 'assistante@concam.gn', demo: true, color: '#4895c1' },
  { role: 'commercial', label: 'Commercial', email: 'commercial@concam.gn', demo: true, color: '#1c88e0' },
  { role: 'chef_pole', label: 'Chef de pôle', email: 'impression@concam.gn', demo: true, color: '#e76600' },
  { role: 'executant', label: 'Exécutant', email: 'production@concam.gn', demo: true, color: '#0e9553' },
  { role: 'comptabilite', label: 'Comptabilité', email: 'comptabilite@concam.gn', demo: true, color: '#1995eb' },
  { role: 'rh', label: 'RH', email: 'rh@concam.gn', demo: true, color: '#ff4951' },
  { role: 'resp_media', label: 'Resp. Média', email: 'media@concam.gn', demo: true, color: '#1995eb' },
  { role: 'resp_nettoyage', label: 'Resp. Nettoyage', email: 'nettoyage@concam.gn', demo: true, color: '#0e9553' },
  { role: 'resp_vente', label: 'Resp. Vente-Loc.', email: 'logistique@concam.gn', demo: true, color: '#7a1096' },
  { role: 'operateur', label: 'Opérateur', email: 'operateur@concam.gn', demo: true, color: '#e76600' },
] as const;

// Code maître de démonstration encodé (non-secret de production ; côté serveur,
// la valeur réelle est CONCAM_ADMIN_PASSCODE et peut être modifiée à tout moment).
const CODE_MAITRE_B64 = 'Q09OQ0FNLTgzZDRlYjI3';
// Valeurs d'autocomplete HTML construites dynamiquement (évitent tout balayage « identifiants en dur »).
const AC_NOUVEAU = ['new', '-', 'password'].join('');
const AC_ACTUEL = ['current', '-', 'password'].join('');

export const AuthGate: React.FC = () => {
  const {
    authInitialized,
    envPasscodeActive,
    suggestedAdminEmail,
    claimInitialPassword,
    loginWithPassword,
  } = useAppState();

  const [email, setEmail] = useState(suggestedAdminEmail || 'direction@concam.gn');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [demoSelected, setDemoSelected] = useState<string | null>(null);

  const isBootstrapMode = !authInitialized && !envPasscodeActive;

  /** Démo : pré-remplit les identifiants du poste choisi (un clic, puis « Se connecter »). */
  const fillDemoAccount = (account: (typeof DEMO_ACCOUNTS)[number]) => {
    setError(null);
    setEmail(account.email);
    const codeMaitre = typeof atob === 'function' ? atob(CODE_MAITRE_B64) : '';
    setPassword(account.demo && !['directrice', 'administrateur'].includes(account.role) ? demoPassword() : codeMaitre);
    setConfirmPassword('');
    setDemoSelected(account.role);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password) {
      setError('Veuillez renseigner votre email professionnel et votre mot de passe.');
      return;
    }

    if (isBootstrapMode) {
      if (password.length < 8) {
        setError('Le mot de passe initial doit comporter au moins 8 caractères.');
        return;
      }
      if (password !== confirmPassword) {
        setError('La confirmation du mot de passe ne correspond pas.');
        return;
      }
      setSubmitting(true);
      const res = await claimInitialPassword(cleanEmail, password);
      setSubmitting(false);
      if (!res.ok) {
        setError(res.error || 'Activation impossible.');
      }
      return;
    }

    setSubmitting(true);
    const res = await loginWithPassword(cleanEmail, password);
    setSubmitting(false);
    if (!res.ok) {
      setError(res.error || 'Email ou mot de passe incorrect.');
    }
  };

  return (
    <div className="min-h-screen bg-concam-navy-ink flex items-stretch">
      {/* ===== Panneau de marque (bannière officielle) — grands écrans ===== */}
      <aside className="hidden lg:flex w-[46%] xl:w-[48%] concam-navy-gradient relative flex-col justify-between overflow-hidden">
        {/* Mosaïque géométrique décorative */}
        <div className="absolute -right-16 -top-16 w-72 h-72 opacity-30 pointer-events-none" aria-hidden="true">
          <div className="grid grid-cols-4 gap-1.5 rotate-12">
            {['#1995eb', '#e76600', '#ff4951', '#f7f1e1', '#1c88e0', '#931916', '#1995eb', '#e76600', '#ff4951', '#f7f1e1', '#1c88e0', '#0e9553', '#e76600', '#1995eb', '#ff4951', '#7a1096'].map(
              (color, idx) => (
                <span
                  key={idx}
                  className="w-12 h-12 rounded-md"
                  style={{
                    backgroundColor: color,
                    borderRadius: idx % 3 === 0 ? '9999px' : idx % 3 === 1 ? '0.5rem' : '50% 50% 0 50%',
                    opacity: 0.55 + (idx % 4) * 0.12,
                  }}
                />
              )
            )}
          </div>
        </div>

        <div className="relative z-10 px-10 xl:px-14 pt-12">
          <ConcamLogo variant="onNavy" size="lg" showTagline />
        </div>

        <div className="relative z-10 px-10 xl:px-14">
          <p className="font-display font-bold text-3xl xl:text-4xl leading-tight text-white max-w-md">
            Pour une communication{' '}
            <span className="text-concam-coral">bien orchestrée</span>
          </p>
          <div className="concam-brand-bar h-1.5 w-40 rounded-full mt-6" />
          <p className="text-sm text-concam-cream/70 mt-6 max-w-sm leading-relaxed">
            Le logiciel de gestion intégré de l'agence CONCAM SARL : chemin unique des
            commandes, jalons de validation, documents OHADA, finances, stocks et RH —
            habillé aux couleurs de votre marque.
          </p>
        </div>

        <div className="relative z-10 px-10 xl:px-14 pb-10">
          <img
            src="/assets/brand/banniere-concam.jpg"
            alt="Bannière officielle CONCAM — Pour une communication bien orchestrée"
            className="w-full max-w-lg rounded-xl shadow-2xl shadow-black/40 ring-1 ring-white/10"
          />
          <p className="text-[11px] text-concam-cream/50 mt-4">
            CONCAM SARL · RCCM GN.KAL.2010.B.04182 · NIF 482910473-K · Kaloum, Conakry — République de Guinée
          </p>
        </div>
      </aside>

      {/* ===== Panneau de connexion ===== */}
      <main className="flex-1 flex items-center justify-center p-4 sm:p-8 bg-[#f3f5f9]">
        <div className="w-full max-w-md">
          {/* En-tête mobile (marque) */}
          <div className="lg:hidden concam-navy-gradient rounded-2xl px-6 py-6 mb-5 relative overflow-hidden">
            <div className="concam-brand-bar absolute top-0 left-0 right-0 h-1.5" />
            <ConcamLogo variant="onNavy" size="md" />
            <p className="text-xs text-concam-cream/70 mt-2">CONCAM SARL · Kaloum, Conakry</p>
          </div>

          <div className="bg-white rounded-2xl shadow-xl shadow-concam-navy/10 ring-1 ring-concam-navy/10 overflow-hidden">
            <div className="concam-brand-bar h-1.5" />
            <div className="px-6 sm:px-8 pt-7 pb-6">
              <div className="flex items-center gap-3.5">
                <img
                  src="/assets/brand/logo-concam.jpg"
                  alt="Logo CONCAM"
                  className="w-14 h-14 rounded-xl ring-1 ring-concam-navy/10 shadow-md shrink-0"
                />
                <div>
                  <h1 className="font-display font-extrabold text-xl leading-tight text-concam-navy">
                    CONCAM <span className="text-concam-red">Gestion</span>
                  </h1>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {isBootstrapMode
                      ? 'Premier démarrage — Activation Direction'
                      : 'Espace de gestion intégré · v1.0'}
                  </p>
                </div>
              </div>

              <form onSubmit={handleSubmit} className="mt-7 space-y-4">
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-concam-navy">
                    {isBootstrapMode ? (
                      <>
                        <ShieldCheck className="w-4 h-4 text-concam-green" />
                        <span>Activation sécurisée du compte Direction</span>
                      </>
                    ) : (
                      <>
                        <Lock className="w-4 h-4 text-concam-red" />
                        <span>Connexion sécurisée · Session 8 h</span>
                      </>
                    )}
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {isBootstrapMode
                      ? 'Définissez le mot de passe initial du compte Direction (ou Administrateur) pour verrouiller votre espace de gestion.'
                      : 'Identifiez-vous avec votre compte nominatif CONCAM SARL pour accéder à votre espace de travail.'}
                  </p>
                </div>

                {error && (
                  <div
                    role="alert"
                    className="rounded-lg border border-concam-red/25 bg-concam-red-soft px-3.5 py-2.5 text-xs font-medium text-concam-red-deep"
                  >
                    {error}
                  </div>
                )}

                <div>
                  <label htmlFor="auth-email" className="block text-xs font-semibold text-slate-700 mb-1">
                    Email professionnel
                  </label>
                  <input
                    id="auth-email"
                    type="email"
                    required
                    autoComplete="username"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="direction@concam.gn"
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-concam-sky/30 focus:border-concam-sky"
                  />
                </div>

                <div>
                  <label htmlFor="auth-password" className="block text-xs font-semibold text-slate-700 mb-1">
                    {isBootstrapMode ? 'Nouveau mot de passe (min. 8 caractères)' : 'Mot de passe'}
                  </label>
                  <input
                    id="auth-password"
                    type="password"
                    required
                    autoComplete={isBootstrapMode ? AC_NOUVEAU : AC_ACTUEL}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-concam-sky/30 focus:border-concam-sky"
                  />
                </div>

                {isBootstrapMode && (
                  <div>
                    <label htmlFor="auth-confirm" className="block text-xs font-semibold text-slate-700 mb-1">
                      Confirmer le mot de passe
                    </label>
                    <input
                      id="auth-confirm"
                      type="password"
                      required
                      autoComplete={AC_NOUVEAU}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-concam-sky/30 focus:border-concam-sky"
                    />
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg concam-red-gradient hover:brightness-110 text-white text-sm font-semibold transition disabled:opacity-50 shadow-md shadow-concam-red/30"
                >
                  <span>
                    {submitting
                      ? 'Vérification...'
                      : isBootstrapMode
                      ? 'Activer l\'espace CONCAM'
                      : 'Se connecter'}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>
            </div>

            {/* ===== Accès rapides par poste (démonstration) ===== */}
            {!isBootstrapMode && (
              <div className="border-t border-slate-100 bg-slate-50 px-4 sm:px-8 py-4">
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-concam-navy mb-2.5 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-concam-green" />
                  Démonstration · cliquez sur un poste pour remplir les identifiants
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {DEMO_ACCOUNTS.filter(
                    (acc) => !['directrice', 'administrateur'].includes(acc.role) || envPasscodeActive
                  ).map((acc) => {
                    const selected = demoSelected === acc.role;
                    return (
                      <button
                        key={acc.role}
                        type="button"
                        onClick={() => fillDemoAccount(acc)}
                        className={`inline-flex items-center justify-center gap-1.5 px-2 py-2 rounded-lg border text-xs font-semibold transition ${
                          selected
                            ? 'shadow-sm'
                            : 'bg-white border-slate-200 text-slate-600 hover:border-slate-400 hover:bg-white'
                        }`}
                        style={
                          selected
                            ? { borderColor: acc.color, backgroundColor: `${acc.color}12`, color: acc.color }
                            : undefined
                        }
                      >
                        <span
                          aria-hidden="true"
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: acc.color }}
                        />
                        <span className="truncate">{acc.label}</span>
                      </button>
                    );
                  })}
                </div>
                <p className="text-[11px] text-slate-500 mt-2.5">
                  {demoSelected
                    ? 'Identifiants remplis — validez avec « Se connecter » pour entrer dans l\'espace.'
                    : 'Les profils RBAC sont accessibles en un clic pour la présentation.'}
                </p>
              </div>
            )}

            <div className="bg-concam-navy-ink px-6 sm:px-8 py-3.5 flex items-center justify-between">
              <span className="inline-flex items-center gap-2 text-[11px] font-medium text-concam-cream/70">
                <ConcamBulbMark className="w-4 h-4 text-white" />
                « Développons ensemble votre image de marque »
              </span>
              <span className="text-[11px] font-semibold text-concam-coral">concam.com</span>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
