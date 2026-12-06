import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyScopeOrAmountModificationV5,
  areRequiredJalonsValidated,
  buildNormalizedDriveFileName,
  calculateExecutionRate,
  calculateProjectMargin,
  canStartExecution,
  checkClosureReadiness,
  checkInvoiceQuoteCoherence,
  computeDispatchedProjectFinance,
  computeGlobalFinanceSummary,
  computeHTFromTTC,
  filterOrdersByRLS,
  findPotentialClientDuplicates,
  formatGNF,
  generateTransactionReference,
  getAccessibleModulesForRole,
  getDaysUntilDate,
  getDriveSubfolderForDocumentType,
  getNextSequentialCode,
  normalizeEvenAllocations,
  parseFrenchDate,
  validateInventoryCounts,
  validateJ4DepositRequirement,
} from './businessRules';
import type { Client, Depense, Employee, Encaissement, JalonItem, Order, ProviderMission, RecurringChargeTemplate, UserAccount } from '../types/concam';

test('formatGNF formats amounts with space thousand separators and zero decimals', () => {
  assert.equal(formatGNF(24500000), '24 500 000 GNF');
  assert.equal(formatGNF(425000), '425 000 GNF');
  assert.equal(formatGNF(0), '0 GNF');
});

test('Règle V1 & V2: canStartExecution requires all non-masked required jalons or an active derogation', () => {
  const jalonsIncomplete: JalonItem[] = [
    { code: 'J1', intitule: 'Proposition', obligatoire: true, masque: false, statut: 'VALIDE', driveSubfolder: '02_J1_PROPPOSITION' },
    { code: 'J3', intitule: 'Bon de commande', obligatoire: false, masque: true, statut: 'MASQUE', driveSubfolder: '04_J3_BONS_COMMANDE' },
    { code: 'J4', intitule: 'Paiement reçu', obligatoire: true, masque: false, statut: 'EN_ATTENTE', driveSubfolder: '05_J4_PAIEMENTS' },
  ];
  assert.equal(areRequiredJalonsValidated(jalonsIncomplete), false);
  assert.equal(canStartExecution({ jalons: jalonsIncomplete, derogationActive: false }), false);
  assert.equal(canStartExecution({ jalons: jalonsIncomplete, derogationActive: true }), true);

  const jalonsComplete = jalonsIncomplete.map((j) =>
    j.code === 'J4' ? { ...j, statut: 'VALIDE' as const } : j
  );
  assert.equal(areRequiredJalonsValidated(jalonsComplete), true);
  assert.equal(canStartExecution({ jalons: jalonsComplete, derogationActive: false }), true);
});

test('Règle V3: validateJ4DepositRequirement enforces required deposit percentage', () => {
  const fail = validateJ4DepositRequirement(24500000, 0, 10000000, 60);
  assert.equal(fail.valid, false);
  assert.equal(fail.acompteRequis, 14700000);

  const pass = validateJ4DepositRequirement(850000, 10, 382500, 50);
  assert.equal(pass.valid, true);
  assert.equal(pass.montantNet, 765000);
  assert.equal(pass.acompteRequis, 382500);
});

test('Règle V4 & V5: invoice coherence and resetting financial jalons after scope edit', () => {
  const blockedDiscount = checkInvoiceQuoteCoherence(850000, 10, false, 765000);
  assert.equal(blockedDiscount.coherent, false);

  const validAfterApproval = checkInvoiceQuoteCoherence(850000, 10, true, 765000);
  assert.equal(validAfterApproval.coherent, true);

  const overBilled = checkInvoiceQuoteCoherence(850000, 0, true, 900000);
  assert.equal(overBilled.coherent, false);

  const jalons: JalonItem[] = [
    { code: 'J1', intitule: 'Proposition', obligatoire: true, masque: false, statut: 'VALIDE', driveSubfolder: '02_J1_PROPPOSITION' },
    { code: 'J2', intitule: 'Facture', obligatoire: true, masque: false, statut: 'VALIDE', driveSubfolder: '03_J2_FACTURES' },
    { code: 'J4', intitule: 'Paiement', obligatoire: true, masque: false, statut: 'VALIDE', driveSubfolder: '05_J4_PAIEMENTS' },
  ];
  const reset = applyScopeOrAmountModificationV5(jalons);
  assert.equal(reset.find((j) => j.code === 'J1')?.statut, 'VALIDE');
  assert.equal(reset.find((j) => j.code === 'J2')?.statut, 'A_REVALIDER');
  assert.equal(reset.find((j) => j.code === 'J4')?.statut, 'A_REVALIDER');
});

