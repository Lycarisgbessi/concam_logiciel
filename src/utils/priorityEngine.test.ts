import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPriorityFeed, getWorkflowGuidance, type PriorityStateSnapshot } from './priorityEngine';
import type { Client, Order, UserAccount } from '../types/concam';

const directriceUser: UserAccount = {
  id: 'USR-01',
  nom: 'Mme Conté',
  email: 'direction@concam.gn',
  role: 'directrice',
  roleLabel: 'Directrice',
  actif: true,
  mfaActive: true,
  derniereConnexion: '06/12/2026',
  appareil: 'Mac',
  initials: 'MC',
};

const emptySnapshot: PriorityStateSnapshot = {
  clients: [],
  orders: [],
  documents: [],
  pendingApprovals: [],
  tasks: [],
  agenda: [],
  recurringCharges: [],
  stockArticles: [],
  inventories: [],
  employees: [],
  missions: [],
  mailRecords: [],
  depenses: [],
};

test('buildPriorityFeed classifies DEPASSE, URGENT, DANS_LES_TEMPS, and POUR_APRES rigorously', () => {
  const refDate = new Date(2026, 11, 6); // 06/12/2026

  const snapshot: PriorityStateSnapshot = {
    ...emptySnapshot,
    orders: [
      {
        id: 'CMD-LATE',
        titre: 'Bâche en retard',
        clientNom: 'Client A',
        poleId: 'impression',
        statut: 'EN EXÉCUTION',
        deadlineClient: '04/12/2026',
        enRetard: true,
        derogationActive: false,
        jalons: [],
        etapesExecution: [{ id: '1', libelle: 'Étape 1', confirme: false }],
      } as unknown as Order,
      {
        id: 'CMD-TODAY',
        titre: 'Flyers urgents',
        clientNom: 'Client B',
        poleId: 'impression',
        statut: 'PRÊTE À EXÉCUTER',
        deadlineClient: '07/12/2026',
        enRetard: false,
        derogationActive: false,
        jalons: [],
        etapesExecution: [{ id: '1', libelle: 'Étape 1', confirme: false }],
      } as unknown as Order,
      {
        id: 'CMD-ONTIME',
        titre: 'Brochures dans les temps',
        clientNom: 'Client C',
        poleId: 'impression',
        statut: 'EN EXÉCUTION',
        deadlineClient: '11/12/2026',
        enRetard: false,
        derogationActive: false,
        jalons: [],
        etapesExecution: [{ id: '1', libelle: 'Étape 1', confirme: false }],
      } as unknown as Order,
      {
        id: 'CMD-LATER',
        titre: 'Portail web pour après',
        clientNom: 'Client D',
        poleId: 'web',
        statut: 'EN VALIDATION',
        deadlineClient: '20/12/2026',
        enRetard: false,
        derogationActive: false,
        jalons: [],
        etapesExecution: [{ id: '1', libelle: 'Étape 1', confirme: false }],
      } as unknown as Order,
    ],
  };

  const feed = buildPriorityFeed(snapshot, directriceUser, refDate);
  assert.equal(feed.countsByTier.DEPASSE, 1);
  assert.equal(feed.countsByTier.URGENT, 1);
  assert.equal(feed.countsByTier.DANS_LES_TEMPS, 1);
  assert.equal(feed.countsByTier.POUR_APRES, 1);

  assert.equal(feed.items[0].tier, 'DEPASSE');
  assert.equal(feed.items[0].targetOrderId, 'CMD-LATE');
  assert.equal(feed.items[1].tier, 'URGENT');
  assert.equal(feed.items[1].targetOrderId, 'CMD-TODAY');
  assert.equal(feed.items[2].tier, 'DANS_LES_TEMPS');
  assert.equal(feed.items[2].targetOrderId, 'CMD-ONTIME');
  assert.equal(feed.items[3].tier, 'POUR_APRES');
  assert.equal(feed.items[3].targetOrderId, 'CMD-LATER');
});

test('buildPriorityFeed respects RLS for chef_pole and ignores closed orders', () => {
  const refDate = new Date(2026, 11, 6);
  const chefWeb: UserAccount = {
    ...directriceUser,
    role: 'chef_pole',
    pole: 'web',
  };

  const snapshot: PriorityStateSnapshot = {
    ...emptySnapshot,
    orders: [
      {
        id: 'CMD-IMP',
        titre: 'Impression',
        clientNom: 'A',
        poleId: 'impression',
        statut: 'EN EXÉCUTION',
        deadlineClient: '06/12/2026',
        enRetard: false,
        derogationActive: false,
        jalons: [],
        etapesExecution: [],
      } as unknown as Order,
      {
        id: 'CMD-WEB-CLOSED',
        titre: 'Web clôturé',
        clientNom: 'B',
        poleId: 'web',
        statut: 'CLÔTURÉE',
        deadlineClient: '06/12/2026',
        enRetard: false,
        derogationActive: false,
        jalons: [],
        etapesExecution: [],
      } as unknown as Order,
      {
        id: 'CMD-WEB-OPEN',
        titre: 'Web actif',
        clientNom: 'C',
        poleId: 'web',
        statut: 'EN EXÉCUTION',
        deadlineClient: '06/12/2026',
        enRetard: false,
        derogationActive: false,
        jalons: [],
        etapesExecution: [],
      } as unknown as Order,
    ],
  };

  const feed = buildPriorityFeed(snapshot, chefWeb, refDate);
  assert.equal(feed.items.length, 1);
  assert.equal(feed.items[0].targetOrderId, 'CMD-WEB-OPEN');
  assert.equal(feed.items[0].tier, 'URGENT');
});

