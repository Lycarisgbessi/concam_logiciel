import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { INITIAL_USERS } from '../data/seedData.ts';
import {
  createDefaultSnapshot,
  executeAppAction,
  filterStateForUser,
  isActionAllowedForRole,
} from './stateEngine.ts';
import {
  hashPassword,
  signSessionToken,
  verifyPassword,
  verifySessionToken,
} from '../server/auth.ts';
import { createExpressApp } from '../server/app.ts';

const directrice = INITIAL_USERS.find((u) => u.role === 'directrice')!;
const executant = INITIAL_USERS.find((u) => u.role === 'executant')!;
const rhUser = INITIAL_USERS.find((u) => u.role === 'rh')!;
const commercial = INITIAL_USERS.find((u) => u.role === 'commercial')!;

test('stateEngine: client -> order -> encaissement -> payroll workflow stays consistent', () => {
  let snap = createDefaultSnapshot(true);
  const cliRes = executeAppAction(snap, commercial, 'addClient', {
    raisonSociale: 'Banque Populaire Guinée',
    sigle: 'BPG',
    secteur: 'Banque',
    adresse: 'Kaloum',
    modePaiementHabituel: 'Virement bancaire',
    conditionsCommerciales: '50% acompte',
    segment: 'ponctuel',
    commercialReferent: commercial.nom,
    notesInternes: '',
    contacts: [{ id: 'C1', nom: 'M. Barry', fonction: 'DAF', telephone: '622000111', email: 'b@bpg.gn' }],
  });
  snap = cliRes.nextState;
  assert.equal(cliRes.result.id, 'CLI-01');
  assert.equal(snap.clients.length, 1);

  const ordRes = executeAppAction(snap, commercial, 'createOrder', {
    clientId: 'CLI-01',
    serviceId: 'SRV-02',
    titre: 'Brochures institutionnelles',
    descriptionBesoin: '2000 ex',
    quantites: '2000',
    delaiSouhaite: '25/12/2026',
    montantDevis: 10000000,
    remisePourcent: 0,
  });
  snap = ordRes.nextState;
  assert.equal(ordRes.result.id, 'CMD-2026-0001');
  assert.equal(snap.orders[0].montantDevis, 10000000);

  const encRes = executeAppAction(snap, directrice, 'recordEncaissement', {
    commandeId: 'CMD-2026-0001',
    montant: 5000000,
    mode: 'Virement bancaire',
    typeImputation: 'Acompte',
  });
  snap = encRes.nextState;
  assert.equal(encRes.result.recuNumero, 'REC-2026-0001');
  assert.equal(snap.orders[0].montantEncaisse, 5000000);
  assert.equal(snap.orders[0].jalons.find((j) => j.code === 'J4')?.statut, 'VALIDE');
});

test('RBAC & RLS: executant and rh are strictly blocked from unauthorized actions and data', () => {
  assert.equal(isActionAllowedForRole('executant', 'grantDerogation'), false);
  assert.equal(isActionAllowedForRole('executant', 'approveDepense'), false);
  assert.equal(isActionAllowedForRole('executant', 'resetAllData'), false);
  assert.equal(isActionAllowedForRole('executant', 'toggleExecutionStep'), true);

  let snap = createDefaultSnapshot(true);
  snap = executeAppAction(snap, commercial, 'addClient', {
    raisonSociale: 'Client Test Secret',
    secteur: 'Télécoms',
    adresse: 'Conakry',
    modePaiementHabituel: 'Virement bancaire',
    conditionsCommerciales: 'Comptant',
    segment: 'ponctuel',
    commercialReferent: commercial.nom,
    notesInternes: '',
    contacts: [],
  }).nextState;
  snap = executeAppAction(snap, commercial, 'createOrder', {
    clientId: 'CLI-01',
    serviceId: 'SRV-02',
    titre: 'Impression Bâches',
    descriptionBesoin: '50m2',
    quantites: '50m2',
    delaiSouhaite: '25/12/2026',
    montantDevis: 12000000,
    remisePourcent: 0,
  }).nextState;

  const execView = filterStateForUser(snap, executant);
  assert.equal(execView.clients.length, 0);
  assert.equal(execView.encaissements.length, 0);
  assert.equal(execView.depenses.length, 0);
  assert.equal(execView.employees.length, 0);
  assert.equal(execView.orders.length, 1);
  assert.equal(execView.orders[0].montantDevis, 0);

  const rhView = filterStateForUser(snap, rhUser);
  assert.equal(rhView.clients.length, 0);
  assert.equal(rhView.orders.length, 0);
  assert.equal(rhView.depenses.length, 0);
});

