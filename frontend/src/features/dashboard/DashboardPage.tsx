import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Icon } from "../../components/ui/Icon";
import { EmptyState, LoadingState } from "../../components/ui/Feedback";
import { StatusBadge } from "../../components/ui/StatusBadge";
import type { AppView } from "../../layouts/AppShell";
import {
  getReimbursementAggregateSummary,
  listClaims,
  listPolicies,
  listPolicyholders,
  type Claim,
  type ClaimStatus,
  type ReimbursementAggregateSummary,
} from "../../services/api";
import { CLAIM_STATUSES } from "../../utils/constants";
import { formatCurrency, formatDate, getErrorMessage } from "../../utils/format";

interface DashboardPageProps {
  onNavigate: (view: AppView) => void;
  canCreateClaims?: boolean;
}

type StatusCounts = Record<ClaimStatus, number>;

const EMPTY_STATUS_COUNTS: StatusCounts = {
  submitted: 0,
  under_review: 0,
  approved: 0,
  rejected: 0,
  closed: 0,
};

export function DashboardPage({
  onNavigate,
  canCreateClaims = true,
}: DashboardPageProps) {
  const { t } = useTranslation();
  const [policyholderCount, setPolicyholderCount] = useState<number | null>(
    null,
  );
  const [policyCount, setPolicyCount] = useState<number | null>(null);
  const [claimCount, setClaimCount] = useState<number | null>(null);
  const [statusCounts, setStatusCounts] =
    useState<StatusCounts>(EMPTY_STATUS_COUNTS);
  const [recentClaims, setRecentClaims] = useState<Claim[]>([]);
  const [financialSummary, setFinancialSummary] =
    useState<ReimbursementAggregateSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadOverview() {
      try {
        const [
          policyholders,
          policies,
          claims,
          recent,
          submitted,
          underReview,
          approved,
          rejected,
          closed,
          reimbursementSummary,
        ] = await Promise.all([
          listPolicyholders({ limit: 1 }),
          listPolicies({ limit: 1 }),
          listClaims({ limit: 1 }),
          listClaims({ limit: 5 }),
          listClaims({ limit: 1, status: "submitted" }),
          listClaims({ limit: 1, status: "under_review" }),
          listClaims({ limit: 1, status: "approved" }),
          listClaims({ limit: 1, status: "rejected" }),
          listClaims({ limit: 1, status: "closed" }),
          getReimbursementAggregateSummary(),
        ]);

        if (cancelled) return;
        setPolicyholderCount(policyholders.total);
        setPolicyCount(policies.total);
        setClaimCount(claims.total);
        setStatusCounts({
          submitted: submitted.total,
          under_review: underReview.total,
          approved: approved.total,
          rejected: rejected.total,
          closed: closed.total,
        });
        setRecentClaims(recent.items);
        setFinancialSummary(reimbursementSummary);
      } catch (loadError) {
        if (!cancelled) setError(getErrorMessage(loadError));
      } finally {
        if (!cancelled) setLoading(false);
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
          <h2>{t("dashboard.introTitle")}</h2>
          <p>{t("dashboard.introDescription")}</p>
        </div>
        {canCreateClaims && (
          <button
            type="button"
            className="primary-button"
            onClick={() => onNavigate("claims")}
          >
            <Icon name="plus" />
            {t("dashboard.registerClaim")}
          </button>
        )}
      </section>

      <section
        className="metric-grid"
        aria-label={t("dashboard.reimbursementTotals")}
      >
        <FinancialMetricCard
          label={t("dashboard.totalApproved")}
          value={financialSummary?.total_approved_amount ?? null}
          loading={loading}
          onClick={() => onNavigate("reimbursements")}
        />
        <FinancialMetricCard
          label={t("dashboard.totalReimbursed")}
          value={financialSummary?.total_reimbursed_amount ?? null}
          loading={loading}
          onClick={() => onNavigate("reimbursements")}
        />
        <FinancialMetricCard
          label={t("dashboard.outstanding")}
          value={financialSummary?.total_outstanding_amount ?? null}
          loading={loading}
          onClick={() => onNavigate("reimbursements")}
        />
      </section>

      <section className="panel">
        <div className="panel-header">
          <div>
            <h2>{t("dashboard.reimbursementStatus")}</h2>
            <p>{t("dashboard.reimbursementDescription")}</p>
          </div>
        </div>
        {loading ? (
          <LoadingState label={t("dashboard.loadingReimbursements")} />
        ) : (
          <div className="status-grid">
            <div className="status-card">
              <span>{t("dashboard.awaiting")}</span>
              <strong>
                {financialSummary?.number_of_claims_awaiting_reimbursement ??
                  0}
              </strong>
            </div>
            <div className="status-card">
              <span>{t("dashboard.partiallyReimbursed")}</span>
              <strong>
                {financialSummary?.number_of_partially_reimbursed_claims ??
                  0}
              </strong>
            </div>
            <div className="status-card">
              <span>{t("dashboard.fullyReimbursed")}</span>
              <strong>
                {financialSummary?.number_of_fully_reimbursed_claims ?? 0}
              </strong>
            </div>
          </div>
        )}
      </section>

      {error && <div className="alert error-alert">{error}</div>}

      <section
        className="metric-grid"
        aria-label={t("dashboard.workspaceTotals")}
      >
        <MetricCard
          label={t("navigation.policyholders")}
          value={policyholderCount}
          loading={loading}
          onClick={() => onNavigate("policyholders")}
        />
        <MetricCard
          label={t("navigation.policies")}
          value={policyCount}
          loading={loading}
          onClick={() => onNavigate("policies")}
        />
        <MetricCard
          label={t("navigation.claims")}
          value={claimCount}
          loading={loading}
          onClick={() => onNavigate("claims")}
        />
      </section>

      <section className="panel">
        <div className="panel-header">
          <div>
            <h2>{t("dashboard.claimsByStatus")}</h2>
            <p>{t("dashboard.statusDescription")}</p>
          </div>
        </div>

        {loading ? (
          <LoadingState label={t("dashboard.loadingStatus")} />
        ) : claimCount === 0 ? (
          <EmptyState
            title={t("dashboard.noStatusData")}
            description={t("dashboard.noStatusDescription")}
            actionLabel={t("dashboard.registerClaim")}
            onAction={() => onNavigate("claims")}
          />
        ) : (
          <div className="status-grid">
            {CLAIM_STATUSES.map((status) => (
              <div className="status-card" key={status}>
                <StatusBadge status={status} />
                <strong>{statusCounts[status]}</strong>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="panel">
        <div className="panel-header">
          <div>
            <h2>{t("dashboard.recentClaims")}</h2>
            <p>{t("dashboard.recentDescription")}</p>
          </div>
          <button
            type="button"
            className="text-button"
            onClick={() => onNavigate("claims")}
          >
            {t("dashboard.viewAllClaims")} <Icon name="chevron" />
          </button>
        </div>

        {loading ? (
          <LoadingState label={t("dashboard.loadingRecent")} />
        ) : recentClaims.length === 0 ? (
          <EmptyState
            title={t("dashboard.noClaims")}
            description={t("dashboard.noClaimsDescription")}
            actionLabel={t("dashboard.registerClaim")}
            onAction={() => onNavigate("claims")}
          />
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>{t("dashboard.claim")}</th>
                  <th>{t("dashboard.incidentDate")}</th>
                  <th>{t("dashboard.amount")}</th>
                  <th>{t("dashboard.status")}</th>
                </tr>
              </thead>
              <tbody>
                {recentClaims.map((claim) => (
                  <tr key={claim.id}>
                    <td data-label={t("dashboard.claim")}>
                      <strong>{claim.claim_number}</strong>
                      <span className="cell-secondary">
                        {t("dashboard.policy")} #{claim.policy_id}
                      </span>
                    </td>
                    <td data-label={t("dashboard.incidentDate")}>
                      {formatDate(claim.incident_date)}
                    </td>
                    <td data-label={t("dashboard.amount")}>
                      {formatCurrency(claim.claimed_amount)}
                    </td>
                    <td data-label={t("dashboard.status")}>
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

interface FinancialMetricCardProps {
  label: string;
  value: string | null;
  loading: boolean;
  onClick: () => void;
}

function FinancialMetricCard({
  label,
  value,
  loading,
  onClick,
}: FinancialMetricCardProps) {
  return (
    <button type="button" className="metric-card" onClick={onClick}>
      <span>{label}</span>
      <strong>{loading ? "—" : value ? formatCurrency(value) : "—"}</strong>
      <span className="metric-link">
        Open reimbursements <Icon name="chevron" />
      </span>
    </button>
  );
}

interface MetricCardProps {
  label: string;
  value: number | null;
  loading: boolean;
  onClick: () => void;
}

function MetricCard({ label, value, loading, onClick }: MetricCardProps) {
  return (
    <button type="button" className="metric-card" onClick={onClick}>
      <span>{label}</span>
      <strong>{loading ? "—" : value ?? "—"}</strong>
      <span className="metric-link">
        Open records <Icon name="chevron" />
      </span>
    </button>
  );
}
