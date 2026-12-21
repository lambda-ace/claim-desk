import { useEffect, useState } from "react";
import { checkApiHealth } from "./services/api";
import "./App.css";

type ConnectionStatus = "checking" | "connected" | "disconnected";

function App() {
  const [status, setStatus] = useState<ConnectionStatus>("checking");
  const [error, setError] = useState<string | null>(null);

  // Automatically check the backend when the application loads.
  useEffect(() => {
    let cancelled = false;

    async function initialHealthCheck() {
      try {
        const result = await checkApiHealth();

        if (cancelled) return;

        if (result.status !== "ok") {
          throw new Error("Unexpected health response.");
        }

        setStatus("connected");
      } catch (err) {
        if (cancelled) return;

        setStatus("disconnected");
        setError(
          err instanceof Error ? err.message : "Unknown connection error."
        );
      }
    }

    void initialHealthCheck();

    return () => {
      cancelled = true;
    };
  }, []);

  // Allow the user to manually check the connection.
  async function checkConnection() {
    setStatus("checking");
    setError(null);

    try {
      const result = await checkApiHealth();

      if (result.status !== "ok") {
        throw new Error("Unexpected health response.");
      }

      setStatus("connected");
    } catch (err) {
      setStatus("disconnected");
      setError(
        err instanceof Error ? err.message : "Unknown connection error."
      );
    }
  }

  return (
    <main className="app">
      <header className="header">
        <h1>ClaimDesk</h1>
        <span className="subtitle">Insurance Claims Management</span>
      </header>

      <section className="status-card">
        <h2>System Status</h2>

        <div className={`status status-${status}`}>
          <span className="status-indicator" />
          {status === "checking" && "Checking backend..."}
          {status === "connected" && "Backend connected"}
          {status === "disconnected" && "Backend disconnected"}
        </div>

        {error && <p className="error">{error}</p>}

        <button
          onClick={() => void checkConnection()}
          disabled={status === "checking"}
        >
          Check connection
        </button>
      </section>

      <footer>
        ClaimDesk · Development version 0.1.0
      </footer>
    </main>
  );
}

export default App;
