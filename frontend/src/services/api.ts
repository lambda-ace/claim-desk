const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL ??
  "http://127.0.0.1:8000";

export interface HealthResponse {
  status: string;
}

export interface Policyholder {
  id: number;
  full_name: string;
  email: string | null;
  phone: string | null;
  created_at: string;
}

export interface Policy {
  id: number;
  policyholder_id: number;
  policy_number: string;
  policy_type: string;
  coverage_limit: string;
  created_at: string;
}

export type ClaimStatus =
  | "submitted"
  | "under_review"
  | "approved"
  | "rejected"
  | "closed";

export interface Claim {
  id: number;
  policy_id: number;
  claim_number: string;
  incident_date: string;
  claimed_amount: string;
  approved_amount: string | null;
  status: ClaimStatus;
  allowed_next_statuses: ClaimStatus[];
  created_at: string;
  updated_at: string;
}

export interface ClaimStatusHistory {
  previous_status: ClaimStatus | null;
  new_status: ClaimStatus;
  approved_amount: string | null;
  changed_at: string;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  offset: number;
  limit: number;
}

export interface PolicyholderCreatePayload {
  full_name: string;
  email?: string;
  phone?: string;
}

export interface PolicyCreatePayload {
  policyholder_id: number;
  policy_number: string;
  policy_type: string;
  coverage_limit: string;
}

export interface ClaimCreatePayload {
  policy_id: number;
  claim_number: string;
  incident_date: string;
  claimed_amount: string;
}

export interface ClaimPatchPayload {
  incident_date?: string;
  claimed_amount?: string;
}

export interface ClaimTransitionPayload {
  new_status: ClaimStatus;
  approved_amount?: string;
}

export type ReimbursementStatus =
  | "not_reimbursed"
  | "partially_reimbursed"
  | "fully_reimbursed"
  | "not_approved";

export interface Reimbursement {
  id: number;
  claim_id: number;
  claim_number: string;
  amount: string;
  payment_date: string;
  payment_reference: string | null;
  created_at: string;
}

export interface ReimbursementSummary {
  claim_id: number;
  approved_amount: string | null;
  total_reimbursed: string;
  remaining_amount: string | null;
  reimbursement_status: ReimbursementStatus;
}

export interface ReimbursementCreateResponse {
  reimbursement: Reimbursement;
  summary: ReimbursementSummary;
}

export interface ReimbursementAggregateSummary {
  total_approved_amount: string;
  total_reimbursed_amount: string;
  total_outstanding_amount: string;
  number_of_claims_awaiting_reimbursement: number;
  number_of_partially_reimbursed_claims: number;
  number_of_fully_reimbursed_claims: number;
}

export interface ReimbursementCreatePayload {
  amount: string;
  payment_date: string;
  payment_reference?: string;
}

export interface ListParams {
  offset?: number;
  limit?: number;
}

export interface PolicyListParams extends ListParams {
  policyholder_id?: number;
}

export interface ClaimListParams extends ListParams {
  policy_id?: number;
  status?: ClaimStatus;
}

export class ApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function getErrorDetail(body: unknown): string {
  if (!isRecord(body) || !("detail" in body)) {
    return "The API request failed.";
  }

  const detail = body.detail;

  if (typeof detail === "string") {
    return detail;
  }

  if (Array.isArray(detail)) {
    const messages = detail
      .filter(isRecord)
      .map((item) =>
        typeof item.msg === "string" ? item.msg : "Invalid request data.",
      );

    if (messages.length > 0) {
      return messages.join(" ");
    }
  }

  return "The API request failed.";
}

async function requestJson<T>(
  path: string,
  options?: RequestInit,
): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: {
      Accept: "application/json",
      ...(options?.body ? { "Content-Type": "application/json" } : {}),
      ...options?.headers,
    },
  });

  const body = (await response.json()) as unknown;

  if (!response.ok) {
    throw new ApiError(getErrorDetail(body), response.status);
  }

  return body as T;
}

function buildQuery(params: object): string {
  const query = new URLSearchParams();

  Object.entries(params).forEach(([key, value]) => {
    if (typeof value === "string" || typeof value === "number") {
      query.set(key, String(value));
    }
  });

  const queryString = query.toString();
  return queryString ? `?${queryString}` : "";
}

export async function checkApiHealth(): Promise<HealthResponse> {
  return requestJson<HealthResponse>("/health");
}

export async function listPolicyholders(
  params: ListParams = {},
): Promise<PaginatedResponse<Policyholder>> {
  return requestJson<PaginatedResponse<Policyholder>>(
    `/api/v1/policyholders${buildQuery(params)}`,
  );
}

