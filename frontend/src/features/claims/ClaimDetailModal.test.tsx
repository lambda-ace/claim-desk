import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  fetchAllClaimHistory,
  getClaim,
  transitionClaim,
  updateClaim,
  type Claim,
  type ClaimStatusHistory,
} from "../../services/api";
import { ClaimDetailModal } from "./ClaimDetailModal";

vi.mock("../../services/api", () => ({
  getClaim: vi.fn(),
  updateClaim: vi.fn(),
  transitionClaim: vi.fn(),
  fetchAllClaimHistory: vi.fn(),
}));

const getClaimMock = vi.mocked(getClaim);
const updateClaimMock = vi.mocked(updateClaim);
const transitionClaimMock = vi.mocked(transitionClaim);
const fetchAllClaimHistoryMock = vi.mocked(fetchAllClaimHistory);

const claim: Claim = {
  id: 1,
  policy_id: 2,
  claim_number: "CLM-100",
  incident_date: "2025-06-15",
  claimed_amount: "1250.00",
  status: "submitted",
  allowed_next_statuses: ["under_review"],
  created_at: "2025-06-15T10:30:00Z",
  updated_at: "2025-06-15T10:30:00Z",
};

const initialHistory: ClaimStatusHistory = {
  previous_status: null,
  new_status: "submitted",
  changed_at: "2025-06-15T10:30:00Z",
};

beforeEach(() => {
  getClaimMock.mockReset();
  updateClaimMock.mockReset();
  transitionClaimMock.mockReset();
  fetchAllClaimHistoryMock.mockReset();
  getClaimMock.mockResolvedValue(claim);
  fetchAllClaimHistoryMock.mockResolvedValue([initialHistory]);
  updateClaimMock.mockResolvedValue({
    ...claim,
    incident_date: "2025-07-01",
    claimed_amount: "1500.25",
  });
});

describe("ClaimDetailModal status workflow", () => {
  it("uses backend allowed statuses and displays recorded activity", async () => {
    const user = userEvent.setup();
    const onUpdated = vi.fn();
    const transitionedClaim: Claim = {
      ...claim,
      status: "under_review",
      allowed_next_statuses: ["approved", "rejected"],
      updated_at: "2025-06-15T11:00:00Z",
    };
    const transitionHistory: ClaimStatusHistory = {
      previous_status: "submitted",
      new_status: "under_review",
      changed_at: "2025-06-15T11:00:00Z",
    };

    transitionClaimMock.mockResolvedValue(transitionedClaim);
    fetchAllClaimHistoryMock
      .mockResolvedValueOnce([initialHistory])
      .mockResolvedValueOnce([initialHistory, transitionHistory]);

    render(
      <ClaimDetailModal
        claimId={1}
        onClose={vi.fn()}
        onUpdated={onUpdated}
      />,
    );

    expect(await screen.findByText("Claim submitted")).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: "under review" }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Update status" }));

    expect(transitionClaimMock).toHaveBeenCalledWith(1, {
      new_status: "under_review",
    });
    expect(onUpdated).toHaveBeenCalledOnce();
    expect(
      await screen.findByText("submitted → under review"),
    ).toBeInTheDocument();
  });

  it("shows an empty timeline for claims without history", async () => {
    fetchAllClaimHistoryMock.mockResolvedValue([]);

    render(
      <ClaimDetailModal
        claimId={1}
        onClose={vi.fn()}
        onUpdated={vi.fn()}
      />,
    );

    expect(await screen.findByText("No activity recorded")).toBeInTheDocument();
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
