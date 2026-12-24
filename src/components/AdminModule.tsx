import React, { useEffect, useMemo, useState } from 'react';
import {
  Download,
  HardDrive,
  History,
  KeyRound,
  Layers,
  Mail,
  Plus,
  RotateCcw,
  Shield,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import type { JalonCode, PoleId, UserAccount, UserRole } from '../types/concam';

/** Section Messagerie SMTP — configuration du serveur d'envoi d'emails (Direction/Admin). */
const SectionSmtp: React.FC<{ authToken: string | null }> = ({ authToken }) => {
  const [config, setConfig] = useState({ host: '', port: '587', secure: false, user: '', pass: '', from: '' });
  const [configured, setConfigured] = useState(false);
  const [chargement, setChargement] = useState(true);
  const [enregistrement, setEnregistrement] = useState(false);
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; texte: string } | null>(null);

  const charger = async () => {
    if (!authToken) return;
    try {
      const res = await fetch('/api/settings/smtp', { headers: { Authorization: `Bearer ${authToken}` } });
      const data = await res.json();
      if (data.config) {
        setConfig((c) => ({ ...c, host: data.config.host, port: String(data.config.port), secure: data.config.secure, user: data.config.user, from: data.config.from, pass: '' }));
        setConfigured(true);
      } else {
        setConfigured(false);
      }
    } catch {
      setMessage({ type: 'err', texte: 'Lecture de la configuration impossible.' });
    } finally {
      setChargement(false);
    }
  };
  useEffect(() => { if (authToken) charger(); }, [authToken]);

  const enregistrer = async () => {
    setEnregistrement(true);
    setMessage(null);
    try {
      const res = await fetch('/api/settings/smtp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({ ...config, port: Number(config.port) || 587, pass: config.pass || undefined }),
      });
      const data = await res.json();
      if (!res.ok) setMessage({ type: 'err', texte: data.error || 'Échec d\'enregistrement.' });
      else { setMessage({ type: 'ok', texte: 'Configuration SMTP enregistrée — l\'envoi d\'emails de documents est actif.' }); setConfigured(true); }
    } catch {
      setMessage({ type: 'err', texte: 'Erreur réseau.' });
    } finally {
      setEnregistrement(false);
    }
  };

  const champ = 'w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-concam-sky';

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
      <p className="text-xs font-bold text-slate-700 inline-flex items-center gap-1.5">
        <Mail className="w-4 h-4 text-concam-royal" /> Messagerie (SMTP) — envoi des factures pro forma, factures et reçus par email
      </p>
      {chargement ? (
        <p className="text-xs text-slate-400">Chargement…</p>
      ) : (
        <>
          <div className="grid sm:grid-cols-3 gap-2">
            <input value={config.host} onChange={(e) => setConfig({ ...config, host: e.target.value })} placeholder="Hôte SMTP (ex : smtp.gmail.com)" className={champ} />
            <input value={config.port} onChange={(e) => setConfig({ ...config, port: e.target.value })} placeholder="Port (587)" className={champ} />
            <label className="inline-flex items-center gap-1.5 text-xs text-slate-600">
              <input type="checkbox" checked={config.secure} onChange={(e) => setConfig({ ...config, secure: e.target.checked })} /> SSL/TLS direct (465)
            </label>
            <input value={config.user} onChange={(e) => setConfig({ ...config, user: e.target.value })} placeholder="Utilisateur SMTP" className={champ} />
            <input type="password" value={config.pass} onChange={(e) => setConfig({ ...config, pass: e.target.value })} placeholder={configured ? 'Mot de passe (déjà enregistré)' : 'Mot de passe SMTP'} className={champ} />
            <input value={config.from} onChange={(e) => setConfig({ ...config, from: e.target.value })} placeholder="Expéditeur (ex : no-reply@concam.gn)" className={champ} />
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className={`text-[11px] ${configured ? 'text-emerald-700' : 'text-slate-400'}`}>
              {configured ? '✓ SMTP configuré — envoi d\'emails de documents actif.' : 'Non configuré — les envois email sont désactivés.'}
            </span>
            <button
              type="button"
              onClick={enregistrer}
              disabled={enregistrement || !config.host || !config.user}
              className="px-3 py-1.5 text-xs font-semibold rounded-lg concam-red-gradient text-white hover:brightness-110 disabled:opacity-50"
            >
              {enregistrement ? 'Enregistrement…' : 'Enregistrer la configuration'}
            </button>
          </div>
          {message && <p className={`text-[11px] font-medium ${message.type === 'ok' ? 'text-emerald-700' : 'text-rose-700'}`}>{message.texte}</p>}
        </>
      )}
    </div>
  );
};

