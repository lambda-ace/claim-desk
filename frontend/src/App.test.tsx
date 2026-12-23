import {
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";
import { useAuth } from "./auth/useAuth";
import { checkApiHealth, type AuthUser } from "./services/api";

vi.mock("./auth/AuthContext", () => ({
  AuthProvider: ({ children }: { children: ReactNode }) => children,
}));
vi.mock("./auth/useAuth", () => ({ useAuth: vi.fn() }));
vi.mock("./services/api", () => ({ checkApiHealth: vi.fn() }));
vi.mock("./features/dashboard/DashboardPage", () => ({
  DashboardPage: () => <div>Dashboard page</div>,
}));
vi.mock("./features/claims/ClaimsPage", () => ({
  ClaimsPage: () => <div>Claims page</div>,
}));
vi.mock("./features/policies/PoliciesPage", () => ({
  PoliciesPage: () => <div>Policies page</div>,
}));
vi.mock("./features/policyholders/PolicyholdersPage", () => ({
  PolicyholdersPage: () => <div>Policyholders page</div>,
}));
vi.mock("./features/reimbursements/ReimbursementsPage", () => ({
  ReimbursementsPage: () => <div>Reimbursements page</div>,
}));
vi.mock("./features/users/UsersPage", () => ({
  UsersPage: () => <div>Users page</div>,
}));

const useAuthMock = vi.mocked(useAuth);
const checkApiHealthMock = vi.mocked(checkApiHealth);

const baseUser: AuthUser = {
  id: 1,
  email: "user@example.test",
  full_name: "Example User",
  role: "read_only",
  is_active: true,
  must_change_password: false,
};

function authValue(user: AuthUser | null) {
  return {
    user,
    initializing: false,
    initializationError: null,
    login: vi.fn(),
    loginDemo: vi.fn(),
    logout: vi.fn(),
    changePassword: vi.fn(),
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  document.documentElement.removeAttribute("data-theme");
  checkApiHealthMock.mockResolvedValue({ status: "ok" });
});

describe("App authentication routing", () => {
  it("changes the theme after authentication", async () => {
    useAuthMock.mockReturnValue(authValue(baseUser));
    render(<App />);

    fireEvent.change(screen.getByRole("combobox", { name: "Theme" }), {
      target: { value: "dark" },
    });

    await waitFor(() =>
      expect(document.documentElement.dataset.theme).toBe("dark"),
    );
  });

  it("shows login when no session exists", () => {
    useAuthMock.mockReturnValue(authValue(null));
    render(<App />);
    expect(screen.getByRole("heading", { name: "Sign in to ClaimDesk" })).toBeInTheDocument();
  });

  it("forces a password change before protected routes", () => {
    useAuthMock.mockReturnValue(
      authValue({ ...baseUser, must_change_password: true }),
    );
    render(<App />);
    expect(
      screen.getByRole("heading", {
        name: "Change your temporary password",
      }),
    ).toBeInTheDocument();
  });

  it("hides administrator navigation from read-only users", () => {
    useAuthMock.mockReturnValue(authValue(baseUser));
    render(<App />);
    expect(
      screen.queryByRole("button", { name: "User administration" }),
    ).not.toBeInTheDocument();
  });

  it("shows an obvious demonstration banner for guest users", () => {
    useAuthMock.mockReturnValue(
      authValue({
        ...baseUser,
        email: "demo-visitor@claimdesk.invalid",
      }),
    );
    render(<App />);
    expect(screen.getByText("DEMONSTRATION MODE")).toBeInTheDocument();
    expect(screen.getByText(/Read-only guest access/)).toBeInTheDocument();
  });

  it("shows administrator navigation and logout for admins", () => {
    const auth = authValue({ ...baseUser, role: "admin" });
    useAuthMock.mockReturnValue(auth);
    render(<App />);
    expect(
      screen.getByRole("button", { name: "User administration" }),
    ).toBeInTheDocument();
    screen.getByRole("button", { name: "Logout" }).click();
    expect(auth.logout).toHaveBeenCalledTimes(1);
  });
});
