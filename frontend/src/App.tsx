import { useCallback, useEffect, useState } from "react";
import { DashboardPage } from "./features/dashboard/DashboardPage";
import { ClaimsPage } from "./features/claims/ClaimsPage";
import { PoliciesPage } from "./features/policies/PoliciesPage";
import { PolicyholdersPage } from "./features/policyholders/PolicyholdersPage";
import { ReimbursementsPage } from "./features/reimbursements/ReimbursementsPage";
import { AppShell, type AppView } from "./layouts/AppShell";
import { checkApiHealth } from "./services/api";
import { getErrorMessage } from "./utils/format";
import "./App.css";

type ConnectionStatus = "checking" | "connected" | "disconnected";

function App() {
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
  }, []);

  return (
    <AppShell
      activeView={activeView}
      connectionStatus={connectionStatus}
      connectionError={connectionError}
      onNavigate={setActiveView}
      onCheckConnection={() => void checkConnection()}
    >
      {activeView === "overview" && (
        <DashboardPage onNavigate={setActiveView} />
      )}
      {activeView === "policyholders" && <PolicyholdersPage />}
      {activeView === "policies" && <PoliciesPage />}
      {activeView === "claims" && <ClaimsPage />}
      {activeView === "reimbursements" && <ReimbursementsPage />}
    </AppShell>
  );
}

export default App;
