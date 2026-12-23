import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  EmptyState,
  LoadingState,
  PageHeading,
} from "../../components/ui/Feedback";
import { Pagination } from "../../components/ui/Pagination";
import { StatusBadge } from "../../components/ui/StatusBadge";
import {
  fetchAllPolicies,
  listClaims,
  type Claim,
  type ClaimStatus,
  type Policy,
} from "../../services/api";
import { CLAIM_STATUSES, PAGE_SIZE } from "../../utils/constants";
import {
  formatCurrency,
  formatDate,
  getErrorMessage,
  statusLabel,
} from "../../utils/format";
import { ClaimDetailModal } from "./ClaimDetailModal";
import { ClaimForm } from "./ClaimForm";

interface ClaimsPageProps {
  canManageClaims?: boolean;
  canRecordReimbursements?: boolean;
}

export function ClaimsPage({
  canManageClaims = true,
  canRecordReimbursements = true,
}: ClaimsPageProps) {
  const { t } = useTranslation();
  const [items, setItems] = useState<Claim[]>([]);
  const [policies, setPolicies] = useState<Policy[]>([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [policyFilter, setPolicyFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState<ClaimStatus | "">("");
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
          ...(statusFilter ? { status: statusFilter } : {}),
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
    setReloadKey((key) => key + 1);
  }

  const policyNumbers = new Map(
    policies.map((policy) => [policy.id, policy.policy_number]),
  );

  return (
    <div className="view">
      <PageHeading
        title={t("claims.title")}
        description={t("claims.description")}
        actionLabel={canManageClaims ? t("claims.registerClaim") : undefined}
        onAction={canManageClaims ? () => setShowForm(true) : undefined}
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
            <h2>{t("claims.allClaims")}</h2>
            <p>{t("claims.records", { count: total })}</p>
          </div>
          <div className="filter-row">
            <label className="compact-field">
              <span>{t("claims.policy")}</span>
              <select
                value={policyFilter}
                onChange={(event) => {
                  setPolicyFilter(event.target.value);
                  setOffset(0);
                }}
              >
                <option value="">{t("claims.allPolicies")}</option>
                {policies.map((policy) => (
                  <option key={policy.id} value={policy.id}>
                    {policy.policy_number}
                  </option>
                ))}
              </select>
            </label>
            <label className="compact-field">
              <span>{t("claims.status")}</span>
              <select
                value={statusFilter}
                onChange={(event) => {
                  setStatusFilter(
                    event.target.value as ClaimStatus | "",
                  );
                  setOffset(0);
                }}
              >
                <option value="">{t("claims.allStatuses")}</option>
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
          <LoadingState label={t("claims.loading")} />
        ) : items.length === 0 ? (
          <EmptyState
            title={t("claims.noClaims")}
            description={
              policyFilter || statusFilter
                ? t("claims.noClaimsFiltered")
                : t("claims.noClaimsFirst")
            }
            actionLabel={t("claims.registerClaim")}
            onAction={() => setShowForm(true)}
          />
        ) : (
          <>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>{t("claims.claim")}</th>
                    <th>{t("claims.policy")}</th>
                    <th>{t("claims.incidentDate")}</th>
                    <th>{t("claims.claimedAmount")}</th>
                    <th>{t("claims.status")}</th>
                    <th aria-label={t("common.actions")} />
                  </tr>
                </thead>
                <tbody>
                  {items.map((claim) => (
                    <tr key={claim.id}>
                      <td data-label={t("claims.claim")}>
                        <strong>{claim.claim_number}</strong>
                        <span className="cell-secondary">
                          {t("claims.record")} #{claim.id}
                        </span>
                      </td>
                      <td data-label={t("claims.policy")}>
                        {policyNumbers.get(claim.policy_id) ??
                          `${t("claims.policy")} #${claim.policy_id}`}
                      </td>
                      <td data-label={t("claims.incidentDate")}>
                        {formatDate(claim.incident_date)}
                      </td>
                      <td data-label={t("claims.claimedAmount")}>
                        {formatCurrency(claim.claimed_amount)}
                      </td>
                      <td data-label={t("claims.status")}>
                        <StatusBadge status={claim.status} />
                      </td>
                      <td className="action-cell">
                        <button
                          type="button"
                          className="row-action"
                          onClick={() => setSelectedClaimId(claim.id)}
                        >
                          {t("claims.view")}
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
          canManageClaims={canManageClaims}
          canRecordReimbursements={canRecordReimbursements}
        />
      )}
    </div>
  );
}
