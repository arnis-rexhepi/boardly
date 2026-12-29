import { expect, test } from "@playwright/test";

test.describe("public pages", () => {
  test("the home page explains the product and links to sign up", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("moves together");
    await page.getByRole("link", { name: "Get started", exact: true }).click();
    await expect(page).toHaveURL(/\/sign-up/);
  });

  test("signed-out visitors are sent to sign in", async ({ page }) => {
    await page.goto("/app");
    await expect(page).toHaveURL(/\/sign-in/);
  });

  test("a wrong share link shows the not-found page", async ({ page }) => {
    const response = await page.goto("/share/not-a-real-token");
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("We can't find that page");
  });

  test("invite links lead to sign in or sign up, depending on whether you have an account", async ({ page }) => {
    await page.goto("/invite?__clerk_status=sign_up&__clerk_ticket=not-a-real-ticket");
    await expect(page).toHaveURL(/\/sign-up/);
    await page.goto("/invite?__clerk_status=sign_in&__clerk_ticket=not-a-real-ticket");
    await expect(page).toHaveURL(/\/sign-in/);
  });
});
