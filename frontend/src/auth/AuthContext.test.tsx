import { act, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  ApiError,
  clearCsrfToken,
  createDemoSession,
  fetchCsrfToken,
  getCurrentUser,
  login,
  logout,
  setUnauthorizedHandler,
  type AuthUser,
} from "../services/api";
import { AuthProvider } from "./AuthContext";
import { useAuth } from "./useAuth";

vi.mock("../services/api", () => ({
  ApiError: class ApiError extends Error {
    status: number;
    constructor(message: string, status: number) {
      super(message);
      this.status = status;
    }
  },
  clearCsrfToken: vi.fn(),
  createDemoSession: vi.fn(),
  fetchCsrfToken: vi.fn(),
  getCurrentUser: vi.fn(),
  login: vi.fn(),
  logout: vi.fn(),
  changePassword: vi.fn(),
  setUnauthorizedHandler: vi.fn(),
}));

const getCurrentUserMock = vi.mocked(getCurrentUser);
const fetchCsrfTokenMock = vi.mocked(fetchCsrfToken);
const createDemoSessionMock = vi.mocked(createDemoSession);
const loginMock = vi.mocked(login);
const logoutMock = vi.mocked(logout);
const setUnauthorizedHandlerMock = vi.mocked(setUnauthorizedHandler);

const user: AuthUser = {
  id: 1,
  email: "admin@example.test",
  full_name: "Admin Example",
  role: "admin",
  is_active: true,
  must_change_password: false,
};

function Probe() {
  const auth = useAuth();
  return (
    <div>
      <span>{auth.initializing ? "initializing" : auth.user?.full_name}</span>
      <button type="button" onClick={() => void auth.login({
        email: user.email,
        password: "a-long-fictional-password",
      })}>
        Login
      </button>
      <button type="button" onClick={() => void auth.logout()}>
        Logout
      </button>
      <button type="button" onClick={() => void auth.loginDemo()}>
        Demo
      </button>
    </div>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  getCurrentUserMock.mockResolvedValue(user);
  fetchCsrfTokenMock.mockResolvedValue("csrf");
  loginMock.mockResolvedValue(user);
  logoutMock.mockResolvedValue();
  createDemoSessionMock.mockResolvedValue();
});

describe("AuthProvider", () => {
  it("restores one current-user session and fetches CSRF", async () => {
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );

    expect(await screen.findByText("Admin Example")).toBeInTheDocument();
    expect(getCurrentUserMock).toHaveBeenCalledTimes(1);
    expect(fetchCsrfTokenMock).toHaveBeenCalledTimes(1);
  });

  it("clears authentication state when a session expires", async () => {
    let unauthorizedHandler: (() => void) | null = null;
    setUnauthorizedHandlerMock.mockImplementation((handler) => {
      unauthorizedHandler = handler;
    });
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await screen.findByText("Admin Example");

    act(() => unauthorizedHandler?.());

    expect(screen.queryByText("Admin Example")).not.toBeInTheDocument();
    expect(clearCsrfToken).toHaveBeenCalled();
  });

  it("logs out through the centralized API client", async () => {
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await screen.findByText("Admin Example");

    screen.getByRole("button", { name: "Logout" }).click();

    await vi.waitFor(() => expect(logoutMock).toHaveBeenCalledTimes(1));
  });

  it("initializes a demo session through the normal authentication context", async () => {
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await screen.findByText("Admin Example");

    screen.getByRole("button", { name: "Demo" }).click();

    await vi.waitFor(() =>
      expect(createDemoSessionMock).toHaveBeenCalledTimes(1),
    );
    await vi.waitFor(() =>
      expect(getCurrentUserMock).toHaveBeenCalledTimes(2),
    );
    await vi.waitFor(() =>
      expect(fetchCsrfTokenMock).toHaveBeenCalledTimes(2),
    );
  });

  it("does not treat a 401 as an initialization error", async () => {
    getCurrentUserMock.mockRejectedValue(new ApiError("Unauthorized", 401));
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );

    await vi.waitFor(() =>
      expect(getCurrentUserMock).toHaveBeenCalledTimes(1),
    );
    expect(screen.queryByText("Admin Example")).not.toBeInTheDocument();
  });
});
