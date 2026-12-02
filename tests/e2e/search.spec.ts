import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.route("https://*.tile.openstreetmap.org/**", (route) => route.abort());
  await page.goto("/");
});

test("serves the EchoWatch browser tab icon", async ({ page, request }) => {
  const icon = page.locator('link[rel="icon"]');
  await expect(icon).toHaveAttribute("type", "image/svg+xml");
  const href = await icon.evaluate((element: HTMLLinkElement) => element.href);
  const response = await request.get(href);
  expect(response.ok()).toBeTruthy();
  expect(response.headers()["content-type"]).toContain("image/svg+xml");
});

test("searches through the API, filters results, and opens a facility record", async ({ page }) => {
  await expect(page.getByText("Your search starts here.")).toBeVisible();
  await page.getByLabel("Address or ZIP code").fill("20001");
  await page.getByLabel("Search radius").selectOption("10");
  const responsePromise = page.waitForResponse((response) =>
    response.url().includes("/api/search?") && response.request().method() === "GET",
  );
  await page.getByRole("button", { name: /Explore area/ }).click();
  const response = await responsePromise;
  expect(response.status()).toBe(200);
  expect(new URL(response.url()).searchParams.get("radius")).toBe("10");
  expect(await response.json()).toMatchObject({ total: 3, returned: 3, omitted: 1 });
  await expect(page.getByRole("heading", { name: "2 mapped facilities" })).toBeVisible();
  await expect(page.getByLabel("Map of EPA facilities and the selected search radius")).toBeVisible();

  await page.getByRole("button", { name: "Clean water", exact: true }).click();
  await expect(page.getByRole("heading", { name: "1 mapped facility" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Nearby Waste Facility/ })).toHaveCount(0);
  await page.getByRole("button", { name: /Water Facility/ }).click();
  await expect(page.getByRole("heading", { name: "Water Facility" })).toBeVisible();
  await expect(page.getByText("Violation Identified", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: /View full EPA report/ })).toHaveAttribute(
    "href", "https://echo.epa.gov/detailed-facility-report?fid=200",
  );
  await page.getByRole("button", { name: /Back to results/ }).click();
  await expect(page.getByRole("heading", { name: "1 mapped facility" })).toBeVisible();
  await page.getByRole("button", { name: "Clean air", exact: true }).click();
  await expect(page.getByText("No mapped facilities match this filter.")).toBeVisible();
});

test("shows an upstream error and can recover with a successful search", async ({ page }) => {
  const alert = page.locator("form").getByRole("alert");
  await page.getByLabel("Address or ZIP code").fill("00000");
  await page.getByRole("button", { name: /Explore area/ }).click();
  await expect(alert).toHaveText("Upstream service returned HTTP 404.");
  await page.getByLabel("Address or ZIP code").fill("20001");
  await page.getByRole("button", { name: /Explore area/ }).click();
  await expect(alert).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "2 mapped facilities" })).toBeVisible();
});