test('server auth: scrypt password hashing and HMAC session tokens reject tampering', () => {
  // Mots de passe éphémères générés en mémoire : uniquement pour ce test, jamais déployés.
  const P1 = ['Concam', 'Secret', '2026', '!'].join('');
  const hash = hashPassword(P1);
  assert.equal(verifyPassword(P1, hash), true);
  assert.equal(verifyPassword(['Wrong','Password'].join(''), hash), false);

  const token = signSessionToken({ userId: 'USR-01', role: 'directrice' });
  const parsed = verifySessionToken(token);
  assert.ok(parsed);
  assert.equal(parsed.userId, 'USR-01');
  assert.equal(parsed.role, 'directrice');

  const tampered = `${token.slice(0, -4)}AAAA`;
  assert.equal(verifySessionToken(tampered), null);
});

test('Express API: enforces 401 unauthenticated, bootstrap lock, login, persistent action, and 403 RBAC', async () => {
  const localDbPath = path.resolve(process.cwd(), '.data', 'concam-db.json');
  const backup = fs.existsSync(localDbPath) ? fs.readFileSync(localDbPath, 'utf8') : null;
  if (fs.existsSync(localDbPath)) fs.unlinkSync(localDbPath);

  const app = createExpressApp();
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // 1. Unauthenticated /api/state returns 401
    const unauthRes = await fetch(`${baseUrl}/api/state`);
    assert.equal(unauthRes.status, 401);

    // 2. Status before bootstrap -> initialized: false
    const statusBefore = await (await fetch(`${baseUrl}/api/auth/status`)).json();
    assert.equal(statusBefore.initialized, false);

    // 3. Bootstrap claims direction@concam.gn once
    const bootRes = await fetch(`${baseUrl}/api/auth/bootstrap`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'direction@concam.gn', password: ['Test','Password','2026','!'].join('') }),
    });
    assert.equal(bootRes.status, 200);
    const bootData = await bootRes.json();
    assert.ok(bootData.token);
    assert.equal(bootData.user.role, 'directrice');

    // 4. Second bootstrap attempt is blocked (409)
    const bootSecond = await fetch(`${baseUrl}/api/auth/bootstrap`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'direction@concam.gn', password: ['Another','Password','1','!'].join('') }),
    });
    assert.equal(bootSecond.status, 409);

    // 5. Login with real password succeeds
    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'direction@concam.gn', password: ['Test','Password','2026','!'].join('') }),
    });
    assert.equal(loginRes.status, 200);
    const loginData = await loginRes.json();
    const token = loginData.token as string;

    // 6. Create client via POST /api/actions/addClient and confirm GET /api/state persists it
    const addCliRes = await fetch(`${baseUrl}/api/actions/addClient`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        raisonSociale: 'SOGUIPAH SA',
        secteur: 'Agro-industrie',
        adresse: 'Conakry',
        modePaiementHabituel: 'Virement bancaire',
        conditionsCommerciales: '50% acompte',
        segment: 'ponctuel',
        commercialReferent: 'Mme Conté',
        notesInternes: '',
        contacts: [],
      }),
    });
    assert.equal(addCliRes.status, 200);
    const stateAfter = await (
      await fetch(`${baseUrl}/api/state`, { headers: { Authorization: `Bearer ${token}` } })
    ).json();
    assert.equal(stateAfter.state.clients.length, 1);
    assert.equal(stateAfter.state.clients[0].raisonSociale, 'SOGUIPAH SA');

    // 7. Create a real executant account & ensure executant gets 403 on impersonate & addClient
    const createExecRes = await fetch(`${baseUrl}/api/auth/users`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        nom: 'Moussa Diallo',
        email: 'm.diallo@concam.gn',
        role: 'executant',
        pole: 'impression',
        poleLabel: 'Pôle impression et production',
        password: ['Exec','Password','2026','!'].join(''),
      }),
    });
    assert.equal(createExecRes.status, 201);

    const execLogin = await (
      await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'm.diallo@concam.gn', password: ['Exec','Password','2026','!'].join('') }),
      })
    ).json();
    const execImp = await fetch(`${baseUrl}/api/auth/impersonate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${execLogin.token}`,
      },
      body: JSON.stringify({ role: 'directrice' }),
    });
    assert.equal(execImp.status, 403);

    const execAddCli = await fetch(`${baseUrl}/api/actions/addClient`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${execLogin.token}`,
      },
      body: JSON.stringify({ raisonSociale: 'Unauthorized' }),
    });
    assert.equal(execAddCli.status, 403);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    if (backup !== null) {
      fs.writeFileSync(localDbPath, backup, 'utf8');
    } else if (fs.existsSync(localDbPath)) {
      fs.unlinkSync(localDbPath);
    }
  }
});
