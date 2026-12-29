import { clerk } from "@clerk/testing/playwright";
import { expect, test, type Browser, type Page } from "@playwright/test";

/**
 * Two people on the same board in two separate browsers. Needs two Clerk test
 * users who are both members of one workspace (see README "Running the tests").
 */
const USER_A = process.env.E2E_USER_A_EMAIL;
const USER_B = process.env.E2E_USER_B_EMAIL;
const WORKSPACE = process.env.E2E_WORKSPACE_SLUG;

async function signedInPage(browser: Browser, email: string): Promise<Page> {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto("/sign-in");
  await clerk.signIn({ page, emailAddress: email });
  return page;
}

const list = (page: Page, name: string) => page.getByRole("region", { name, exact: true });

test.describe("working together on a board", () => {
  test.skip(!USER_A || !USER_B || !WORKSPACE, "Set E2E_USER_A_EMAIL, E2E_USER_B_EMAIL and E2E_WORKSPACE_SLUG to run");

  test("changes made by one person show up for the other without reloading", async ({ browser }) => {
    const a = await signedInPage(browser, USER_A!);
    const b = await signedInPage(browser, USER_B!);
    const title = `E2E board ${Date.now()}`;

    // A creates a board from the blank template.
    await a.goto(`/w/${WORKSPACE}`);
    await a.getByRole("button", { name: "New board" }).first().click();
    await a.getByLabel("Title").fill(title);
    await a.getByRole("button", { name: "Create board" }).click();
    await a.waitForURL(/\/b\/[A-Za-z0-9]+$/);
    await expect(list(a, "To do")).toBeVisible();

    // B opens the same board.
    await b.goto(a.url());
    await expect(b.getByRole("heading", { name: title })).toBeVisible();

    // A adds a card; B sees it appear.
    await list(a, "To do").getByRole("button", { name: "Add a card" }).click();
    await a.getByLabel("Card title").fill("Hello from A");
    await a.getByLabel("Card title").press("Enter");
    await a.getByLabel("Card title").press("Escape");
    await expect(list(b, "To do").getByRole("button", { name: "Hello from A" })).toBeVisible();

    // A moves the card to "Doing" with the keyboard; B sees it move.
    const card = list(a, "To do").getByRole("button", { name: "Hello from A" });
    await card.focus();
    await a.keyboard.press("Space");
    await expect(a.getByText("Hello from A is in To do.")).toBeAttached();
    // The drag needs a moment to measure the board, so press until the card has moved over.
    await expect(async () => {
      await a.keyboard.press("ArrowRight");
      await expect(list(a, "Doing").getByRole("button", { name: "Hello from A" })).toBeVisible({ timeout: 500 });
    }).toPass({ timeout: 5_000 });
    await a.keyboard.press("Space");
    await expect(list(a, "Doing").getByRole("button", { name: "Hello from A" })).toBeVisible();
    await expect(list(b, "Doing").getByRole("button", { name: "Hello from A" })).toBeVisible();

    // B opens the card and comments; A sees the comment count on the card.
    await list(b, "Doing").getByRole("button", { name: "Hello from A" }).click();
    await b.getByRole("textbox", { name: "Comment" }).fill("Looks good to me");
    await b.getByRole("button", { name: "Comment", exact: true }).click();
    await expect(b.getByText("Looks good to me")).toBeVisible();
    await expect(list(a, "Doing").getByLabel("1 comment", { exact: true })).toBeVisible();

    // B closes the card to see the board again.
    await b.keyboard.press("Escape");
    await expect(b.getByRole("dialog")).toBeHidden();

    // Undo brings the card back for both.
    await a.getByRole("button", { name: "Undo" }).click();
    await expect(list(a, "To do").getByRole("button", { name: "Hello from A" })).toBeVisible();
    await expect(list(b, "To do").getByRole("button", { name: "Hello from A" })).toBeVisible();
  });

  test("an assigned card shows up for the other person, who can filter for it", async ({ browser }) => {
    const [a, b] = await Promise.all([signedInPage(browser, USER_A!), signedInPage(browser, USER_B!)]);
    await a.goto(`/w/${WORKSPACE}`);
    await a.getByRole("link", { name: /E2E board/ }).first().click();
    await a.waitForURL(/\/b\//);
    await b.goto(a.url());
    await expect(list(b, "To do")).toBeVisible();

    // A adds two cards and assigns the last member in the picker to one of them.
    const mine = `Assigned ${Date.now()}`;
    const other = `Nobody's ${Date.now()}`;
    await list(a, "To do").getByRole("button", { name: "Add a card" }).click();
    for (const title of [mine, other]) {
      await a.getByLabel("Card title").fill(title);
      await a.getByLabel("Card title").press("Enter");
    }
    await a.getByLabel("Card title").press("Escape");
    await list(a, "To do").getByRole("button", { name: mine }).click();
    await a.getByRole("button", { name: "Members", exact: true }).click();
    const person = a.getByRole("checkbox").last();
    const name = (await person.locator("span.truncate").innerText()).trim();
    await person.click();
    await expect(person).toBeChecked();

    // B sees who it is, and filtering by that person hides the other card.
    await expect(list(b, "To do").getByRole("button", { name: mine }).getByTitle(name)).toBeVisible();
    await b.getByRole("button", { name: "Filters" }).click();
    await b.getByRole("checkbox", { name }).click();
    await b.keyboard.press("Escape");
    await expect(list(b, "To do").getByRole("button", { name: other })).toBeHidden();
    await expect(list(b, "To do").getByRole("button", { name: mine })).toBeVisible();

    // A new card that doesn't match says why it isn't shown, and offers to clear the filters.
    await list(b, "To do").getByRole("button", { name: "Add a card" }).click();
    await b.getByLabel("Card title").fill("Hidden by the filter");
    await b.getByLabel("Card title").press("Enter");
    await expect(b.getByText("Card added, but your filters hide it")).toBeVisible();
    await b.getByRole("button", { name: "Clear filters" }).last().click();
    await expect(list(b, "To do").getByRole("button", { name: other })).toBeVisible();
  });

  test("a change made while offline is saved once the connection is back", async ({ browser }) => {
    const a = await signedInPage(browser, USER_A!);
    await a.goto(`/w/${WORKSPACE}`);
    await a.getByRole("link", { name: /E2E board/ }).first().click();
    await a.waitForURL(/\/b\//);

    await a.context().setOffline(true);
    await list(a, "Done").getByRole("button", { name: "Add a card" }).click();
    await a.getByLabel("Card title").fill("Written offline");
    await a.getByLabel("Card title").press("Enter");
    await expect(a.getByText(/You're offline/)).toBeVisible();

    await a.context().setOffline(false);
    await expect(a.getByText("Back online. Your changes are saved.")).toBeVisible({ timeout: 15_000 });
    await a.reload();
    await expect(list(a, "Done").getByRole("button", { name: "Written offline" })).toBeVisible();
  });
});