test('Execution rate and project margin match CU-03 numbers', () => {
  const rate = calculateExecutionRate([
    { id: '1', libelle: 'Maquette', confirme: true },
    { id: '2', libelle: 'Tirage', confirme: true },
    { id: '3', libelle: 'Finition', confirme: false },
    { id: '4', libelle: 'Contrôle', confirme: false },
  ]);
  assert.equal(rate, 50);

  const margin = calculateProjectMargin({
    montantFacture: 24500000,
    montantDevis: 24500000,
    remisePourcent: 0,
    depensesEngagees: 12300000,
    coutMatiere: 1300000,
  });
  assert.equal(margin.coutTotal, 13600000);
  assert.equal(margin.margeBrute, 10900000);
});

test('Drive normalized file naming & duplicate client detection', () => {
  assert.equal(
    buildNormalizedDriveFileName('Facture', 'FAC-2026-0031', '2026-12-06T10:00:00Z'),
    'FACTURE_FAC-2026-0031_2026-12-06.pdf'
  );

  const clients: Client[] = [
    {
      id: 'CLI-1',
      codeDrive: 'CLIENT_0001_ECOBANK',
      raisonSociale: 'ECOBANK Guinée SA',
      secteur: 'Banque',
      adresse: 'Kaloum, Conakry',
      modePaiementHabituel: 'Virement bancaire',
      conditionsCommerciales: '30 jours',
      segment: 'recurrent',
      commercialReferent: 'Mamadou Diallo',
      notesInternes: '',
      contacts: [{ id: 'c1', nom: 'Aïssatou Barry', fonction: 'DirCom', telephone: '+224 622 45 89 10', email: 'abarry@ecobank.com' }],
      relances: [],
      createdAt: '01/02/2026',
    },
  ];
  assert.equal(findPotentialClientDuplicates(clients, 'Ecobank', '').length, 1);
  assert.equal(findPotentialClientDuplicates(clients, 'Nouvelle Société', '622458910').length, 1);
  assert.equal(findPotentialClientDuplicates(clients, 'SOGUIPAH', '620000000').length, 0);
});

test('RLS filters orders by pole for chef_pole and executant', () => {
  const sampleOrders = [
    { id: 'CMD-1', poleId: 'impression', statut: 'EN EXÉCUTION', executantAssigne: 'Ibrahima Sow' },
    { id: 'CMD-2', poleId: 'evenementiel', statut: 'EN EXÉCUTION', executantAssigne: 'Mariama Camara' },
  ] as Order[];

  const chefImpression: UserAccount = {
    id: 'u1',
    nom: 'Sékou Touré',
    email: 'impression@concam.gn',
    role: 'chef_pole',
    roleLabel: 'Chef de pôle Impression',
    pole: 'impression',
    actif: true,
    mfaActive: false,
    derniereConnexion: '06/12/2026',
    appareil: 'PC',
    initials: 'ST',
  };
  assert.equal(filterOrdersByRLS(sampleOrders, chefImpression).length, 1);
  assert.equal(filterOrdersByRLS(sampleOrders, chefImpression)[0].id, 'CMD-1');
});

test('Closure readiness blocks incomplete orders', () => {
  const order = {
    id: 'CMD-1',
    montantDevis: 1000000,
    remisePourcent: 0,
    montantEncaisse: 500000,
    derogationActive: false,
    jalons: [{ code: 'J1', intitule: 'Prop', obligatoire: true, masque: false, statut: 'VALIDE', driveSubfolder: '02_J1_PROPPOSITION' }],
    etapesExecution: [{ id: '1', libelle: 'Étape 1', confirme: true }],
    fichiersDrive: [],
  } as unknown as Order;

  const check = checkClosureReadiness(order);
  assert.equal(check.ready, false);
  assert.equal(check.missingItems.length, 2);
});

