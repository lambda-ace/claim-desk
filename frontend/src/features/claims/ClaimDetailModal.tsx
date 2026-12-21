import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  DetailItem,
  EmptyState,
  LoadingState,
} from "../../components/ui/Feedback";
import { Icon } from "../../components/ui/Icon";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { getClaim, updateClaim, type Claim } from "../../services/api";
import { formatDateTime, getErrorMessage } from "../../utils/format";

interface ClaimDetailModalProps {
  claimId: number;
  onClose: () => void;
  onUpdated: () => void;
}

export function ClaimDetailModal({
  claimId,
  onClose,
  onUpdated,
}: ClaimDetailModalProps) {
  const [claim, setClaim] = useState<Claim | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeButtonRef.current?.focus();

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }

    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [onClose]);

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
            ref={closeButtonRef}
            type="button"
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
