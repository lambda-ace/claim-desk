const API_BASE_URL = import.meta.env.DEV
  ? (import.meta.env.VITE_API_BASE_URL ?? "http://localhost:8000")
  : "";

let csrfToken: string | null = null;
let unauthorizedHandler: (() => void) | null = null;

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

export type UserRole =
  | "admin"
  | "claims_handler"
  | "finance"
  | "read_only";

export interface AuthUser {
  id: number;
  email: string;
  full_name: string;
  role: UserRole;
  is_active: boolean;
  must_change_password: boolean;
}

export interface DemoStatus {
  enabled: boolean;
}

export interface UserRead extends AuthUser {
  created_at: string;
  updated_at: string;
}

export interface LoginPayload {
  email: string;
  password: string;
}

export interface ChangePasswordPayload {
  current_password?: string;
  new_password: string;
  confirm_password: string;
}

export interface UserCreatePayload {
  email: string;
  full_name: string;
  temporary_password: string;
  role: UserRole;
}

export interface UserPatchPayload {
  full_name?: string;
  role?: UserRole;
  is_active?: boolean;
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

  if (isRecord(detail) && typeof detail.message === "string") {
    return detail.message;
  }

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
  const method = (options?.method ?? "GET").toUpperCase();
  const csrfHeaders =
    ["POST", "PATCH", "PUT", "DELETE"].includes(method) && csrfToken
      ? { "X-CSRF-Token": csrfToken }
      : {};
  const headers = new Headers(options?.headers);
  headers.set("Accept", "application/json");
  if (options?.body) headers.set("Content-Type", "application/json");
  if (csrfHeaders["X-CSRF-Token"]) {
    headers.set("X-CSRF-Token", csrfHeaders["X-CSRF-Token"]);
  }
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    credentials: "include",
    headers,
  });

  const body = (await response.json()) as unknown;

  if (!response.ok) {
    if (response.status === 401) {
      clearCsrfToken();
      unauthorizedHandler?.();
    }
    throw new ApiError(getErrorDetail(body), response.status);
  }

  return body as T;
}

export function setCsrfToken(token: string): void {
  csrfToken = token;
}

export function clearCsrfToken(): void {
  csrfToken = null;
}

export function setUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler;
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

export async function login(payload: LoginPayload): Promise<AuthUser> {
  const response = await requestJson<{ user: AuthUser }>(
    "/api/v1/auth/login",
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );
  return response.user;
}

export async function getDemoStatus(): Promise<DemoStatus> {
  return requestJson<DemoStatus>("/api/v1/auth/demo-status");
}

export async function createDemoSession(): Promise<void> {
  await requestJson<{ user: AuthUser }>("/api/v1/auth/demo", {
    method: "POST",
  });
}

export async function getCurrentUser(): Promise<AuthUser> {
  return requestJson<AuthUser>("/api/v1/auth/me");
}

export async function fetchCsrfToken(): Promise<string> {
  const response = await requestJson<{ csrf_token: string }>(
    "/api/v1/auth/csrf",
  );
  setCsrfToken(response.csrf_token);
  return response.csrf_token;
}

export async function logout(): Promise<void> {
  await requestJson<{ detail: string }>("/api/v1/auth/logout", {
    method: "POST",
  });
  clearCsrfToken();
}

export async function changePassword(
  payload: ChangePasswordPayload,
): Promise<void> {
  await requestJson<{ detail: string }>("/api/v1/auth/change-password", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  clearCsrfToken();
}

export async function listUsers(
  params: ListParams = {},
): Promise<PaginatedResponse<UserRead>> {
  return requestJson<PaginatedResponse<UserRead>>(
    `/api/v1/users${buildQuery(params)}`,
  );
}

export async function createUser(
  payload: UserCreatePayload,
): Promise<UserRead> {
  return requestJson<UserRead>("/api/v1/users", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function updateUser(
  userId: number,
  payload: UserPatchPayload,
): Promise<UserRead> {
  return requestJson<UserRead>(`/api/v1/users/${userId}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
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