export const AdminModule: React.FC = () => {
  const {
    authToken,
    serviceFamilies,
    users,
    clients,
    orders,
    documents,
    auditLog,
    trash,
    toggleUserStatus,
    toggleUserMfa,
    createUserAccount,
    setUserPassword,
    addServiceFamily,
    restoreTrashItem,
    driveQuotaInfo,
    purgeDriveDrafts,
    resetAllData,
    showToast,
  } = useAppState();

  const [tab, setTab] = useState<'services' | 'comptes' | 'drive' | 'smtp' | 'audit' | 'corbeille'>('services');
  const [auditFilter, setAuditFilter] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);

  // Add Service Family Modal
  const [srvModal, setSrvModal] = useState(false);
  const [srvNom, setSrvNom] = useState('');
  const [srvPole, setSrvPole] = useState<PoleId>('creation');
  const [srvPresta, setSrvPresta] = useState('');
  const [srvAcompte, setSrvAcompte] = useState('50');

  // Create User Modal & Password Reset Modal
  const [userModal, setUserModal] = useState(false);
  const [newUserName, setNewUserName] = useState('');
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserRole, setNewUserRole] = useState<UserRole>('commercial');
  const [newUserPole, setNewUserPole] = useState<PoleId>('strategie_commercial');
  const [newUserPass, setNewUserPass] = useState('');
  const [userFormError, setUserFormError] = useState<string | null>(null);

  const [pwdTargetUser, setPwdTargetUser] = useState<UserAccount | null>(null);
  const [pwdValue, setPwdValue] = useState('');
  const [pwdError, setPwdError] = useState<string | null>(null);

  const poleLabels: Record<PoleId, string> = {
    strategie_commercial: 'Pôle stratégie et commercial',
    impression: 'Pôle impression et production',
    evenementiel: 'Pôle événementiel',
    creation: 'Pôle création',
    web: 'Pôle web et digital',
    presse: 'Pôle presse',
    magazine: 'Pôle magazine',
  };

  const filteredAudit = useMemo(() => {
    const q = auditFilter.trim().toLowerCase();
    if (!q) return auditLog;
    return auditLog.filter(
      (a) =>
        a.auteur.toLowerCase().includes(q) ||
        a.action.toLowerCase().includes(q) ||
        a.phraseNaturelle.toLowerCase().includes(q)
    );
  }, [auditLog, auditFilter]);

  const exportAuditCSV = () => {
    const header = 'Horodatage;Auteur;Role;Action;Objet;Description;Contexte\n';
    const rows = filteredAudit.map(
      (a) => `${a.horodatage};${a.auteur};${a.role};${a.action};${a.objet};"${a.phraseNaturelle}";${a.contexte}`
    );
    const blob = new Blob([header + rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'CONCAM_Journal_Audit_2026-12.csv';
    a.click();
    URL.revokeObjectURL(url);
    showToast('Journal d\'audit exporté (CSV).');
  };

  const handleAddService = (e: React.FormEvent) => {
    e.preventDefault();
    if (!srvNom.trim()) return;
    addServiceFamily({
      nom: srvNom.trim(),
      prestationsTypiques: srvPresta.trim() || 'Prestation paramétrable',
      unitesOeuvre: 'Forfait ou à l\'unité',
      livrablesTypiques: 'Livrable validé',
      poleId: srvPole,
      poleLabel: poleLabels[srvPole],
      jalonsObligatoires: ['J1', 'J4'] as JalonCode[],
      jalonsMasques: ['J3'] as JalonCode[],
      acomptePourcent: Number(srvAcompte) || 50,
      remarqueGabarit: 'Ajouté via paramétrage sans développement (MAI-02)',
      checklistExecution: ['Préparation validée', 'Production terminée', 'Contrôle qualité'],
    });
    setSrvModal(false);
    setSrvNom('');
    setSrvPresta('');
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setUserFormError(null);
    if (!newUserName.trim() || !newUserEmail.trim() || newUserPass.length < 8) {
      setUserFormError('Nom, email et mot de passe (min. 8 caractères) requis.');
      return;
    }
    const needsPole = newUserRole === 'commercial' || newUserRole === 'chef_pole' || newUserRole === 'executant';
    const res = await createUserAccount({
      nom: newUserName.trim(),
      email: newUserEmail.trim(),
      role: newUserRole,
      pole: needsPole ? newUserPole : undefined,
      poleLabel: needsPole ? poleLabels[newUserPole] : undefined,
      password: newUserPass,
    });
    if (!res.ok) {
      setUserFormError(res.error || 'Création impossible.');
      return;
    }
    setUserModal(false);
    setNewUserName('');
    setNewUserEmail('');
    setNewUserPass('');
  };

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pwdTargetUser) return;
    setPwdError(null);
    if (pwdValue.length < 8) {
      setPwdError('Minimum 8 caractères requis.');
      return;
    }
    const res = await setUserPassword(pwdTargetUser.id, pwdValue);
    if (!res.ok) {
      setPwdError(res.error || 'Mise à jour refusée.');
      return;
    }
    setPwdTargetUser(null);
    setPwdValue('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-concam-navy">
            Gouvernance, sécurité RLS/MFA, bypass Google Drive & journal infalsifiable
          </p>
          <h1 className="text-2xl font-display font-bold text-slate-900 mt-0.5">
            Paramétrage, Google Drive et Audit
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start">
          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-rose-200 bg-rose-50 text-rose-800 hover:bg-rose-100"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Réinitialiser à zéro
            </button>
          ) : (
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-rose-300 bg-rose-50 text-xs">
              <span className="font-semibold text-rose-900">Tout effacer ?</span>
              <button
                type="button"
                onClick={() => {
                  resetAllData();
                  setConfirmReset(false);
                }}
                className="px-2.5 py-1 rounded bg-rose-600 text-white font-semibold hover:bg-rose-700"
              >
                Confirmer
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-2 py-1 rounded border border-slate-200 bg-white text-slate-700"
              >
                Annuler
              </button>
            </div>
          )}
          {tab === 'services' && (
            <button
              type="button"
              onClick={() => setSrvModal(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg concam-red-gradient text-white shadow-sm shadow-concam-red/30 hover:brightness-110"
            >
              <Plus className="w-4 h-4" />
              Ajouter une famille de services
            </button>
          )}
        </div>
      </div>

      {/* Sub-tabs */}
      <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl w-fit overflow-x-auto max-w-full">
        {[
          { id: 'services', label: `Catalogue & Gabarits (${serviceFamilies.length})`, icon: Layers },
          { id: 'comptes', label: `Comptes & RBAC (${users.length})`, icon: Shield },
          { id: 'drive', label: 'Google Drive & Quotas', icon: HardDrive },
          { id: 'smtp', label: 'Messagerie (SMTP)', icon: Mail },
          { id: 'audit', label: `Journal d'audit (${auditLog.length})`, icon: History },
          { id: 'corbeille', label: `Corbeille 30 j (${trash.length})`, icon: Trash2 },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as typeof tab)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 ${
                tab === t.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: Catalogue des services & Gabarits (2.2 & Annexe C) */}
      {tab === 'services' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                  <th className="py-3 px-4">N° & Famille de services</th>
                  <th className="py-3 px-3">Pôle routé</th>
                  <th className="py-3 px-3">Jalons obligatoires</th>
                  <th className="py-3 px-3">Acompte</th>
                  <th className="py-3 px-4">Livrables & Règles gabarit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {serviceFamilies.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4">
                      <p className="font-semibold text-slate-900">{s.numero}. {s.nom}</p>
                      <p className="text-[11px] text-slate-500 mt-0.5 max-w-md">{s.prestationsTypiques}</p>
                    </td>
                    <td className="py-3 px-3 font-medium text-[#033a5f] whitespace-nowrap">{s.poleLabel}</td>
                    <td className="py-3 px-3 font-mono-num font-semibold text-slate-800 whitespace-nowrap">
                      {s.jalonsObligatoires.join(', ')}
                    </td>
                    <td className="py-3 px-3 font-mono-num font-bold text-slate-900 whitespace-nowrap">
                      {s.acomptePourcent} %
                    </td>
                    <td className="py-3 px-4 text-slate-600">
                      <p>{s.livrablesTypiques}</p>
                      <p className="text-[11px] text-slate-400 mt-0.5">{s.remarqueGabarit}</p>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: Comptes nominatifs & MFA */}
      {tab === 'comptes' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display font-semibold text-base text-slate-900">
                Comptes individuels nominatifs & sécurité MFA (4.3)
              </h2>
              <p className="text-xs text-slate-500">
                Interdiction des comptes partagés · Expiration de session après 8h d'inactivité · Mots de passe chiffrés serveur.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setUserFormError(null);
                setUserModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg concam-red-gradient text-white shadow-sm shadow-concam-red/30 hover:brightness-110 self-start"
            >
              <UserPlus className="w-3.5 h-3.5" />
              Nouveau compte
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                  <th className="py-3 px-4">Utilisateur</th>
                  <th className="py-3 px-3">Profil RBAC</th>
                  <th className="py-3 px-3">Dernière connexion & Appareil</th>
                  <th className="py-3 px-3">2FA (MFA)</th>
                  <th className="py-3 px-4 text-right">Statut compte</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4">
                      <p className="font-semibold text-slate-900">{u.nom}</p>
                      <p className="font-mono-num text-[11px] text-slate-500">{u.email}</p>
                    </td>
                    <td className="py-3 px-3 font-medium text-[#033a5f]">{u.roleLabel}</td>
                    <td className="py-3 px-3 text-slate-600">
                      <span className="font-mono-num">{u.derniereConnexion}</span>
                      <p className="text-[11px] text-slate-400">{u.appareil}</p>
                    </td>
                    <td className="py-3 px-3">
                      <button
                        type="button"
                        onClick={() => toggleUserMfa(u.id)}
                        className={`px-2.5 py-1 rounded border text-[11px] font-semibold ${
                          u.mfaActive
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                            : 'bg-slate-50 border-slate-200 text-slate-600'
                        }`}
                      >
                        {u.mfaActive ? 'MFA Actif' : 'Activer MFA'}
                      </button>
                    </td>
                    <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => {
                          setPwdTargetUser(u);
                          setPwdValue('');
                          setPwdError(null);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 bg-white text-slate-700 text-[11px] font-semibold hover:bg-slate-50"
                      >
                        <KeyRound className="w-3 h-3" />
                        Mot de passe
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleUserStatus(u.id)}
                        className={`px-2.5 py-1 rounded border text-[11px] font-semibold ${
                          u.actif
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                            : 'bg-rose-50 border-rose-200 text-rose-800'
                        }`}
                      >
                        {u.actif ? 'Actif' : 'Désactivé'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: Google Drive & Anti-saturation (7.3) */}
      {tab === 'drive' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h2 className="font-display font-semibold text-base text-slate-900">
              Compteur d'espace & anti-saturation (DRV-04 / DRV-05)
            </h2>
            <div className="space-y-2">
              <div className="flex justify-between text-xs font-semibold">
                <span
                  className={
                    driveQuotaInfo.alertLevel === 'critical'
                      ? 'text-rose-700'
                      : driveQuotaInfo.alertLevel === 'warning'
                      ? 'text-amber-700'
                      : 'text-emerald-700'
                  }
                >
                  Espace utilisé : {driveQuotaInfo.usedGbLabel} Go / {driveQuotaInfo.totalGbLabel} Go
                </span>
                <span
                  className={`font-mono-num ${
                    driveQuotaInfo.alertLevel === 'critical'
                      ? 'text-rose-700'
                      : driveQuotaInfo.alertLevel === 'warning'
                      ? 'text-amber-700'
                      : 'text-emerald-700'
                  }`}
                >
                  {driveQuotaInfo.percent} % (
                  {driveQuotaInfo.percent >= 90
                    ? 'Seuil critique 90 %'
                    : driveQuotaInfo.percent >= 80
                    ? 'Seuil alerte 80 %'
                    : 'Nominal < 80 %'}
                  )
                </span>
              </div>
              <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${
                    driveQuotaInfo.alertLevel === 'critical'
                      ? 'bg-rose-600'
                      : driveQuotaInfo.alertLevel === 'warning'
                      ? 'bg-amber-500'
                      : 'bg-emerald-600'
                  }`}
                  style={{ width: `${Math.min(100, driveQuotaInfo.percent)}%` }}
                />
              </div>
            </div>
            <div className="space-y-2 text-xs text-slate-700 pt-2">
              <div className="flex justify-between p-2.5 rounded bg-slate-50 border border-slate-200">
                <span>01_CLIENTS/</span>
                <span className="font-mono-num font-semibold">{clients.length} fiche(s) · {orders.length} dossier(s)</span>
              </div>
              <div className="flex justify-between p-2.5 rounded bg-slate-50 border border-slate-200">
                <span>02_RH/ & 03_PRESTATAIRES/</span>
                <span className="font-mono-num font-semibold">Synchronisé</span>
              </div>
              <div className="flex justify-between p-2.5 rounded bg-slate-50 border border-slate-200">
                <span>04_COMPTABILITE/ & 05_STOCK/</span>
                <span className="font-mono-num font-semibold">{documents.length} document(s) OHADA</span>
              </div>
              <div className="flex justify-between p-2.5 rounded bg-slate-50 border border-slate-200">
                <span>06_ADMINISTRATION/</span>
                <span className="font-mono-num font-semibold">{auditLog.length} entrée(s) audit</span>
              </div>
            </div>
            <button
              type="button"
              onClick={purgeDriveDrafts}
              className="w-full py-2 text-xs font-semibold rounded-lg border border-slate-200 hover:bg-slate-50 text-[#033a5f]"
            >
              Purger les brouillons temporaires (&gt; 30 jours)
            </button>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h2 className="font-display font-semibold text-base text-slate-900">
              Arborescence automatique normalisée (7.3.2)
            </h2>
            <pre className="p-4 rounded-lg bg-slate-900 text-slate-100 font-mono-num text-[11px] overflow-x-auto leading-relaxed">
{`CONCAM_Gestion/
  01_CLIENTS/
    CLIENT_0001_ECOBANK_GUINEE/
      00_FICHE_ET_CONTRATS/
      CMD-2026-0065_Espace_Reussite_28/
        01_FICHE_COMMANDE/
        02_J1_PROPPOSITION/
        03_J2_FACTURES/
        04_J3_BONS_COMMANDE/
        05_J4_PAIEMENTS/
        06_J5_CONTRATS/
        07_LIVRABLES/
        08_JUSTIFICATIFS_DEPENSES/
        09_ECHANGES/
        10_LIVRAISON_CLOTURE/
  02_RH/ · 03_PRESTATAIRES/
  04_COMPTABILITE/ · 05_STOCK/
  06_ADMINISTRATION/`}
            </pre>
          </div>
        </div>
      )}

      {/* TAB: Messagerie SMTP (exigence Direction — envoi email des documents) */}
      {tab === 'smtp' && (
        <div className="space-y-4">
          <SectionSmtp authToken={authToken} />
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-xs text-slate-600 space-y-1.5">
            <p className="font-bold text-slate-700">Comment ça marche ?</p>
            <p>1. Configurez le serveur SMTP ci-dessus (ex. : smtp.gmail.com, port 587, avec mot de passe d'application).</p>
            <p>2. Dans le module <strong>Documents</strong>, chaque facture pro forma, facture ou reçu dispose des boutons <strong>PDF</strong> (téléchargement direct), <strong>Email</strong> (envoi SMTP avec pièce jointe) et <strong>WhatsApp</strong> (télécharge le PDF et ouvre WhatsApp avec le message pré-rempli).</p>
            <p>3. Les commandes enregistrées génèrent <strong>automatiquement leur facture pro forma</strong> (références PF-2026-…) avec les informations saisies.</p>
            <p>Alternative sans SMTP : définissez les variables d'environnement SMTP_HOST / SMTP_PORT / SMTP_USER / SMTP_PASS / SMTP_FROM sur le serveur.</p>
          </div>
        </div>
      )}

      {/* TAB 4: Journal d'audit (5.10) */}
      {tab === 'audit' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display font-semibold text-base text-slate-900">
                Journal d'audit en écriture seule (append-only)
              </h2>
              <p className="text-xs text-slate-500">
                Aucune modification ni suppression possible · Valeur probante interne.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="search"
                value={auditFilter}
                onChange={(e) => setAuditFilter(e.target.value)}
                placeholder="Filtrer par auteur, action, CMD..."
                className="border border-slate-200 rounded-lg px-3 py-1.5 text-xs"
              />
              <button
                type="button"
                onClick={exportAuditCSV}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50"
              >
                <Download className="w-3.5 h-3.5" />
                Exporter CSV
              </button>
            </div>
          </div>

          <div className="divide-y divide-slate-100">
            {filteredAudit.length === 0 ? (
              <p className="p-8 text-center text-xs text-slate-500">
                Aucune entrée dans le journal d'audit pour le moment.
              </p>
            ) : (
              filteredAudit.map((a) => (
                <div key={a.id} className="px-5 py-3.5 text-xs space-y-1">
                  <div className="flex items-center justify-between text-slate-500">
                    <span className="font-mono-num font-semibold text-[#033a5f]">{a.action}</span>
                    <span className="font-mono-num">{a.horodatage}</span>
                  </div>
                  <p className="text-slate-900 font-medium">{a.phraseNaturelle}</p>
                  {a.motif && <p className="text-rose-700">Motif : {a.motif}</p>}
                  <p className="text-[11px] text-slate-400">{a.contexte}</p>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 5: Corbeille 30 jours (E9) */}
      {tab === 'corbeille' && (
        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
          {trash.length === 0 ? (
            <p className="p-8 text-center text-xs text-slate-500">La corbeille est vide.</p>
          ) : (
            trash.map((item) => (
              <div key={item.id} className="p-4 flex items-center justify-between gap-4 text-xs">
                <div>
                  <span className="font-semibold text-[#033a5f] mr-2">{item.typeObjet}</span>
                  <span className="font-semibold text-slate-900">{item.libelle}</span>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Supprimé par {item.supprimePar} le {item.dateSuppression} · Restauration possible pendant {item.joursRestants} jours
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => restoreTrashItem(item.id)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 text-slate-800 font-semibold hover:bg-slate-50"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Restaurer
                </button>
              </div>
            ))
          )}
        </div>
      )}

      {/* Modal Ajout Famille de Services */}
      {srvModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4">
          <div role="dialog" aria-modal="true" className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-5 space-y-4 shadow-xl text-xs">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-slate-900">Nouvelle famille de services</h3>
              <button type="button" onClick={() => setSrvModal(false)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>
            <form onSubmit={handleAddService} className="space-y-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Nom de la famille *</label>
                <input type="text" value={srvNom} onChange={(e) => setSrvNom(e.target.value)} placeholder="Ex. : Production audiovisuelle & spots TV" className="w-full border border-slate-300 rounded-lg p-2" />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Pôle exécutant associé</label>
                <select value={srvPole} onChange={(e) => setSrvPole(e.target.value as PoleId)} className="w-full border border-slate-300 rounded-lg p-2 bg-white">
                  {Object.entries(poleLabels).map(([id, label]) => (
                    <option key={id} value={id}>{label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Prestations typiques</label>
                <input type="text" value={srvPresta} onChange={(e) => setSrvPresta(e.target.value)} placeholder="Spots radio, films institutionnels..." className="w-full border border-slate-300 rounded-lg p-2" />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Acompte exigé (%)</label>
                <input type="number" value={srvAcompte} onChange={(e) => setSrvAcompte(e.target.value)} className="w-full border border-slate-300 rounded-lg p-2 font-mono-num" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setSrvModal(false)} className="px-3 py-1.5 rounded-lg border border-slate-200">Annuler</button>
                <button type="submit" disabled={!srvNom.trim()} className="px-3.5 py-1.5 rounded-lg concam-red-gradient text-white shadow-sm shadow-concam-red/30 font-semibold disabled:opacity-40">Enregistrer</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Nouveau Compte Utilisateur */}
      {userModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4">
          <div role="dialog" aria-modal="true" className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-5 space-y-4 shadow-xl text-xs">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-slate-900">Créer un compte utilisateur</h3>
              <button type="button" onClick={() => setUserModal(false)} aria-label="Fermer"><X className="w-4 h-4 text-slate-400" /></button>
            </div>
            {userFormError && (
              <p className="rounded-lg bg-rose-50 border border-rose-200 p-2.5 text-rose-800 font-medium">{userFormError}</p>
            )}
            <form onSubmit={handleCreateUser} className="space-y-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Nom complet *</label>
                <input type="text" required value={newUserName} onChange={(e) => setNewUserName(e.target.value)} placeholder="Ex. : Aminata Touré" className="w-full border border-slate-300 rounded-lg p-2" />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Email nominatif *</label>
                <input type="email" required value={newUserEmail} onChange={(e) => setNewUserEmail(e.target.value)} placeholder="a.toure@concam.gn" className="w-full border border-slate-300 rounded-lg p-2" />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Profil RBAC *</label>
                <select value={newUserRole} onChange={(e) => setNewUserRole(e.target.value as UserRole)} className="w-full border border-slate-300 rounded-lg p-2 bg-white">
                  <option value="commercial">Commercial</option>
                  <option value="assistante">Assistante de direction</option>
                  <option value="comptabilite">Comptabilité</option>
                  <option value="chef_pole">Chef de pôle</option>
                  <option value="executant">Exécutant</option>
                  <option value="rh">Ressources humaines</option>
                  <option value="administrateur">Administrateur</option>
                  <option value="directrice">Directrice</option>
                </select>
              </div>
              {(newUserRole === 'commercial' || newUserRole === 'chef_pole' || newUserRole === 'executant') && (
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Pôle d'affectation</label>
                  <select value={newUserPole} onChange={(e) => setNewUserPole(e.target.value as PoleId)} className="w-full border border-slate-300 rounded-lg p-2 bg-white">
                    {Object.entries(poleLabels).map(([id, label]) => (
                      <option key={id} value={id}>{label}</option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Mot de passe initial (min. 8 caractères) *</label>
                <input type="password" required minLength={8} value={newUserPass} onChange={(e) => setNewUserPass(e.target.value)} placeholder="••••••••" className="w-full border border-slate-300 rounded-lg p-2" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setUserModal(false)} className="px-3 py-1.5 rounded-lg border border-slate-200">Annuler</button>
                <button type="submit" className="px-3.5 py-1.5 rounded-lg concam-red-gradient text-white shadow-sm shadow-concam-red/30 font-semibold">Créer le compte</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Définir Mot de Passe */}
      {pwdTargetUser && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4">
          <div role="dialog" aria-modal="true" className="bg-white border border-slate-200 rounded-xl max-w-sm w-full p-5 space-y-4 shadow-xl text-xs">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-slate-900">Mot de passe — {pwdTargetUser.nom}</h3>
              <button type="button" onClick={() => setPwdTargetUser(null)} aria-label="Fermer"><X className="w-4 h-4 text-slate-400" /></button>
            </div>
            {pwdError && (
              <p className="rounded-lg bg-rose-50 border border-rose-200 p-2.5 text-rose-800 font-medium">{pwdError}</p>
            )}
            <form onSubmit={handleUpdatePassword} className="space-y-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Nouveau mot de passe (min. 8 caractères) *</label>
                <input type="password" required minLength={8} value={pwdValue} onChange={(e) => setPwdValue(e.target.value)} placeholder="••••••••" className="w-full border border-slate-300 rounded-lg p-2" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setPwdTargetUser(null)} className="px-3 py-1.5 rounded-lg border border-slate-200">Annuler</button>
                <button type="submit" className="px-3.5 py-1.5 rounded-lg concam-red-gradient text-white shadow-sm shadow-concam-red/30 font-semibold">Enregistrer</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
