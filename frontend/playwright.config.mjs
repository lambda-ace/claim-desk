export const captureConfig = {
  baseURL:
    process.env.CLAIM_DESK_SCREENSHOT_BASE_URL ??
    "https://claimdesk-rq49.onrender.com/",
  apiBaseURL: process.env.CLAIM_DESK_SCREENSHOT_API_URL,
  viewport: {
    width: 1440,
    height: 1000,
  },
  serviceWakeTimeoutMs: 300_000,
  pageTimeoutMs: 90_000,
};
