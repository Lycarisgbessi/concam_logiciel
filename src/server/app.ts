import express from 'express';
import {
  createAuthMiddleware,
  hashPassword,
  safeCompareSecret,
  signSessionToken,
  verifyPassword,
  type AuthenticatedRequest,
} from './auth.ts';
import { storage } from './storage.ts';
import { isDatabaseConfigured, getDb } from '../db/index.ts';
import { systemSettingsTable } from '../db/schema.ts';
import { eq } from 'drizzle-orm';
import { SITES_MEDIA, nomSite } from '../config/sitesMedia.ts';
import type { UniteId, UserAccount } from '../types/concam.ts';
import {
  getSmtpConfig,
  saveSmtpConfig,
  masquerConfig,
  envoyerEmailAvecPieceJointe,
  type SmtpConfig,
} from './mailer.ts';
import {
  filterStateForUser,
  isActionAllowedForRole,
  type AppActionName,
} from '../utils/stateEngine.ts';
import type { PoleId, UserRole } from '../types/concam.ts';

const VALID_ACTIONS = new Set<string>([
  'purgeDriveDrafts',
  'toggleUserStatus',
  'toggleUserMfa',
  'addClient',
  'mergeClientDuplicate',
  'updateProspectStatus',
  'logClientRelance',
  'createOrder',
  'assignOrderExecution',
  'validateJalon',
  'launchExecution',
  'grantDerogation',
  'toggleExecutionStep',
  'addExecutionStep',
  'confirmQualityAndDelivery',
  'addRevisionToOrder',
  'updateOrderAmountWithV5',
  'closeOrder',
  'cancelOrLoseOrder',
  'addPostClosureFollowup',
  'uploadDrivePiece',
  'handleApprovalDecision',
  'recordEncaissement',
  'createDepense',
  'approveDepense',
  'dispatchDepenseToProjects',
  'payMonthlyPayroll',
  'payRecurringCharge',
  'addRecurringCharge',
  'loadDefaultRecurringPresets',
  'createCommercialDoc',
  'updateDocumentStatus',
  'relanceDocument',
  'addStockArticle',
  'recordStockMovement',
  'generateInventorySession',
  'submitInventoryCount',
  'validateInventorySession',
  'addEmployee',
  'addProvider',
  'createProviderMission',
  'advanceMissionStatus',
  'updateEmployeePresence',
  'generateEmployeeContract',
  'addDelegatedTask',
  'updateTaskStatus',
  'addAgendaEvent',
  'addMailRecord',
  'toggleMailStatus',
  'addReservation',
  'addServiceFamily',
  'deleteClient',
  'deleteOrder',
  'deleteDocument',
  'deleteTask',
  'restoreTrashItem',
  // ═══ Compartiments — unités opérationnelles ═══
  'addCaisseMouvement',
  'addMediaParution',
  'advanceMediaParution',
  'addMediaVente',
  'addNettoyageMission',
  'advanceNettoyageMission',
  'addEquipement',
  'reformerEquipement',
  'addCatalogueItem',
  'addVlxTransaction',
  'returnLocation',
  'addUniteProjet',
  'updateUniteProjet',
  'sendMessage',
  'markMessageRead',
  'sendDocumentByEmail',
  'convertirCommandeWeb',
  'archiverCommandeWeb',
  'ingestWebStats',
  'receiveWebOrder',
  'markAllNotificationsRead',
  'markNotificationRead',
  'resetAllData',
]);

const ROLE_LABELS: Record<UserRole, string> = {
  directrice: 'Directrice',
  administrateur: 'Administrateur',
  assistante: 'Assistante de direction',
  commercial: 'Commercial (Agence)',
  resp_agence: 'Responsable Agence de Communication',
  chef_pole: 'Responsable Unité de Production',
  executant: 'Opérateur de Production',
  comptabilite: 'Comptabilité (Agence)',
  rh: 'Ressources humaines (Agence)',
  resp_media: 'Responsable Unité Média-Presse',
  resp_nettoyage: 'Responsable Unité Nettoyage',
  resp_vente: 'Responsable Vente & Location',
  operateur: 'Opérateur d\'Unité',
};

