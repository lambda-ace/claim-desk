import { useEffect, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Icon, type IconName } from "../components/ui/Icon";
import { PreferenceSelectors } from "../components/ui/PreferenceSelectors";
import type { AuthUser } from "../services/api";

export type AppView =
  | "overview"
  | "policyholders"
  | "policies"
  | "claims"
  | "reimbursements"
  | "users";

interface AppShellProps {
  activeView: AppView;
  connectionStatus: "checking" | "connected" | "disconnected";
  connectionError: string | null;
  onNavigate: (view: AppView) => void;
  onCheckConnection: () => void;
  currentUser: AuthUser;
  onLogout: () => void;
  children: ReactNode;
}

const navigation: {
  view: AppView;
  icon: IconName;
  adminOnly?: boolean;
}[] = [
  { view: "overview", icon: "overview" },
  { view: "policyholders", icon: "policyholders" },
  { view: "policies", icon: "policies" },
  { view: "claims", icon: "claims" },
  {
    view: "reimbursements",
    icon: "reimbursements",
  },
  { view: "users", icon: "policyholders", adminOnly: true },
];

const viewTitles: Record<AppView, { eyebrow: string; title: string }> = {
  overview: {
    eyebrow: "header.overviewEyebrow",
    title: "header.overviewTitle",
  },
  policyholders: {
    eyebrow: "header.policyholdersEyebrow",
    title: "header.policyholdersTitle",
  },
  policies: {
    eyebrow: "header.policiesEyebrow",
    title: "header.policiesTitle",
  },
  claims: {
    eyebrow: "header.claimsEyebrow",
    title: "header.claimsTitle",
  },
  reimbursements: {
    eyebrow: "header.reimbursementsEyebrow",
    title: "header.reimbursementsTitle",
  },
  users: {
    eyebrow: "header.usersEyebrow",
    title: "header.usersTitle",
  },
};

export function AppShell({
  activeView,
  connectionStatus,
  connectionError,
  onNavigate,
  onCheckConnection,
  currentUser,
  onLogout,
  children,
}: AppShellProps) {
  const { t } = useTranslation();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  useEffect(() => {
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setSidebarOpen(false);
    }

    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, []);

  function navigate(view: AppView) {
    onNavigate(view);
    setSidebarOpen(false);
  }

  return (
    <div className="app-shell">
      <button
        type="button"
        className={`sidebar-overlay${sidebarOpen ? " is-visible" : ""}`}
        aria-label={t("navigation.closeNavigation")}
        tabIndex={sidebarOpen ? 0 : -1}
        onClick={() => setSidebarOpen(false)}
      />

      <aside
        id="primary-sidebar"
        className={`sidebar${sidebarOpen ? " is-open" : ""}`}
      >
        <div className="brand">
          <div className="brand-mark">CD</div>
          <div>
            <strong>ClaimDesk</strong>
            <span>{t("common.claimsManagement")}</span>
          </div>
        </div>

        <nav aria-label={t("navigation.primaryNavigation")}>
          <span className="nav-label">{t("navigation.workspace")}</span>
          {navigation
            .filter(
              ({ adminOnly }) =>
                !adminOnly || currentUser.role === "admin",
            )
            .map(({ view, icon }) => (
            <button
              key={view}
              type="button"
              className={`nav-item${activeView === view ? " active" : ""}`}
              onClick={() => navigate(view)}
              aria-current={activeView === view ? "page" : undefined}
            >
              <Icon name={icon} />
              <span>{t(`navigation.${view}`)}</span>
            </button>
            ))}
        </nav>

        <div className="sidebar-footer">
          <span className="sidebar-footer-label">
            {t("navigation.localWorkspace")}
          </span>
          <strong>{t("navigation.developmentData")}</strong>
          <span>{t("navigation.fictionalRecords")}</span>
        </div>
      </aside>

      <div className="workspace">
        {currentUser.email === "demo-visitor@claimdesk.invalid" && (
          <div
            className="demo-banner"
            role="region"
            aria-label={t("navigation.demoMode")}
          >
            <strong>{t("navigation.demoMode")}</strong>
            <span>{t("navigation.demoBanner")}</span>
          </div>
        )}
        <header className="app-header">
          <button
            type="button"
            className="menu-button"
            aria-label={t("navigation.openNavigation")}
            aria-controls="primary-sidebar"
            aria-expanded={sidebarOpen}
            onClick={() => setSidebarOpen(true)}
          >
            <span />
            <span />
            <span />
          </button>
          <div>
            <span className="header-eyebrow">
              {t(viewTitles[activeView].eyebrow)}
            </span>
            <h1>{t(viewTitles[activeView].title)}</h1>
          </div>
          <div className="header-actions">
            <PreferenceSelectors />
            <div className="user-summary">
              <strong>{currentUser.full_name}</strong>
              <span>{t(`roles.${currentUser.role}`)}</span>
            </div>
            <button
              type="button"
              className="secondary-button"
              onClick={onLogout}
            >
              {t("header.logout")}
            </button>
            <button
              type="button"
              className={`connection-pill ${connectionStatus}`}
              onClick={onCheckConnection}
              title={connectionError ?? t("header.checkConnection")}
            >
              <span className="connection-dot" />
              {connectionStatus === "checking" && t("header.checking")}
              {connectionStatus === "connected" && t("header.connected")}
              {connectionStatus === "disconnected" && t("header.unavailable")}
            </button>
          </div>
        </header>

        <main className="main-content">{children}</main>
      </div>
    </div>
  );
}
