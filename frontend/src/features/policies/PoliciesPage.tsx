import { useEffect, useState } from "react";
import {
  EmptyState,
  LoadingState,
  PageHeading,
} from "../../components/ui/Feedback";
import { Pagination } from "../../components/ui/Pagination";
import {
  fetchAllPolicyholders,
  listPolicies,
  type Policy,
  type Policyholder,
} from "../../services/api";
import { PAGE_SIZE } from "../../utils/constants";
import {
  formatCurrency,
  formatDate,
  getErrorMessage,
} from "../../utils/format";
import { PolicyForm } from "./PolicyForm";

interface PoliciesPageProps {
  canCreate?: boolean;
}

export function PoliciesPage({ canCreate = true }: PoliciesPageProps) {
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
        actionLabel={canCreate ? "New policy" : undefined}
        onAction={canCreate ? () => setShowForm(true) : undefined}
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
            actionLabel={canCreate ? "New policy" : undefined}
            onAction={canCreate ? () => setShowForm(true) : undefined}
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
                        <span className="cell-secondary">
                          Record #{policy.id}
                        </span>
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
