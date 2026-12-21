import { useState, type FormEvent } from "react";
import { Icon } from "../../components/ui/Icon";
import { createClaim, type Policy } from "../../services/api";
import { getErrorMessage } from "../../utils/format";

interface ClaimFormProps {
  policies: Policy[];
  onCancel: () => void;
  onCreated: () => void;
}

export function ClaimForm({
  policies,
  onCancel,
  onCreated,
}: ClaimFormProps) {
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
          type="button"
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
                <span aria-hidden="true">€</span>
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
              {submitting ? "Saving…" : "Register claim" }
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
