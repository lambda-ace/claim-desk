import {
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useAuth } from "../../auth/useAuth";
import { getDemoStatus } from "../../services/api";
import { ThemeProvider } from "../../theme/ThemeContext";
import { LoginPage } from "./LoginPage";

vi.mock("../../auth/useAuth", () => ({ useAuth: vi.fn() }));
vi.mock("../../services/api", () => ({ getDemoStatus: vi.fn() }));

const useAuthMock = vi.mocked(useAuth);
const getDemoStatusMock = vi.mocked(getDemoStatus);

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  document.documentElement.removeAttribute("data-theme");
  getDemoStatusMock.mockResolvedValue({ enabled: false });
});

describe("LoginPage", () => {
  it("changes the theme from the login screen", async () => {
    useAuthMock.mockReturnValue({
      user: null,
      initializing: false,
      initializationError: null,
      login: vi.fn(),
      loginDemo: vi.fn(),
      logout: vi.fn(),
      changePassword: vi.fn(),
    });
    render(
      <ThemeProvider>
        <LoginPage />
      </ThemeProvider>,
    );

    fireEvent.change(screen.getByRole("combobox", { name: "Theme" }), {
      target: { value: "dark" },
    });

    await waitFor(() =>
      expect(document.documentElement.dataset.theme).toBe("dark"),
    );
  });

  it("submits email and password", async () => {
    const login = vi.fn().mockResolvedValue(undefined);
    useAuthMock.mockReturnValue({
      user: null,
      initializing: false,
      initializationError: null,
      login,
      loginDemo: vi.fn(),
      logout: vi.fn(),
      changePassword: vi.fn(),
    });
    render(<LoginPage />);
    const user = userEvent.setup();

    await user.type(screen.getByLabelText("Email"), "admin@example.test");
    await user.type(screen.getByLabelText("Password"), "a-long-fictional-password");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect(login).toHaveBeenCalledWith({
      email: "admin@example.test",
      password: "a-long-fictional-password",
    });
  });

  it("shows Explore Demo and creates a guest session", async () => {
    const loginDemo = vi.fn().mockResolvedValue(undefined);
    getDemoStatusMock.mockResolvedValue({ enabled: true });
    useAuthMock.mockReturnValue({
      user: null,
      initializing: false,
      initializationError: null,
      login: vi.fn(),
      loginDemo,
      logout: vi.fn(),
      changePassword: vi.fn(),
    });
    render(<LoginPage />);
    const user = userEvent.setup();

    await user.click(
      await screen.findByRole("button", { name: "Explore Demo" }),
    );

    expect(loginDemo).toHaveBeenCalledTimes(1);
  });

  it("hides Explore Demo when demo access is disabled", async () => {
    useAuthMock.mockReturnValue({
      user: null,
      initializing: false,
      initializationError: null,
      login: vi.fn(),
      loginDemo: vi.fn(),
      logout: vi.fn(),
      changePassword: vi.fn(),
    });
    render(<LoginPage />);

    await vi.waitFor(() =>
      expect(getDemoStatusMock).toHaveBeenCalledTimes(1),
    );
    expect(
      screen.queryByRole("button", { name: "Explore Demo" }),
    ).not.toBeInTheDocument();
  });

  it("prevents duplicate demo-session clicks", async () => {
    let resolveDemo: (value: void | PromiseLike<void>) => void = () => undefined;
    const loginDemo = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveDemo = resolve;
        }),
    );
    getDemoStatusMock.mockResolvedValue({ enabled: true });
    useAuthMock.mockReturnValue({
      user: null,
      initializing: false,
      initializationError: null,
      login: vi.fn(),
      loginDemo,
      logout: vi.fn(),
      changePassword: vi.fn(),
    });
    render(<LoginPage />);
    const button = await screen.findByRole("button", {
      name: "Explore Demo",
    });

    fireEvent.click(button);
    fireEvent.click(button);

    expect(loginDemo).toHaveBeenCalledTimes(1);
    resolveDemo(undefined);
  });

  it("shows a failed guest login error", async () => {
    getDemoStatusMock.mockResolvedValue({ enabled: true });
    useAuthMock.mockReturnValue({
      user: null,
      initializing: false,
      initializationError: null,
      login: vi.fn(),
      loginDemo: vi.fn().mockRejectedValue(new Error("Demo unavailable")),
      logout: vi.fn(),
      changePassword: vi.fn(),
    });
    render(<LoginPage />);
    const user = userEvent.setup();

    await user.click(
      await screen.findByRole("button", { name: "Explore Demo" }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Demo unavailable",
    );
  });
});
