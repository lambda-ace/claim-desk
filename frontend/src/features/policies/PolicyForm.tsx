import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { Icon } from "../../components/ui/Icon";
import {
  createPolicy,
  type Policyholder,
} from "../../services/api";
import { getErrorMessage } from "../../utils/format";

interface PolicyFormProps {
  policyholders: Policyholder[];
  onCancel: () => void;
  onCreated: () => void;
}

export function PolicyForm({
  policyholders,
  onCancel,
  onCreated,
}: PolicyFormProps) {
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
          <h2 id="policy-form-title">{t("policies.formTitle")}</h2>
          <p>{t("policies.formDescription")}</p>
        </div>
        <button
          type="button"
          className="icon-button"
          aria-label={t("policies.closeForm")}
          onClick={onCancel}
        >
          <Icon name="close" />
        </button>
      </div>
      {error && <div className="alert error-alert">{error}</div>}
      {policyholders.length === 0 ? (
        <div className="inline-empty">
          {t("policies.createPolicyholderFirst")}
        </div>
      ) : (
        <form onSubmit={(event) => void handleSubmit(event)}>
          <div className="form-grid">
            <label className="field field-wide">
              <span>{t("policies.policyholder")}</span>
              <select name="policyholder_id" required>
                <option value="">
                  {t("policies.selectPolicyholder")}
                </option>
                {policyholders.map((policyholder) => (
                  <option key={policyholder.id} value={policyholder.id}>
                    {policyholder.full_name}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>{t("policies.policyNumber")}</span>
              <input name="policy_number" required maxLength={64} />
            </label>
            <label className="field">
              <span>{t("policies.policyType")}</span>
              <input name="policy_type" required maxLength={50} />
            </label>
            <label className="field">
              <span>{t("policies.coverageLimit")}</span>
              <div className="input-prefix">
                <span aria-hidden="true">€</span>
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
              {t("common.cancel")}
            </button>
            <button
              type="submit"
              className="primary-button"
              disabled={submitting}
            >
              {submitting ? t("common.saving") : t("policies.createPolicy")}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
