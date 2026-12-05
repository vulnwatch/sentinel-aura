import type { APIRequestContext, Page } from "@playwright/test";
import {
  DATASET_PASSWORD,
  expect,
  expectAccessible,
  expectScreenshot,
  signIn,
  test,
} from "./fixtures";

// The page of a user, User, and its tabs Overview and API keys
// (docs/screens/user.md), against a backend loaded with Sentinel's example
// dataset, whose users these tests show (Sentinel
// docs/features/platform/example-dataset.md, Users). The dataset holds no API
// key (same document, Scope): a test tagged @changes-data creates the keys
// that it shows, of a user whose keys no other test shows
// (docs/conventions.md, End-to-End Tests).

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
  // jdoe, an administrator, holds manage_users, so the page of every user
  // shows API keys to them.
  const tabs = page.getByRole("tablist", { name: "User" });
  await expect(tabs.getByRole("tab")).toHaveText(["Overview", "API keys"]);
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

// The rows of the table of the API keys.
function keyRows(page: Page) {
  return page.getByRole("grid", { name: "API keys" }).getByRole("row");
}

test.describe("API keys", () => {
  test("shows the signed-in user's own API keys, without keys, with Create API key", async ({
    page,
  }) => {
    await signIn(page, "dbrown");

    await page.goto("/users/dbrown/api-keys");

    await expect(heading(page, "Dave Brown")).toBeVisible();
    await expect(
      page.getByRole("tab", { name: "API keys", selected: true }),
    ).toBeVisible();
    const panel = page.getByRole("tabpanel", { name: "API keys" });
    await expect(
      panel.getByText(
        "Scripts that use one of your API keys act as you, with your roles.",
      ),
    ).toBeVisible();
    await expect(
      panel.getByText("No API keys.", { exact: true }),
    ).toBeVisible();
    await expect(
      panel.getByRole("button", { name: "Create API key" }),
    ).toHaveCount(2);
    await expectScreenshot(page, "user-api-keys-empty.png");
  });

  test("hides API keys on the page of another user to a user without manage_users, and shows the refusal of the API at its path", async ({
    page,
  }) => {
    await signIn(page, "dbrown");

    await page.goto("/users/asmith");

    await expect(heading(page, "Alice Smith")).toBeVisible();
    const tabs = page.getByRole("tablist", { name: "User" });
    await expect(tabs.getByRole("tab")).toHaveText(["Overview"]);
    await expectAccessible(page);

    await page.goto("/users/asmith/api-keys");

    await expect(heading(page, "Alice Smith")).toBeVisible();
    await expect(tabs.getByRole("tab", { name: "API keys" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await expect(
      page
        .getByRole("tabpanel", { name: "API keys" })
        .getByText("You don't have permission to do this."),
    ).toBeVisible();
    await expectScreenshot(page, "user-api-keys-no-access.png");
  });

  test(
    "creates an API key on the signed-in user's own page, shows its key once with Copy, and revokes it",
    { tag: "@changes-data" },
    async ({ page, context, browserName }) => {
      // Chrome grants a page of the UI's origin the permission to write to
      // the clipboard, which the header leaves to it (docs/architecture.md,
      // Security Headers), and Playwright's Chromium only when the test
      // asks; Firefox needs no permission, and Playwright knows none of its
      // clipboard.
      if (browserName === "chromium") {
        await context.grantPermissions(["clipboard-write"]);
      }
      await signIn(page, "ghill");
      await page
        .getByRole("navigation", { name: "Main" })
        .getByRole("button", { name: "Grace Hill" })
        .click();
      await page
        .getByRole("menu", { name: "Grace Hill" })
        .getByRole("menuitem", { name: "API keys" })
        .click();
      await expect(page).toHaveURL("/users/ghill/api-keys");
      const panel = page.getByRole("tabpanel", { name: "API keys" });
      await expect(
        panel.getByText("No API keys.", { exact: true }),
      ).toBeVisible();

      await panel
        .getByRole("button", { name: "Create API key" })
        .first()
        .click();
      const form = page.getByRole("dialog", { name: "Create API key" });
      await expect(form.getByRole("textbox", { name: "Name" })).toBeFocused();
      await form
        .getByRole("textbox", { name: "Name" })
        .fill("  CI.Production ");
      await expectAccessible(page);
      await expectScreenshot(page, "user-api-keys-create.png");
      await form.getByRole("button", { name: "Create API key" }).click();

      const created = page.getByRole("dialog", { name: "API key created" });
      await expect(created).toBeFocused();
      await expect(
        created.getByText(
          "The key of ci.production. Copy it now and keep it safe: Sentinel shows it only this once.",
        ),
      ).toBeVisible();
      const key = created.getByText(/^stl_ak_[A-Za-z0-9]{32}$/);
      await expect(key).toBeVisible();
      // The table behind the dialog shows the new key once the read after
      // the creation has arrived.
      await expect(
        keyRows(page).filter({ hasText: "ci.production" }),
      ).toHaveCount(1);
      await expectScreenshot(page, "user-api-keys-created.png");

      await created.getByRole("button", { name: "Copy" }).click();
      await expect(created.getByText("Copied.", { exact: true })).toBeVisible();
      await expectAccessible(page);
      const secret = await key.innerText();
      await created.getByRole("button", { name: "Close" }).click();

      await expect(created).toBeHidden();
      await expect(page.getByText(secret)).toHaveCount(0);
      await expect(
        panel.getByRole("button", { name: "Create API key" }),
      ).toBeFocused();
      const row = keyRows(page).filter({ hasText: "ci.production" });
      await expect(row.getByRole("rowheader")).toHaveText(
        /^ci\.production\s*stl_ak_[A-Za-z0-9]{5}$/,
      );
      // Status, Created, Last used, Expires, Revoked, and the actions.
      await expect(row.getByRole("gridcell")).toHaveText([
        "Active",
        /\d{4}, \d{2}:\d{2}$/,
        "Never",
        "Never",
        /Not set$/,
        "",
      ]);
      await expectScreenshot(page, "user-api-keys.png");
      await expectAccessible(page);

      await panel
        .getByRole("button", { name: "Revoke API key ci.production" })
        .click();
      const confirmation = page.getByRole("dialog", {
        name: "Revoke API key ci.production?",
      });
      await expect(
        confirmation.getByRole("button", { name: "Cancel" }),
      ).toBeFocused();
      await expectAccessible(page);
      await expectScreenshot(page, "user-api-keys-revoke.png");
      await confirmation
        .getByRole("button", { name: "Revoke API key" })
        .click();

      await expect(confirmation).toBeHidden();
      await expect(row.getByRole("gridcell").first()).toHaveText("Revoked");
      await expect(row.getByText("Grace Hill")).toBeVisible();
      await expect(
        row.getByRole("button", { name: "Revoke API key ci.production" }),
      ).toHaveCount(0);
      await expect(row).toBeFocused();
      await expectScreenshot(page, "user-api-keys-revoked.png");
    },
  );

  test(
    "lists the API keys of another user to an administrator, without Create API key, and revokes one",
    { tag: "@changes-data" },
    async ({ page, request }) => {
      await createKeyOf(request, "bwilson", "fictional-scanner");
      await signIn(page);

      await page.goto("/users/bwilson/api-keys");

      const panel = page.getByRole("tabpanel", { name: "API keys" });
      await expect(
        panel.getByText("Only the owner of an API key can create it."),
      ).toBeVisible();
      const row = keyRows(page).filter({ hasText: "fictional-scanner" });
      await expect(row.getByRole("gridcell").first()).toHaveText("Active");
      await expect(
        panel.getByRole("button", { name: "Create API key" }),
      ).toHaveCount(0);
      await expectScreenshot(page, "user-api-keys-other.png");
      await expectAccessible(page);

      await row
        .getByRole("button", { name: "Revoke API key fictional-scanner" })
        .click();
      const confirmation = page.getByRole("dialog", {
        name: "Revoke API key fictional-scanner?",
      });
      await expect(
        confirmation.getByRole("button", { name: "Cancel" }),
      ).toBeFocused();
      await expectAccessible(page);
      await confirmation
        .getByRole("button", { name: "Revoke API key" })
        .click();

      await expect(row.getByRole("gridcell").first()).toHaveText("Revoked");
      await expect(row.getByText("John Doe")).toBeVisible();
    },
  );
});

// Creates, through the API, an API key of the dataset user with the name, as
// a script of that user would, with a session of their own: Sentinel creates
// a key only for the user who requests it (Sentinel
// docs/features/identity/api-key-management.md, Create API Key).
async function createKeyOf(
  request: APIRequestContext,
  username: string,
  name: string,
) {
  const login = await request.post("/api/v1/auth/login", {
    data: { username, password: DATASET_PASSWORD },
  });
  expect(login.status()).toBe(200);
  const cookie = login
    .headersArray()
    .find(({ name: header }) => header.toLowerCase() === "set-cookie")
    ?.value.split(";")[0];
  expect(cookie).toBeDefined();
  const created = await request.post("/api/v1/api-keys", {
    headers: { Cookie: cookie ?? "" },
    data: { name },
  });
  expect(created.status()).toBe(201);
}
