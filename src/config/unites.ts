import type { ModuleId, UniteId, UserRole } from '../types/concam';

/**
 * Compartiments CONCAM — segmentation demandée par la Direction.
 * 5 unités opérationnelles : Agence de Communication, Production, Média-Presse,
 * Nettoyage, Vente & Location. L'Administration (Direction) garde le chapeau
 * sur l'ensemble avec ses sections commerciale, finance et RH.
 */
export const UNITES: Array<{
  id: UniteId;
  nom: string;
  court: string;
  couleur: string;
  roleResponsable: UserRole;
  titreResponsable: string;
  description: string;
}> = [
  {
    id: 'agence',
    nom: 'Agence de Communication',
    court: 'Agence',
    couleur: '#033a5f',
    roleResponsable: 'resp_agence',
    titreResponsable: 'Responsable Agence de Communication',
    description:
      'Conseil en élaboration de plan de communication, conseil en stratégie de communication, gestion d\'image de personnalités et de produits. Services de conseil portés par l\'agence elle-même.',
  },
  {
    id: 'production',
    nom: 'Unité de Production',
    court: 'Production',
    couleur: '#e76600',
    roleResponsable: 'chef_pole',
    titreResponsable: 'Responsable Unité de Production',
    description:
      'Impression, cartes de visite, documents, textile et supports physiques. Gère sa caisse, ses matières premières, ses stocks et inventaires, ses entrées/sorties et ses projets.',
  },
  {
    id: 'media',
    nom: 'Unité Média-Presse',
    court: 'Média',
    couleur: '#1995eb',
    roleResponsable: 'resp_media',
    titreResponsable: 'Responsable Unité Média-Presse',
    description:
      'Réussite Magazine, Info Pro et médias web : parutions, insertions publicitaires, interviews, espaces web, abonnements et ventes d\'exemplaires — avec reçus, factures et comptabilité propres.',
  },
  {
    id: 'nettoyage',
    nom: 'Unité Nettoyage',
    court: 'Nettoyage',
    couleur: '#0e9553',
    roleResponsable: 'resp_nettoyage',
    titreResponsable: 'Responsable Unité de Nettoyage',
    description:
      'Prestations de nettoyage : missions (taille, site, agents), produits et matériel, amortissement et renouvellement des équipements, stocks, caisse et inventaires.',
  },
  {
    id: 'vente_location',
    nom: 'Unité Vente & Location',
    court: 'Vente-Loc.',
    couleur: '#7a1096',
    roleResponsable: 'resp_vente',
    titreResponsable: 'Responsable Unité Logistique',
    description:
      'Catalogue vente et location (distinction stricte), ventes internes aux autres unités (l\'agence se vend à elle-même), locations avec échéances de retour, stocks et caisse.',
  },
];

/** Responsables désignés par la Direction (noms à confirmer — modifiables dans le paramétrage RH). */
export const RESPONSABLES_DESIGNES: Partial<Record<UniteId, string>> = {
  agence: 'À désigner par la Direction',
  production: 'Sékouba Condé',
  media: 'Bah Aïssatou',
  nettoyage: 'Souaré Mohamed',
  vente_location: 'Kourouma Fodé',
};

export function getUnite(id: UniteId) {
  return UNITES.find((u) => u.id === id) ?? UNITES[0];
}

/** Unités opérationnelles (hors agence). */
export const UNITES_OPERATIONNELLES: UniteId[] = ['production', 'media', 'nettoyage', 'vente_location'];

/** Rôle → unité par défaut (l'utilisateur peut porter une unité explicite). */
export function getUniteForRole(role: UserRole): UniteId {
  switch (role) {
    case 'resp_agence':
      return 'agence';
    case 'chef_pole':
    case 'executant':
      return 'production';
    case 'resp_media':
      return 'media';
    case 'resp_nettoyage':
      return 'nettoyage';
    case 'resp_vente':
      return 'vente_location';
    default:
      return 'agence';
  }
}

/**
 * Rôle d'administration (Direction et sections centrales) : vue panoramique
 * sur les 5 unités. La Direction garde le chapeau : commerciale, finance, RH.
 */
export function isRoleAdministration(role: UserRole): boolean {
  return ['directrice', 'administrateur', 'assistante', 'commercial', 'comptabilite', 'rh'].includes(role);
}

/** Alias rétro-compatible de isRoleAdministration. */
export function isRoleAgence(role: UserRole): boolean {
  return isRoleAdministration(role);
}

/** Rôles de l'unité Agence de Communication (service conseil / stratégie / image). */
export function isRoleUniteAgence(role: UserRole): boolean {
  return role === 'resp_agence';
}

export function isRoleResponsableUnite(role: UserRole): boolean {
  return ['chef_pole', 'resp_media', 'resp_nettoyage', 'resp_vente'].includes(role);
}

/**
 * Rattachement des pôles métier aux compartiments (segmentation de la vue Agence).
 * L'Agence peut ainsi filtrer clients, commandes, documents, finances, stocks et RH
 * par unité tout en gardant une vue condensée globale.
 */
export const POLE_VERS_UNITE: Record<string, UniteId> = {
  impression: 'production',
  creation: 'production',
  presse: 'media',
  magazine: 'media',
  web: 'media',
  strategie_commercial: 'agence',
  evenementiel: 'agence',
};

export function getUniteForPole(poleId?: string | null): UniteId {
  return POLE_VERS_UNITE[poleId ?? ''] ?? 'agence';
}

/** Modules par compartiment (navigation segmentée). */
export const MODULES_PAR_COMPARTIMENT: Record<UniteId, ModuleId[]> = {
  agence: ['dashboard', 'crm', 'commandes', 'documents', 'finances', 'stocks', 'rh', 'assistante', 'administration', 'performance'],
  production: ['production'],
  media: ['media'],
  nettoyage: ['nettoyage'],
  vente_location: ['vente_location'],
};

export const ROLE_LABELS_UNITES: Record<UserRole, string> = {
  directrice: 'Directrice',
  administrateur: 'Administrateur',
  assistante: 'Assistante de direction',
  commercial: 'Commercial (Agence)',
  resp_agence: 'Responsable Agence de Communication',
  comptabilite: 'Comptabilité (Agence)',
  rh: 'Ressources humaines (Agence)',
  chef_pole: 'Responsable Unité de Production',
  executant: 'Opérateur de Production',
  resp_media: 'Responsable Unité Média-Presse',
  resp_nettoyage: 'Responsable Unité Nettoyage',
  resp_vente: 'Responsable Vente & Location',
  operateur: 'Opérateur d\'Unité',
};
