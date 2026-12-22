import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  listReimbursements,
  type Reimbursement,
} from "../../services/api";
import { ReimbursementsPage } from "./ReimbursementsPage";

vi.mock("../../services/api", () => ({
  listReimbursements: vi.fn(),
}));

const listReimbursementsMock = vi.mocked(listReimbursements);

const item: Reimbursement = {
  id: 1,
  claim_id: 1,
  claim_number: "CLM-100",
  amount: "100.00",
  payment_date: "2026-02-01",
  payment_reference: "PAY-100",
  created_at: "2026-02-01T10:00:00Z",
};

beforeEach(() => {
  listReimbursementsMock.mockReset();
  listReimbursementsMock.mockImplementation(async ({ offset = 0 } = {}) => ({
    items: offset === 0 ? Array.from({ length: 10 }, (_, index) => ({
      ...item,
      id: index + 1,
    })) : [item],
    total: 11,
    offset,
    limit: 10,
  }));
});

describe("ReimbursementsPage", () => {
  it("shows payment records and paginates", async () => {
    const user = userEvent.setup();
    render(<ReimbursementsPage />);

    expect((await screen.findAllByText("CLM-100")).length).toBeGreaterThan(0);
    expect(screen.getAllByText("PAY-100").length).toBeGreaterThan(0);

    await user.click(screen.getByRole("button", { name: "Next" }));

    expect(listReimbursementsMock).toHaveBeenCalledWith({
      offset: 10,
      limit: 10,
    });
  });
});