test('DOC-01 & DOC-02: sequential numbering avoids gaps/collisions and routes to right Drive subfolder', () => {
  assert.equal(
    getNextSequentialCode('CMD-2026-', ['CMD-2026-0042', 'CMD-2026-0094', 'CMD-2026-0088']),
    'CMD-2026-0095'
  );
  assert.equal(
    getNextSequentialCode('REC-2026-', ['REC-2026-0028', 'REC-2026-0050']),
    'REC-2026-0051'
  );
  assert.equal(
    getNextSequentialCode('FAC-2026-', ['FAC-2026-0031', 'FAC-2026-0061']),
    'FAC-2026-0062'
  );
  assert.equal(getDriveSubfolderForDocumentType('DEVIS'), '02_J1_PROPPOSITION');
  assert.equal(getDriveSubfolderForDocumentType('FACTURE'), '03_J2_FACTURES');
  assert.equal(getDriveSubfolderForDocumentType('RECU'), '05_J4_PAIEMENTS');
  assert.equal(getDriveSubfolderForDocumentType('CONTRAT'), '06_J5_CONTRATS');
  assert.equal(getDriveSubfolderForDocumentType('BON_LIVRAISON'), '10_LIVRAISON_CLOTURE');
});

test('STK-03 & RBAC Tableau 7: inventory variance requires motif and executant RLS blocks out-of-pole', () => {
  const lines = [
    {
      articleId: 'STK-01',
      designation: 'Carton 350g',
      unite: 'feuille',
      quantiteTheorique: 100,
      quantitePhysique: 100,
      ecart: 0,
    },
  ];
  const invalid = validateInventoryCounts(lines, { 'STK-01': { physique: 95, motif: '   ' } });
  assert.equal(invalid.valid, false);
  assert.deepEqual(invalid.missingDesignations, ['Carton 350g']);

  const valid = validateInventoryCounts(lines, { 'STK-01': { physique: 95, motif: 'Gâche calage' } });
  assert.equal(valid.valid, true);

  assert.equal(getAccessibleModulesForRole('comptabilite').includes('rh'), true);
  assert.equal(getAccessibleModulesForRole('commercial').includes('assistante'), true);

  const executant: UserAccount = {
    id: 'u-ex',
    nom: 'Ibrahima Sory Sow',
    email: 'isow@concam.gn',
    role: 'executant',
    roleLabel: 'Exécutant',
    pole: 'impression',
    actif: true,
    mfaActive: false,
    derniereConnexion: '06/12/2026',
    appareil: 'Mobile',
    initials: 'IS',
  };
  const filtered = filterOrdersByRLS(
    [
      { id: 'CMD-1', poleId: 'impression', statut: 'EN EXÉCUTION', executantAssigne: 'Ibrahima Sory Sow' } as Order,
      { id: 'CMD-2', poleId: 'evenementiel', statut: 'EN EXÉCUTION', executantAssigne: 'Autre' } as Order,
    ],
    executant
  );
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].id, 'CMD-1');
});

test('parseFrenchDate, getDaysUntilDate & generateTransactionReference handle dates and sequential payment codes', () => {
  const parsed = parseFrenchDate('06/12/2026');
  assert.ok(parsed);
  assert.equal(parsed?.getFullYear(), 2026);
  assert.equal(parsed?.getMonth(), 11);
  assert.equal(parsed?.getDate(), 6);
  assert.equal(parseFrenchDate('invalid'), null);

  const refDate = new Date(2026, 11, 6);
  assert.equal(getDaysUntilDate('04/12/2026', refDate), -2);
  assert.equal(getDaysUntilDate('06/12/2026', refDate), 0);
  assert.equal(getDaysUntilDate('10/12/2026', refDate), 4);
  assert.equal(getDaysUntilDate('20/12/2026', refDate), 14);

  const ref1 = generateTransactionReference('Orange Money', [], refDate);
  assert.equal(ref1, 'OM-20261206-0001');
  const ref2 = generateTransactionReference('Orange Money', [ref1], refDate);
  assert.equal(ref2, 'OM-20261206-0002');
  const refMomo = generateTransactionReference('MTN MoMo', [ref1, ref2], refDate);
  assert.equal(refMomo, 'MOMO-20261206-0001');
  const refCash = generateTransactionReference('Espèces', [], refDate);
  assert.equal(refCash, 'CAISSE-20261206-0001');
});

