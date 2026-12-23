import { useEffect, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import {
  EmptyState,
  LoadingState,
  PageHeading,
} from "../../components/ui/Feedback";
import {
  createUser,
  listUsers,
  updateUser,
  type UserRead,
  type UserRole,
} from "../../services/api";
import { formatDateTime, getErrorMessage } from "../../utils/format";

const ROLE_OPTIONS: UserRole[] = [
  "admin",
  "claims_handler",
  "finance",
  "read_only",
];

export function UsersPage() {
  const { t } = useTranslation();
  const [users, setUsers] = useState<UserRead[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);
      try {
        const page = await listUsers({ limit: 100 });
        if (!cancelled) setUsers(page.items);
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
  }, [reloadKey]);

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    setSubmitting(true);
    setError(null);

    try {
      await createUser({
        email: String(formData.get("email") ?? ""),
        full_name: String(formData.get("full_name") ?? ""),
        temporary_password: String(formData.get("temporary_password") ?? ""),
        role: String(formData.get("role") ?? "") as UserRole,
      });
      setShowForm(false);
      setReloadKey((key) => key + 1);
    } catch (createError) {
      setError(getErrorMessage(createError));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRoleChange(user: UserRead, role: UserRole) {
    if (
      role === user.role ||
      !window.confirm(
        t("users.confirmRole", {
          name: user.full_name,
          role: t(`roles.${role}`),
        }),
      )
    ) {
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await updateUser(user.id, { role });
      setReloadKey((key) => key + 1);
    } catch (updateError) {
      setError(getErrorMessage(updateError));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleActiveChange(user: UserRead, isActive: boolean) {
    if (
      !isActive &&
      !window.confirm(t("users.confirmDeactivate", { name: user.full_name }))
    ) {
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await updateUser(user.id, { is_active: isActive });
      setReloadKey((key) => key + 1);
    } catch (updateError) {
      setError(getErrorMessage(updateError));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="view">
      <PageHeading
        title={t("users.title")}
        description={t("users.description")}
        actionLabel={t("users.createUser")}
        onAction={() => setShowForm(true)}
      />

      {error && <div className="alert error-alert">{error}</div>}

      {showForm && (
        <section className="panel">
          <form onSubmit={(event) => void handleCreate(event)}>
            <div className="form-section-heading">
              <h2>{t("users.createUser")}</h2>
              <p>{t("users.createDescription")}</p>
            </div>
            <div className="form-grid">
              <label className="field">
                <span>{t("policyholders.email")}</span>
                <input name="email" type="email" required />
              </label>
              <label className="field">
                <span>{t("users.fullName")}</span>
                <input name="full_name" required />
              </label>
              <label className="field">
                <span>{t("users.temporaryPassword")}</span>
                <input
                  name="temporary_password"
                  type="password"
                  minLength={15}
                  maxLength={128}
                  required
                  autoComplete="new-password"
                />
              </label>
              <label className="field">
                <span>{t("users.role")}</span>
                <select name="role" required defaultValue="read_only">
                  {ROLE_OPTIONS.map((role) => (
                    <option key={role} value={role}>
                      {t(`roles.${role}`)}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="form-actions">
              <button
                type="button"
                className="secondary-button"
                onClick={() => setShowForm(false)}
              >
                {t("common.cancel")}
              </button>
              <button
                type="submit"
                className="primary-button"
                disabled={submitting}
              >
                {submitting ? t("users.creating") : t("users.createUser")}
              </button>
            </div>
          </form>
        </section>
      )}

      <section className="panel">
        <div className="panel-header">
          <div>
            <h2>{t("users.accounts")}</h2>
            <p>{t("users.accountCount", { count: users.length })}</p>
          </div>
        </div>

        {loading ? (
          <LoadingState label={t("users.loading")} />
        ) : users.length === 0 ? (
          <EmptyState
            title={t("users.noUsers")}
            description={t("users.noUsersDescription")}
          />
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>{t("users.user")}</th>
                  <th>{t("users.role")}</th>
                  <th>{t("users.status")}</th>
                  <th>{t("users.created")}</th>
                  <th>{t("common.actions")}</th>
                </tr>
              </thead>
              <tbody>
                {users.map((user) => (
                  <tr key={user.id}>
                    <td data-label={t("users.user")}>
                      <strong>{user.full_name}</strong>
                      <span className="cell-secondary">{user.email}</span>
                    </td>
                    <td data-label={t("users.role")}>
                      <select
                        aria-label={t("users.roleFor", {
                          name: user.full_name,
                        })}
                        value={user.role}
                        disabled={submitting}
                        onChange={(event) =>
                          void handleRoleChange(
                            user,
                            event.target.value as UserRole,
                          )
                        }
                      >
                        {ROLE_OPTIONS.map((role) => (
                          <option key={role} value={role}>
                            {t(`roles.${role}`)}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td data-label={t("users.status")}>
                      {user.is_active
                        ? t("users.active")
                        : t("users.inactive")}
                      {user.must_change_password &&
                        ` · ${t("users.passwordChangeRequired")}`}
                    </td>
                    <td data-label={t("users.created")}>
                      {formatDateTime(user.created_at)}
                    </td>
                    <td data-label={t("common.actions")}>
                      <button
                        type="button"
                        className={
                          user.is_active
                            ? "secondary-button"
                            : "primary-button"
                        }
                        disabled={submitting}
                        onClick={() =>
                          void handleActiveChange(user, !user.is_active)
                        }
                      >
                        {user.is_active
                          ? t("users.deactivate")
                          : t("users.activate")}
                      </button>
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
