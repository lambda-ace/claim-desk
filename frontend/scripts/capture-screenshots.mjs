import { mkdir, readFile, stat } from "node:fs/promises";
import { stdout as output } from "node:process";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { chromium } from "@playwright/test";
import { captureConfig } from "../playwright.config.mjs";

const scriptDirectory = dirname(fileURLToPath(import.meta.url));
const frontendDirectory = resolve(scriptDirectory, "..");
const repositoryDirectory = resolve(frontendDirectory, "..");
const screenshotsDirectory = resolve(repositoryDirectory, "screenshots");

const captureFiles = {
  login: "login.png",
  dashboard: "dashboard.png",
  claimsList: "claims-list.png",
  claimDetail: "claim-detail.png",
  reimbursements: "reimbursements.png",
  userAdministration: "user-administration.png",
};

function delay(milliseconds) {
  return new Promise((resolveDelay) => {
    setTimeout(resolveDelay, milliseconds);
  });
}

async function waitForService(page) {
  const deadline = Date.now() + captureConfig.serviceWakeTimeoutMs;
  let lastError = "the service did not respond";

  while (Date.now() < deadline) {
    try {
      const response = await page.goto(captureConfig.baseURL, {
        waitUntil: "domcontentloaded",
        timeout: captureConfig.pageTimeoutMs,
      });
      await page
        .getByRole("heading", { name: "Sign in to ClaimDesk" })
        .waitFor({ timeout: 15_000 });

      if (response?.ok()) return;
      lastError = `HTTP ${response?.status() ?? "unknown"}`;
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
    }

    output.write(
      `Waiting for the Render service to wake up (${lastError}).\n`,
    );
    await delay(10_000);
  }

  throw new Error(
    `Render service was unavailable within five minutes: ${lastError}`,
  );
}

async function waitForPageReady(page) {
  await page.waitForLoadState("networkidle");
  await page.locator('[role="status"]').waitFor({
    state: "detached",
    timeout: captureConfig.pageTimeoutMs,
  });
}

async function capture(page, filename) {
  await waitForPageReady(page);
  const path = resolve(screenshotsDirectory, filename);
  await page.screenshot({
    path,
    fullPage: false,
    animations: "disabled",
    caret: "hide",
  });
  await verifyScreenshot(path);
}

async function verifyScreenshot(path) {
  const file = await stat(path);
  if (!file.isFile() || file.size === 0) {
    throw new Error(`Screenshot was not created: ${path}`);
  }

  const png = await readFile(path);
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  if (!png.subarray(0, 8).equals(signature)) {
    throw new Error(`Screenshot is not a PNG: ${path}`);
  }
  const width = png.readUInt32BE(16);
  const height = png.readUInt32BE(20);
  if (
    width !== captureConfig.viewport.width ||
    height !== captureConfig.viewport.height
  ) {
    throw new Error(
      `Unexpected screenshot dimensions ${width}x${height}: ${path}`,
    );
  }
}

async function navigate(page, label, heading) {
  await page.getByRole("button", { name: label, exact: true }).click();
  await page.getByRole("heading", { name: heading, exact: true }).waitFor({
    timeout: captureConfig.pageTimeoutMs,
  });
  await waitForPageReady(page);
}

async function main() {
  await mkdir(screenshotsDirectory, { recursive: true });

  const browser = await chromium.launch({
    headless: false,
    channel: "chromium",
  });
  const context = await browser.newContext({
    viewport: captureConfig.viewport,
    locale: "en-US",
  });
  const page = await context.newPage();
  page.setDefaultTimeout(captureConfig.pageTimeoutMs);

  try {
    await waitForService(page);
    await page
      .getByRole("button", { name: "Explore Demo", exact: true })
      .waitFor({ timeout: captureConfig.pageTimeoutMs });
    await capture(page, captureFiles.login);

    await page
      .getByRole("button", { name: "Explore Demo", exact: true })
      .click();

    await page
      .getByRole("button", { name: "Overview", exact: true })
      .waitFor({ timeout: captureConfig.pageTimeoutMs });

    await capture(page, captureFiles.dashboard);

    await navigate(page, "Claims", "Claims");
    await page
      .getByRole("row")
      .filter({ hasText: "CLM-DEMO-103" })
      .getByRole("button", { name: "View", exact: true })
      .waitFor({ timeout: captureConfig.pageTimeoutMs });
    await capture(page, captureFiles.claimsList);

    await page
      .getByRole("row")
      .filter({ hasText: "CLM-DEMO-103" })
      .getByRole("button", { name: "View", exact: true })
      .click();
    const claimDialog = page.getByRole("dialog");
    await claimDialog
      .getByRole("heading", { name: "CLM-DEMO-103", exact: true })
      .waitFor({ timeout: captureConfig.pageTimeoutMs });
    await claimDialog.locator('[role="status"]').waitFor({
      state: "detached",
      timeout: captureConfig.pageTimeoutMs,
    });
    await capture(page, captureFiles.claimDetail);
    await page.getByRole("button", { name: "Close claim details" }).click();

    await navigate(page, "Reimbursements", "Reimbursements");
    await page.getByRole("heading", { name: "Payment history" }).waitFor({
      timeout: captureConfig.pageTimeoutMs,
    });
    await capture(page, captureFiles.reimbursements);

    const adminEmail = process.env.CLAIM_DESK_ADMIN_EMAIL;
    const adminPassword = process.env.CLAIM_DESK_ADMIN_PASSWORD;
    if (!adminEmail || !adminPassword) {
      throw new Error(
        "Set CLAIM_DESK_ADMIN_EMAIL and CLAIM_DESK_ADMIN_PASSWORD to capture user-administration.png.",
      );
    }

    await context.clearCookies();
    await page.goto(captureConfig.baseURL, {
      waitUntil: "domcontentloaded",
      timeout: captureConfig.pageTimeoutMs,
    });
    await page.getByLabel("Email").fill(adminEmail);
    await page.getByLabel("Password").fill(adminPassword);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await page
      .getByRole("button", { name: "Overview", exact: true })
      .waitFor({ timeout: captureConfig.pageTimeoutMs });

    await navigate(page, "User administration", "User administration");
    await page.getByRole("heading", { name: "Accounts" }).waitFor({
      timeout: captureConfig.pageTimeoutMs,
    });
    await capture(page, captureFiles.userAdministration);

    output.write(
      `Captured six screenshots in ${screenshotsDirectory}\n`,
    );
  } finally {
    await context.close();
    await browser.close();
  }
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : String(error);
  output.write(`Screenshot capture failed: ${message}\n`);
  process.exitCode = 1;
});