test('getWorkflowGuidance walks cleanly from empty state through order completion', () => {
  // 1. Empty workspace
  const g1 = getWorkflowGuidance({ clients: [], orders: [], documents: [] }, directriceUser);
  assert.equal(g1.etapeActuelle, 1);
  assert.equal(g1.actionType, 'OPEN_NEW_CLIENT');

  // 2. Client exists, no orders
  const client = { id: 'CLI-01', raisonSociale: 'Test SA' } as Client;
  const g2 = getWorkflowGuidance({ clients: [client], orders: [], documents: [] }, directriceUser);
  assert.equal(g2.etapeActuelle, 2);
  assert.equal(g2.actionType, 'OPEN_NEW_ORDER');

  // 3. Order needs J1
  const orderBase = {
    id: 'CMD-2026-0001',
    titre: 'Flyers',
    clientId: 'CLI-01',
    clientNom: 'Test SA',
    statut: 'EN VALIDATION',
    phase: 3,
    montantDevis: 1000000,
    remisePourcent: 0,
    remiseValideeDirectrice: true,
    montantEncaisse: 0,
    acompteExigePourcent: 50,
    derogationActive: false,
    fichiersDrive: [],
    jalons: [
      { code: 'J1', intitule: 'Prop', obligatoire: true, masque: false, statut: 'A_FAIRE', driveSubfolder: '02_J1_PROPPOSITION' },
      { code: 'J2', intitule: 'Fact', obligatoire: true, masque: false, statut: 'A_FAIRE', driveSubfolder: '03_J2_FACTURES' },
      { code: 'J4', intitule: 'Paie', obligatoire: true, masque: false, statut: 'A_FAIRE', driveSubfolder: '05_J4_PAIEMENTS' },
    ],
    etapesExecution: [{ id: 'EX-1', libelle: 'BAT', confirme: false }],
  } as unknown as Order;

  const g3 = getWorkflowGuidance(
    { clients: [client], orders: [orderBase], documents: [] },
    directriceUser,
    { activeModule: 'commandes', selectedOrderId: orderBase.id }
  );
  assert.equal(g3.etapeActuelle, 3);
  assert.equal(g3.actionType, 'CREATE_DEVIS');

  // 4. After J1 & J2, needs J4 payment
  const orderNeedJ4 = {
    ...orderBase,
    jalons: orderBase.jalons.map((j) => (j.code === 'J1' || j.code === 'J2' ? { ...j, statut: 'VALIDE' as const } : j)),
  };
  const g4 = getWorkflowGuidance(
    { clients: [client], orders: [orderNeedJ4], documents: [] },
    directriceUser,
    { activeModule: 'commandes', selectedOrderId: orderNeedJ4.id }
  );
  assert.equal(g4.etapeActuelle, 4);
  assert.equal(g4.actionType, 'OPEN_FINANCES_ENC');

  // 5. Ready to execute -> launch execution
  const orderReady = {
    ...orderBase,
    statut: 'PRÊTE À EXÉCUTER' as const,
    montantEncaisse: 1000000,
    jalons: orderBase.jalons.map((j) => ({ ...j, statut: 'VALIDE' as const })),
  };
  const g5 = getWorkflowGuidance(
    { clients: [client], orders: [orderReady], documents: [] },
    directriceUser,
    { activeModule: 'commandes', selectedOrderId: orderReady.id }
  );
  assert.equal(g5.etapeActuelle, 5);
  assert.equal(g5.actionType, 'LAUNCH_EXECUTION');

  // 6. All execution steps confirmed -> À CONFIRMER -> quality control confirmation
  const orderToConfirm = {
    ...orderReady,
    statut: 'À CONFIRMER' as const,
    etapesExecution: [{ id: 'EX-1', libelle: 'BAT', confirme: true }],
  };
  const g6 = getWorkflowGuidance(
    { clients: [client], orders: [orderToConfirm], documents: [] },
    directriceUser,
    { activeModule: 'commandes', selectedOrderId: orderToConfirm.id }
  );
  assert.equal(g6.etapeActuelle, 6);
  assert.equal(g6.actionType, 'CONFIRM_QUALITY');
});

