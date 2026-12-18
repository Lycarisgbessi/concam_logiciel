import type { ModuleId } from '../types/concam';

/**
 * Couleur d'accent officielle de chaque module, reprise des barres de services
 * colorées du poster « Marquage & Impression » CONCAM (vert, bleus, violet,
 * rouge, orange) et du corail de la bannière.
 */
export const MODULE_ACCENTS: Record<ModuleId, string> = {
  dashboard: '#931916', // rouge officiel du logo
  crm: '#1c88e0', // bleu roi
  commandes: '#7a1096', // violet « signalétique »
  documents: '#1995eb', // bleu ciel de l'ampoule
  finances: '#0e9553', // vert « impression numérique »
  stocks: '#e76600', // orange « marquage véhicules »
  rh: '#ff4951', // corail du mot CONCAM
  assistante: '#4895c1', // bleu acier « marquage textile »
  administration: '#033a5f', // marine de la bannière
  production: '#e76600', // orange (couleur de l'unité)
  media: '#1995eb', // bleu ciel (couleur de l'unité)
  nettoyage: '#0e9553', // vert (couleur de l'unité)
  vente_location: '#7a1096', // violet (couleur de l'unité)
  performance: '#fa8003', // ambre de l'ampoule (analyse)
  messagerie: '#4895c1', // bleu acier (communication)
};

export function getModuleAccent(moduleId: ModuleId): string {
  return MODULE_ACCENTS[moduleId] ?? MODULE_ACCENTS.dashboard;
}
