import {
  useCallback,
  useEffect,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  checkApiHealth,
  createClaim,
  createPolicy,
  createPolicyholder,
  getClaim,
  listClaims,
  listPolicies,
  listPolicyholders,
  updateClaim,
  type Claim,
  type ClaimStatus,
  type Policy,
  type Policyholder,
} from "./services/api";
import "./App.css";

type AppView = "overview" | "policyholders" | "policies" | "claims";
type ConnectionStatus = "checking" | "connected" | "disconnected";
type IconName =
  | "overview"
  | "policyholders"
  | "policies"
  | "claims"
  | "plus"
  | "chevron"
  | "close";

const PAGE_SIZE = 10;
const CLAIM_STATUSES: ClaimStatus[] = [
  "submitted",
  "under_review",
  "approved",
  "rejected",
  "closed",
];

function Icon({ name }: { name: IconName }) {
  const paths: Record<IconName, ReactNode> = {
    overview: (
      <>
        <rect x="3" y="3" width="7" height="7" rx="1" />
        <rect x="14" y="3" width="7" height="7" rx="1" />
        <rect x="3" y="14" width="7" height="7" rx="1" />
        <rect x="14" y="14" width="7" height="7" rx="1" />
      </>
    ),
    policyholders: (
      <>
        <circle cx="9" cy="7" r="3" />
        <path d="M3.5 21v-2.2A5.8 5.8 0 0 1 9.3 13h.4a5.8 5.8 0 0 1 5.8 5.8V21" />
        <path d="M16 11a3 3 0 0 0 0-6M17 14h4M19 12v4" />
      </>
    ),
    policies: (
      <>
        <path d="M6 3h9l4 4v14H6z" />
        <path d="M14 3v5h5M9 12h7M9 16h7" />
      </>
    ),
    claims: (
      <>
        <path d="M7 3h10v4H7zM5 7h14v14H5z" />
        <path d="M9 12h6M9 16h4" />
      </>
    ),
    plus: <path d="M12 5v14M5 12h14" />,
    chevron: <path d="m9 18 6-6-6-6" />,
    close: <path d="M6 6l12 12M18 6 6 18" />,
  };

  return (
    <svg
      aria-hidden="true"
      className="icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {paths[name]}
    </svg>
  );
}

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat("en-US", {
        year: "numeric",
        month: "short",
        day: "numeric",
      }).format(date);
}

function formatDateTime(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat("en-US", {
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
      }).format(date);
}

function formatCurrency(value: string): string {
  const amount = Number(value);
  return Number.isNaN(amount)
    ? value
    : new Intl.NumberFormat("en-US", {
        style: "currency",
        currency: "USD",
      }).format(amount);
}

function statusLabel(status: ClaimStatus): string {
  return status.replaceAll("_", " ");
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "An unexpected error occurred.";
}

async function fetchAllPolicyholders(): Promise<Policyholder[]> {
  const policyholders: Policyholder[] = [];
  let offset = 0;

  while (true) {
    const page = await listPolicyholders({ offset, limit: 100 });
    policyholders.push(...page.items);
    offset += page.items.length;

    if (page.items.length === 0 || offset >= page.total) {
      return policyholders;
    }
  }
}

async function fetchAllPolicies(): Promise<Policy[]> {
  const policies: Policy[] = [];
  let offset = 0;

  while (true) {
    const page = await listPolicies({ offset, limit: 100 });
    policies.push(...page.items);
    offset += page.items.length;

    if (page.items.length === 0 || offset >= page.total) {
      return policies;
    }
  }
}

