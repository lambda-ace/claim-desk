import type { ClaimStatus } from "../services/api";

export const PAGE_SIZE = 10;

export const CLAIM_STATUSES: ClaimStatus[] = [
  "submitted",
  "under_review",
  "approved",
  "rejected",
  "closed",
];
