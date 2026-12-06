import React from 'react';

/**
 * Marque officielle CONCAM : ampoule en éclats de triangles + mot-symbole.
 * Reproduction vectorielle fidèle au logo « CONCAM » (triangles bleu ciel,
 * bleu roi, corail et orange, base d'ampoule claire).
 */
export const ConcamBulbMark: React.FC<{ className?: string; title?: string }> = ({
  className,
  title = 'Logo CONCAM',
}) => (
  <svg viewBox="0 0 120 120" role="img" aria-label={title} className={className}>
    {/* Éclats principaux formant le bulbe */}
    <polygon points="38,38 52,30 46,48" fill="#1995EB" />
    <polygon points="52,22 64,18 58,34" fill="#1C88E0" />
    <polygon points="64,16 78,22 68,32" fill="#FF4951" />
    <polygon points="76,26 90,32 78,40" fill="#FA8003" />
    <polygon points="86,42 94,54 78,52" fill="#1C88E0" />
    <polygon points="80,56 90,66 74,62" fill="#1995EB" />
    <polygon points="68,60 76,72 62,68" fill="#FF4951" />
    <polygon points="54,62 62,72 50,70" fill="#FA8003" />
    <polygon points="44,56 54,64 42,64" fill="#1C88E0" />
    <polygon points="36,46 44,58 32,54" fill="#1995EB" />
    {/* Triangles intérieurs */}
    <polygon points="54,38 68,40 60,54" fill="#F7F1E1" />
    <polygon points="60,44 66,50 58,52" fill="#FF4951" />
    <polygon points="48,44 56,50 48,52" fill="#FA8003" />
    {/* Éclats détachés (effet d'explosion lumineuse) */}
    <polygon points="92,20 98,14 96,26" fill="#FF4951" />
    <polygon points="98,30 106,28 102,38" fill="#FA8003" />
    <polygon points="88,12 92,8 92,18" fill="#1995EB" />
    <polygon points="30,30 36,26 34,36" fill="#FF4951" />
    {/* Base de l'ampoule */}
    <rect x="48" y="78" width="24" height="5.5" rx="2.75" fill="currentColor" opacity="0.92" />
    <rect x="51" y="85.5" width="18" height="4.5" rx="2.25" fill="currentColor" opacity="0.75" />
    <rect x="54" y="92" width="12" height="4" rx="2" fill="currentColor" opacity="0.55" />
  </svg>
);

export type ConcamWordmarkVariant = 'onNavy' | 'onWhite';

/**
 * Bloc logo complet : marque vectorielle + mot-symbole CONCAM.
 * - onNavy : corail + blanc, pour les fonds marine (sidebar, connexion, chargement)
 * - onWhite : rouge officiel, pour les fonds clairs
 */
export const ConcamLogo: React.FC<{
  variant?: ConcamWordmarkVariant;
  size?: 'sm' | 'md' | 'lg';
  showTagline?: boolean;
  className?: string;
}> = ({ variant = 'onNavy', size = 'md', showTagline = false, className = '' }) => {
  const markClass =
    size === 'sm' ? 'w-7 h-7' : size === 'lg' ? 'w-12 h-12' : 'w-9 h-9';
  const titleClass =
    size === 'sm' ? 'text-base' : size === 'lg' ? 'text-2xl' : 'text-xl';
  const titleColor =
    variant === 'onNavy' ? 'text-white' : 'text-concam-red';
  const taglineColor = variant === 'onNavy' ? 'text-concam-cream/75' : 'text-slate-500';

  return (
    <div className={`flex items-center gap-2.5 ${className}`}>
      <span className={variant === 'onNavy' ? 'text-white' : 'text-concam-navy'}>
        <ConcamBulbMark className={markClass} />
      </span>
      <span className="leading-none">
        <span
          className={`block font-display font-extrabold tracking-tight ${titleClass} ${titleColor}`}
        >
          CONCAM
        </span>
        {showTagline && (
          <span className={`block text-[10px] font-semibold uppercase tracking-[0.18em] mt-1 ${taglineColor}`}>
            Communication &amp; Press
          </span>
        )}
      </span>
    </div>
  );
};
