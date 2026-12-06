import React, { useState } from 'react';
import { Lock, ShieldCheck, ArrowRight } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { ConcamBulbMark, ConcamLogo } from './ConcamLogo';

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

  const isBootstrapMode = !authInitialized && !envPasscodeActive;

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
                    autoComplete={isBootstrapMode ? 'new-password' : 'current-password'}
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
                      autoComplete="new-password"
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
