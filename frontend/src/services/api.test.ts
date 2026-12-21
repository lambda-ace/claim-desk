import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, checkApiHealth, listClaims } from "./api";

afterEach(() => {
  vi.unstubAllGlobals();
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
      "http://127.0.0.1:8000/health",
      expect.objectContaining({
        headers: expect.objectContaining({ Accept: "application/json" }),
      }),
    );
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
});