test('getWorkflowGuidance enforces RLS for executant (no out-of-pole or GNF leak) and RH guidance', () => {
  const client = { id: 'CLI-01', raisonSociale: 'Test SA' } as Client;
  const orderOtherPole = {
    id: 'CMD-2026-0099',
    titre: 'Site Web',
    clientId: 'CLI-01',
    clientNom: 'Test SA',
    poleId: 'web',
    executantAssigne: 'Mariama',
    statut: 'EN VALIDATION',
    phase: 3,
    montantDevis: 15000000,
    remisePourcent: 0,
    remiseValideeDirectrice: true,
    montantEncaisse: 0,
    acompteExigePourcent: 50,
    derogationActive: false,
    fichiersDrive: [],
    jalons: [
      { code: 'J1', intitule: 'Prop', obligatoire: true, masque: false, statut: 'VALIDE', driveSubfolder: '02_J1_PROPPOSITION' },
      { code: 'J2', intitule: 'Fact', obligatoire: true, masque: false, statut: 'VALIDE', driveSubfolder: '03_J2_FACTURES' },
      { code: 'J4', intitule: 'Paie', obligatoire: true, masque: false, statut: 'A_FAIRE', driveSubfolder: '05_J4_PAIEMENTS' },
    ],
    etapesExecution: [],
  } as unknown as Order;

  const orderMyPole = {
    ...orderOtherPole,
    id: 'CMD-2026-0100',
    titre: 'Impression Bâches',
    poleId: 'impression',
    executantAssigne: 'Ibrahima Sow',
  } as unknown as Order;

  const executantUser: UserAccount = {
    ...directriceUser,
    nom: 'Ibrahima Sow',
    role: 'executant',
    roleLabel: 'Exécutant',
    pole: 'impression',
  };

  // Out-of-pole only -> must not leak CMD-2026-0099
  const gHidden = getWorkflowGuidance(
    { clients: [client], orders: [orderOtherPole], documents: [] },
    executantUser
  );
  assert.equal(gHidden.targetOrderId, undefined);
  assert.equal(gHidden.actionType, 'SWITCH_TO_MODULE');
  assert.ok(!gHidden.titre.includes('15 000 000'));

  // Assigned pole order awaiting J4 -> must not show GNF amounts to executant
  const gAssigned = getWorkflowGuidance(
    { clients: [client], orders: [orderOtherPole, orderMyPole], documents: [] },
    executantUser
  );
  assert.equal(gAssigned.targetOrderId, 'CMD-2026-0100');
  assert.ok(!gAssigned.titre.includes('GNF'));
  assert.ok(!gAssigned.explicationSimple.includes('GNF'));

  // RH role -> dedicated RH guidance, no order workflow
  const rhUser: UserAccount = {
    ...directriceUser,
    nom: 'Mariam Bah',
    role: 'rh',
    roleLabel: 'Responsable RH',
  };
  const gRh = getWorkflowGuidance(
    { clients: [client], orders: [orderMyPole], documents: [] },
    rhUser
  );
  assert.equal(gRh.targetModule, 'rh');
  assert.equal(gRh.targetOrderId, undefined);
});

test('buildPriorityFeed places Approuvée Directrice expenses in DANS_LES_TEMPS and excludes Payée', () => {
  const refDate = new Date(2026, 11, 6);
  const snapshot: PriorityStateSnapshot = {
    ...emptySnapshot,
    depenses: [
      {
        id: 'DEP-1',
        categorie: 'Générale ponctuelle',
        poste: 'Loyer validé compta',
        fournisseur: 'Bailleur',
        montantEstime: 1000000,
        montantReel: 1000000,
        date: '06/12/2026',
        statut: 'Validée Comptabilité',
        factureRef: 'F1',
        demandeur: 'Comptable',
      },
      {
        id: 'DEP-2',
        categorie: 'Générale ponctuelle',
        poste: 'Papeterie à décaisser',
        fournisseur: 'Librairie',
        montantEstime: 250000,
        montantReel: 250000,
        date: '06/12/2026',
        statut: 'Approuvée Directrice',
        factureRef: 'F2',
        demandeur: 'Assistante',
      },
      {
        id: 'DEP-3',
        categorie: 'Générale ponctuelle',
        poste: 'Frais payés',
        fournisseur: 'Total',
        montantEstime: 150000,
        montantReel: 150000,
        date: '06/12/2026',
        statut: 'Payée',
        factureRef: 'F3',
        demandeur: 'Comptable',
      },
    ],
  };

  const feed = buildPriorityFeed(snapshot, directriceUser, refDate);
  const d1 = feed.items.find((i) => i.id === 'PRIO-DEP-DEP-1');
  const d2 = feed.items.find((i) => i.id === 'PRIO-DEP-DEP-2');
  const d3 = feed.items.find((i) => i.id === 'PRIO-DEP-DEP-3');

  assert.equal(d1?.tier, 'URGENT');
  assert.equal(d2?.tier, 'DANS_LES_TEMPS');
  assert.equal(d3, undefined);
});
