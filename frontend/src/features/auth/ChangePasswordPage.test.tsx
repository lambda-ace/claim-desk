import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useAuth } from "../../auth/useAuth";
import { ChangePasswordPage } from "./ChangePasswordPage";

vi.mock("../../auth/useAuth", () => ({ useAuth: vi.fn() }));

const useAuthMock = vi.mocked(useAuth);

beforeEach(() => {
  vi.clearAllMocks();
});

describe("ChangePasswordPage", () => {
  it("submits the mandatory password change", async () => {
    const changePassword = vi.fn().mockResolvedValue(undefined);
    useAuthMock.mockReturnValue({
      user: null,
      initializing: false,
      initializationError: null,
      login: vi.fn(),
      loginDemo: vi.fn(),
      logout: vi.fn(),
      changePassword,
    });
    render(<ChangePasswordPage />);
    const user = userEvent.setup();

    await user.type(screen.getByLabelText("New password"), "new-long-fictional-password");
    await user.type(screen.getByLabelText("Confirm password"), "new-long-fictional-password");
    await user.click(
      screen.getByRole("button", { name: "Change password" }),
    );

    expect(changePassword).toHaveBeenCalledWith({
      new_password: "new-long-fictional-password",
      confirm_password: "new-long-fictional-password",
    });
  });
});
