import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useAuth } from "../../auth/useAuth";
import { LoginPage } from "./LoginPage";

vi.mock("../../auth/useAuth", () => ({ useAuth: vi.fn() }));

const useAuthMock = vi.mocked(useAuth);

beforeEach(() => {
  vi.clearAllMocks();
});

describe("LoginPage", () => {
  it("submits email and password", async () => {
    const login = vi.fn().mockResolvedValue(undefined);
    useAuthMock.mockReturnValue({
      user: null,
      initializing: false,
      initializationError: null,
      login,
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
});
