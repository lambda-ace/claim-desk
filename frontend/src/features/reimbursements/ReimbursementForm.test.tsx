import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createReimbursement } from "../../services/api";
import { ReimbursementForm } from "./ReimbursementForm";

vi.mock("../../services/api", () => ({
  createReimbursement: vi.fn(),
}));

const createReimbursementMock = vi.mocked(createReimbursement);

beforeEach(() => {
  createReimbursementMock.mockReset();
});

describe("ReimbursementForm", () => {
  it("validates the outstanding balance", async () => {
    const user = userEvent.setup();
    render(
      <ReimbursementForm
        claimId={1}
        outstandingAmount="100.00"
        onSuccess={vi.fn().mockResolvedValue(undefined)}
      />,
    );

    await user.type(
      screen.getByRole("spinbutton", { name: "Payment amount" }),
      "101",
    );
    await user.type(
      screen.getByLabelText("Payment date"),
      "2026-02-01",
    );
    fireEvent.submit(
      screen.getByRole("button", { name: "Record payment" }).closest("form")!,
    );

    expect(
      screen.getByText(/no more than 100\.00/i),
    ).toBeInTheDocument();
    expect(createReimbursementMock).not.toHaveBeenCalled();
  });

  it("submits once and refreshes financial details", async () => {
    const user = userEvent.setup();
    const onSuccess = vi.fn().mockResolvedValue(undefined);
    createReimbursementMock.mockResolvedValue({
      reimbursement: {
        id: 1,
        claim_id: 1,
        claim_number: "CLM-100",
        amount: "50.00",
        payment_date: "2026-02-01",
        payment_reference: "PAY-100",
        created_at: "2026-02-01T10:00:00Z",
      },
      summary: {
        claim_id: 1,
        approved_amount: "100.00",
        total_reimbursed: "50.00",
        remaining_amount: "50.00",
        reimbursement_status: "partially_reimbursed",
      },
    });

    render(
      <ReimbursementForm
        claimId={1}
        outstandingAmount="100.00"
        onSuccess={onSuccess}
      />,
    );

    await user.type(
      screen.getByRole("spinbutton", { name: "Payment amount" }),
      "50",
    );
    await user.type(
      screen.getByLabelText("Payment date"),
      "2026-02-01",
    );
    await user.type(
      screen.getByLabelText("Payment reference"),
      "PAY-100",
    );
    const submit = screen.getByRole("button", { name: "Record payment" });
    fireEvent.click(submit);
    fireEvent.click(submit);

    expect(createReimbursementMock).toHaveBeenCalledOnce();
    expect(createReimbursementMock).toHaveBeenCalledWith(1, {
      amount: "50",
      payment_date: "2026-02-01",
      payment_reference: "PAY-100",
    });
    expect(await screen.findByRole("button", { name: "Record payment" }))
      .toBeEnabled();
    expect(onSuccess).toHaveBeenCalledOnce();
  });
});
