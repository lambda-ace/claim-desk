import {
  useRef,
  useState,
  type FormEvent,
} from "react";
import {
  createReimbursement,
  type ReimbursementCreatePayload,
} from "../../services/api";
import { getErrorMessage } from "../../utils/format";

interface ReimbursementFormProps {
  claimId: number;
  outstandingAmount: string;
  onSuccess: () => Promise<void>;
}

export function ReimbursementForm({
  claimId,
  outstandingAmount,
  onSuccess,
}: ReimbursementFormProps) {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submittingRef = useRef(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submittingRef.current) return;

    const form = event.currentTarget;
    const formData = new FormData(form);
    const amount = String(formData.get("amount") ?? "").trim();
    const numericAmount = Number(amount);
    const maximum = Number(outstandingAmount);

    if (
      !amount ||
      !Number.isFinite(numericAmount) ||
      numericAmount <= 0 ||
      numericAmount > maximum
    ) {
      setError(
        `Enter a payment amount greater than zero and no more than ${outstandingAmount}.`,
      );
      return;
    }

    const paymentDate = String(formData.get("payment_date") ?? "");
    if (!paymentDate) {
      setError("Enter a payment date.");
      return;
    }

    const payload: ReimbursementCreatePayload = {
      amount,
      payment_date: paymentDate,
    };
    const paymentReference = String(
      formData.get("payment_reference") ?? "",
    ).trim();
    if (paymentReference) payload.payment_reference = paymentReference;

    submittingRef.current = true;
    setSubmitting(true);
    setError(null);
    try {
      await createReimbursement(claimId, payload);
      await onSuccess();
      form.reset();
    } catch (submitError) {
      setError(getErrorMessage(submitError));
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  }

  return (
    <form className="edit-form" onSubmit={(event) => void handleSubmit(event)}>
      <div className="form-section-heading">
        <h3>Record reimbursement</h3>
        <p>Payments are recorded manually; no bank transfer is executed.</p>
      </div>
      {error && <div className="alert error-alert">{error}</div>}
      <div className="form-grid">
        <label className="field">
          <span>Payment amount</span>
          <div className="input-prefix">
            <span aria-hidden="true">€</span>
            <input
              name="amount"
              type="number"
              min="0.01"
              max={outstandingAmount}
              step="0.01"
              inputMode="decimal"
              required
            />
          </div>
        </label>
        <label className="field">
          <span>Payment date</span>
          <input name="payment_date" type="date" required />
        </label>
        <label className="field">
          <span>Payment reference</span>
          <input name="payment_reference" type="text" maxLength={128} />
        </label>
      </div>
      <div className="form-actions">
        <button
          type="submit"
          className="primary-button"
          disabled={submitting}
        >
          {submitting ? "Recording…" : "Record payment"}
        </button>
      </div>
    </form>
  );
}
