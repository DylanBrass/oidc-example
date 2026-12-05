import { chromium } from "playwright";
import assert from "node:assert/strict";

const [origin, pin, providerOrigins, suite] = process.argv.slice(2);
const browser = await chromium.launch({
  args: [`--ignore-certificate-errors-spki-list=${pin}`],
});
async function smoke(browser) {
  const page = await browser.newPage();
  page.setDefaultTimeout(7000);
  const main = page.getByRole("main");
  const navigation = page.getByRole("navigation");
  const card = (title) =>
    page
      .locator("article")
      .filter({ has: page.getByRole("heading", { name: title, exact: true }) });
  const run = async (article, status) => {
    await article.getByRole("button", { name: "Execute request" }).click();
    await article.getByText(`HTTP ${status}`, { exact: true }).waitFor();
  };
  assert.equal((await page.request.get(origin + "/config.json")).status(), 404);
  await page.goto(origin + "/playground");
  await main.getByRole("heading", { name: "API Playground" }).waitFor();
  assert.equal(await main.locator("article").count(), 4);
  for (const name of ["Profile", "Customer", "Administration", "Protected"]) {
    assert.equal(
      await navigation.getByRole("link", { name, exact: true }).count(),
      0,
    );
  }
  await run(card("Public"), 200);
  await run(card("Protected"), 401);
  await run(card("Customer"), 401);
  await run(card("Administration"), 401);
  await page.goto(origin + "/customer?scenario=fixture");
  await page
    .getByRole("banner")
    .getByRole("button", { name: "Log in", exact: true })
    .click();
  await page.waitForURL("**/customer?scenario=fixture");
  await main.getByText("HTTP 200", { exact: true }).waitFor();
  assert.match(
    await main.innerText(),
    /This is a customer message for demo-subject/,
  );
  await page.reload();
  await main.getByText("HTTP 200", { exact: true }).waitFor();
  assert.equal(
    await navigation.getByRole("link", { name: "Administration" }).count(),
    0,
  );
  await page.goto(origin + "/admin");
  await main.getByRole("heading", { name: /Access denied/ }).waitFor();
  await navigation.getByRole("link", { name: "Profile" }).click();
  await main.getByRole("heading", { name: "Profile" }).waitFor();
  await main.getByText("Fixture Presenter", { exact: true }).waitFor();
  assert.doesNotMatch(
    await main.innerText(),
    /eyJ[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+\./,
  );
  await navigation.getByRole("link", { name: "API Playground" }).click();
  await run(card("Customer"), 200);
  await run(card("Administration"), 403);
  const omit = main.getByRole("checkbox", { name: /without the bearer/ });
  await omit.check();
  await run(card("Protected"), 401);
  await omit.uncheck();
  await run(card("Protected"), 200);
  await page.getByRole("button", { name: "Log out", exact: true }).click();
  await page.waitForURL(origin + "/");
  await page
    .locator("header")
    .getByText("Signed out", { exact: true })
    .waitFor();
  await page.context().addCookies([
    {
      name: "oidc_test",
      value: "administrator",
      domain: "localhost",
      path: "/authorize",
    },
  ]);
  await page.goto(origin + "/admin");
  await main.getByRole("button", { name: "Log in", exact: true }).click();
  await main.getByText("HTTP 200", { exact: true }).waitFor();
  assert.match(await main.innerText(), /This is an admin message/);
  await navigation.getByRole("link", { name: "API Playground" }).click();
  await run(card("Administration"), 200);
  await run(card("Customer"), 200);
  await page.context().close();

  for (const [scenario, adminStatus] of [
    ["ordinary", 403],
    ["admin-only", 200],
  ]) {
    const context = await browser.newContext();
    try {
      await context.addCookies([
        {
          name: "oidc_test",
          value: scenario,
          domain: "localhost",
          path: "/authorize",
        },
      ]);
      const page = await context.newPage();
      page.setDefaultTimeout(7000);
      await page.goto(origin + "/customer");
      await page
        .getByRole("main")
        .getByRole("button", { name: "Log in", exact: true })
        .click();
      await page.getByRole("heading", { name: /Access denied/ }).waitFor();
      const nav = page.getByRole("navigation");
      assert.equal(
        await nav.getByRole("link", { name: "Customer", exact: true }).count(),
        0,
      );
      assert.equal(
        await nav
          .getByRole("link", { name: "Administration", exact: true })
          .count(),
        adminStatus === 200 ? 1 : 0,
      );
      await page.goto(origin + "/admin");
      if (adminStatus === 200)
        await page.getByText("HTTP 200", { exact: true }).waitFor();
      else await page.getByRole("heading", { name: /Access denied/ }).waitFor();
      await page.goto(origin + "/protected");
      await page.getByText("HTTP 200", { exact: true }).waitFor();
    } finally {
      await context.close();
    }
  }
}

async function assertSignedOut(page) {
  await page
    .locator("header")
    .getByText("Signed out", { exact: true })
    .waitFor();
  await page.goto(origin + "/playground");
  const protectedCard = page.locator("article").filter({
    has: page.getByRole("heading", { name: "Protected", exact: true }),
  });
  await protectedCard.getByRole("button", { name: "Execute request" }).click();
  await protectedCard.getByText("HTTP 401", { exact: true }).waitFor();
}

async function rejectInvalidCallback(browser, scenario) {
  const context = await browser.newContext();
  try {
    await context.addCookies([
      {
        name: "oidc_test",
        value: scenario,
        domain: "localhost",
        path: "/authorize",
      },
    ]);
    const page = await context.newPage();
    page.setDefaultTimeout(7000);
    await page.goto(origin + "/customer");
    await page
      .getByRole("main")
      .getByRole("button", { name: "Log in", exact: true })
      .click();
    await page.getByRole("heading", { name: "Authentication error" }).waitFor();
    await assertSignedOut(page);
  } finally {
    await context.close();
  }
}

async function verifySessionRestoration(browser) {
  const context = await browser.newContext();
  try {
    await context.addCookies([
      {
        name: "oidc_test",
        value: "short-id",
        domain: "localhost",
        path: "/authorize",
      },
    ]);
    const page = await context.newPage();
    page.setDefaultTimeout(7000);
    await page.goto(origin + "/customer?scenario=storage");
    await page
      .getByRole("main")
      .getByRole("button", { name: "Log in", exact: true })
      .click();
    await page.getByText("HTTP 200", { exact: true }).waitFor();

    const providerRequests = [];
    await context.route(
      (url) => providerOrigins.split(",").includes(url.origin),
      (route) => {
        providerRequests.push(new URL(route.request().url()).pathname);
        return route.abort();
      },
    );
    const now = Date.now();
    // Only the browser clock advances. The fixture and API keep their normal clocks.
    await page.clock.setFixedTime(new Date(now + 60_000));
    await page.reload();
    await page.getByText("HTTP 200", { exact: true }).waitFor();

    await page.clock.setFixedTime(new Date(now + 600_000));
    await page.reload();
    await page.getByRole("heading", { name: "Sign in required" }).waitFor();
    await assertSignedOut(page);
    assert.deepEqual(providerRequests, [], "restoration should work offline");
  } finally {
    await context.close();
  }
}

try {
  if (suite === "--invalid-discovery") {
    const page = await browser.newPage();
    await page.goto(origin + "/customer");
    await page
      .getByRole("main")
      .getByRole("button", { name: "Log in", exact: true })
      .click();
    await page.getByRole("main").getByRole("alert").waitFor();
    assert.equal(new URL(page.url()).origin, origin);
    await page.close();
  } else {
    await smoke(browser);
    if (suite === "--negative") {
      for (const scenario of [
        "signature",
        "algorithm",
        "unsigned",
        "issuer",
        "audience",
        "party",
        "expired",
        "not_before",
        "nonce",
        "userinfo-mismatch",
        "token-redirect",
        "state",
        "missing",
      ]) {
        await rejectInvalidCallback(browser, scenario);
      }
      await verifySessionRestoration(browser);
      console.log(
        "PASS invalid callbacks, offline restoration, and session expiry",
      );
    }
  }
} finally {
  await browser.close();
}