function App() {
  const [activeView, setActiveView] = useState<AppView>("overview");
  const [connectionStatus, setConnectionStatus] =
    useState<ConnectionStatus>("checking");
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);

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
        if (!cancelled) {
          setConnectionStatus("connected");
        }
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

  function navigate(view: AppView) {
    setActiveView(view);
    setSidebarOpen(false);
  }

  const viewTitles: Record<AppView, { eyebrow: string; title: string }> = {
    overview: {
      eyebrow: "Claims operations",
      title: "Operations overview",
    },
    policyholders: {
      eyebrow: "Customer records",
      title: "Policyholders",
    },
    policies: {
      eyebrow: "Coverage records",
      title: "Insurance policies",
    },
    claims: {
      eyebrow: "Claim workflow",
      title: "Claims",
    },
  };

  return (
    <div className="app-shell">
      <button
        className={`sidebar-overlay${sidebarOpen ? " is-visible" : ""}`}
        aria-label="Close navigation"
        onClick={() => setSidebarOpen(false)}
      />

      <aside className={`sidebar${sidebarOpen ? " is-open" : ""}`}>
        <div className="brand">
          <div className="brand-mark">CD</div>
          <div>
            <strong>ClaimDesk</strong>
            <span>Claims management</span>
          </div>
        </div>

        <nav aria-label="Primary navigation">
          <span className="nav-label">Workspace</span>
          {(
            [
              ["overview", "Overview", "overview"],
              ["policyholders", "Policyholders", "policyholders"],
              ["policies", "Insurance policies", "policies"],
              ["claims", "Claims", "claims"],
            ] as const
          ).map(([view, label, icon]) => (
            <button
              key={view}
              className={`nav-item${activeView === view ? " active" : ""}`}
              onClick={() => navigate(view)}
              aria-current={activeView === view ? "page" : undefined}
            >
              <Icon name={icon} />
              <span>{label}</span>
            </button>
          ))}
        </nav>

        <div className="sidebar-footer">
          <span className="sidebar-footer-label">Local workspace</span>
          <strong>Development data</strong>
          <span>Fictional records only</span>
        </div>
      </aside>

      <div className="workspace">
        <header className="app-header">
          <button
            className="menu-button"
            aria-label="Open navigation"
            onClick={() => setSidebarOpen(true)}
          >
            <span />
            <span />
            <span />
          </button>
          <div>
            <span className="header-eyebrow">{viewTitles[activeView].eyebrow}</span>
            <h1>{viewTitles[activeView].title}</h1>
          </div>
          <div className="header-actions">
            <button
              className={`connection-pill ${connectionStatus}`}
              onClick={() => void checkConnection()}
              title={connectionError ?? "Check backend connection"}
            >
              <span className="connection-dot" />
              {connectionStatus === "checking" && "Checking"}
              {connectionStatus === "connected" && "API connected"}
              {connectionStatus === "disconnected" && "API unavailable"}
            </button>
          </div>
        </header>

        <main className="main-content">
          {activeView === "overview" && (
            <OverviewView onNavigate={navigate} />
          )}
          {activeView === "policyholders" && <PolicyholdersView />}
          {activeView === "policies" && <PoliciesView />}
          {activeView === "claims" && <ClaimsView />}
        </main>
      </div>
    </div>
  );
}

