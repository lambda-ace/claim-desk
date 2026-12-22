import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createClaim, type Policy } from "../../services/api";
import { ClaimForm } from "./ClaimForm";

vi.mock("../../services/api", () => ({
  createClaim: vi.fn(),
}));

const createClaimMock = vi.mocked(createClaim);

const policy: Policy = {
  id: 1,
  policyholder_id: 1,
  policy_number: "POL-100",
  policy_type: "home",
  coverage_limit: "250000.00",
  created_at: "2025-06-15T10:30:00Z",
};

beforeEach(() => {
  createClaimMock.mockReset();
});

describe("ClaimForm", () => {
  it("does not submit incomplete required fields", async () => {
    const user = userEvent.setup();
    render(
      <ClaimForm
        policies={[policy]}
        onCancel={vi.fn()}
        onCreated={vi.fn()}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Register claim" }));

    expect(createClaimMock).not.toHaveBeenCalled();
  });

  it("creates a claim with validated form values", async () => {
    const user = userEvent.setup();
    const onCreated = vi.fn();
    createClaimMock.mockResolvedValue({
      id: 1,
      policy_id: 1,
      claim_number: "CLM-100",
      incident_date: "2025-06-15",
      claimed_amount: "1250.00",
      approved_amount: null,
      status: "submitted",
      allowed_next_statuses: ["under_review"],
      created_at: "2025-06-15T10:30:00Z",
      updated_at: "2025-06-15T10:30:00Z",
    });

    render(
      <ClaimForm
        policies={[policy]}
        onCancel={vi.fn()}
        onCreated={onCreated}
      />,
    );

    await user.selectOptions(
      screen.getByRole("combobox", { name: "Insurance policy" }),
      "1",
    );
    await user.type(
      screen.getByRole("textbox", { name: "Claim number" }),
      "CLM-100",
    );
    fireEvent.change(screen.getByLabelText("Incident date"), {
      target: { value: "2025-06-15" },
    });
    await user.type(
      screen.getByRole("spinbutton", { name: "Claimed amount" }),
      "1250.00",
    );
    await user.click(screen.getByRole("button", { name: "Register claim" }));

    expect(createClaimMock).toHaveBeenCalledWith({
      policy_id: 1,
      claim_number: "CLM-100",
      incident_date: "2025-06-15",
      claimed_amount: "1250.00",
    });
    expect(onCreated).toHaveBeenCalledOnce();
  });
});
