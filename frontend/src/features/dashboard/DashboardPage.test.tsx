import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  getReimbursementAggregateSummary,
  listClaims,
  listPolicies,
  listPolicyholders,
  type Claim,
  type PaginatedResponse,
} from "../../services/api";
import { DashboardPage } from "./DashboardPage";

vi.mock("../../services/api", () => ({
  listClaims: vi.fn(),
  listPolicies: vi.fn(),
  listPolicyholders: vi.fn(),
  getReimbursementAggregateSummary: vi.fn(),
}));

const listClaimsMock = vi.mocked(listClaims);
const listPoliciesMock = vi.mocked(listPolicies);
const listPolicyholdersMock = vi.mocked(listPolicyholders);
const getReimbursementAggregateSummaryMock = vi.mocked(
  getReimbursementAggregateSummary,
);

function page<T>(items: T[], total = items.length): PaginatedResponse<T> {
  return { items, total, offset: 0, limit: 1 };
}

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

beforeEach(() => {
  listPolicyholdersMock.mockResolvedValue(page([], 4));
  getReimbursementAggregateSummaryMock.mockResolvedValue({
    total_approved_amount: "1000.00",
    total_reimbursed_amount: "250.00",
    total_outstanding_amount: "750.00",
    number_of_claims_awaiting_reimbursement: 1,
    number_of_partially_reimbursed_claims: 1,
    number_of_fully_reimbursed_claims: 0,
  });
  listPoliciesMock.mockResolvedValue(page([], 3));
  listClaimsMock.mockImplementation(async (params = {}) => {
    if (params.limit === 5) return page([claim], 1);
    if (params.status === "submitted") return page([], 2);
    if (params.status === "under_review") return page([], 1);
    if (params.status === "approved") return page([], 3);
    if (params.status === "rejected") return page([], 1);
    if (params.status === "closed") return page([], 0);
    return page([], 7);
  });
});

describe("DashboardPage", () => {
  it("loads totals and status counts from filtered API requests", async () => {
    render(<DashboardPage onNavigate={vi.fn()} />);

    expect(await screen.findByText("7")).toBeInTheDocument();
    expect(await screen.findByText("€1,000.00")).toBeInTheDocument();
    const submittedCard = screen
      .getAllByText("Submitted")
      .map((element) => element.closest(".status-card"))
      .find((element) => element !== null);
    expect(submittedCard).not.toBeNull();
    expect(within(submittedCard as HTMLElement).getByText("2")).toBeInTheDocument();
    expect(listClaimsMock).toHaveBeenCalledWith({
      limit: 1,
      status: "submitted",
    });
    expect(listClaimsMock).toHaveBeenCalledWith({
      limit: 1,
      status: "closed",
    });
  });

  it("shows an empty status state when no claims exist", async () => {
    listClaimsMock.mockImplementation(async (params = {}) =>
      params.limit === 5 ? page([], 0) : page([], 0),
    );

    render(<DashboardPage onNavigate={vi.fn()} />);

    expect(await screen.findByText("No claim status data")).toBeInTheDocument();
  });

  it("shows loading and error states", async () => {
    listPolicyholdersMock.mockRejectedValueOnce(new Error("Dashboard failed"));

    render(<DashboardPage onNavigate={vi.fn()} />);

    expect(screen.getByText("Loading claim status totals…")).toBeInTheDocument();
    expect(await screen.findByText("Dashboard failed")).toBeInTheDocument();
  });
});
