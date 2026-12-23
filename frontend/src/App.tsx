import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { AuthProvider } from "./auth/AuthContext";
import { useAuth } from "./auth/useAuth";
import { ThemeProvider } from "./theme/ThemeContext";
import { DashboardPage } from "./features/dashboard/DashboardPage";
import { ClaimsPage } from "./features/claims/ClaimsPage";
import { PoliciesPage } from "./features/policies/PoliciesPage";
import { PolicyholdersPage } from "./features/policyholders/PolicyholdersPage";
import { ReimbursementsPage } from "./features/reimbursements/ReimbursementsPage";
import { LoginPage } from "./features/auth/LoginPage";
import { ChangePasswordPage } from "./features/auth/ChangePasswordPage";
import { UsersPage } from "./features/users/UsersPage";
import { AppShell, type AppView } from "./layouts/AppShell";
import { checkApiHealth } from "./services/api";
import { getErrorMessage } from "./utils/format";
import "./App.css";

type ConnectionStatus = "checking" | "connected" | "disconnected";

function AppContent() {
  const { t } = useTranslation();
  const { user, initializing, logout } = useAuth();
  const [activeView, setActiveView] = useState<AppView>("overview");
  const [connectionStatus, setConnectionStatus] =
    useState<ConnectionStatus>("checking");
  const [connectionError, setConnectionError] = useState<string | null>(null);

  const checkConnection = useCallback(async () => {
    setConnectionStatus("checking");
    setConnectionError(null);

    try {
      const result = await checkApiHealth();
      if (result.status !== "ok") {
        throw new Error("Unexpected backend response.");
      }
      setConnectionStatus("connected");
    } catch (error) {
      setConnectionStatus("disconnected");
      setConnectionError(getErrorMessage(error));
    }
  }, []);

  useEffect(() => {
    if (!user || user.must_change_password) return;
    let cancelled = false;

    async function initialHealthCheck() {
      try {
        const result = await checkApiHealth();
        if (result.status !== "ok") {
          throw new Error("Unexpected backend response.");
        }
        if (!cancelled) setConnectionStatus("connected");
      } catch (error) {
        if (!cancelled) {
          setConnectionStatus("disconnected");
          setConnectionError(getErrorMessage(error));
        }
      }
    }

    void initialHealthCheck();
    return () => {
      cancelled = true;
    };
  }, [user]);

  if (initializing) {
    return (
      <main className="auth-page">
        <div className="loading-state" role="status">
          <span className="loading-spinner" />
          {t("common.loading")}
        </div>
      </main>
    );
  }

  if (!user) return <LoginPage />;
  if (user.must_change_password) return <ChangePasswordPage />;

  const canManageClaims =
    user.role === "admin" || user.role === "claims_handler";
  const canRecordReimbursements =
    user.role === "admin" || user.role === "finance";

  return (
    <AppShell
      activeView={activeView}
      connectionStatus={connectionStatus}
      connectionError={connectionError}
      onNavigate={setActiveView}
      onCheckConnection={() => void checkConnection()}
      currentUser={user}
      onLogout={() => void logout()}
    >
      {activeView === "overview" && (
        <DashboardPage
          onNavigate={setActiveView}
          canCreateClaims={canManageClaims}
        />
      )}
      {activeView === "policyholders" && (
        <PolicyholdersPage canCreate={canManageClaims} />
      )}
      {activeView === "policies" && (
        <PoliciesPage canCreate={canManageClaims} />
      )}
      {activeView === "claims" && (
        <ClaimsPage
          canManageClaims={canManageClaims}
          canRecordReimbursements={canRecordReimbursements}
        />
      )}
      {activeView === "reimbursements" && <ReimbursementsPage />}
      {activeView === "users" && user.role === "admin" && <UsersPage />}
    </AppShell>
  );
}

function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <AppContent />
      </AuthProvider>
    </ThemeProvider>
  );
}

export default App;
