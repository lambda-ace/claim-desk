import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ApiError,
  checkApiHealth,
  clearCsrfToken,
  createPolicyholder,
  listClaimHistory,
  listClaims,
  transitionClaim,
  setCsrfToken,
} from "./api";

afterEach(() => {
  vi.unstubAllGlobals();
  clearCsrfToken();
});

describe("API client", () => {
  it("returns successful JSON responses", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: vi.fn().mockResolvedValue({ status: "ok" }),
    });
    vi.stubGlobal("fetch", fetchMock);

    await expect(checkApiHealth()).resolves.toEqual({ status: "ok" });
    expect(fetchMock).toHaveBeenCalledWith(
      "http://localhost:8000/health",
      expect.objectContaining({
        credentials: "include",
        headers: expect.any(Headers),
      }),
    );
    const requestHeaders = fetchMock.mock.calls[0][1]?.headers as Headers;
    expect(requestHeaders.get("Accept")).toBe("application/json");
  });

  it("throws ApiError with the backend HTTP detail", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 422,
      json: vi.fn().mockResolvedValue({ detail: "Invalid claim data." }),
    });
    vi.stubGlobal("fetch", fetchMock);

    await expect(listClaims({ status: "submitted" })).rejects.toMatchObject({
      name: "ApiError",
      message: "Invalid claim data.",
      status: 422,
    } satisfies Partial<ApiError>);
  });

  it("propagates network failures", async () => {
    const fetchMock = vi.fn().mockRejectedValue(new TypeError("Network failure"));
    vi.stubGlobal("fetch", fetchMock);

    await expect(checkApiHealth()).rejects.toThrow("Network failure");
  });

  it("adds the CSRF token to unsafe requests", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 201,
      json: vi.fn().mockResolvedValue({ id: 1 }),
    });
    vi.stubGlobal("fetch", fetchMock);
    setCsrfToken("csrf-token");

    await createPolicyholder({ full_name: "Token Example" });

    const requestHeaders = fetchMock.mock.calls[0][1]?.headers as Headers;
    expect(requestHeaders.get("X-CSRF-Token")).toBe("csrf-token");
  });

  it("calls claim transition and history endpoints", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: vi.fn().mockResolvedValue({ status: "under_review" }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: vi.fn().mockResolvedValue({
          items: [],
          total: 0,
          offset: 1,
          limit: 2,
        }),
      });
    vi.stubGlobal("fetch", fetchMock);

    await transitionClaim(1, { new_status: "under_review" });
    await listClaimHistory(1, { offset: 1, limit: 2 });

    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      "http://localhost:8000/api/v1/claims/1/transitions",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ new_status: "under_review" }),
      }),
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      "http://localhost:8000/api/v1/claims/1/history?offset=1&limit=2",
      expect.objectContaining({ headers: expect.any(Object) }),
    );
  });
});
