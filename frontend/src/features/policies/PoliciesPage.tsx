import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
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
  const { t } = useTranslation();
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
        title={t("policies.title")}
        description={t("policies.description")}
        actionLabel={canCreate ? t("policies.newPolicy") : undefined}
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
            <h2>{t("policies.allPolicies")}</h2>
            <p>{t("policies.records", { count: total })}</p>
          </div>
          <label className="compact-field">
            <span>{t("policies.policyholder")}</span>
            <select
              value={filter}
              onChange={(event) => {
                setFilter(event.target.value);
                setOffset(0);
              }}
            >
              <option value="">{t("policies.allPolicyholders")}</option>
              {policyholders.map((policyholder) => (
                <option key={policyholder.id} value={policyholder.id}>
                  {policyholder.full_name}
                </option>
              ))}
            </select>
          </label>
        </div>

        {loading ? (
          <LoadingState label={t("policies.loading")} />
        ) : items.length === 0 ? (
          <EmptyState
            title={t("policies.noPolicies")}
            description={
              filter
                ? t("policies.noPoliciesFiltered")
                : t("policies.noPoliciesFirst")
            }
            actionLabel={canCreate ? t("policies.newPolicy") : undefined}
            onAction={canCreate ? () => setShowForm(true) : undefined}
          />
        ) : (
          <>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>{t("policies.policyNumber")}</th>
                    <th>{t("policies.policyholder")}</th>
                    <th>{t("policies.type")}</th>
                    <th>{t("policies.coverageLimit")}</th>
                    <th>{t("policies.created")}</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((policy) => (
                    <tr key={policy.id}>
                      <td data-label={t("policies.policyNumber")}>
                        <strong>{policy.policy_number}</strong>
                        <span className="cell-secondary">
                          {t("policies.record")} #{policy.id}
                        </span>
                      </td>
                      <td data-label={t("policies.policyholder")}>
                        {policyholderNames.get(policy.policyholder_id) ??
                          `${t("policies.policyholder")} #${policy.policyholder_id}`}
                      </td>
                      <td data-label={t("policies.type")} className="capitalize">
                        {policy.policy_type}
                      </td>
                      <td data-label={t("policies.coverageLimit")}>
                        {formatCurrency(policy.coverage_limit)}
                      </td>
                      <td data-label={t("policies.created")}>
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
