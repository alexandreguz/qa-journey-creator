import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("opens the example, checks it, and keeps it after a reload", async ({ page }) => {
  await page.goto("./");
  await expect(page.getByRole("heading", { name: "Your projects" })).toBeVisible();
  await expect(page.getByText("No projects yet")).toBeVisible();

  await page.getByRole("button", { name: /Open example/ }).click();
  await expect(page.getByRole("heading", { name: /Demo Shop/ })).toBeVisible();
  await expect(page.getByText("No problems")).toBeVisible();
  await expect(page).toHaveURL(/#\/p\/[\w-]+\/edit$/);

  await page.getByRole("link", { name: "QA Journey Creator" }).click();
  await page.reload();
  const row = page.getByRole("row", { name: /Demo Shop/ });
  await expect(row).toBeVisible();
  await expect(row.getByText("No errors")).toBeVisible();
});

test("serves the JSON Schema next to the app", async ({ request }) => {
  const res = await request.get("schema/journeys.schema.json");
  expect(res.ok()).toBe(true);
  expect((await res.json()).$schema).toBe("http://json-schema.org/draft-07/schema#");
});

test("has no accessibility violations on the main screens", async ({ page }) => {
  await page.goto("./");
  await expect(page.getByRole("heading", { name: "Your projects" })).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  await page.getByRole("button", { name: /Open example/ }).click();
  await expect(page.getByText("No problems")).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});
