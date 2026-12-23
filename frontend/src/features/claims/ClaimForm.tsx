import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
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
  const { t } = useTranslation();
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
          <h2 id="claim-form-title">{t("claims.registerTitle")}</h2>
          <p>{t("claims.formDescription")}</p>
        </div>
        <button
          type="button"
          className="icon-button"
          aria-label={t("claims.closeForm")}
          onClick={onCancel}
        >
          <Icon name="close" />
        </button>
      </div>
      {error && <div className="alert error-alert">{error}</div>}
      {policies.length === 0 ? (
        <div className="inline-empty">
          {t("claims.createPolicyFirst")}
        </div>
      ) : (
        <form onSubmit={(event) => void handleSubmit(event)}>
          <div className="form-grid">
            <label className="field field-wide">
              <span>{t("claims.insurancePolicy")}</span>
              <select name="policy_id" required>
                <option value="">{t("claims.selectPolicy")}</option>
                {policies.map((policy) => (
                  <option key={policy.id} value={policy.id}>
                    {policy.policy_number} · {policy.policy_type}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>{t("claims.claimNumber")}</span>
              <input name="claim_number" required maxLength={64} />
            </label>
            <label className="field">
              <span>{t("claims.incidentDate")}</span>
              <input name="incident_date" type="date" required />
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
              {t("common.cancel")}
            </button>
            <button
              type="submit"
              className="primary-button"
              disabled={submitting}
            >
              {submitting ? t("common.saving") : t("claims.registerClaim")}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