function OverviewView({
  onNavigate,
}: {
  onNavigate: (view: AppView) => void;
}) {
  const [policyholderCount, setPolicyholderCount] = useState<number | null>(null);
  const [policyCount, setPolicyCount] = useState<number | null>(null);
  const [claimCount, setClaimCount] = useState<number | null>(null);
  const [recentClaims, setRecentClaims] = useState<Claim[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadOverview() {
      try {
        const [policyholders, policies, claims, recent] = await Promise.all([
          listPolicyholders({ limit: 1 }),
          listPolicies({ limit: 1 }),
          listClaims({ limit: 1 }),
          listClaims({ limit: 5 }),
        ]);

        if (cancelled) return;
        setPolicyholderCount(policyholders.total);
        setPolicyCount(policies.total);
        setClaimCount(claims.total);
        setRecentClaims(recent.items);
      } catch (loadError) {
        if (!cancelled) {
          setError(getErrorMessage(loadError));
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadOverview();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="view">
      <section className="page-intro">
        <div>
          <h2>Good day. Here is your claims workspace.</h2>
          <p>Monitor records, intake new claims, and keep claim details current.</p>
        </div>
        <button className="primary-button" onClick={() => onNavigate("claims")}>
          <Icon name="plus" />
          Register claim
        </button>
      </section>

      {error && <div className="alert error-alert">{error}</div>}

      <section className="metric-grid" aria-label="Workspace totals">
        <MetricCard
          label="Policyholders"
          value={policyholderCount}
          loading={loading}
          onClick={() => onNavigate("policyholders")}
        />
        <MetricCard
          label="Insurance policies"
          value={policyCount}
          loading={loading}
          onClick={() => onNavigate("policies")}
        />
        <MetricCard
          label="Claims"
          value={claimCount}
          loading={loading}
          onClick={() => onNavigate("claims")}
        />
      </section>

      <section className="panel">
        <div className="panel-header">
          <div>
            <h2>Recent claims</h2>
            <p>Latest claim records returned by the API.</p>
          </div>
          <button className="text-button" onClick={() => onNavigate("claims")}>
            View all claims <Icon name="chevron" />
          </button>
        </div>

        {loading ? (
          <LoadingState label="Loading recent claims…" />
        ) : recentClaims.length === 0 ? (
          <EmptyState
            title="No claims yet"
            description="Register the first claim to begin the workflow."
            actionLabel="Register claim"
            onAction={() => onNavigate("claims")}
          />
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Claim</th>
                  <th>Incident date</th>
                  <th>Amount</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {recentClaims.map((claim) => (
                  <tr key={claim.id}>
                    <td data-label="Claim">
                      <strong>{claim.claim_number}</strong>
                      <span className="cell-secondary">Policy #{claim.policy_id}</span>
                    </td>
                    <td data-label="Incident date">
                      {formatDate(claim.incident_date)}
                    </td>
                    <td data-label="Amount">
                      {formatCurrency(claim.claimed_amount)}
                    </td>
                    <td data-label="Status">
                      <StatusBadge status={claim.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

function MetricCard({
  label,
  value,
  loading,
  onClick,
}: {
  label: string;
  value: number | null;
  loading: boolean;
  onClick: () => void;
}) {
  return (
    <button className="metric-card" onClick={onClick}>
      <span>{label}</span>
      <strong>{loading ? "—" : value ?? "—"}</strong>
      <span className="metric-link">
        Open records <Icon name="chevron" />
      </span>
    </button>
  );
}

function PolicyholdersView() {
  const [items, setItems] = useState<Policyholder[]>([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);

      try {
        const page = await listPolicyholders({ offset, limit: PAGE_SIZE });
        if (!cancelled) {
          setItems(page.items);
          setTotal(page.total);
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(getErrorMessage(loadError));
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [offset, reloadKey]);

  function handleCreated() {
    setShowForm(false);
    setOffset(0);
    setReloadKey((key) => key + 1);
  }

  return (
    <div className="view">
      <PageHeading
        title="Policyholder records"
        description="Create and review policyholders associated with insurance policies."
        actionLabel="New policyholder"
        onAction={() => setShowForm(true)}
      />

      {showForm && (
        <PolicyholderForm
          onCancel={() => setShowForm(false)}
          onCreated={handleCreated}
        />
      )}

      {error && <div className="alert error-alert">{error}</div>}

      <section className="panel">
        <div className="panel-header">
          <div>
            <h2>All policyholders</h2>
            <p>{total} records in the workspace</p>
          </div>
        </div>

        {loading ? (
          <LoadingState label="Loading policyholders…" />
        ) : items.length === 0 ? (
          <EmptyState
            title="No policyholders"
            description="Create the first policyholder to add insurance policies."
            actionLabel="New policyholder"
            onAction={() => setShowForm(true)}
          />
        ) : (
          <>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Email</th>
                    <th>Phone</th>
                    <th>Created</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((policyholder) => (
                    <tr key={policyholder.id}>
                      <td data-label="Name">
                        <strong>{policyholder.full_name}</strong>
                        <span className="cell-secondary">
                          Record #{policyholder.id}
                        </span>
                      </td>
                      <td data-label="Email">
                        {policyholder.email ?? "—"}
                      </td>
                      <td data-label="Phone">
                        {policyholder.phone ?? "—"}
                      </td>
                      <td data-label="Created">
                        {formatDate(policyholder.created_at)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination
              offset={offset}
              limit={PAGE_SIZE}
              total={total}
              onChange={setOffset}
            />
          </>
        )}
      </section>
    </div>
  );
}

function PolicyholderForm({
  onCancel,
  onCreated,
}: {
  onCancel: () => void;
  onCreated: () => void;
}) {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    const email = String(formData.get("email") ?? "").trim();
    const phone = String(formData.get("phone") ?? "").trim();

    setSubmitting(true);
    setError(null);

    try {
      await createPolicyholder({
        full_name: String(formData.get("full_name") ?? "").trim(),
        ...(email ? { email } : {}),
        ...(phone ? { phone } : {}),
      });
      form.reset();
      onCreated();
    } catch (submitError) {
      setError(getErrorMessage(submitError));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="form-panel" aria-labelledby="policyholder-form-title">
      <div className="form-panel-header">
        <div>
          <h2 id="policyholder-form-title">New policyholder</h2>
          <p>Add a customer record before creating policies.</p>
        </div>
        <button
          className="icon-button"
          aria-label="Close policyholder form"
          onClick={onCancel}
        >
          <Icon name="close" />
        </button>
      </div>
      {error && <div className="alert error-alert">{error}</div>}
      <form onSubmit={(event) => void handleSubmit(event)}>
        <div className="form-grid">
          <label className="field field-wide">
            <span>Full name</span>
            <input
              name="full_name"
              required
              maxLength={200}
              autoComplete="name"
            />
          </label>
          <label className="field">
            <span>Email</span>
            <input
              name="email"
              type="email"
              maxLength={320}
              autoComplete="email"
            />
          </label>
          <label className="field">
            <span>Phone</span>
            <input
              name="phone"
              maxLength={30}
              autoComplete="tel"
            />
          </label>
        </div>
        <div className="form-actions">
          <button type="button" className="secondary-button" onClick={onCancel}>
            Cancel
          </button>
          <button type="submit" className="primary-button" disabled={submitting}>
            {submitting ? "Saving…" : "Create policyholder"}
          </button>
        </div>
      </form>
    </section>
  );
}

function PoliciesView() {
  const [items, setItems] = useState<Policy[]>([]);
  const [policyholders, setPolicyholders] = useState<Policyholder[]>([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [filter, setFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;

    async function loadOptions() {
      try {
        const options = await fetchAllPolicyholders();
        if (!cancelled) setPolicyholders(options);
      } catch (loadError) {
        if (!cancelled) setError(getErrorMessage(loadError));
      }
    }

    void loadOptions();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);

      try {
        const page = await listPolicies({
          offset,
          limit: PAGE_SIZE,
          ...(filter ? { policyholder_id: Number(filter) } : {}),
        });
        if (!cancelled) {
          setItems(page.items);
          setTotal(page.total);
        }
      } catch (loadError) {
        if (!cancelled) setError(getErrorMessage(loadError));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [filter, offset, reloadKey]);

  function handleCreated() {
    setShowForm(false);
    setOffset(0);
    setReloadKey((key) => key + 1);
  }

  const policyholderNames = new Map(
    policyholders.map((policyholder) => [
      policyholder.id,
      policyholder.full_name,
    ]),
  );

  return (
    <div className="view">
      <PageHeading
        title="Insurance policies"
        description="Review coverage records and associate them with policyholders."
        actionLabel="New policy"
        onAction={() => setShowForm(true)}
      />

      {showForm && (
        <PolicyForm
          policyholders={policyholders}
          onCancel={() => setShowForm(false)}
          onCreated={handleCreated}
        />
      )}

      {error && <div className="alert error-alert">{error}</div>}

      <section className="panel">
        <div className="panel-header panel-header-controls">
          <div>
            <h2>All policies</h2>
            <p>{total} records in the workspace</p>
          </div>
          <label className="compact-field">
            <span>Policyholder</span>
            <select
              value={filter}
              onChange={(event) => {
                setFilter(event.target.value);
                setOffset(0);
              }}
            >
              <option value="">All policyholders</option>
              {policyholders.map((policyholder) => (
                <option key={policyholder.id} value={policyholder.id}>
                  {policyholder.full_name}
                </option>
              ))}
            </select>
          </label>
        </div>

        {loading ? (
          <LoadingState label="Loading policies…" />
        ) : items.length === 0 ? (
          <EmptyState
            title="No policies found"
            description={
              filter
                ? "No policies match this policyholder."
                : "Create a policy for an existing policyholder."
            }
            actionLabel="New policy"
            onAction={() => setShowForm(true)}
          />
        ) : (
          <>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Policy number</th>
                    <th>Policyholder</th>
                    <th>Type</th>
                    <th>Coverage limit</th>
                    <th>Created</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((policy) => (
                    <tr key={policy.id}>
                      <td data-label="Policy number">
                        <strong>{policy.policy_number}</strong>
                        <span className="cell-secondary">Record #{policy.id}</span>
                      </td>
                      <td data-label="Policyholder">
                        {policyholderNames.get(policy.policyholder_id) ??
                          `Policyholder #${policy.policyholder_id}`}
                      </td>
                      <td data-label="Type" className="capitalize">
                        {policy.policy_type}
                      </td>
                      <td data-label="Coverage limit">
                        {formatCurrency(policy.coverage_limit)}
                      </td>
                      <td data-label="Created">
                        {formatDate(policy.created_at)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination
              offset={offset}
              limit={PAGE_SIZE}
              total={total}
              onChange={setOffset}
            />
          </>
        )}
      </section>
    </div>
  );
}

function PolicyForm({
  policyholders,
  onCancel,
  onCreated,
}: {
  policyholders: Policyholder[];
  onCancel: () => void;
  onCreated: () => void;
}) {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);

    setSubmitting(true);
    setError(null);

    try {
      await createPolicy({
        policyholder_id: Number(formData.get("policyholder_id")),
        policy_number: String(formData.get("policy_number") ?? "").trim(),
        policy_type: String(formData.get("policy_type") ?? "").trim(),
        coverage_limit: String(formData.get("coverage_limit") ?? "").trim(),
      });
      form.reset();
      onCreated();
    } catch (submitError) {
      setError(getErrorMessage(submitError));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="form-panel" aria-labelledby="policy-form-title">
      <div className="form-panel-header">
        <div>
          <h2 id="policy-form-title">New insurance policy</h2>
          <p>Associate coverage with an existing policyholder.</p>
        </div>
        <button
          className="icon-button"
          aria-label="Close policy form"
          onClick={onCancel}
        >
          <Icon name="close" />
        </button>
      </div>
      {error && <div className="alert error-alert">{error}</div>}
      {policyholders.length === 0 ? (
        <div className="inline-empty">
          Create a policyholder before adding an insurance policy.
        </div>
      ) : (
        <form onSubmit={(event) => void handleSubmit(event)}>
          <div className="form-grid">
            <label className="field field-wide">
              <span>Policyholder</span>
              <select name="policyholder_id" required>
                <option value="">Select a policyholder</option>
                {policyholders.map((policyholder) => (
                  <option key={policyholder.id} value={policyholder.id}>
                    {policyholder.full_name}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Policy number</span>
              <input name="policy_number" required maxLength={64} />
            </label>
            <label className="field">
              <span>Policy type</span>
              <input name="policy_type" required maxLength={50} />
            </label>
            <label className="field">
              <span>Coverage limit</span>
              <div className="input-prefix">
                <span>$</span>
                <input
                  name="coverage_limit"
                  type="number"
                  required
                  min="0.01"
                  step="0.01"
                  inputMode="decimal"
                />
              </div>
            </label>
          </div>
          <div className="form-actions">
            <button
              type="button"
              className="secondary-button"
              onClick={onCancel}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="primary-button"
              disabled={submitting}
            >
              {submitting ? "Saving…" : "Create policy"}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}

function ClaimsView() {
  const [items, setItems] = useState<Claim[]>([]);
  const [policies, setPolicies] = useState<Policy[]>([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [policyFilter, setPolicyFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [selectedClaimId, setSelectedClaimId] = useState<number | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;

    async function loadOptions() {
      try {
        const options = await fetchAllPolicies();
        if (!cancelled) setPolicies(options);
      } catch (loadError) {
        if (!cancelled) setError(getErrorMessage(loadError));
      }
    }

    void loadOptions();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);

      try {
        const page = await listClaims({
          offset,
          limit: PAGE_SIZE,
          ...(policyFilter ? { policy_id: Number(policyFilter) } : {}),
          ...(statusFilter
            ? { status: statusFilter as ClaimStatus }
            : {}),
        });
        if (!cancelled) {
          setItems(page.items);
          setTotal(page.total);
        }
      } catch (loadError) {
        if (!cancelled) setError(getErrorMessage(loadError));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [offset, policyFilter, reloadKey, statusFilter]);

  function handleCreated() {
    setShowForm(false);
    setOffset(0);
    setReloadKey((key) => key + 1);
  }

  function handleUpdated() {
    setSelectedClaimId(null);
    setReloadKey((key) => key + 1);
  }

  const policyNumbers = new Map(
    policies.map((policy) => [policy.id, policy.policy_number]),
  );

  return (
    <div className="view">
      <PageHeading
        title="Claims"
        description="Register claims and review the permitted claim details."
        actionLabel="Register claim"
        onAction={() => setShowForm(true)}
      />

      {showForm && (
        <ClaimForm
          policies={policies}
          onCancel={() => setShowForm(false)}
          onCreated={handleCreated}
        />
      )}

      {error && <div className="alert error-alert">{error}</div>}

      <section className="panel">
        <div className="panel-header panel-header-controls">
          <div>
            <h2>All claims</h2>
            <p>{total} records in the workspace</p>
          </div>
          <div className="filter-row">
            <label className="compact-field">
              <span>Policy</span>
              <select
                value={policyFilter}
                onChange={(event) => {
                  setPolicyFilter(event.target.value);
                  setOffset(0);
                }}
              >
                <option value="">All policies</option>
                {policies.map((policy) => (
                  <option key={policy.id} value={policy.id}>
                    {policy.policy_number}
                  </option>
                ))}
              </select>
            </label>
            <label className="compact-field">
              <span>Status</span>
              <select
                value={statusFilter}
                onChange={(event) => {
                  setStatusFilter(event.target.value);
                  setOffset(0);
                }}
              >
                <option value="">All statuses</option>
                {CLAIM_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {statusLabel(status)}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>

        {loading ? (
          <LoadingState label="Loading claims…" />
        ) : items.length === 0 ? (
          <EmptyState
            title="No claims found"
            description={
              policyFilter || statusFilter
                ? "No claims match the selected filters."
                : "Register the first claim for an existing policy."
            }
            actionLabel="Register claim"
            onAction={() => setShowForm(true)}
          />
        ) : (
          <>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Claim</th>
                    <th>Policy</th>
                    <th>Incident date</th>
                    <th>Claimed amount</th>
                    <th>Status</th>
                    <th aria-label="Actions" />
                  </tr>
                </thead>
                <tbody>
                  {items.map((claim) => (
                    <tr key={claim.id}>
                      <td data-label="Claim">
                        <strong>{claim.claim_number}</strong>
                        <span className="cell-secondary">
                          Record #{claim.id}
                        </span>
                      </td>
                      <td data-label="Policy">
                        {policyNumbers.get(claim.policy_id) ??
                          `Policy #${claim.policy_id}`}
                      </td>
                      <td data-label="Incident date">
                        {formatDate(claim.incident_date)}
                      </td>
                      <td data-label="Claimed amount">
                        {formatCurrency(claim.claimed_amount)}
                      </td>
                      <td data-label="Status">
                        <StatusBadge status={claim.status} />
                      </td>
                      <td className="action-cell">
                        <button
                          className="row-action"
                          onClick={() => setSelectedClaimId(claim.id)}
                        >
                          View
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination
              offset={offset}
              limit={PAGE_SIZE}
              total={total}
              onChange={setOffset}
            />
          </>
        )}
      </section>

      {selectedClaimId !== null && (
        <ClaimDetailModal
          claimId={selectedClaimId}
          onClose={() => setSelectedClaimId(null)}
          onUpdated={handleUpdated}
        />
      )}
    </div>
  );
}

function ClaimForm({
  policies,
  onCancel,
  onCreated,
}: {
  policies: Policy[];
  onCancel: () => void;
  onCreated: () => void;
}) {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);

    setSubmitting(true);
    setError(null);

    try {
      await createClaim({
        policy_id: Number(formData.get("policy_id")),
        claim_number: String(formData.get("claim_number") ?? "").trim(),
        incident_date: String(formData.get("incident_date") ?? ""),
        claimed_amount: String(formData.get("claimed_amount") ?? "").trim(),
      });
      form.reset();
      onCreated();
    } catch (submitError) {
      setError(getErrorMessage(submitError));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="form-panel" aria-labelledby="claim-form-title">
      <div className="form-panel-header">
        <div>
          <h2 id="claim-form-title">Register claim</h2>
          <p>Submit a claim against an existing insurance policy.</p>
        </div>
        <button
          className="icon-button"
          aria-label="Close claim form"
          onClick={onCancel}
        >
          <Icon name="close" />
        </button>
      </div>
      {error && <div className="alert error-alert">{error}</div>}
      {policies.length === 0 ? (
        <div className="inline-empty">
          Create an insurance policy before registering a claim.
        </div>
      ) : (
        <form onSubmit={(event) => void handleSubmit(event)}>
          <div className="form-grid">
            <label className="field field-wide">
              <span>Insurance policy</span>
              <select name="policy_id" required>
                <option value="">Select a policy</option>
                {policies.map((policy) => (
                  <option key={policy.id} value={policy.id}>
                    {policy.policy_number} · {policy.policy_type}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Claim number</span>
              <input name="claim_number" required maxLength={64} />
            </label>
            <label className="field">
              <span>Incident date</span>
              <input name="incident_date" type="date" required />
            </label>
            <label className="field">
              <span>Claimed amount</span>
              <div className="input-prefix">
                <span>$</span>
                <input
                  name="claimed_amount"
                  type="number"
                  required
                  min="0.01"
                  step="0.01"
                  inputMode="decimal"
                />
              </div>
            </label>
          </div>
          <div className="form-actions">
            <button
              type="button"
              className="secondary-button"
              onClick={onCancel}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="primary-button"
              disabled={submitting}
            >
              {submitting ? "Saving…" : "Register claim"}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}

function ClaimDetailModal({
  claimId,
  onClose,
  onUpdated,
}: {
  claimId: number;
  onClose: () => void;
  onUpdated: () => void;
}) {
  const [claim, setClaim] = useState<Claim | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const result = await getClaim(claimId);
        if (!cancelled) setClaim(result);
      } catch (loadError) {
        if (!cancelled) setError(getErrorMessage(loadError));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [claimId]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);

    setSubmitting(true);
    setError(null);

    try {
      await updateClaim(claimId, {
        incident_date: String(formData.get("incident_date") ?? ""),
        claimed_amount: String(formData.get("claimed_amount") ?? "").trim(),
      });
      onUpdated();
    } catch (submitError) {
      setError(getErrorMessage(submitError));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={onClose}>
      <section
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="claim-detail-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="modal-header">
          <div>
            <span className="header-eyebrow">Claim details</span>
            <h2 id="claim-detail-title">
              {claim?.claim_number ?? "Loading claim…"}
            </h2>
          </div>
          <button
            className="icon-button"
            aria-label="Close claim details"
            onClick={onClose}
          >
            <Icon name="close" />
          </button>
        </div>

        {error && <div className="alert error-alert">{error}</div>}

        {loading ? (
          <LoadingState label="Loading claim details…" />
        ) : claim ? (
          <>
            <div className="detail-grid">
              <DetailItem label="Claim number" value={claim.claim_number} />
              <DetailItem label="Policy" value={`#${claim.policy_id}`} />
              <DetailItem
                label="Status"
                value={<StatusBadge status={claim.status} />}
              />
              <DetailItem
                label="Created"
                value={formatDateTime(claim.created_at)}
              />
            </div>

            <form
              className="edit-form"
              onSubmit={(event) => void handleSubmit(event)}
            >
              <div className="form-section-heading">
                <h3>Edit permitted details</h3>
                <p>
                  Claim number, policy, and status are managed by the backend
                  and cannot be changed here.
                </p>
              </div>
              <div className="form-grid">
                <label className="field">
                  <span>Incident date</span>
                  <input
                    name="incident_date"
                    type="date"
                    required
                    defaultValue={claim.incident_date}
                  />
                </label>
                <label className="field">
                  <span>Claimed amount</span>
                  <div className="input-prefix">
                    <span>$</span>
                    <input
                      name="claimed_amount"
                      type="number"
                      required
                      min="0.01"
                      step="0.01"
                      inputMode="decimal"
                      defaultValue={claim.claimed_amount}
                    />
                  </div>
                </label>
              </div>
              <div className="form-actions">
                <button
                  type="button"
                  className="secondary-button"
                  onClick={onClose}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="primary-button"
                  disabled={submitting}
                >
                  {submitting ? "Saving…" : "Save changes"}
                </button>
              </div>
            </form>
          </>
        ) : (
          <EmptyState
            title="Claim unavailable"
            description="The requested claim could not be loaded."
          />
        )}
      </section>
    </div>
  );
}

function PageHeading({
  title,
  description,
  actionLabel,
  onAction,
}: {
  title: string;
  description: string;
  actionLabel: string;
  onAction: () => void;
}) {
  return (
    <section className="page-heading">
      <div>
        <h2>{title}</h2>
        <p>{description}</p>
      </div>
      <button className="primary-button" onClick={onAction}>
        <Icon name="plus" />
        {actionLabel}
      </button>
    </section>
  );
}

function Pagination({
  offset,
  limit,
  total,
  onChange,
}: {
  offset: number;
  limit: number;
  total: number;
  onChange: (offset: number) => void;
}) {
  const currentPage = Math.floor(offset / limit) + 1;
  const pageCount = Math.max(1, Math.ceil(total / limit));
  const start = total === 0 ? 0 : offset + 1;
  const end = Math.min(offset + limit, total);

  return (
    <div className="pagination">
      <span>
        Showing {start}–{end} of {total}
      </span>
      <div>
        <button
          className="secondary-button"
          disabled={offset === 0}
          onClick={() => onChange(Math.max(0, offset - limit))}
        >
          Previous
        </button>
        <span>
          Page {currentPage} of {pageCount}
        </span>
        <button
          className="secondary-button"
          disabled={offset + limit >= total}
          onClick={() => onChange(offset + limit)}
        >
          Next
        </button>
      </div>
    </div>
  );
}

function StatusBadge({ status }: { status: ClaimStatus }) {
  return (
    <span className={`status-badge status-${status}`}>
      {statusLabel(status)}
    </span>
  );
}

function DetailItem({
  label,
  value,
}: {
  label: string;
  value: ReactNode;
}) {
  return (
    <div className="detail-item">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function LoadingState({ label }: { label: string }) {
  return (
    <div className="loading-state" role="status">
      <span className="loading-spinner" />
      {label}
    </div>
  );
}

function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="empty-state">
      <div className="empty-icon">
        <Icon name="claims" />
      </div>
      <h3>{title}</h3>
      <p>{description}</p>
      {actionLabel && onAction && (
        <button className="secondary-button" onClick={onAction}>
          {actionLabel}
        </button>
      )}
    </div>
  );
}

export default App;
