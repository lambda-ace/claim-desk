import { useEffect, useState } from "react";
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
        title="Reimbursements"
        description="Review manually recorded claim payments."
      />

      {error && <div className="alert error-alert">{error}</div>}

      <section className="panel">
        <div className="panel-header">
          <div>
            <h2>Payment history</h2>
            <p>{total} reimbursement records</p>
          </div>
        </div>

        {loading ? (
          <LoadingState label="Loading reimbursements…" />
        ) : items.length === 0 ? (
          <EmptyState
            title="No reimbursements recorded"
            description="Approved claims will appear here after a payment is recorded."
          />
        ) : (
          <>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Claim</th>
                    <th>Payment date</th>
                    <th>Reference</th>
                    <th>Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => (
                    <tr key={item.id}>
                      <td data-label="Claim">
                        <strong>{item.claim_number}</strong>
                        <span className="cell-secondary">
                          Reimbursement #{item.id}
                        </span>
                      </td>
                      <td data-label="Payment date">
                        {formatDate(item.payment_date)}
                      </td>
                      <td data-label="Reference">
                        {item.payment_reference ?? "—"}
                      </td>
                      <td data-label="Amount">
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
