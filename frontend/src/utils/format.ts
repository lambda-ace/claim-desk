import type { ClaimStatus } from "../services/api";
import i18n from "../i18n";

export function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat(i18n.language, {
        year: "numeric",
        month: "short",
        day: "numeric",
      }).format(date);
}

export function formatDateTime(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat(i18n.language, {
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
      }).format(date);
}

export function formatCurrency(value: string): string {
  const amount = Number(value);
  return Number.isNaN(amount)
    ? value
    : new Intl.NumberFormat(i18n.language, {
        style: "currency",
        currency: "EUR",
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }).format(amount);
}

export function statusLabel(status: ClaimStatus): string {
  return i18n.t(`status.${status}`);
}

export function getErrorMessage(error: unknown): string {
  if (!(error instanceof Error)) return i18n.t("errors.unexpected");

  const knownMessages: Record<string, string> = {
    "An unexpected error occurred.": "errors.unexpected",
    "Unable to restore the authentication session.": "errors.restoreSession",
    "The API request failed.": "errors.apiRequestFailed",
    "Invalid request data.": "errors.invalidRequestData",
    "Unexpected backend response.": "errors.backendResponse",
  };

  return knownMessages[error.message]
    ? i18n.t(knownMessages[error.message])
    : error.message;
}
