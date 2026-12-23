import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  EmptyState,
  LoadingState,
  PageHeading,
} from "../../components/ui/Feedback";
import { Pagination } from "../../components/ui/Pagination";
import {
  listPolicyholders,
  type Policyholder,
} from "../../services/api";
import { PAGE_SIZE } from "../../utils/constants";
import { formatDate, getErrorMessage } from "../../utils/format";
import { PolicyholderForm } from "./PolicyholderForm";

interface PolicyholdersPageProps {
  canCreate?: boolean;
}

export function PolicyholdersPage({
  canCreate = true,
}: PolicyholdersPageProps) {
  const { t } = useTranslation();
  const [items, setItems] = useState<Policyholder[]>([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);

      try {
        const page = await listPolicyholders({ offset, limit: PAGE_SIZE });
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
  }, [offset, reloadKey]);

  function handleCreated() {
    setShowForm(false);
    setOffset(0);
    setReloadKey((key) => key + 1);
  }

  return (
    <div className="view">
      <PageHeading
        title={t("policyholders.title")}
        description={t("policyholders.description")}
        actionLabel={
          canCreate ? t("policyholders.newPolicyholder") : undefined
        }
        onAction={canCreate ? () => setShowForm(true) : undefined}
      />

      {showForm && (
        <PolicyholderForm
          onCancel={() => setShowForm(false)}
          onCreated={handleCreated}
        />
      )}

      {error && <div className="alert error-alert">{error}</div>}

      <section className="panel">
        <div className="panel-header">
          <div>
            <h2>{t("policyholders.allPolicyholders")}</h2>
            <p>{t("policyholders.records", { count: total })}</p>
          </div>
        </div>

        {loading ? (
          <LoadingState label={t("policyholders.loading")} />
        ) : items.length === 0 ? (
          <EmptyState
            title={t("policyholders.noPolicyholders")}
            description={t("policyholders.noPolicyholdersDescription")}
            actionLabel={
              canCreate ? t("policyholders.newPolicyholder") : undefined
            }
            onAction={canCreate ? () => setShowForm(true) : undefined}
          />
        ) : (
          <>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>{t("policyholders.name")}</th>
                    <th>{t("policyholders.email")}</th>
                    <th>{t("policyholders.phone")}</th>
                    <th>{t("policyholders.created")}</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((policyholder) => (
                    <tr key={policyholder.id}>
                      <td data-label={t("policyholders.name")}>
                        <strong>{policyholder.full_name}</strong>
                        <span className="cell-secondary">
                          {t("policyholders.record")} #{policyholder.id}
                        </span>
                      </td>
                      <td data-label={t("policyholders.email")}>
                        {policyholder.email ?? "—"}
                      </td>
                      <td data-label={t("policyholders.phone")}>
                        {policyholder.phone ?? "—"}
                      </td>
                      <td data-label={t("policyholders.created")}>
                        {formatDate(policyholder.created_at)}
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
