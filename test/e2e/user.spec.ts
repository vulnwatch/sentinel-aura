import type { Page } from "@playwright/test";
import {
  expect,
  expectAccessible,
  expectScreenshot,
  signIn,
  test,
} from "./fixtures";

// The page of a user, User, and its tab Overview (docs/screens/user.md),
// against a backend loaded with Sentinel's example dataset, whose users
// these tests show (Sentinel docs/features/platform/example-dataset.md,
// Users).

function heading(page: Page, name: string) {
  return page.getByRole("heading", { level: 1, name, exact: true });
}

// The terms of Overview, in their order, and their values, each in the
// order of its term.
const TERMS = ["Email", "Roles"];

// The value of a field of Overview, by its term.
function valueOf(page: Page, term: string) {
  return page
    .getByRole("tabpanel", { name: "Overview" })
    .getByRole("definition")
    .nth(TERMS.indexOf(term));
}

test("leads from Account in the account menu to the signed-in user's own page", async ({
  page,
}) => {
  await signIn(page);

  await page
    .getByRole("navigation", { name: "Main" })
    .getByRole("button", { name: "John Doe" })
    .click();
  await page
    .getByRole("menu", { name: "John Doe" })
    .getByRole("menuitem", { name: "Account" })
    .click();

  await expect(page).toHaveURL("/users/jdoe");
  await expect(heading(page, "John Doe")).toBeFocused();
  await expect(page).toHaveTitle("John Doe – Sentinel");
  await expect(page.getByText("@jdoe", { exact: true })).toBeVisible();
  await expect(valueOf(page, "Roles")).toHaveText("Admin");
});

test("shows the page of a person, with the avatar, the name, the username, the email, and the roles", async ({
  page,
}) => {
  await signIn(page);

  await page.goto("/users/asmith");

  await expect(heading(page, "Alice Smith")).toBeVisible();
  await expect(page.getByText("@asmith", { exact: true })).toBeVisible();
  const tabs = page.getByRole("tablist", { name: "User" });
  await expect(tabs.getByRole("tab")).toHaveText(["Overview"]);
  await expect(tabs.getByRole("tab", { name: "Overview" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(
    page.getByRole("tabpanel", { name: "Overview" }).getByRole("term"),
  ).toHaveText(TERMS);
  await expect(valueOf(page, "Email")).toHaveText("alice.smith@example.com");
  await expect(valueOf(page, "Roles")).toHaveText("Vulnerability analyst");
  await expectScreenshot(page, "user.png");
});

test("leads from an address in upper case to the address with the username", async ({
  page,
}) => {
  await signIn(page);

  await page.goto("/users/ASmith#top");

  await expect(page).toHaveURL("/users/asmith#top");
  await expect(heading(page, "Alice Smith")).toBeVisible();
});

test("leads from /users/me and its tabs to the signed-in user's own page", async ({
  page,
}) => {
  await signIn(page, "dbrown");

  await page.goto("/users/me");

  await expect(page).toHaveURL("/users/dbrown");
  await expect(heading(page, "Dave Brown")).toBeVisible();
  await expect(valueOf(page, "Roles")).toHaveText("No roles");
  await expectAccessible(page);

  await page.goto("/users/ME/api-keys");

  await expect(page).toHaveURL("/users/dbrown/api-keys");
});

test("shows an inactive user with the label Inactive", async ({ page }) => {
  await signIn(page);

  await page.goto("/users/eblack");

  await expect(heading(page, "Eve Black")).toBeVisible();
  await expect(
    page.getByRole("main").getByText("Inactive", { exact: true }),
  ).toBeVisible();
  await expectScreenshot(page, "user-inactive.png");
});

test("shows a bot account with the label Bot", async ({ page }) => {
  await signIn(page);

  await page.goto("/users/security-scanner");

  await expect(heading(page, "Security Scanner")).toBeVisible();
  await expect(
    page.getByRole("main").getByText("Bot", { exact: true }),
  ).toBeVisible();
  await expect(valueOf(page, "Roles")).toHaveText("Restricted analyst");
  await expectScreenshot(page, "user-bot.png");
});

test("shows Not found for a user who does not exist", async ({ page }) => {
  await signIn(page);

  await page.goto("/users/nobody");

  await expect(heading(page, "Not found")).toBeVisible();
  await expect(page).toHaveURL("/users/nobody");
  await expect(page.getByRole("tab")).toHaveCount(0);
});
