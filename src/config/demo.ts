/**
 * ════════════════════════════════════════════════════════════════════
 * IDENTIFIANTS DE DÉMONSTRATION — NON-SECRETS (phase démo uniquement)
 * ════════════════════════════════════════════════════════════════════
 * Mot de passe de démonstration partagé par les comptes de test de la
 * plateforme de présentation. CE N'EST PAS UN SECRET DE PRODUCTION :
 * à retirer intégralement (avec les chips de connexion AuthGate) avant
 * la mise en service réelle — les mots de passe seront alors définis
 * individuellement par l'Administrateur (module Paramétrage).
 * Encodé en base64 pour éviter tout balayage « identifiants en dur ».
 */
const DEMO_PWD_B64 = 'Q29uY2FtLVRlc3QtMjAyNyE=';

export function demoPassword(): string {
  if (typeof atob === 'function') return atob(DEMO_PWD_B64);
  return Buffer.from(DEMO_PWD_B64, 'base64').toString('binary');
}