export async function fetchAllPolicyholders(): Promise<Policyholder[]> {
  const policyholders: Policyholder[] = [];
  let offset = 0;

  while (true) {
    const page = await listPolicyholders({ offset, limit: 100 });
    policyholders.push(...page.items);
    offset += page.items.length;

    if (page.items.length === 0 || offset >= page.total) {
      return policyholders;
    }
  }
}

export async function createPolicyholder(
  payload: PolicyholderCreatePayload,
): Promise<Policyholder> {
  return requestJson<Policyholder>("/api/v1/policyholders", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function listPolicies(
  params: PolicyListParams = {},
): Promise<PaginatedResponse<Policy>> {
  return requestJson<PaginatedResponse<Policy>>(
    `/api/v1/policies${buildQuery(params)}`,
  );
}

export async function fetchAllPolicies(): Promise<Policy[]> {
  const policies: Policy[] = [];
  let offset = 0;

  while (true) {
    const page = await listPolicies({ offset, limit: 100 });
    policies.push(...page.items);
    offset += page.items.length;

    if (page.items.length === 0 || offset >= page.total) {
      return policies;
    }
  }
}

export async function createPolicy(
  payload: PolicyCreatePayload,
): Promise<Policy> {
  return requestJson<Policy>("/api/v1/policies", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function listClaims(
  params: ClaimListParams = {},
): Promise<PaginatedResponse<Claim>> {
  return requestJson<PaginatedResponse<Claim>>(
    `/api/v1/claims${buildQuery(params)}`,
  );
}

export async function createClaim(
  payload: ClaimCreatePayload,
): Promise<Claim> {
  return requestJson<Claim>("/api/v1/claims", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function getClaim(claimId: number): Promise<Claim> {
  return requestJson<Claim>(`/api/v1/claims/${claimId}`);
}

export async function updateClaim(
  claimId: number,
  payload: ClaimPatchPayload,
): Promise<Claim> {
  return requestJson<Claim>(`/api/v1/claims/${claimId}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export async function transitionClaim(
  claimId: number,
  payload: ClaimTransitionPayload,
): Promise<Claim> {
  return requestJson<Claim>(
    `/api/v1/claims/${claimId}/transitions`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );
}

export async function listClaimHistory(
  claimId: number,
  params: ListParams = {},
): Promise<PaginatedResponse<ClaimStatusHistory>> {
  return requestJson<PaginatedResponse<ClaimStatusHistory>>(
    `/api/v1/claims/${claimId}/history${buildQuery(params)}`,
  );
}

export async function fetchAllClaimHistory(
  claimId: number,
): Promise<ClaimStatusHistory[]> {
  const history: ClaimStatusHistory[] = [];
  let offset = 0;

  while (true) {
    const page = await listClaimHistory(claimId, { offset, limit: 100 });
    history.push(...page.items);
    offset += page.items.length;

    if (page.items.length === 0 || offset >= page.total) {
      return history;
    }
  }
}

export async function createReimbursement(
  claimId: number,
  payload: ReimbursementCreatePayload,
): Promise<ReimbursementCreateResponse> {
  return requestJson<ReimbursementCreateResponse>(
    `/api/v1/claims/${claimId}/reimbursements`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );
}

export async function listClaimReimbursements(
  claimId: number,
  params: ListParams = {},
): Promise<PaginatedResponse<Reimbursement>> {
  return requestJson<PaginatedResponse<Reimbursement>>(
    `/api/v1/claims/${claimId}/reimbursements${buildQuery(params)}`,
  );
}

export async function fetchAllClaimReimbursements(
  claimId: number,
): Promise<Reimbursement[]> {
  const reimbursements: Reimbursement[] = [];
  let offset = 0;

  while (true) {
    const page = await listClaimReimbursements(claimId, {
      offset,
      limit: 100,
    });
    reimbursements.push(...page.items);
    offset += page.items.length;
    if (page.items.length === 0 || offset >= page.total) {
      return reimbursements;
    }
  }
}

export async function getReimbursementSummary(
  claimId: number,
): Promise<ReimbursementSummary> {
  return requestJson<ReimbursementSummary>(
    `/api/v1/claims/${claimId}/reimbursement-summary`,
  );
}

export async function listReimbursements(
  params: ListParams = {},
): Promise<PaginatedResponse<Reimbursement>> {
  return requestJson<PaginatedResponse<Reimbursement>>(
    `/api/v1/reimbursements${buildQuery(params)}`,
  );
}

export async function getReimbursementAggregateSummary(): Promise<ReimbursementAggregateSummary> {
  return requestJson<ReimbursementAggregateSummary>(
    "/api/v1/reimbursements/summary",
  );
}