test('Multi-project expense dispatching and global finance summary compute exact costs & margins', () => {
  const o1 = {
    id: 'CMD-1',
    montantDevis: 5000000,
    remisePourcent: 0,
    montantFacture: 5000000,
    montantEncaisse: 5000000,
    coutMatiere: 300000,
    statut: 'EN EXÉCUTION',
  } as Order;
  const o2 = {
    id: 'CMD-2',
    montantDevis: 3000000,
    remisePourcent: 0,
    montantFacture: 0,
    montantEncaisse: 1500000,
    coutMatiere: 0,
    statut: 'EN VALIDATION',
  } as Order;

  const even = normalizeEvenAllocations(['CMD-1', 'CMD-2'], 1000001);
  assert.equal(even[0].montant, 500001);
  assert.equal(even[1].montant, 500000);

  const depenses: Depense[] = [
    {
      id: 'D1',
      categorie: 'Projet',
      nature: 'PROJET',
      sousCategorie: 'Sous-traitance impression & finition',
      poste: 'Lot bâches partagé',
      allocations: [
        { commandeId: 'CMD-1', montant: 600000, pourcentage: 60 },
        { commandeId: 'CMD-2', montant: 400000, pourcentage: 40 },
      ],
      fournisseur: 'Imprimerie Kaloum',
      montantEstime: 1000000,
      montantReel: 1000000,
      date: '06/12/2026',
      statut: 'Payée',
      factureRef: 'FAC-IMP-01',
      demandeur: 'Directrice',
    },
    {
      id: 'D2',
      categorie: 'Générale ponctuelle',
      nature: 'MASSE_SALARIALE',
      sousCategorie: 'Salaires nets mensuels',
      poste: 'Paie décembre',
      fournisseur: 'Personnel CONCAM',
      montantEstime: 4000000,
      montantReel: 4000000,
      date: '06/12/2026',
      statut: 'Payée',
      factureRef: 'PAIE-2026-12',
      demandeur: 'Directrice',
    },
    {
      id: 'D3',
      categorie: 'Générale ponctuelle',
      nature: 'PRESTATAIRE_PONCTUEL',
      sousCategorie: 'Maintenance informatique & réseau',
      poste: 'Maintenance réseau',
      fournisseur: 'IT Conakry',
      montantEstime: 250000,
      montantReel: 250000,
      date: '06/12/2026',
      statut: 'Approuvée Directrice',
      factureRef: 'FAC-IT-02',
      demandeur: 'Directrice',
    },
    {
      id: 'D4',
      categorie: 'Projet',
      nature: 'PROJET',
      poste: 'Transport en attente',
      commandeId: 'CMD-1',
      fournisseur: 'Taxi',
      montantEstime: 100000,
      montantReel: 100000,
      date: '06/12/2026',
      statut: 'Demandée',
      factureRef: 'FAC-T-01',
      demandeur: 'Comptabilité',
    },
  ];

  const missions: ProviderMission[] = [
    {
      id: 'M1',
      prestataireId: 'PRV-1',
      prestataireNom: 'Studio Son',
      commandeId: 'CMD-1',
      intitule: 'Captation',
      montantNegocie: 500000,
      deadline: '10/12/2026',
      statut: 'VALIDÉE',
      valideeParDirectrice: true,
    },
  ];

  const p1 = computeDispatchedProjectFinance(o1, depenses, missions);
  assert.equal(p1.depensesDirectesEtDispatchees, 600000);
  assert.equal(p1.depensesEnAttente, 100000);
  assert.equal(p1.coutMissionsExternes, 500000);
  assert.equal(p1.coutMatiereStock, 300000);
  assert.equal(p1.coutTotal, 1400000);
  assert.equal(p1.margeBrute, 3600000);

  const p2 = computeDispatchedProjectFinance(o2, depenses, missions);
  assert.equal(p2.depensesDirectesEtDispatchees, 400000);
  assert.equal(p2.margeBrute, 2600000);

  const recurringCharges: RecurringChargeTemplate[] = [
    {
      id: 'REC-1',
      poste: 'Loyer Kaloum',
      periodicite: 'Mensuelle',
      montantPrevisionnel: 2000000,
      fournisseur: 'Bailleur',
      modePaiement: 'Virement bancaire',
      pieceAttendue: 'Quittance',
      payeCeMois: true,
      montantPayeCeMois: 2000000,
    },
  ];
  const employees: Employee[] = [
    {
      id: 'EMP-1',
      codeDrive: 'EMP_0001',
      nom: 'Amina',
      poste: 'Graphiste',
      poleId: 'creation',
      poleLabel: 'Création',
      typeContrat: 'CDI',
      dateEntree: '01/01/2026',
      salaireBaseGNF: 3500000,
      primesMoisGNF: 500000,
      avancesMoisGNF: 0,
      presenceStatut: 'Présent',
      piecesDossier: [],
      actif: true,
    },
  ];
  const encaissements: Encaissement[] = [
    {
      id: 'E1',
      commandeId: 'CMD-1',
      clientNom: 'Client A',
      date: '06/12/2026',
      montant: 5000000,
      mode: 'Orange Money',
      referenceTransaction: 'OM-20261206-0001',
      recuNumero: 'REC-2026-0001',
      justificatifNom: '',
      typeImputation: 'Solde',
      enregistrePar: 'Fatou',
    },
    {
      id: 'E2',
      commandeId: 'CMD-2',
      clientNom: 'Client A',
      date: '06/12/2026',
      montant: 1500000,
      mode: 'Espèces',
      referenceTransaction: 'CAISSE-20261206-0001',
      recuNumero: 'REC-2026-0002',
      justificatifNom: '',
      typeImputation: 'Acompte',
      enregistrePar: 'Fatou',
    },
  ];

  const summary = computeGlobalFinanceSummary({
    orders: [o1, o2],
    encaissements,
    depenses,
    recurringCharges,
    employees,
    missions,
  });

  assert.equal(summary.totalEntrees, 6500000);
  assert.equal(summary.caisseEspeces, 1500000);
  assert.equal(summary.totalResteAEncaisser, 1500000);
  assert.equal(summary.totalChargesRecurrentesPayees, 2000000);
  assert.equal(summary.totalMasseSalarialeVersee, 4000000);
  assert.equal(summary.masseSalarialePrevueMois, 4000000);
  assert.equal(summary.totalPrestatairesPonctuelsHorsProjet, 250000);
  assert.equal(summary.totalCoutsProjets, 1800000); // 1M depenses + 500k missions + 300k matiere
  assert.equal(summary.totalDepensesEnAttenteValidation, 100000);
  assert.equal(summary.totalSortiesValidees, 8050000);
  assert.equal(summary.soldeNetTresorerie, -1550000);
  assert.equal(summary.margeBruteCumuleeProjets, 6200000);
});

test('computeHTFromTTC avoids overshoot and matches exact TTC when integer HT exists', () => {
  const exactTargets = [22500000, 15000000, 765000, 1000000, 24500000];
  for (const targetTTC of exactTargets) {
    const ht18 = computeHTFromTTC(targetTTC, 18);
    assert.equal(Math.round(ht18 * 1.18), targetTTC, `18% round-trip failed for ${targetTTC}`);

    const ht0 = computeHTFromTTC(targetTTC, 0);
    assert.equal(ht0, targetTTC, `0% round-trip failed for ${targetTTC}`);
  }

  // Discrete skip case (324152*1.18=382499, 324153*1.18=382501): must never exceed 382500 (Règle V4)
  const htEdge = computeHTFromTTC(382500, 18);
  const ttcEdge = Math.round(htEdge * 1.18);
  assert.ok(ttcEdge <= 382500 && ttcEdge >= 382499);
});
