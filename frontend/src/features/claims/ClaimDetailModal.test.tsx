import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  fetchAllClaimHistory,
  fetchAllClaimReimbursements,
  getClaim,
  getReimbursementSummary,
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
  fetchAllClaimReimbursements: vi.fn(),
  getReimbursementSummary: vi.fn(),
}));

const getClaimMock = vi.mocked(getClaim);
const updateClaimMock = vi.mocked(updateClaim);
const transitionClaimMock = vi.mocked(transitionClaim);
const fetchAllClaimHistoryMock = vi.mocked(fetchAllClaimHistory);
const fetchAllClaimReimbursementsMock = vi.mocked(
  fetchAllClaimReimbursements,
);
const getReimbursementSummaryMock = vi.mocked(getReimbursementSummary);

const claim: Claim = {
  id: 1,
  policy_id: 2,
  claim_number: "CLM-100",
  incident_date: "2025-06-15",
  claimed_amount: "1250.00",
  approved_amount: null,
  status: "submitted",
  allowed_next_statuses: ["under_review"],
  created_at: "2025-06-15T10:30:00Z",
  updated_at: "2025-06-15T10:30:00Z",
};

const initialHistory: ClaimStatusHistory = {
  previous_status: null,
  new_status: "submitted",
  approved_amount: null,
  changed_at: "2025-06-15T10:30:00Z",
};

beforeEach(() => {
  getClaimMock.mockReset();
  updateClaimMock.mockReset();
  transitionClaimMock.mockReset();
  fetchAllClaimHistoryMock.mockReset();
  fetchAllClaimReimbursementsMock.mockReset();
  getReimbursementSummaryMock.mockReset();
  getClaimMock.mockResolvedValue(claim);
  fetchAllClaimHistoryMock.mockResolvedValue([initialHistory]);
  fetchAllClaimReimbursementsMock.mockResolvedValue([]);
  getReimbursementSummaryMock.mockResolvedValue({
    claim_id: 1,
    approved_amount: null,
    total_reimbursed: "0",
    remaining_amount: null,
    reimbursement_status: "not_approved",
  });
  updateClaimMock.mockResolvedValue({
    ...claim,
    incident_date: "2025-07-01",
    claimed_amount: "1500.25",
  });
});

describe("ClaimDetailModal status workflow", () => {
  it("confirms a permitted transition before submitting and displays activity", async () => {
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
      approved_amount: null,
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
      screen.getByRole("option", { name: "Under review" }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Update status" }));

    const confirmation = screen.getByRole("alertdialog", {
      name: "Confirm status transition",
    });
    expect(within(confirmation).getByText(/Submitted/)).toBeInTheDocument();
    expect(within(confirmation).getByText(/Under review/)).toBeInTheDocument();
    expect(transitionClaimMock).not.toHaveBeenCalled();

    const confirmButton = within(confirmation).getByRole("button", {
      name: "Confirm",
    });
    fireEvent.click(confirmButton);
    fireEvent.click(confirmButton);

    expect(transitionClaimMock).toHaveBeenCalledWith(1, {
      new_status: "under_review",
    });
    expect(transitionClaimMock).toHaveBeenCalledOnce();
    expect(
      await screen.findByText("Submitted → Under review"),
    ).toBeInTheDocument();
    expect(onUpdated).toHaveBeenCalledOnce();
  });

  it("cancels a status transition without changing the claim", async () => {
    const user = userEvent.setup();
    render(
      <ClaimDetailModal
        claimId={1}
        onClose={vi.fn()}
        onUpdated={vi.fn()}
      />,
    );

    await screen.findByRole("dialog");
    await user.click(screen.getByRole("button", { name: "Update status" }));
    await user.click(
      within(
        screen.getByRole("alertdialog", {
          name: "Confirm status transition",
        }),
      ).getByRole("button", { name: "Cancel" }),
    );

    expect(transitionClaimMock).not.toHaveBeenCalled();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Update status" })).toBeEnabled();
  });

  it("supports keyboard cancellation", async () => {
    const user = userEvent.setup();
    render(
      <ClaimDetailModal
        claimId={1}
        onClose={vi.fn()}
        onUpdated={vi.fn()}
      />,
    );

    await screen.findByRole("dialog");
    await user.click(screen.getByRole("button", { name: "Update status" }));

    const confirmation = screen.getByRole("alertdialog", {
      name: "Confirm status transition",
    });

    const cancelButton = within(confirmation).getByRole("button", {
      name: "Cancel",
    });
    expect(cancelButton).toHaveFocus();

    fireEvent.keyDown(window, { key: "Escape" });

    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(transitionClaimMock).not.toHaveBeenCalled();
  });

  it("requires and sends an approved amount", async () => {
    const user = userEvent.setup();
    const underReviewClaim: Claim = {
      ...claim,
      status: "under_review",
      allowed_next_statuses: ["approved", "rejected"],
    };
    getClaimMock.mockResolvedValue(underReviewClaim);
    transitionClaimMock.mockResolvedValue({
      ...underReviewClaim,
      status: "approved",
      approved_amount: "1000.00",
      allowed_next_statuses: ["closed"],
    });

    render(
      <ClaimDetailModal
        claimId={1}
        onClose={vi.fn()}
        onUpdated={vi.fn()}
      />,
    );

    await screen.findByRole("dialog");
    await user.selectOptions(
      screen.getByRole("combobox", { name: "Next status" }),
      "approved",
    );
    await user.click(screen.getByRole("button", { name: "Update status" }));

    const input = screen.getByRole("spinbutton", {
      name: /Approved amount/,
    });
    await user.type(input, "1000");
    await user.click(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: "Confirm",
      }),
    );

    expect(transitionClaimMock).toHaveBeenCalledWith(1, {
      new_status: "approved",
      approved_amount: "1000",
    });
  });

  it("shows an error when a confirmed transition fails", async () => {
    const user = userEvent.setup();
    transitionClaimMock.mockRejectedValue(new Error("Transition failed"));

    render(
      <ClaimDetailModal
        claimId={1}
        onClose={vi.fn()}
        onUpdated={vi.fn()}
      />,
    );

    await screen.findByRole("dialog");
    await user.click(screen.getByRole("button", { name: "Update status" }));
    await user.click(
      within(
        screen.getByRole("alertdialog", {
          name: "Confirm status transition",
        }),
      ).getByRole("button", { name: "Confirm" }),
    );

    expect(await screen.findByText("Transition failed")).toBeInTheDocument();
    expect(transitionClaimMock).toHaveBeenCalledOnce();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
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