export function createApiRouter() {
  const router = express.Router();
  const requireAuth = createAuthMiddleware(() => storage.getUsers());

  router.get('/health', (_req, res) => {
    res.json({
      ok: true,
      mode: isDatabaseConfigured() ? 'postgresql' : 'local',
      timestamp: new Date().toISOString(),
    });
  });

  router.get('/auth/status', async (_req, res) => {
    try {
      const status = await storage.getAuthStatus();
      const initialized = status.hasAnyPasswordHash || status.envPasscodeActive;
      res.json({
        initialized,
        envPasscodeActive: status.envPasscodeActive,
        agencyName: 'CONCAM SARL',
        suggestedAdminEmail: !initialized ? 'direction@concam.gn' : undefined,
      });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Erreur serveur' });
    }
  });

  router.post('/auth/bootstrap', async (req, res) => {
    try {
      const envPasscode = process.env.CONCAM_ADMIN_PASSCODE?.trim();
      if (envPasscode) {
        res.status(409).json({
          error: 'Un code d\'accès maître serveur est déjà configuré. Utilisez la connexion.',
        });
        return;
      }
      const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      if (!email || !password || password.length < 8) {
        res.status(400).json({
          error: 'Veuillez saisir un email valide et un mot de passe d\'au moins 8 caractères.',
        });
        return;
      }

      const hash = hashPassword(password);
      const claim = await storage.claimBootstrapPassword(email, hash);
      if (!claim.ok || !claim.user) {
        res.status(claim.status || 400).json({ error: claim.error || 'Configuration refusée.' });
        return;
      }

      const ua = typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : 'Navigateur Web';
      await storage.recordLogin(claim.user.id, ua.includes('Mobile') ? 'Mobile · Navigateur' : 'Poste Web');
      const token = signSessionToken({ userId: claim.user.id, role: claim.user.role });
      res.json({
        token,
        user: claim.user,
        effectiveUser: claim.user,
      });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Erreur lors de l\'activation.' });
    }
  });

  router.post('/auth/login', async (req, res) => {
    try {
      const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      if (!email || !password) {
        res.status(400).json({ error: 'Email et mot de passe requis.' });
        return;
      }

      const userRecord = await storage.getUserWithHashByEmail(email);
      if (!userRecord || !userRecord.actif) {
        res.status(401).json({ error: 'Identifiants invalides ou compte désactivé.' });
        return;
      }

      const envPasscode = process.env.CONCAM_ADMIN_PASSCODE?.trim();
      const matchesEnvPasscode =
        Boolean(envPasscode) &&
        (userRecord.role === 'directrice' || userRecord.role === 'administrateur') &&
        safeCompareSecret(password, envPasscode!);

      const matchesPasswordHash = verifyPassword(password, userRecord.passwordHash);

      if (!matchesEnvPasscode && !matchesPasswordHash) {
        res.status(401).json({ error: 'Identifiants incorrects.' });
        return;
      }

      const { passwordHash: _ignored, ...safeUser } = userRecord;
      const ua = typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : 'Navigateur Web';
      await storage.recordLogin(safeUser.id, ua.includes('Mobile') ? 'Mobile · Navigateur' : 'Poste Web');

      const token = signSessionToken({ userId: safeUser.id, role: safeUser.role });
      res.json({
        token,
        user: safeUser,
        effectiveUser: safeUser,
      });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Erreur d\'authentification.' });
    }
  });

  router.get('/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json({
      user: req.authUser,
      effectiveUser: req.effectiveUser,
    });
  });

  router.post('/auth/impersonate', requireAuth, async (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser!;
    if (authUser.role !== 'directrice' && authUser.role !== 'administrateur') {
      res.status(403).json({ error: 'Seule la Direction ou l\'Administrateur peut prévisualiser un autre profil RBAC.' });
      return;
    }
    const targetRole = req.body?.role as UserRole | undefined;
    if (!targetRole || !(targetRole in ROLE_LABELS)) {
      res.status(400).json({ error: 'Rôle cible invalide.' });
      return;
    }
    try {
      const snapshot = await storage.loadSnapshot();
      const targetUser = snapshot.users.find((u) => u.role === targetRole);
      if (!targetUser) {
        res.status(404).json({ error: 'Aucun compte associé à ce profil.' });
        return;
      }
      const token = signSessionToken({
        userId: authUser.id,
        role: authUser.role,
        effectiveRole: targetRole === authUser.role ? undefined : targetRole,
      });
      res.json({
        token,
        user: authUser,
        effectiveUser: targetUser,
        state: filterStateForUser(snapshot, targetUser),
      });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Erreur lors du changement de profil.' });
    }
  });

  router.post('/auth/users', requireAuth, async (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser!;
    if (authUser.role !== 'directrice' && authUser.role !== 'administrateur') {
      res.status(403).json({ error: 'Droits Direction ou Administrateur requis.' });
      return;
    }
    const nom = typeof req.body?.nom === 'string' ? req.body.nom.trim() : '';
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const role = req.body?.role as UserRole | undefined;
    const pole = (typeof req.body?.pole === 'string' && req.body.pole ? req.body.pole : undefined) as PoleId | undefined;
    const poleLabel = typeof req.body?.poleLabel === 'string' && req.body.poleLabel ? req.body.poleLabel : undefined;
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!nom || !email || !role || !(role in ROLE_LABELS) || password.length < 8) {
      res.status(400).json({
        error: 'Nom, email, rôle valide et mot de passe (min 8 caractères) obligatoires.',
      });
      return;
    }
    try {
      const created = await storage.createUserAccount({
        nom,
        email,
        role,
        roleLabel: ROLE_LABELS[role],
        pole,
        poleLabel,
        passwordHash: hashPassword(password),
        actor: req.effectiveUser || authUser,
      });
      if (!created.ok) {
        res.status(409).json({ error: created.error });
        return;
      }
      const snapshot = await storage.loadSnapshot();
      res.status(201).json({
        user: created.user,
        state: filterStateForUser(snapshot, req.effectiveUser || authUser),
      });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Erreur de création utilisateur.' });
    }
  });

  router.post('/auth/users/:userId/password', requireAuth, async (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser!;
    const targetId = String(req.params.userId || '');
    const isAdmin = authUser.role === 'directrice' || authUser.role === 'administrateur';
    if (!isAdmin && authUser.id !== targetId) {
      res.status(403).json({ error: 'Vous ne pouvez modifier que votre propre mot de passe.' });
      return;
    }
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (password.length < 8) {
      res.status(400).json({ error: 'Le mot de passe doit contenir au moins 8 caractères.' });
      return;
    }
    try {
      const ok = await storage.setUserPassword(targetId, hashPassword(password));
      if (!ok) {
        res.status(404).json({ error: 'Utilisateur introuvable.' });
        return;
      }
      res.json({ ok: true });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Erreur lors du changement de mot de passe.' });
    }
  });

  router.get('/state', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const snapshot = await storage.loadSnapshot();
      const effective = req.effectiveUser!;
      res.json({
        user: req.authUser,
        effectiveUser: effective,
        state: filterStateForUser(snapshot, effective),
      });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Erreur de chargement de l\'espace de travail.' });
    }
  });

  // RESTful module read routes (server-side RLS enforced)
  router.get('/clients', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const scoped = filterStateForUser(await storage.loadSnapshot(), req.effectiveUser!);
      res.json(scoped.clients);
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Erreur serveur' });
    }
  });

  router.get('/orders', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const scoped = filterStateForUser(await storage.loadSnapshot(), req.effectiveUser!);
      res.json(scoped.orders);
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Erreur serveur' });
    }
  });

  router.get('/finances', requireAuth, async (req: AuthenticatedRequest, res) => {
    const role = req.effectiveUser!.role;
    if (role !== 'directrice' && role !== 'comptabilite') {
      res.status(403).json({ error: 'Accès financier réservé à la Directrice et à la Comptabilité.' });
      return;
    }
    try {
      const scoped = filterStateForUser(await storage.loadSnapshot(), req.effectiveUser!);
      res.json({
        encaissements: scoped.encaissements,
        depenses: scoped.depenses,
        recurringCharges: scoped.recurringCharges,
      });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Erreur serveur' });
    }
  });

  router.get('/audit', requireAuth, async (req: AuthenticatedRequest, res) => {
    const role = req.effectiveUser!.role;
    if (role !== 'directrice' && role !== 'administrateur') {
      res.status(403).json({ error: 'Accès au journal d\'audit réservé à la Direction et à l\'Administrateur.' });
      return;
    }
    try {
      const scoped = filterStateForUser(await storage.loadSnapshot(), req.effectiveUser!);
      res.json(scoped.auditLog);
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Erreur serveur' });
    }
  });

  router.post('/actions/:action', requireAuth, async (req: AuthenticatedRequest, res) => {
    const actionName = String(req.params.action || '');
    if (!VALID_ACTIONS.has(actionName)) {
      res.status(404).json({ error: `Action inconnue : ${actionName}` });
      return;
    }
    const action = actionName as AppActionName;
    const effective = req.effectiveUser!;
    if (!isActionAllowedForRole(effective.role, action)) {
      res.status(403).json({
        error: `Accès refusé pour le profil ${effective.roleLabel} sur l'action ${action}.`,
      });
      return;
    }

    try {
      const outcome = await storage.runAction(effective, action, req.body || {});
      if (outcome.rejected) {
        res.status(403).json({
          error: outcome.errorMessage || 'Action refusée.',
          state: filterStateForUser(outcome.snapshot, effective),
        });
        return;
      }
      res.json({
        ok: true,
        result: outcome.result,
        toast: outcome.toast,
        state: filterStateForUser(outcome.snapshot, effective),
      });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Erreur lors de la synchronisation serveur.' });
    }
  });

  // ══════════ DOCUMENTS : ENVOI EMAIL (SMTP) / CONFIG / IMPORT BC ══════════

  // Envoi d'un document commercial par email avec pièce jointe PDF.
  router.post('/documents/email', requireAuth, async (req: AuthenticatedRequest, res) => {
    const actor = req.effectiveUser!;
    const action = 'sendDocumentByEmail' as AppActionName;
    if (!isActionAllowedForRole(actor.role, action)) {
      res.status(403).json({ error: 'Accès refusé pour l\'envoi de documents par email.' });
      return;
    }
    const { documentId, to, subject, body, filename, base64 } = req.body || {};
    if (!documentId || !to || !filename || !base64) {
      res.status(400).json({ error: 'documentId, to, filename et base64 (PDF) sont obligatoires.' });
      return;
    }
    try {
      const config = await getSmtpConfig();
      if (!config) {
        res.status(400).json({
          error: 'Serveur SMTP non configuré. Renseignez les paramètres dans Paramétrage → Messagerie (SMTP) ou via les variables SMTP_HOST / SMTP_USER / SMTP_PASS.',
        });
        return;
      }
      const audit = await storage.runAction(actor, action, { documentId, to });
      if (audit.rejected) {
        res.status(403).json({ error: audit.errorMessage || 'Envoi refusé.' });
        return;
      }
      const info = await envoyerEmailAvecPieceJointe(config, {
        to,
        subject: String(subject || 'CONCAM SARL — Document commercial'),
        body: String(body || 'Veuillez trouver ci-joint votre document CONCAM SARL.'),
        filename: String(filename),
        base64: String(base64),
      });
      res.json({ ok: true, messageId: info.messageId, message: `Email envoyé à ${to} avec la pièce jointe ${filename}.` });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Échec de l\'envoi email (vérifiez la configuration SMTP).' });
    }
  });

  // Configuration SMTP (lecture masquée — réservée Direction/Admin).
  router.get('/settings/smtp', requireAuth, async (req: AuthenticatedRequest, res) => {
    if (req.effectiveUser!.role !== 'directrice' && req.effectiveUser!.role !== 'administrateur') {
      res.status(403).json({ error: 'Réservé à la Direction et à l\'Administrateur.' });
      return;
    }
    try {
      const config = await getSmtpConfig();
      res.json({ configured: !!config, config: config ? masquerConfig(config) : null });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Erreur de lecture de la configuration SMTP.' });
    }
  });

  router.post('/settings/smtp', requireAuth, async (req: AuthenticatedRequest, res) => {
    if (req.effectiveUser!.role !== 'directrice' && req.effectiveUser!.role !== 'administrateur') {
      res.status(403).json({ error: 'Réservé à la Direction et à l\'Administrateur.' });
      return;
    }
    const { host, port, secure, user, pass, from } = req.body || {};
    if (!host || !user || !pass) {
      res.status(400).json({ error: 'Hôte, utilisateur et mot de passe SMTP obligatoires.' });
      return;
    }
    try {
      const config: SmtpConfig = {
        host: String(host),
        port: Number(port) || 587,
        secure: Boolean(secure),
        user: String(user),
        pass: String(pass),
        from: String(from || user),
      };
      await saveSmtpConfig(config);
      res.json({ ok: true, config: masquerConfig(config) });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Erreur d\'enregistrement de la configuration SMTP.' });
    }
  });

  // Import bon de commande : extraction texte (PDF/txt) + suggestions pour le wizard.
  router.post('/orders/parse-bc', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const { filename, base64 } = req.body || {};
      if (!filename || !base64) {
        res.status(400).json({ error: 'Fichier manquant.' });
        return;
      }
      const buf = Buffer.from(String(base64), 'base64');
      if (buf.length > 12 * 1024 * 1024) {
        res.status(413).json({ error: 'Fichier trop volumineux (max 12 Mo).' });
        return;
      }
      let texte = '';
      if (/\.pdf$/i.test(filename)) {
        // Import paresseux : le moteur (pdfjs-dist legacy) n'est chargé que sur cette route.
        const modPdf: any = await import('pdf-parse');
        const PDFParseCtor = modPdf.PDFParse ?? modPdf.default;
        const parser = new PDFParseCtor({ data: new Uint8Array(buf) });
        try {
          const result = await parser.getText();
          texte = result.text || '';
        } finally {
          await parser.destroy().catch(() => undefined);
        }
      } else if (/\.(txt|csv|md)$/i.test(filename)) {
        texte = buf.toString('utf8');
      } else {
        res.status(415).json({ error: 'Formats acceptés : PDF, TXT, CSV. Pour une photo/scan, saisissez la commande manuellement.' });
        return;
      }
      // Heuristiques d'extraction (bon de commande francophone)
      const textePropre = texte.replace(/\s+/g, ' ').trim();
      const Cherche = (...pat: RegExp[]) => {
        for (const p of pat) {
          const m = textePropre.match(p);
          if (m) return m[1]?.trim() || m[0]?.trim();
        }
        return null;
      };
      const montantBrut = Cherche(
        /(?:montant total|total ttc|total général|net à payer|total)\s*[:\-]?\s*([\d\s.,]+)\s*(?:GNF|FG|francs?)/i,
        /([\d][\d\s]{5,}\d)\s*(?:GNF|FG)/i
      );
      const montant = montantBrut ? Number(montantBrut.replace(/[\s.]/g, '').replace(/,/g, '.')) || null : null;
      const dateBrute = Cherche(
        /(?:date|le)\s*[:\-]?\s*(\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4})/i,
        /(\d{1,2}[\/.-]\d{1,2}[\/.-]\d{4})/
      );
      const refBC = Cherche(/(?:bon de commande|b.?c.? n°?|référence|réf\.?)\s*[:\-]?\s*([A-Z0-9\/-]{3,})/i);
      const clientNom = Cherche(/(?:client|société|entreprise|commanditaire)\s*[:\-]?\s*([A-ZÉÈÀ0-9][^:;\n]{2,50})/i);
      res.json({
        ok: true,
        extrait: textePropre.slice(0, 600),
        suggestions: {
          reference: refBC,
          date: dateBrute,
          montant,
          clientNom: clientNom ? clientNom.replace(/^[-–—\s]+/, '') : null,
        },
      });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Erreur lors de la lecture du bon de commande.' });
    }
  });

  // ══════════ INGESTION SITES WEB (auth x-api-key, sans session utilisateur) ══════════

  const lireCleWeb = async (): Promise<string> => {
    const db = getDb();
    if (!db) return '';
    const rows = await db.select().from(systemSettingsTable).where(eq(systemSettingsTable.key, 'web_ingestion_key')).limit(1);
    const val = rows[0]?.valueJson as string | undefined;
    if (val) return val;
    // Génère la clé au premier besoin
    const { randomBytes } = await import('node:crypto');
    const key = randomBytes(24).toString('hex');
    await db.insert(systemSettingsTable).values({ key: 'web_ingestion_key', valueJson: key }).onConflictDoUpdate({ target: systemSettingsTable.key, set: { valueJson: key, updatedAt: new Date() } });
    return key;
  };

  const acteurWeb = (site: string): UserAccount => ({
    id: 'SYS-WEB',
    nom: `Portail ${nomSite(site)}`,
    email: 'web-ingest@concam.gn',
    role: 'resp_media',
    roleLabel: 'Intégration site web',
    unite: 'media',
    actif: true,
    mfaActive: false,
    derniereConnexion: '-',
    appareil: 'API ingestion',
    initials: 'PW',
  });

  const verifierCleIngestion = async (req: any): Promise<{ ok: boolean; site?: string; error?: string }> => {
    const keyEnv = process.env.WEB_INGESTION_KEY?.trim();
    const keyAttendue = keyEnv || (await lireCleWeb());
    // La clé peut venir du header (serveurs) ou du query param ?key= (balises beacon no-cors des sites statiques)
    const fournie = String(req.headers['x-api-key'] || req.query.key || '').trim();
    if (!keyAttendue) return { ok: false, error: 'Clé d\'ingestion non initialisée.' };
    if (!fournie || fournie !== keyAttendue) return { ok: false, error: 'Clé d\'ingestion invalide (header x-api-key ou ?key=).' };
    return { ok: true };
  };

  router.post('/ingest/stats', async (req, res) => {
    const verif = await verifierCleIngestion(req);
    if (!verif.ok) {
      res.status(401).json({ error: verif.error });
      return;
    }
    const site = String(req.body?.site || '');
    if (!SITES_MEDIA.some((s) => s.id === site)) {
      res.status(400).json({ error: `Site inconnu : ${site}. Sites valides : ${SITES_MEDIA.map((s) => s.id).join(', ')}.` });
      return;
    }
    try {
      const outcome = await storage.runAction(acteurWeb(site), 'ingestWebStats', req.body || {});
      if (outcome.rejected) {
        res.status(400).json({ error: outcome.errorMessage });
        return;
      }
      res.json({ ok: true, message: `Statistiques ${nomSite(site)} enregistrées.` });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Erreur d\'ingestion.' });
    }
  });

  router.post('/ingest/orders', async (req, res) => {
    const verif = await verifierCleIngestion(req);
    if (!verif.ok) {
      res.status(401).json({ error: verif.error });
      return;
    }
    const site = String(req.body?.site || '');
    if (!SITES_MEDIA.some((s) => s.id === site)) {
      res.status(400).json({ error: `Site inconnu : ${site}.` });
      return;
    }
    try {
      const outcome = await storage.runAction(acteurWeb(site), 'receiveWebOrder', req.body || {});
      if (outcome.rejected) {
        res.status(400).json({ error: outcome.errorMessage });
        return;
      }
      res.json({ ok: true, commandeWebId: (outcome.result as any)?.id, message: `Commande web transmise à l'unité Média-Presse.` });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Erreur d\'ingestion.' });
    }
  });

  // Gestion de la clé d'ingestion (Direction/Admin uniquement)
  router.get('/settings/web-key', requireAuth, async (req: AuthenticatedRequest, res) => {
    if (req.effectiveUser!.role !== 'directrice' && req.effectiveUser!.role !== 'administrateur') {
      res.status(403).json({ error: 'Réservé à la Direction et à l\'Administrateur.' });
      return;
    }
    const key = await lireCleWeb();
    res.json({ key });
  });

  router.post('/settings/web-key/regenerate', requireAuth, async (req: AuthenticatedRequest, res) => {
    if (req.effectiveUser!.role !== 'directrice' && req.effectiveUser!.role !== 'administrateur') {
      res.status(403).json({ error: 'Réservé à la Direction et à l\'Administrateur.' });
      return;
    }
    try {
      const { randomBytes } = await import('node:crypto');
      const db = getDb()!;
      const key = randomBytes(24).toString('hex');
      await db.insert(systemSettingsTable).values({ key: 'web_ingestion_key', valueJson: key }).onConflictDoUpdate({ target: systemSettingsTable.key, set: { valueJson: key, updatedAt: new Date() } });
      res.json({ ok: true, key });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Erreur de régénération de la clé.' });
    }
  });

  return router;
}

export function createExpressApp() {
  const app = express();
  app.set('trust proxy', 1);
  // text/plain accepté : permet aux balises beacon no-cors des sites statiques d'envoyer du JSON
  app.use(express.json({ limit: '5mb', type: ['application/json', 'text/plain'] }));
  app.use('/api', createApiRouter());
  return app;
}
