import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { useTranslation } from "react-i18next";
import {
  DetailItem,
  EmptyState,
  LoadingState,
} from "../../components/ui/Feedback";
import { Icon } from "../../components/ui/Icon";
import { StatusBadge } from "../../components/ui/StatusBadge";
import {
  fetchAllClaimReimbursements,
  fetchAllClaimHistory,
  getClaim,
  getReimbursementSummary,
  transitionClaim,
  updateClaim,
  type Claim,
  type ClaimStatusHistory,
  type Reimbursement,
  type ReimbursementStatus,
  type ReimbursementSummary,
} from "../../services/api";
import { ReimbursementForm } from "../reimbursements/ReimbursementForm";
import i18n from "../../i18n";
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  getErrorMessage,
  statusLabel,
} from "../../utils/format";

interface ClaimDetailModalProps {
  claimId: number;
  onClose: () => void;
  onUpdated: () => void;
  canManageClaims?: boolean;
  canRecordReimbursements?: boolean;
}

export function ClaimDetailModal({
  claimId,
  onClose,
  onUpdated,
  canManageClaims = true,
  canRecordReimbursements = true,
}: ClaimDetailModalProps) {
  const { t } = useTranslation();
  const [claim, setClaim] = useState<Claim | null>(null);
  const [history, setHistory] = useState<ClaimStatusHistory[]>([]);
  const [summary, setSummary] = useState<ReimbursementSummary | null>(null);
  const [reimbursements, setReimbursements] = useState<Reimbursement[]>([]);
  const [loading, setLoading] = useState(true);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingStatus, setPendingStatus] = useState<Claim["status"] | null>(
    null,
  );
  const [approvedAmount, setApprovedAmount] = useState("");
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const cancelTransitionRef = useRef<HTMLButtonElement>(null);
  const confirmationRef = useRef<HTMLElement>(null);
  const submittingRef = useRef(false);

  useEffect(() => {
    closeButtonRef.current?.focus();

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      if (pendingStatus && !submittingRef.current) {
        setPendingStatus(null);
      } else if (!pendingStatus) {
        onClose();
      }
    }

    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [onClose, pendingStatus]);

  useEffect(() => {
    if (pendingStatus) cancelTransitionRef.current?.focus();
  }, [pendingStatus]);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const [result, historyResult, summaryResult, reimbursementsResult] =
          await Promise.all([
            getClaim(claimId),
            fetchAllClaimHistory(claimId),
            getReimbursementSummary(claimId),
            fetchAllClaimReimbursements(claimId),
          ]);
        if (!cancelled) {
          setClaim(result);
          setHistory(historyResult);
          setSummary(summaryResult);
          setReimbursements(reimbursementsResult);
        }
      } catch (loadError) {
        if (!cancelled) setError(getErrorMessage(loadError));
      } finally {
        if (!cancelled) {
          setLoading(false);
          setHistoryLoading(false);
        }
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
      const updated = await updateClaim(claimId, {
        incident_date: String(formData.get("incident_date") ?? ""),
        claimed_amount: String(formData.get("claimed_amount") ?? "").trim(),
      });
      setClaim(updated);
      onUpdated();
      onClose();
    } catch (submitError) {
      setError(getErrorMessage(submitError));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleTransition(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    const newStatus = String(formData.get("new_status") ?? "");

    if (!newStatus) return;
    setApprovedAmount("");
    setPendingStatus(newStatus as Claim["status"]);
  }

  function cancelTransition() {
    if (!submittingRef.current) setPendingStatus(null);
  }

  function handleConfirmationKeyDown(
    event: ReactKeyboardEvent<HTMLElement>,
  ) {
    if (event.key !== "Tab") return;

    const buttons =
      confirmationRef.current?.querySelectorAll<HTMLButtonElement>(
        "button:not([disabled])",
      );
    if (!buttons || buttons.length === 0) return;

    const firstButton = buttons[0];
    const lastButton = buttons[buttons.length - 1];
    if (event.shiftKey && document.activeElement === firstButton) {
      event.preventDefault();
      lastButton.focus();
    } else if (!event.shiftKey && document.activeElement === lastButton) {
      event.preventDefault();
      firstButton.focus();
    }
  }

  async function handleConfirmTransition(
    event?: FormEvent<HTMLFormElement>,
  ) {
    event?.preventDefault();
    if (!pendingStatus || submittingRef.current) return;

    if (pendingStatus === "approved") {
      const numericAmount = Number(approvedAmount);
      if (
        !approvedAmount ||
        !Number.isFinite(numericAmount) ||
        numericAmount <= 0 ||
        numericAmount > Number(claim?.claimed_amount)
      ) {
        setError(
          t("claims.approvedAmountValidation", {
            maximum: claim?.claimed_amount ?? t("common.notAvailable"),
          }),
        );
        return;
      }
    }

    submittingRef.current = true;
    setSubmitting(true);
    setError(null);

    try {
      const updated = await transitionClaim(claimId, {
        new_status: pendingStatus,
        ...(pendingStatus === "approved"
          ? { approved_amount: approvedAmount }
          : {}),
      });
      const historyResult = await fetchAllClaimHistory(claimId);
      setHistory(historyResult);
      if (pendingStatus === "approved") {
        await refreshFinancials();
      } else {
        setClaim(updated);
        onUpdated();
      }
      setPendingStatus(null);
    } catch (transitionError) {
      setError(getErrorMessage(transitionError));
      setPendingStatus(null);
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }

  }

  async function refreshFinancials() {
    const [updated, summaryResult, reimbursementsResult] = await Promise.all([
      getClaim(claimId),
      getReimbursementSummary(claimId),
      fetchAllClaimReimbursements(claimId),
    ]);
    setClaim(updated);
    setSummary(summaryResult);
    setReimbursements(reimbursementsResult);
    onUpdated();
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
            <span className="header-eyebrow">{t("claims.details")}</span>
            <h2 id="claim-detail-title">
              {claim?.claim_number ?? t("common.loading")}
            </h2>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            className="icon-button"
            aria-label={t("claims.closeDetails")}
            onClick={onClose}
          >
            <Icon name="close" />
          </button>
        </div>

        {error && <div className="alert error-alert">{error}</div>}

        {loading ? (
          <LoadingState label={t("claims.loadingDetails")} />
        ) : claim ? (
          <>
            <div className="detail-grid">
              <DetailItem
                label={t("claims.claimNumber")}
                value={claim.claim_number}
              />
              <DetailItem
                label={t("claims.policy")}
                value={`#${claim.policy_id}`}
              />
              <DetailItem
                label={t("claims.status")}
                value={<StatusBadge status={claim.status} />}
              />
              <DetailItem
                label={t("claims.created")}
                value={formatDateTime(claim.created_at)}
              />
              <DetailItem
                label={t("claims.claimedAmount")}
                value={formatCurrency(claim.claimed_amount)}
              />
              <DetailItem
                label={t("claims.approvedAmount")}
                value={
                  claim.approved_amount === null
                    ? t("claims.notApproved")
                    : formatCurrency(claim.approved_amount)
                }
              />
              <DetailItem
                label={t("claims.totalReimbursed")}
                value={formatCurrency(summary?.total_reimbursed ?? "0")}
              />
              <DetailItem
                label={t("claims.outstanding")}
                value={
                  summary?.remaining_amount === null ||
                  summary?.remaining_amount === undefined
                    ? t("common.notAvailable")
                    : formatCurrency(summary.remaining_amount)
                }
              />
              <DetailItem
                label={t("claims.reimbursementStatus")}
                value={
                  summary?.reimbursement_status
                    ? reimbursementStatusLabel(
                        summary.reimbursement_status,
                      )
                    : t("claims.loadingStatus")
                }
              />
            </div>

            {canManageClaims && (
              <form
                className="status-form"
                onSubmit={(event) => void handleTransition(event)}
              >
              <div className="form-section-heading">
                <h3>{t("claims.claimStatus")}</h3>
                <p>{t("claims.statusDescription")}</p>
              </div>
              <div className="status-form-controls">
                <label className="field">
                  <span>{t("claims.nextStatus")}</span>
                  <select
                    key={claim.status}
                    name="new_status"
                    disabled={
                      submitting || claim.allowed_next_statuses.length === 0
                    }
                    defaultValue={claim.allowed_next_statuses[0] ?? ""}
                  >
                    {claim.allowed_next_statuses.length === 0 ? (
                      <option value="">
                        {t("claims.noTransitions")}
                      </option>
                    ) : (
                      claim.allowed_next_statuses.map((status) => (
                        <option key={status} value={status}>
                          {statusLabel(status)}
                        </option>
                      ))
                    )}
                  </select>
                </label>
                <button
                  type="submit"
                  className="primary-button"
                  disabled={
                    submitting || claim.allowed_next_statuses.length === 0
                  }
                >
                  {submitting
                    ? t("common.updating")
                    : t("claims.updateStatus")}
                </button>
              </div>
              </form>
            )}

            <section className="activity-section">
              <div className="form-section-heading">
                <h3>{t("claims.reimbursementHistory")}</h3>
                <p>{t("claims.reimbursementDescription")}</p>
              </div>
              {reimbursements.length === 0 ? (
                <EmptyState
                  title={t("claims.noReimbursements")}
                  description={t("claims.noReimbursementsDescription")}
                />
              ) : (
                <ol className="timeline">
                  {reimbursements.map((item) => (
                    <li key={item.id}>
                      <span className="timeline-marker" aria-hidden="true" />
                      <div>
                        <strong>{formatCurrency(item.amount)}</strong>
                        <span>
                          {item.payment_reference ??
                            t("claims.noPaymentReference")}
                        </span>
                        <time dateTime={item.payment_date}>
                          {formatDate(item.payment_date)}
                        </time>
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </section>

            {canRecordReimbursements &&
              claim.status === "approved" &&
              claim.approved_amount !== null &&
              summary?.remaining_amount &&
              Number(summary.remaining_amount) > 0 && (
                <ReimbursementForm
                  claimId={claim.id}
                  outstandingAmount={summary.remaining_amount}
                  onSuccess={refreshFinancials}
                />
              )}

            <section className="activity-section">
              <div className="form-section-heading">
                <h3>{t("claims.activityTimeline")}</h3>
                <p>{t("claims.activityDescription")}</p>
              </div>
              {historyLoading ? (
                <LoadingState label={t("claims.loadingActivity")} />
              ) : history.length === 0 ? (
                <EmptyState
                  title={t("claims.noActivity")}
                  description={t("claims.noActivityDescription")}
                />
              ) : (
                <ol className="timeline">
                  {history.map((entry, index) => (
                    <li key={`${entry.changed_at}-${index}`}>
                      <span className="timeline-marker" aria-hidden="true" />
                      <div>
                        <strong>
                          {entry.previous_status === null
                            ? t("claims.claimSubmitted")
                            : `${statusLabel(entry.previous_status)} → ${statusLabel(entry.new_status)}`}
                        </strong>
                        <span>
                          {entry.previous_status === null
                            ? t("claims.initialSubmission")
                            : t("claims.statusChanged")}
                        </span>
                        <time dateTime={entry.changed_at}>
                          {formatDateTime(entry.changed_at)}
                        </time>
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </section>

            {canManageClaims && (
              <form
                className="edit-form"
                onSubmit={(event) => void handleSubmit(event)}
              >
              <div className="form-section-heading">
                <h3>{t("claims.editDetails")}</h3>
                <p>{t("claims.editDescription")}</p>
              </div>
              <div className="form-grid">
                <label className="field">
                  <span>{t("claims.incidentDate")}</span>
                  <input
                    name="incident_date"
                    type="date"
                    required
                    defaultValue={claim.incident_date}
                  />
                </label>
                <label className="field">
                  <span>{t("claims.claimedAmount")}</span>
                  <div className="input-prefix">
                    <span aria-hidden="true">€</span>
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
                  {t("common.cancel")}
                </button>
                <button
                  type="submit"
                  className="primary-button"
                  disabled={submitting}
                >
                  {submitting ? t("common.saving") : t("claims.saveChanges")}
                </button>
              </div>
              </form>
            )}
          </>
        ) : (
          <EmptyState
            title={t("claims.unavailable")}
            description={t("claims.unavailableDescription")}
          />
        )}

        {pendingStatus && claim && (
          <div
            className="confirmation-backdrop"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <section
              ref={confirmationRef}
              className="confirmation-dialog"
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="status-confirmation-title"
              aria-describedby="status-confirmation-description"
              onKeyDown={handleConfirmationKeyDown}
            >
              <form
                onSubmit={(event) => void handleConfirmTransition(event)}
              >
                <h3 id="status-confirmation-title">
                  {t("claims.confirmTransition")}
                </h3>
                <p id="status-confirmation-description">
                  {t("claims.confirmTransitionDescription", {
                    from: statusLabel(claim.status),
                    to: statusLabel(pendingStatus),
                  })}
                </p>
                {pendingStatus === "approved" && (
                  <label className="field">
                    <span>{t("claims.approvedAmount")}</span>
                    <div className="input-prefix">
                      <span aria-hidden="true">€</span>
                      <input
                        name="approved_amount"
                        type="number"
                        min="0.01"
                        max={claim.claimed_amount}
                        step="0.01"
                        inputMode="decimal"
                        required
                        value={approvedAmount}
                        onChange={(event) =>
                          setApprovedAmount(event.target.value)
                        }
                      />
                    </div>
                    <small>
                      {t("claims.claimedAmountLabel")}{" "}
                      {formatCurrency(claim.claimed_amount)}
                    </small>
                  </label>
                )}
                <div className="form-actions">
                  <button
                    ref={cancelTransitionRef}
                    type="button"
                    className="secondary-button"
                    disabled={submitting}
                    onClick={cancelTransition}
                  >
                    {t("common.cancel")}
                  </button>
                  <button
                    type="submit"
                    className="primary-button"
                    disabled={submitting}
                  >
                    {submitting
                      ? t("common.updating")
                      : t("common.confirm")}
                  </button>
                </div>
              </form>
            </section>
          </div>
        )}
      </section>
    </div>
  );
}

function reimbursementStatusLabel(status: ReimbursementStatus): string {
  return i18n.t(`status.${status}`);
}
