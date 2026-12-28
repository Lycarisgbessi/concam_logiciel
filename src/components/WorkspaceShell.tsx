import React, { useState, useMemo } from 'react';
import {
  ArrowLeftRight,
  Bell,
  Briefcase,
  Building2,
  CalendarDays,
  Check,
  ChevronRight,
  ClipboardList,
  Compass,
  FileText,
  Hammer,
  HelpCircle,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  Newspaper,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  Settings,
  SprayCan,
  TrendingUp,
  Users,
  Wallet,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { CONTEXTUAL_HELP } from '../data/seedData';
import type { ModuleId, UserRole } from '../types/concam';
import { filterOrdersByRLS, formatGNF, getAccessibleModulesForRole } from '../utils/businessRules';
import { getUniteOfUser } from '../utils/stateEngine';
import { buildPriorityFeed } from '../utils/priorityEngine';
import { getModuleAccent } from './brand';
import { WorkflowAssistantBanner } from './WorkflowAssistantBanner';

const MODULE_NAV: { id: ModuleId; label: string; icon: React.FC<{ className?: string }>; groupe: 'agence' | 'unites' | 'transversal' }[] = [
  { id: 'dashboard', label: 'Tableau de bord', icon: LayoutDashboard, groupe: 'agence' },
  { id: 'crm', label: 'CRM & Clients', icon: Users, groupe: 'agence' },
  { id: 'commandes', label: 'Commandes', icon: ClipboardList, groupe: 'agence' },
  { id: 'documents', label: 'Documents', icon: FileText, groupe: 'agence' },
  { id: 'finances', label: 'Finances (confluence)', icon: Wallet, groupe: 'agence' },
  { id: 'stocks', label: 'Stocks agence', icon: Package, groupe: 'agence' },
  { id: 'rh', label: 'RH & organigramme', icon: Briefcase, groupe: 'agence' },
  { id: 'assistante', label: 'Assistante', icon: CalendarDays, groupe: 'agence' },
  { id: 'administration', label: 'Paramétrage & Audit', icon: Settings, groupe: 'agence' },
  { id: 'production', label: 'Production', icon: Hammer, groupe: 'unites' },
  { id: 'media', label: 'Média-Presse', icon: Newspaper, groupe: 'unites' },
  { id: 'nettoyage', label: 'Nettoyage', icon: SprayCan, groupe: 'unites' },
  { id: 'vente_location', label: 'Vente & Location', icon: ArrowLeftRight, groupe: 'unites' },
  { id: 'performance', label: 'Performance unités', icon: TrendingUp, groupe: 'transversal' },
  { id: 'messagerie', label: 'Messagerie interne', icon: Mail, groupe: 'transversal' },
];

const NAV_GROUPS: { id: 'agence' | 'unites' | 'transversal'; label: string }[] = [
  { id: 'agence', label: 'Agence — Tour de contrôle' },
  { id: 'unites', label: 'Unités opérationnelles' },
  { id: 'transversal', label: 'Transversal' },
];

const ROLE_OPTIONS: { role: UserRole; label: string }[] = [
  { role: 'directrice', label: 'Directrice (Mme Conté)' },
  { role: 'administrateur', label: 'Administrateur' },
  { role: 'assistante', label: 'Assistante de direction' },
  { role: 'commercial', label: 'Commercial' },
  { role: 'resp_agence', label: 'Resp. Agence de Communication' },
  { role: 'chef_pole', label: 'Resp. Unité de Production' },
  { role: 'executant', label: 'Exécutant (Imprimeur)' },
  { role: 'resp_media', label: 'Resp. Unité Média-Presse' },
  { role: 'resp_nettoyage', label: 'Resp. Unité Nettoyage' },
  { role: 'resp_vente', label: 'Resp. Vente & Location' },
  { role: 'comptabilite', label: 'Comptabilité (Fatou B.)' },
  { role: 'rh', label: 'Ressources humaines' },
  { role: 'operateur', label: 'Opérateur d\'Unité' },
];

export const WorkspaceShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    activeModule,
    setActiveModule,
    selectedOrderId,
    setSelectedOrderId,
    selectedClientId,
    setSelectedClientId,
    setOpenNewOrderWizard,
    authUser,
    currentUser,
    switchUserRole,
    logout,
    clients,
    orders,
    documents,
    tasks,
    pendingApprovals,
    agenda,
    recurringCharges,
    stockArticles,
    inventories,
    employees,
    missions,
    mailRecords,
    depenses,
    notifications,
    markAllNotificationsRead,
    markNotificationRead,
    showWorkflowAssistant,
    setShowWorkflowAssistant,
    fontSizeScale,
    setFontSizeScale,
    lowBandwidthMode,
    setLowBandwidthMode,
    toastMessage,
  } = useAppState();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try { return window.localStorage.getItem('concam-sidebar-collapse') === '1'; } catch { return false; }
  });
  const toggleSidebar = () => {
    setSidebarCollapsed((v) => {
      try { window.localStorage.setItem('concam-sidebar-collapse', v ? '0' : '1'); } catch { /* stockage indisponible */ }
      return !v;
    });
  };
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);

  const accessibleModules = useMemo(
    () => getAccessibleModulesForRole(currentUser.role, getUniteOfUser(currentUser)),
    [currentUser]
  );

  const canCreateOrder = ['directrice', 'assistante', 'commercial'].includes(currentUser.role);

  const priorityCounts = useMemo(
    () =>
      buildPriorityFeed(
        {
          clients,
          orders,
          documents,
          pendingApprovals,
          tasks,
          agenda,
          recurringCharges,
          stockArticles,
          inventories,
          employees,
          missions,
          mailRecords,
          depenses,
        },
        currentUser
      ).countsByTier,
    [
      clients,
      orders,
      documents,
      pendingApprovals,
      tasks,
      agenda,
      recurringCharges,
      stockArticles,
      inventories,
      employees,
      missions,
      mailRecords,
      depenses,
      currentUser,
    ]
  );
  const criticalPriorityCount = priorityCounts.DEPASSE + priorityCounts.URGENT;

  const roleNotifications = useMemo(
    () => notifications.filter((n) => n.rolesCibles.includes(currentUser.role)),
    [notifications, currentUser.role]
  );
  const unreadCount = roleNotifications.filter((n) => !n.lu).length;

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (q.length < 2) return { clients: [], orders: [], documents: [], tasks: [] };
    const allowedOrders = accessibleModules.includes('commandes')
      ? filterOrdersByRLS(orders, currentUser)
      : [];
    return {
      clients: accessibleModules.includes('crm')
        ? clients
            .filter(
              (c) =>
                c.raisonSociale.toLowerCase().includes(q) ||
                (c.sigle && c.sigle.toLowerCase().includes(q))
            )
            .slice(0, 4)
        : [],
      orders: allowedOrders
        .filter(
          (o) =>
            o.id.toLowerCase().includes(q) ||
            o.titre.toLowerCase().includes(q) ||
            o.clientNom.toLowerCase().includes(q)
        )
        .slice(0, 5),
      documents: accessibleModules.includes('documents')
        ? documents
            .filter(
              (d) =>
                d.numero.toLowerCase().includes(q) ||
                d.clientNom.toLowerCase().includes(q)
            )
            .slice(0, 4)
        : [],
      tasks: accessibleModules.includes('assistante')
        ? tasks
            .filter(
              (t) =>
                t.titre.toLowerCase().includes(q) ||
                t.assigneA.toLowerCase().includes(q)
            )
            .slice(0, 3)
        : [],
    };
  }, [searchQuery, clients, orders, documents, tasks, accessibleModules, currentUser]);

  const hasSearchHits =
    searchResults.clients.length +
      searchResults.orders.length +
      searchResults.documents.length +
      searchResults.tasks.length >
    0;

  const currentModuleLabel = MODULE_NAV.find((m) => m.id === activeModule)?.label || 'Tableau de bord';
  const helpContent = CONTEXTUAL_HELP[activeModule] || CONTEXTUAL_HELP.dashboard;

  const handleNavigateModule = (mod: ModuleId) => {
    setActiveModule(mod);
    setSelectedOrderId(null);
    setSelectedClientId(null);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  return (
    <div
      className={`min-h-screen flex bg-slate-50 text-slate-900 ${
        fontSizeScale === 'large' ? 'text-[15.5px]' : 'text-sm'
      }`}
    >
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/40 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Left Sidebar Navigation */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 concam-navy-gradient text-slate-100 flex flex-col transition-all duration-200 lg:sticky lg:top-0 lg:h-screen lg:shrink-0 lg:translate-x-0 ${
          sidebarCollapsed ? 'lg:w-[60px]' : 'lg:w-60'
        } w-64 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Bande multicolore officielle CONCAM (barres de services du poster) */}
        <div className="concam-brand-bar h-1 shrink-0" aria-hidden="true" />

        {/* Brand Header */}
        <div className={`h-[52px] border-b border-white/10 shrink-0 flex items-center justify-between px-3 ${sidebarCollapsed ? 'lg:px-2' : 'lg:px-3'}`}>
          <button
            type="button"
            onClick={() => handleNavigateModule('dashboard')}
            title="Tableau de bord"
            className={`flex items-center text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-concam-sky rounded ${sidebarCollapsed ? 'lg:mx-auto' : 'gap-2'}`}
          >
            <img
              src="/assets/brand/logo-concam.jpg"
              alt="Logo CONCAM"
              className="w-8 h-8 rounded-lg ring-1 ring-white/25 shadow-md shrink-0"
            />
            <div className={sidebarCollapsed ? 'lg:hidden' : ''}>
              <span className="font-display font-extrabold text-[15px] tracking-tight text-white block leading-tight">
                CONCAM <span className="text-concam-coral">Gestion</span>
              </span>
              <span className="text-[9px] font-semibold uppercase tracking-[0.16em] text-concam-cream/60 block leading-tight mt-px">
                Communication &amp; Press
              </span>
            </div>
          </button>
          <div className="flex items-center gap-1">
            <button
              type="button"
              className="lg:hidden p-1.5 rounded text-slate-300 hover:text-white"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Fermer le menu"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Navigation segmentée par compartiment */}
        <nav className={`flex-1 overflow-y-auto py-2.5 space-y-2.5 ${sidebarCollapsed ? 'lg:px-2 px-3' : 'px-2.5'}`} aria-label="Modules principaux">
          {NAV_GROUPS.map((group) => {
            const items = MODULE_NAV.filter((item) => item.groupe === group.id && accessibleModules.includes(item.id));
            if (items.length === 0) return null;
            return (
              <div key={group.id}>
                {sidebarCollapsed ? (
                  <div className="hidden lg:block mx-auto w-6 border-t border-white/12 my-1.5" aria-hidden="true" />
                ) : (
                  <p className="px-2 pb-1 text-[9px] font-bold uppercase tracking-[0.18em] text-concam-cream/45">{group.label}</p>
                )}
                <div className="space-y-0.5">
                  {items.map((item) => {
                    const Icon = item.icon;
                    const isActive = activeModule === item.id;
                    const accent = getModuleAccent(item.id);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleNavigateModule(item.id)}
                        title={item.label}
                        className={`relative w-full flex items-center rounded-lg text-left font-medium transition-colors whitespace-nowrap ${
                          sidebarCollapsed ? 'lg:justify-center lg:px-0 lg:py-2 px-3 py-2 gap-3' : 'gap-2.5 px-2.5 py-[7px]'
                        } ${
                          isActive
                            ? 'bg-white/12 text-white border border-white/15'
                            : 'text-slate-300 hover:bg-white/6 hover:text-white border border-transparent'
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className={`absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-4 rounded-r-full transition-opacity ${
                            isActive ? 'opacity-100' : 'opacity-0'
                          }`}
                          style={{ backgroundColor: accent }}
                        />
                        <span className="shrink-0 flex" style={isActive ? { color: accent } : undefined}>
                          <Icon className={`w-4 h-4 ${isActive ? '' : 'text-slate-400'}`} />
                        </span>
                        <span className={`truncate text-[13px] ${sidebarCollapsed ? 'lg:hidden' : ''}`}>{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </nav>

        {/* Active Profile & RBAC Switcher */}
        <div className={`border-t border-white/10 bg-concam-navy-ink/70 shrink-0 ${sidebarCollapsed ? 'lg:px-2 lg:py-2.5 p-3.5 space-y-2.5' : 'p-3 space-y-2'}`}>
          <div className={`flex items-center ${sidebarCollapsed ? 'lg:justify-center' : 'gap-2'}`}>
            <div
              className="w-8 h-8 rounded-full concam-red-gradient border border-white/25 flex items-center justify-center text-[11px] font-semibold text-white shrink-0"
              title={sidebarCollapsed ? `${currentUser.nom} — ${currentUser.roleLabel}` : undefined}
            >
              {currentUser.initials}
            </div>
            <div className={`min-w-0 flex-1 ${sidebarCollapsed ? 'lg:hidden' : ''}`}>
              <p className="text-[11px] font-semibold text-white truncate leading-tight">{currentUser.nom}</p>
              <p className="text-[10px] text-slate-300 truncate leading-tight">{currentUser.roleLabel}</p>
            </div>
          </div>

          {(authUser?.role === 'directrice' || authUser?.role === 'administrateur') && (
            <div className={sidebarCollapsed ? 'lg:hidden' : ''}>
              <label htmlFor="rbac-profile-select" className="block text-[10px] text-slate-300 mb-1">
                Changer de profil (RBAC)
              </label>
              <select
                id="rbac-profile-select"
                value={currentUser.role}
                onChange={(e) => switchUserRole(e.target.value as UserRole)}
                className="w-full bg-concam-navy-deep/80 border border-white/15 text-white text-[11px] rounded-md px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-concam-sky"
              >
                {ROLE_OPTIONS.map((opt) => (
                  <option key={opt.role} value={opt.role}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          <button
            type="button"
            onClick={logout}
            title="Déconnexion"
            className={`inline-flex items-center justify-center rounded-md border border-white/15 text-xs font-medium text-slate-200 hover:bg-concam-red hover:border-concam-red hover:text-white transition-colors ${
              sidebarCollapsed ? 'lg:w-8 lg:h-8 lg:p-0 w-full px-2.5 py-1.5 gap-1.5' : 'w-full px-2.5 py-1.5 gap-1.5'
            }`}
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className={sidebarCollapsed ? 'lg:hidden' : ''}>Déconnexion</span>
          </button>
        </div>
      </aside>

      {/* Main Content Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Header */}
        <header className="h-[52px] bg-white border-b border-slate-200 px-3 lg:px-4 flex items-center justify-between gap-3 sticky top-0 z-30">
          {/* Zone 1: Menu toggle & Breadcrumb */}
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={toggleSidebar}
              className="hidden lg:inline-flex p-1.5 -ml-1 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-concam-navy transition-colors"
              aria-label={sidebarCollapsed ? 'Déplier le menu' : 'Replier le menu'}
              title={sidebarCollapsed ? 'Déplier le menu' : 'Replier le menu'}
            >
              {sidebarCollapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 hover:bg-slate-100"
              aria-label="Ouvrir le menu de navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-1.5 text-sm min-w-0">
              <Building2 className="w-4 h-4 text-concam-red hidden sm:block shrink-0" />
              <span className="font-display font-semibold text-slate-900 whitespace-nowrap truncate">
                {currentModuleLabel}
              </span>
              {activeModule === 'commandes' && selectedOrderId && (
                <>
                  <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                  <span className="font-mono-num text-xs font-medium text-concam-navy bg-slate-100 px-2 py-0.5 rounded whitespace-nowrap truncate max-w-[110px] sm:max-w-none">
                    {selectedOrderId}
                  </span>
                </>
              )}
              {activeModule === 'crm' && selectedClientId && (
                <>
                  <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                  <span className="text-xs font-medium text-concam-navy bg-slate-100 px-2 py-0.5 rounded whitespace-nowrap truncate max-w-[100px] sm:max-w-none">
                    Dossier client
                  </span>
                </>
              )}
            </div>
          </div>

          {/* Zone 2: Global Search (E5) */}
          <div className="relative flex-1 max-w-md hidden md:block">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSearchOpen(true);
                }}
                onFocus={() => setSearchOpen(true)}
                placeholder="Rechercher un client, CMD-2026-..., facture ou tâche..."
                aria-label="Recherche globale"
                className="w-full pl-9 pr-4 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-concam-sky/30 focus:border-concam-sky"
              />
            </div>

            {searchOpen && searchQuery.trim().length >= 2 && (
              <div className="absolute left-0 right-0 mt-1.5 bg-white border border-slate-200 rounded-xl shadow-lg z-50 max-h-96 overflow-y-auto p-2">
                <div className="flex items-center justify-between px-2 py-1 border-b border-slate-100 mb-1">
                  <span className="text-[11px] font-medium text-slate-500">
                    Résultats pour « {searchQuery} »
                  </span>
                  <button
                    type="button"
                    onClick={() => setSearchOpen(false)}
                    className="text-xs text-slate-400 hover:text-slate-700"
                  >
                    Fermer
                  </button>
                </div>
                {!hasSearchHits ? (
                  <p className="text-xs text-slate-500 p-3 text-center">
                    Aucun élément trouvé dans votre périmètre.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {searchResults.orders.length > 0 && (
                      <div>
                        <p className="px-2 py-0.5 text-[11px] font-semibold text-slate-400">Commandes</p>
                        {searchResults.orders.map((o) => (
                          <button
                            key={o.id}
                            type="button"
                            onClick={() => {
                              setActiveModule('commandes');
                              setSelectedOrderId(o.id);
                              setSearchOpen(false);
                              setSearchQuery('');
                            }}
                            className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-50 flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <span className="font-mono-num text-xs font-semibold text-[#033a5f] mr-2">
                                {o.id}
                              </span>
                              <span className="text-xs text-slate-800 truncate">{o.titre}</span>
                            </div>
                            <span className="text-[11px] text-slate-500 shrink-0">{o.clientNom}</span>
                          </button>
                        ))}
                      </div>
                    )}
                    {searchResults.clients.length > 0 && (
                      <div>
                        <p className="px-2 py-0.5 text-[11px] font-semibold text-slate-400">Clients</p>
                        {searchResults.clients.map((c) => (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => {
                              setActiveModule('crm');
                              setSelectedClientId(c.id);
                              setSearchOpen(false);
                              setSearchQuery('');
                            }}
                            className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-50 flex items-center justify-between"
                          >
                            <span className="text-xs font-medium text-slate-800">{c.raisonSociale}</span>
                            <span className="text-[11px] text-slate-500">{c.secteur}</span>
                          </button>
                        ))}
                      </div>
                    )}
                    {searchResults.documents.length > 0 && (
                      <div>
                        <p className="px-2 py-0.5 text-[11px] font-semibold text-slate-400">Documents</p>
                        {searchResults.documents.map((d) => (
                          <button
                            key={d.id}
                            type="button"
                            onClick={() => {
                              setActiveModule('documents');
                              setSearchOpen(false);
                              setSearchQuery('');
                            }}
                            className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-50 flex items-center justify-between"
                          >
                            <span className="font-mono-num text-xs text-slate-800">
                              {d.numero} · {d.clientNom}
                            </span>
                            <span className="font-mono-num text-[11px] text-slate-600">
                              {formatGNF(d.montantTTC)}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                    {searchResults.tasks.length > 0 && (
                      <div>
                        <p className="px-2 py-0.5 text-[11px] font-semibold text-slate-400">Tâches</p>
                        {searchResults.tasks.map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => {
                              setActiveModule('assistante');
                              setSearchOpen(false);
                              setSearchQuery('');
                            }}
                            className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-50 flex items-center justify-between gap-2"
                          >
                            <span className="text-xs font-medium text-slate-800 truncate">{t.titre}</span>
                            <span className="text-[11px] text-slate-500 shrink-0">{t.assigneA}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Zone 3: Actions & Comfort Controls */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setLowBandwidthMode(!lowBandwidthMode)}
              title={lowBandwidthMode ? 'Mode connexion 3G/4G faible activé' : 'Connexion standard'}
              aria-label="Basculer le mode faible bande passante"
              className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs rounded-lg border transition-colors ${
                lowBandwidthMode
                  ? 'bg-amber-50 border-amber-200 text-amber-800'
                  : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              {lowBandwidthMode ? <WifiOff className="w-3.5 h-3.5" /> : <Wifi className="w-3.5 h-3.5" />}
              <span className="hidden xl:inline">{lowBandwidthMode ? 'Mode 3G léger' : 'Réseau OK'}</span>
            </button>

            <button
              type="button"
              onClick={() => setFontSizeScale(fontSizeScale === 'normal' ? 'large' : 'normal')}
              title="Ajuster la taille de lecture (Exigence E6)"
              aria-label="Ajuster la taille de police"
              className="hidden sm:inline-flex items-center px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50"
            >
              {fontSizeScale === 'normal' ? 'A+' : 'A-'}
            </button>

            <button
              type="button"
              onClick={() => setShowWorkflowAssistant(!showWorkflowAssistant)}
              aria-label="Afficher ou masquer l'assistant de parcours"
              className={`inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                showWorkflowAssistant
                  ? 'concam-red-gradient border-transparent text-white shadow-sm shadow-concam-red/30'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Compass className={`w-3.5 h-3.5 ${showWorkflowAssistant ? 'text-concam-coral' : 'text-concam-navy'}`} />
              <span className="hidden sm:inline">Guide</span>
            </button>

            {criticalPriorityCount > 0 && (
              <button
                type="button"
                onClick={() => handleNavigateModule('dashboard')}
                title="Voir les actions dépassées et urgentes"
                className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-rose-200 bg-rose-50 text-rose-800 hover:bg-rose-100 whitespace-nowrap shrink-0 font-mono-num"
              >
                <span>{criticalPriorityCount} priorité(s)</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setHelpOpen(true)}
              aria-label="Aide"
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <HelpCircle className="w-4 h-4 text-concam-royal" />
              <span>Aide</span>
            </button>

            {/* Notifications Bell */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen(!notifOpen)}
                aria-label="Notifications"
                className="relative p-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white border border-slate-200 rounded-xl shadow-lg z-50 overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
                    <span className="font-display font-semibold text-sm text-slate-900">
                      Centre de notifications ({unreadCount} non lues)
                    </span>
                    <button
                      type="button"
                      onClick={markAllNotificationsRead}
                      className="text-xs text-concam-royal hover:underline font-medium"
                    >
                      Tout marquer lu
                    </button>
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                    {roleNotifications.length === 0 ? (
                      <p className="p-4 text-xs text-slate-500 text-center">Aucune notification pour votre profil.</p>
                    ) : (
                      roleNotifications.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => {
                            markNotificationRead(n.id);
                            if (n.commandeId) {
                              setActiveModule('commandes');
                              setSelectedOrderId(n.commandeId);
                              setNotifOpen(false);
                            }
                          }}
                          className={`w-full text-left px-4 py-3 hover:bg-slate-50 transition-colors ${
                            !n.lu ? 'bg-slate-50/80' : 'bg-white'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-xs font-semibold text-slate-900">{n.titre}</p>
                            <span className="text-[11px] text-slate-400 whitespace-nowrap">{n.date}</span>
                          </div>
                          <p className="text-xs text-slate-600 mt-1">{n.message}</p>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {canCreateOrder && (
              <button
                type="button"
                onClick={() => setOpenNewOrderWizard(true)}
                className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 text-xs font-semibold rounded-lg concam-red-gradient hover:brightness-110 text-white transition shadow-sm shadow-concam-red/40 whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span className="sm:hidden">Commande</span>
                <span className="hidden sm:inline">Nouvelle commande</span>
              </button>
            )}
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 p-3.5 lg:p-5 max-w-[1440px] w-full mx-auto">
          <WorkflowAssistantBanner />
          {children}
        </main>
      </div>

      {/* Contextual Help Modal (Exigence E4) */}
      {helpOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="help-modal-title"
            className="bg-white border border-slate-200 rounded-xl max-w-lg w-full p-6 shadow-xl space-y-4"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-concam-orange">Aide contextuelle · Guide d'usage</p>
                <h2 id="help-modal-title" className="text-lg font-display font-bold text-slate-900 mt-0.5">
                  {helpContent.titre}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setHelpOpen(false)}
                aria-label="Fermer l'aide"
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-sm text-slate-700 leading-relaxed">{helpContent.resume}</p>
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-2">
              <p className="text-xs font-semibold text-slate-900">Règles clés sur cet écran</p>
              <ul className="space-y-1.5 text-xs text-slate-700">
                {helpContent.conseils.map((c, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 text-emerald-600 mt-0.5 shrink-0" />
                    <span>{c}</span>
                  </li>
                ))}
              </ul>
            </div>
            <p className="text-xs text-slate-500">{helpContent.guideProfil}</p>
            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setHelpOpen(false)}
                className="px-4 py-2 text-xs font-semibold rounded-lg concam-red-gradient hover:brightness-110 text-white"
              >
                Compris
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toastMessage && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-50 px-4 py-3 rounded-lg border shadow-lg text-xs font-medium flex items-center gap-2.5 max-w-md ${
            toastMessage.type === 'error'
              ? 'bg-rose-50 border-rose-200 text-rose-900'
              : toastMessage.type === 'warning'
              ? 'bg-amber-50 border-amber-200 text-amber-900'
              : 'bg-white border-slate-200 text-slate-900'
          }`}
        >
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${
              toastMessage.type === 'error'
                ? 'bg-rose-600'
                : toastMessage.type === 'warning'
                ? 'bg-amber-600'
                : 'bg-emerald-600'
            }`}
          />
          <span>{toastMessage.text}</span>
        </div>
      )}
    </div>
  );
};
