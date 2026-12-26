import type { SiteMedia } from '../types/concam';

/**
 * Sites web du groupe média CONCAM — les statistiques de visites et les
 * commandes en ligne de ces sites sont transmises au logiciel via l'API
 * d'ingestion sécurisée (header x-api-key).
 * Les URLs officiels définitifs seront confirmés par la Direction.
 */
export const SITES_MEDIA: SiteMedia[] = [
  { id: 'reussite', nom: 'Réussite Magazine', url: 'reussitemagazine.info' },
  { id: 'infopro', nom: 'Info Pro', url: 'infopro.net' },
  { id: 'concam2', nom: 'Site CONCAM 2 (agence)', url: 'à confirmer', enConstruction: true },
];

export function getSiteMedia(siteId: string): SiteMedia | undefined {
  return SITES_MEDIA.find((s) => s.id === siteId);
}

export function nomSite(siteId: string): string {
  return getSiteMedia(siteId)?.nom ?? siteId;
}
