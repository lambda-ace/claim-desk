import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getClaim, updateClaim, type Claim } from "../../services/api";
import { ClaimDetailModal } from "./ClaimDetailModal";

vi.mock("../../services/api", () => ({
  getClaim: vi.fn(),
  updateClaim: vi.fn(),
}));

const getClaimMock = vi.mocked(getClaim);
const updateClaimMock = vi.mocked(updateClaim);

const claim: Claim = {
  id: 1,
  policy_id: 2,
  claim_number: "CLM-100",
  incident_date: "2025-06-15",
  claimed_amount: "1250.00",
  status: "submitted",
  created_at: "2025-06-15T10:30:00Z",
  updated_at: "2025-06-15T10:30:00Z",
};

beforeEach(() => {
  getClaimMock.mockReset();
  updateClaimMock.mockReset();
  getClaimMock.mockResolvedValue(claim);
  updateClaimMock.mockResolvedValue({
    ...claim,
    incident_date: "2025-07-01",
    claimed_amount: "1500.25",
  });
});

describe("ClaimDetailModal", () => {
  it("restricts editing to incident date and claimed amount", async () => {
    const user = userEvent.setup();
    const onUpdated = vi.fn();
    render(
      <ClaimDetailModal
        claimId={1}
        onClose={vi.fn()}
        onUpdated={onUpdated}
      />,
    );

    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: "Claim number" })).toBeNull();
    expect(screen.queryByRole("textbox", { name: "Policy" })).toBeNull();
    expect(screen.queryByRole("textbox", { name: "Status" })).toBeNull();

    fireEvent.change(screen.getByLabelText("Incident date"), {
      target: { value: "2025-07-01" },
    });
    const amountInput = screen.getByRole("spinbutton", {
      name: "Claimed amount",
    });
    await user.clear(amountInput);
    await user.type(amountInput, "1500.25");
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    expect(updateClaimMock).toHaveBeenCalledWith(1, {
      incident_date: "2025-07-01",
      claimed_amount: "1500.25",
    });
    expect(onUpdated).toHaveBeenCalledOnce();
  });
});
