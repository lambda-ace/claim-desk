import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  EmptyState,
  LoadingState,
  PageHeading,
} from "../../components/ui/Feedback";
import { Pagination } from "../../components/ui/Pagination";
import {
  listReimbursements,
  type Reimbursement,
} from "../../services/api";
import { PAGE_SIZE } from "../../utils/constants";
import {
  formatCurrency,
  formatDate,
  getErrorMessage,
} from "../../utils/format";

export function ReimbursementsPage() {
  const { t } = useTranslation();
  const [items, setItems] = useState<Reimbursement[]>([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);
      try {
        const page = await listReimbursements({
          offset,
          limit: PAGE_SIZE,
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
  }, [offset]);

  return (
    <div className="view">
      <PageHeading
        title={t("reimbursements.title")}
        description={t("reimbursements.description")}
      />

      {error && <div className="alert error-alert">{error}</div>}

      <section className="panel">
        <div className="panel-header">
          <div>
            <h2>{t("reimbursements.paymentHistory")}</h2>
            <p>{t("reimbursements.records", { count: total })}</p>
          </div>
        </div>

        {loading ? (
          <LoadingState label={t("reimbursements.loading")} />
        ) : items.length === 0 ? (
          <EmptyState
            title={t("reimbursements.noReimbursements")}
            description={t("reimbursements.noReimbursementsDescription")}
          />
        ) : (
          <>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>{t("reimbursements.claim")}</th>
                    <th>{t("reimbursements.paymentDate")}</th>
                    <th>{t("reimbursements.reference")}</th>
                    <th>{t("reimbursements.amount")}</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => (
                    <tr key={item.id}>
                      <td data-label={t("reimbursements.claim")}>
                        <strong>{item.claim_number}</strong>
                        <span className="cell-secondary">
                          {t("reimbursements.reimbursement")} #{item.id}
                        </span>
                      </td>
                      <td data-label={t("reimbursements.paymentDate")}>
                        {formatDate(item.payment_date)}
                      </td>
                      <td data-label={t("reimbursements.reference")}>
                        {item.payment_reference ?? "—"}
                      </td>
                      <td data-label={t("reimbursements.amount")}>
                        {formatCurrency(item.amount)}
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
