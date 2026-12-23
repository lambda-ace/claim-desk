import { useEffect, useState, type FormEvent } from "react";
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

const ROLE_OPTIONS: { value: UserRole; label: string }[] = [
  { value: "admin", label: "Administrator" },
  { value: "claims_handler", label: "Claims handler" },
  { value: "finance", label: "Finance" },
  { value: "read_only", label: "Read only" },
];

export function UsersPage() {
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
        `Change ${user.full_name}'s role to ${role.replace("_", " ")}?`,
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
      !window.confirm(`Deactivate ${user.full_name}'s account?`)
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
        title="User administration"
        description="Create accounts and assign ClaimDesk roles."
        actionLabel="Create user"
        onAction={() => setShowForm(true)}
      />

      {error && <div className="alert error-alert">{error}</div>}

      {showForm && (
        <section className="panel">
          <form onSubmit={(event) => void handleCreate(event)}>
            <div className="form-section-heading">
              <h2>Create user</h2>
              <p>The user must change this temporary password on first login.</p>
            </div>
            <div className="form-grid">
              <label className="field">
                <span>Email</span>
                <input name="email" type="email" required />
              </label>
              <label className="field">
                <span>Full name</span>
                <input name="full_name" required />
              </label>
              <label className="field">
                <span>Temporary password</span>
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
                <span>Role</span>
                <select name="role" required defaultValue="read_only">
                  {ROLE_OPTIONS.map((role) => (
                    <option key={role.value} value={role.value}>
                      {role.label}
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
                Cancel
              </button>
              <button
                type="submit"
                className="primary-button"
                disabled={submitting}
              >
                {submitting ? "Creating…" : "Create user"}
              </button>
            </div>
          </form>
        </section>
      )}

      <section className="panel">
        <div className="panel-header">
          <div>
            <h2>Accounts</h2>
            <p>{users.length} user accounts</p>
          </div>
        </div>

        {loading ? (
          <LoadingState label="Loading users…" />
        ) : users.length === 0 ? (
          <EmptyState
            title="No users"
            description="Create the first non-administrator account."
          />
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>User</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Created</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.map((user) => (
                  <tr key={user.id}>
                    <td data-label="User">
                      <strong>{user.full_name}</strong>
                      <span className="cell-secondary">{user.email}</span>
                    </td>
                    <td data-label="Role">
                      <select
                        aria-label={`Role for ${user.full_name}`}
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
                          <option key={role.value} value={role.value}>
                            {role.label}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td data-label="Status">
                      {user.is_active ? "Active" : "Inactive"}
                      {user.must_change_password && " · Password change required"}
                    </td>
                    <td data-label="Created">
                      {formatDateTime(user.created_at)}
                    </td>
                    <td data-label="Actions">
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
                        {user.is_active ? "Deactivate" : "Activate"}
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
