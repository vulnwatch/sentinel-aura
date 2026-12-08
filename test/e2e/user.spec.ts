import type { APIRequestContext, Locator, Page } from "@playwright/test";
import {
  DATASET_PASSWORD,
  expect,
  expectAccessible,
  expectScreenshot,
  signIn,
  submitSignIn,
  test,
} from "./fixtures";

// The page of a user, User, its tabs Activity, Profile, API keys, and
// Identity audit log, and its Actions (docs/screens/user.md), against a
// backend loaded with Sentinel's example dataset, whose users and their
// actions on Tickets these tests show (Sentinel
// docs/features/platform/example-dataset.md, Users; Tickets). The dataset
// holds no API key (same document, Scope): a test tagged @changes-data
// creates the keys that it shows, of a user whose keys no other test shows,
// and the users whose profile, roles, password, lockout, and active status
// it changes (docs/conventions.md, End-to-End Tests).

function heading(page: Page, name: string) {
  return page.getByRole("heading", { level: 1, name, exact: true });
}

// The roles of the heading of the page, a list named Roles.
function roles(page: Page) {
  return page
    .getByRole("main")
    .getByRole("list", { name: "Roles" })
    .getByRole("listitem");
}

// The panel of the tab Activity.
function activity(page: Page) {
  return page.getByRole("tabpanel", { name: "Activity" });
}

// The event of the timeline of Activity whose sentence holds the text.
function activityEvent(page: Page, text: string) {
  return activity(page).getByRole("listitem").filter({ hasText: text });
}

// The heading of a group of the events of a Ticket within a day.
function ticketGroup(page: Page, ticketId: string) {
  return activity(page)
    .getByRole("heading", { level: 3 })
    .filter({ hasText: ticketId });
}

// The heading of a day, which names it with the day of the week, such as
// Friday, 4 Dec 2026 (docs/behaviors.md, Dates and Times, Display).
const DAY =
  /^(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday), \d{1,2} [A-Z][a-z]{2} \d{4}$/;

// Types a date, such as 01012020, into a date field of the period: a click
// on its day opens its calendar, which Escape closes, with the focus back on
// the day, from which the date is typed.
async function typeDate(page: Page, field: Locator, digits: string) {
  const day = field.getByRole("spinbutton").first();
  await day.click();
  const calendar = page.getByRole("dialog", { name: /^Calendar / });
  await expect(calendar).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(calendar).toBeHidden();
  await expect(day).toBeFocused();
  await page.keyboard.type(digits);
}

// A day in the browser, today or the given number of days before it, as the
// digits that a date field takes, its day, its month, and its year, and as a
// date of the URL.
async function dayOf(page: Page, daysBefore = 0) {
  const [day, month, year] = await page.evaluate(
    (before): [string, string, string] => {
      const now = new Date();
      const date = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() - before,
      );
      return [
        String(date.getDate()).padStart(2, "0"),
        String(date.getMonth() + 1).padStart(2, "0"),
        String(date.getFullYear()),
      ];
    },
    daysBefore,
  );
  return { digits: `${day}${month}${year}`, date: `${year}-${month}-${day}` };
}

test.describe("Activity", () => {
  test("leads from Account in the account menu to the tab Activity of the signed-in user's own page, which shows their actions by day and by Ticket", async ({
    page,
  }) => {
    await signIn(page, "asmith");

    await page
      .getByRole("navigation", { name: "Main" })
      .getByRole("button", { name: "Alice Smith" })
      .click();
    await page
      .getByRole("menu", { name: "Alice Smith" })
      .getByRole("menuitem", { name: "Account" })
      .click();

    await expect(page).toHaveURL("/users/asmith/activity");
    await expect(heading(page, "Alice Smith")).toBeFocused();
    await expect(page).toHaveTitle("Alice Smith – Sentinel");
    // The username of the heading, before those that the sentences name.
    await expect(
      page.getByText("@asmith", { exact: true }).first(),
    ).toBeVisible();
    await expect(
      page.getByText("alice.smith@example.com", { exact: true }),
    ).toBeVisible();
    await expect(roles(page)).toHaveText(["Vulnerability analyst"]);
    const tabs = page.getByRole("tablist", { name: "User" });
    await expect(tabs.getByRole("tab")).toHaveText([
      "Activity",
      "API keys",
      "Identity audit log",
    ]);
    await expect(tabs.getByRole("tab", { name: "Activity" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await expect(
      activity(page).getByText(
        "Your actions on the Tickets that you can see. What Sentinel did as a result shows in the audit log of each Ticket.",
      ),
    ).toBeVisible();
    // The actions of the dataset all have the day of its load (Sentinel
    // docs/features/platform/example-dataset.md, Time Base).
    await expect(
      activity(page).getByRole("heading", { level: 2 }).first(),
    ).toHaveText(DAY);
    await expect(
      activity(page).getByRole("heading", { level: 3 }).first(),
    ).toHaveText(/^SNTL-\d+/);
    await expect(activity(page).getByRole("listitem").first()).toBeVisible();
    // Each sentence starts with its verb, without the actor.
    await expect(activity(page).getByText("Alice Smith")).toHaveCount(0);
  });

  test("filters the signed-in user's actions by kind and by period, and says when none match", async ({
    page,
  }) => {
    // asmith creates the confidential SNTL-18, grants access to cwhite, and
    // grants access to security-scanner and revokes it (Sentinel
    // docs/features/platform/example-dataset.md, Tickets).
    await signIn(page, "asmith");
    await page.goto("/users/asmith/activity");
    await expect(activity(page).getByRole("listitem").first()).toBeVisible();
    // Yesterday, then today: their period holds the day of the load, even
    // when local midnight has passed since it.
    const yesterday = await dayOf(page, 1);
    const today = await dayOf(page);

    await page.getByRole("button", { name: "Filters" }).click();
    const filters = page.getByRole("dialog", { name: "Filters" });
    await expect(filters.getByRole("group", { name: "From" })).toHaveText(
      "dd/mm/yyyy",
    );
    await filters
      .getByRole("group", { name: "Kind" })
      .getByText("Confidentiality", { exact: true })
      .click();

    await expect(page).toHaveURL("/users/asmith/activity?kind=confidentiality");
    await expect(
      activityEvent(page, "Granted access to @cwhite"),
    ).toBeVisible();
    await expect(
      activityEvent(page, "Revoked the access of @security-scanner"),
    ).toBeVisible();
    await expect(
      ticketGroup(page, "SNTL-18")
        .first()
        .getByRole("img", { name: "Confidential" }),
    ).toBeVisible();
    await expect(
      activityEvent(page, "Added or completed the package"),
    ).toHaveCount(0);
    await expectAccessible(page);

    // The period from yesterday to today.
    const from = filters.getByRole("group", { name: "From" });
    const to = filters.getByRole("group", { name: "To" });
    await typeDate(page, from, yesterday.digits);
    await typeDate(page, to, today.digits);
    await page.keyboard.press("Enter");

    await expect(page).toHaveURL(
      `/users/asmith/activity?kind=confidentiality&from=${yesterday.date}&to=${today.date}`,
    );
    await expect(
      page.getByRole("button", { name: "Filters 2 applied" }),
    ).toBeVisible();
    await expect(
      activityEvent(page, "Granted access to @cwhite"),
    ).toBeVisible();

    // A year before the load, without events.
    await typeDate(page, from, "01012020");
    await typeDate(page, to, "31122020");
    await page.keyboard.press("Enter");

    await expect(page).toHaveURL(
      "/users/asmith/activity?kind=confidentiality&from=2020-01-01&to=2020-12-31",
    );
    await page.keyboard.press("Escape");
    await expect(filters).toBeHidden();
    await expect(
      // The message of the empty state, not its announcement.
      activity(page)
        .getByRole("paragraph")
        .filter({ hasText: "No events match the filters." }),
    ).toBeVisible();
    await expect(activity(page).getByRole("listitem")).toHaveCount(0);
    // The one of the toolbar, and the one of the empty state.
    await expect(
      activity(page).getByRole("button", { name: "Clear filters" }),
    ).toHaveCount(2);
    await expectAccessible(page);
    await expectScreenshot(page, "user-activity-no-match.png");

    await activity(page)
      .getByRole("button", { name: "Clear filters" })
      .last()
      .click();

    await expect(page).toHaveURL("/users/asmith/activity");
    await expect(activity(page).getByRole("listitem").first()).toBeVisible();
  });

  test("searches the signed-in user's actions, and leads from the heading of a group to its Ticket", async ({
    page,
  }) => {
    // asmith adds fictional-zlib to SNTL-12 and sets its track to AFFECTED
    // (Sentinel docs/features/platform/example-dataset.md, Tickets).
    await signIn(page, "asmith");
    await page.goto("/users/asmith/activity");
    await expect(activity(page).getByRole("listitem").first()).toBeVisible();
    const search = page.getByRole("searchbox", { name: "Search events" });

    await search.fill("fictional-zlib");
    await search.press("Enter");

    await expect(page).toHaveURL(
      "/users/asmith/activity?search=fictional-zlib",
    );
    await expect(
      activityEvent(
        page,
        "Set fictional-zlib · fles-16.0 from Analysis to Affected",
      ),
    ).toBeVisible();
    await expect(activityEvent(page, "fictional-openssl")).toHaveCount(0);
    const group = ticketGroup(page, "SNTL-12").first();
    await expect(group).toHaveText(/^SNTL-12\s*CVE-2099-0012$/);
    await expectAccessible(page);

    await group.getByRole("link", { name: "SNTL-12" }).click();

    await expect(page).toHaveURL("/tickets/SNTL-12");
    await expect(heading(page, "SNTL-12")).toBeFocused();
  });

  test("shows the signed-in user's own actions, to which the path of their page leads", async ({
    page,
  }) => {
    // bwilson's actions record no date of the load in their sentences, such
    // as a Coordinated Release Date, which would change the reference from
    // one load to the next (Sentinel
    // docs/features/platform/example-dataset.md, Tickets; Time Base).
    await signIn(page, "bwilson");

    await page.goto("/users/bwilson");

    await expect(page).toHaveURL("/users/bwilson/activity");
    await expect(heading(page, "Bob Wilson")).toBeVisible();
    await expect(
      activityEvent(page, "Marked the Ticket as a duplicate of SNTL-21"),
    ).toBeVisible();
    await expect(
      activity(page).getByRole("heading", { level: 2 }).first(),
    ).toHaveText(DAY);
    await expectScreenshot(page, "user-activity.png");
  });

  test("leads from the path of Activity of another user to the path of the user, which shows the heading alone to a user without manage_users", async ({
    page,
  }) => {
    await signIn(page, "asmith");

    await page.goto("/users/bwilson/activity?search=fictional#top");

    await expect(page).toHaveURL("/users/bwilson");
    await expect(heading(page, "Bob Wilson")).toBeVisible();
    await expect(page.getByText("@bwilson", { exact: true })).toBeVisible();
    await expect(
      page.getByText("bob.wilson@example.com", { exact: true }),
    ).toBeVisible();
    await expect(roles(page)).toHaveText(["Vulnerability analyst"]);
    await expect(page.getByRole("tablist")).toHaveCount(0);
    await expectScreenshot(page, "user.png");
  });
});

test("leads from the path of another user to Profile for a user who holds manage_users", async ({
  page,
}) => {
  await signIn(page);

  await page.goto("/users/bwilson");

  await expect(page).toHaveURL("/users/bwilson/profile");
  await expect(heading(page, "Bob Wilson")).toBeVisible();
  const tabs = page.getByRole("tablist", { name: "User" });
  await expect(tabs.getByRole("tab")).toHaveText([
    "Profile",
    "API keys",
    "Identity audit log",
  ]);
  await expect(tabs.getByRole("tab", { name: "Profile" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(
    profile(page).getByRole("heading", { level: 2, name: "Details" }),
  ).toBeVisible();
});

test("leads from an address in upper case to the address with the username", async ({
  page,
}) => {
  await signIn(page, "dbrown");

  await page.goto("/users/ASmith#top");

  await expect(page).toHaveURL("/users/asmith#top");
  await expect(heading(page, "Alice Smith")).toBeVisible();
});

test("leads from /users/me and its tabs to the signed-in user's own page", async ({
  page,
}) => {
  // dbrown holds no role and has no Ticket work (Sentinel
  // docs/features/platform/example-dataset.md, Users; Tickets).
  await signIn(page, "dbrown");

  await page.goto("/users/me");

  await expect(page).toHaveURL("/users/dbrown/activity");
  await expect(heading(page, "Dave Brown")).toBeVisible();
  await expect(
    page.getByRole("main").getByText("No roles", { exact: true }),
  ).toBeVisible();
  await expect(
    activity(page).getByText("No events.", { exact: true }),
  ).toBeVisible();
  await expectAccessible(page);
  await expectScreenshot(page, "user-activity-empty.png");

  await page.goto("/users/ME/api-keys");

  await expect(page).toHaveURL("/users/dbrown/api-keys");
});

test("shows an inactive user with the label Inactive", async ({ page }) => {
  await signIn(page, "dbrown");

  await page.goto("/users/eblack");

  await expect(heading(page, "Eve Black")).toBeVisible();
  await expect(
    page.getByRole("main").getByText("Inactive", { exact: true }),
  ).toBeVisible();
  await expect(roles(page)).toHaveText(["Vulnerability analyst"]);
  await expectScreenshot(page, "user-inactive.png");
});

test("shows a bot account with the label Bot", async ({ page }) => {
  await signIn(page, "dbrown");

  await page.goto("/users/security-scanner");

  await expect(heading(page, "Security Scanner")).toBeVisible();
  await expect(
    page.getByRole("main").getByText("Bot", { exact: true }),
  ).toBeVisible();
  await expect(roles(page)).toHaveText(["Restricted analyst"]);
  await expectScreenshot(page, "user-bot.png");
});

test("shows Not found for a user who does not exist", async ({ page }) => {
  // A user without manage_users, who is shown no tab of another user, so
  // that the path stays that of the user (docs/screens/user.md,
  // Navigation).
  await signIn(page, "dbrown");

  await page.goto("/users/nobody");

  await expect(heading(page, "Not found")).toBeVisible();
  await expect(page).toHaveURL("/users/nobody");
  await expect(page.getByRole("tab")).toHaveCount(0);
});

// The panel of the tab Profile.
function profile(page: Page) {
  return page.getByRole("tabpanel", { name: "Profile" });
}

// The value of a field of the details of Profile, by its term: the
// definition of the same rank as the term, as each term has one.
async function detail(page: Page, term: string) {
  const details = profile(page).getByRole("region", { name: "Details" });
  // The terms show once the read of the profile has arrived.
  await expect(details.getByRole("term")).toHaveCount(7);
  const terms = await details.getByRole("term").allTextContents();
  const index = terms.indexOf(term);
  expect(index, `the term ${term}`).toBeGreaterThanOrEqual(0);
  return details.getByRole("definition").nth(index);
}

// Checks or unchecks a checkbox of a dialog with a press of its label, as a
// user does: its box covers its input.
async function pressCheckbox(dialog: Locator, name: string) {
  await dialog.getByText(name, { exact: true }).click();
}

// The rows of the table of the roles of Profile, without its header row.
function roleRows(page: Page) {
  return profile(page)
    .getByRole("grid", { name: "Roles" })
    .getByRole("row")
    .filter({ has: page.getByRole("rowheader") });
}

// The menu Actions of the heading row of the page of the user.
function actionsOf(page: Page, name: string) {
  return page.getByRole("button", { name: `Actions of ${name}` });
}

test.describe("Profile", () => {
  test("shows the complete profile of another user to a user who holds manage_users, with Actions", async ({
    page,
  }) => {
    // jdoe creates eblack with the role Vulnerability analyst, then
    // deactivates eblack, who never signs in (Sentinel
    // docs/features/platform/example-dataset.md, Users; Tickets); no test
    // signs in as eblack, so that the last sign-in stays Never.
    await signIn(page);

    await page.goto("/users/eblack");

    await expect(page).toHaveURL("/users/eblack/profile");
    await expect(heading(page, "Eve Black")).toBeVisible();
    await expect(await detail(page, "Type")).toHaveText("Local");
    await expect(await detail(page, "External ID")).toHaveText("–Not set");
    await expect(await detail(page, "Manager")).toHaveText("–Not set");
    await expect(await detail(page, "Assignee of")).toHaveText("No Ticket");
    await expect(await detail(page, "Last sign-in")).toHaveText("Never");
    await expect(roleRows(page)).toHaveCount(1);
    const row = roleRows(page).first();
    await expect(row.getByRole("rowheader")).toHaveText(
      "Vulnerability analyst",
    );
    await expect(row.getByRole("gridcell").first()).toHaveText("Manual");
    await expect(row.getByRole("link", { name: "John Doe" })).toBeVisible();
    await expect(actionsOf(page, "Eve Black")).toBeVisible();
    await expectScreenshot(page, "user-profile.png");

    await actionsOf(page, "Eve Black").click();
    await expect(
      page
        .getByRole("menu", { name: "Actions of Eve Black" })
        .getByRole("menuitem"),
    ).toHaveText([
      "Edit profile…",
      "Edit roles…",
      "Reset password…",
      "Reactivate",
    ]);
    await expectScreenshot(page, "user-actions.png");
    await expectAccessible(page);
  });

  test("hides Profile and Actions on the page of another user to a user without manage_users, and shows the refusal of the API at its path", async ({
    page,
  }) => {
    await signIn(page, "dbrown");

    await page.goto("/users/asmith/profile");

    await expect(heading(page, "Alice Smith")).toBeVisible();
    const tabs = page.getByRole("tablist", { name: "User" });
    await expect(tabs.getByRole("tab")).toHaveText(["Profile"]);
    await expect(
      profile(page).getByText("You don't have permission to do this."),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: /^Actions/ })).toHaveCount(0);
    await expectScreenshot(page, "user-profile-no-access.png");
  });

  test(
    "edits the profile and the roles of a user, asking for confirmation before a role is removed",
    { tag: "@changes-data" },
    async ({ page, request }) => {
      // A local user that the test creates, whom no other test shows.
      await createUser(request, {
        username: "fictional.editor",
        email: "frank.editor@example.com",
        full_name: "Frank Editor",
      });
      await signIn(page);

      await page.goto("/users/fictional.editor");

      await expect(page).toHaveURL("/users/fictional.editor/profile");
      await expect(heading(page, "Frank Editor")).toBeVisible();
      await expect(roles(page)).toHaveCount(0);
      await expect(profile(page).getByText("No roles.")).toBeVisible();
      await expectAccessible(page);

      // Edit profile…
      await actionsOf(page, "Frank Editor").click();
      await page.getByRole("menuitem", { name: "Edit profile…" }).click();
      const editProfile = page.getByRole("dialog", {
        name: "Edit the profile of Frank Editor",
      });
      const email = editProfile.getByRole("textbox", { name: "Email" });
      await expect(email).toBeFocused();
      await editProfile
        .getByRole("textbox", { name: "Full name" })
        .fill("Frank Editor-Bot");
      await pressCheckbox(editProfile, "Bot account");
      await expect(
        editProfile.getByRole("checkbox", { name: "Bot account" }),
      ).toBeChecked();
      await expectScreenshot(page, "user-edit-profile.png");
      await expectAccessible(page);
      await editProfile.getByRole("button", { name: "Save" }).click();

      await expect(editProfile).toHaveCount(0);
      await expect(heading(page, "Frank Editor-Bot")).toBeVisible();
      await expect(
        page.getByRole("main").getByText("Bot", { exact: true }).first(),
      ).toBeVisible();
      await expect(actionsOf(page, "Frank Editor-Bot")).toBeFocused();

      // Edit roles…: add Admin, which makes no user an assignee.
      await actionsOf(page, "Frank Editor-Bot").click();
      await page.getByRole("menuitem", { name: "Edit roles…" }).click();
      const editRoles = page.getByRole("dialog", {
        name: "Edit the roles of Frank Editor-Bot",
      });
      const admin = editRoles.getByRole("checkbox", { name: "Admin" });
      await expect(admin).toBeFocused();
      await pressCheckbox(editRoles, "Admin");
      await expect(admin).toBeChecked();
      await expectScreenshot(page, "user-edit-roles.png");
      await expectAccessible(page);
      await editRoles.getByRole("button", { name: "Save" }).click();

      await expect(editRoles).toHaveCount(0);
      await expect(roles(page)).toHaveText(["Admin"]);
      await expect(roleRows(page)).toHaveCount(1);
      await expect(
        roleRows(page).first().getByRole("gridcell").first(),
      ).toHaveText("Manual");

      // Edit roles…: remove Admin, after the confirmation.
      await actionsOf(page, "Frank Editor-Bot").click();
      await page.getByRole("menuitem", { name: "Edit roles…" }).click();
      await expect(admin).toBeChecked();
      await pressCheckbox(editRoles, "Admin");
      await expect(admin).not.toBeChecked();
      await editRoles.getByRole("button", { name: "Save" }).click();
      const confirmation = page.getByRole("dialog", {
        name: "Remove the role Admin from Frank Editor-Bot?",
      });
      await expect(
        confirmation.getByRole("button", { name: "Cancel" }),
      ).toBeFocused();
      await expectScreenshot(page, "user-edit-roles-remove.png");
      await expectAccessible(page);
      await confirmation.getByRole("button", { name: "Remove role" }).click();

      await expect(editRoles).toHaveCount(0);
      await expect(profile(page).getByText("No roles.")).toBeVisible();
      await expect(
        page.getByRole("main").getByText("No roles", { exact: true }),
      ).toBeVisible();

      // The identity events of the changes.
      await page.getByRole("tab", { name: "Identity audit log" }).click();

      await expect(
        identityEvent(page, "John Doe marked the account as a bot account"),
      ).toBeVisible();
      await expect(
        identityEvent(page, "John Doe added the role Admin"),
      ).toBeVisible();
      await expect(
        identityEvent(page, "John Doe removed the role Admin"),
      ).toBeVisible();
    },
  );
});

// The message area, named Messages, which floats over the content at the
// bottom of the window (docs/design-system.md, Main Content).
function messageArea(page: Page) {
  return page.getByRole("region", { name: "Messages", exact: true });
}

// The items of the menu Actions of the page of the user, once it is open.
function actionItems(page: Page, name: string) {
  return page
    .getByRole("menu", { name: `Actions of ${name}` })
    .getByRole("menuitem");
}

test.describe("The administration of a user", () => {
  test(
    "resets the password of another user, after a confirmation",
    { tag: "@changes-data" },
    async ({ page, request }) => {
      // A local user that the test creates, whom no other test shows.
      await createUser(request, {
        username: "fictional.reset",
        email: "fiona.reset@example.com",
        full_name: "Fiona Reset",
      });
      await signIn(page);
      await page.goto("/users/fictional.reset");
      await expect(heading(page, "Fiona Reset")).toBeVisible();

      await actionsOf(page, "Fiona Reset").click();
      await page.getByRole("menuitem", { name: "Reset password…" }).click();
      const form = page.getByRole("dialog", {
        name: "Reset the password of Fiona Reset",
      });
      const password = form.getByLabel("New password", { exact: true });
      await expect(password).toBeFocused();
      await expect(password).toHaveAttribute("type", "password");
      await password.fill("fictional-new-password-1");
      await form
        .getByLabel("Confirm new password", { exact: true })
        .fill("fictional-new-password-2");
      await form.getByRole("button", { name: "Reset password" }).click();
      await expect(
        form.getByText("The passwords don't match.", { exact: true }),
      ).toBeVisible();
      await expectAccessible(page);
      await form
        .getByLabel("Confirm new password", { exact: true })
        .fill("fictional-new-password-1");
      await form.getByRole("button", { name: "Show new password" }).click();
      await expect(password).toHaveAttribute("type", "text");
      await expectScreenshot(page, "user-reset-password.png");
      await expectAccessible(page);
      await form.getByRole("button", { name: "Reset password" }).click();

      const confirmation = page.getByRole("dialog", {
        name: "Reset the password of Fiona Reset?",
      });
      await expect(
        confirmation.getByRole("button", { name: "Cancel" }),
      ).toBeFocused();
      await expectScreenshot(page, "user-reset-password-confirm.png");
      await expectAccessible(page);
      await confirmation
        .getByRole("button", { name: "Reset password" })
        .click();

      await expect(form).toHaveCount(0);
      await expect(
        messageArea(page).getByText(
          "Password reset. The account's sessions have ended.",
        ),
      ).toBeVisible();
      await expect(actionsOf(page, "Fiona Reset")).toBeFocused();
      expect(
        (
          await signInThroughApi(
            request,
            "fictional.reset",
            "fictional-new-password-1",
          )
        ).status,
      ).toBe(200);

      await page.getByRole("tab", { name: "Identity audit log" }).click();
      await expect(
        identityEvent(page, "John Doe reset the password"),
      ).toBeVisible();
    },
  );

  test(
    "resets the signed-in administrator's own password, which ends their session",
    { tag: "@changes-data" },
    async ({ page, request }) => {
      // An administrator that the test creates, whose sessions no other
      // test uses, unlike those of jdoe.
      await createUser(
        request,
        {
          username: "fictional.selfreset",
          email: "sam.selfreset@example.com",
          full_name: "Sam Selfreset",
        },
        ["admin"],
      );
      await page.goto("/login");
      await submitSignIn(page, "fictional.selfreset", CREATED_PASSWORD);
      await page.waitForURL("/tickets");
      await page.goto("/users/fictional.selfreset");
      await expect(page).toHaveURL("/users/fictional.selfreset/activity");

      await actionsOf(page, "Sam Selfreset").click();
      await page.getByRole("menuitem", { name: "Reset password…" }).click();
      const form = page.getByRole("dialog", { name: "Reset your password" });
      await form
        .getByLabel("New password", { exact: true })
        .fill("fictional-own-new-password");
      await form
        .getByLabel("Confirm new password", { exact: true })
        .fill("fictional-own-new-password");
      await form.getByRole("button", { name: "Reset password" }).click();
      const confirmation = page.getByRole("dialog", {
        name: "Reset your password?",
      });
      await expect(
        confirmation.getByText(
          "Your sessions end at once, this one included: Sentinel then asks you to sign in again, with the new password. Your API keys keep working.",
        ),
      ).toBeVisible();
      await expectAccessible(page);
      await confirmation
        .getByRole("button", { name: "Reset password" })
        .click();

      await expect(page).toHaveURL("/login");
      await expect(
        page.getByText("Your session has expired. Sign in again."),
      ).toBeVisible();
      await expect(page.getByText("Password reset.")).toHaveCount(0);
      await submitSignIn(
        page,
        "fictional.selfreset",
        "fictional-own-new-password",
      );
      await expect(page).toHaveURL("/users/fictional.selfreset/activity");
      await expect(heading(page, "Sam Selfreset")).toBeVisible();
    },
  );

  test(
    "unlocks an account that failed sign-ins locked",
    { tag: "@changes-data" },
    async ({ page, request }) => {
      await createUser(request, {
        username: "fictional.locked",
        email: "lena.locked@example.com",
        full_name: "Lena Locked",
      });
      // The default lockout: five failed attempts (Sentinel
      // docs/features/identity/local-authentication.md, Account lockout).
      for (let attempt = 0; attempt < 5; attempt += 1) {
        expect(
          (
            await signInThroughApi(
              request,
              "fictional.locked",
              "fictional-wrong-password",
            )
          ).status,
        ).toBe(401);
      }
      expect(
        (await signInThroughApi(request, "fictional.locked", CREATED_PASSWORD))
          .status,
      ).toBe(429);
      await signIn(page);
      await page.goto("/users/fictional.locked");
      await expect(heading(page, "Lena Locked")).toBeVisible();

      await actionsOf(page, "Lena Locked").click();
      await page.getByRole("menuitem", { name: "Unlock…" }).click();
      const confirmation = page.getByRole("dialog", {
        name: "Unlock Lena Locked?",
      });
      await expect(
        confirmation.getByRole("button", { name: "Cancel" }),
      ).toBeFocused();
      await expectScreenshot(page, "user-unlock.png");
      await expectAccessible(page);
      await confirmation.getByRole("button", { name: "Unlock" }).click();

      await expect(confirmation).toHaveCount(0);

      await expect(
        messageArea(page).getByText(
          "Account unlocked. If failed sign-ins had locked it, it can sign in again now.",
        ),
      ).toBeVisible();
      await expect(actionsOf(page, "Lena Locked")).toBeFocused();
      expect(
        (await signInThroughApi(request, "fictional.locked", CREATED_PASSWORD))
          .status,
      ).toBe(200);
    },
  );

  test(
    "deactivates a user after showing what it ends, and reactivates them",
    { tag: "@changes-data" },
    async ({ page, request }) => {
      await createUser(request, {
        username: "fictional.leaver",
        email: "fred.leaver@example.com",
        full_name: "Fred Leaver",
      });
      // A session of the user, with which they create an API key.
      const { cookie } = await signInThroughApi(
        request,
        "fictional.leaver",
        CREATED_PASSWORD,
      );
      const key = await request.post("/api/v1/api-keys", {
        headers: { Cookie: cookie },
        data: { name: "fictional-leaver-key" },
      });
      expect(key.status()).toBe(201);
      await signIn(page);
      await page.goto("/users/fictional.leaver");
      await expect(heading(page, "Fred Leaver")).toBeVisible();

      await actionsOf(page, "Fred Leaver").click();
      await expect(actionItems(page, "Fred Leaver")).toHaveText([
        "Edit profile…",
        "Edit roles…",
        "Reset password…",
        "Unlock…",
        "Deactivate…",
      ]);
      await expectScreenshot(page, "user-actions-active.png");
      await expectAccessible(page);
      await page.getByRole("menuitem", { name: "Deactivate…" }).click();
      const confirmation = page.getByRole("dialog", {
        name: "Deactivate Fred Leaver?",
      });
      await expect(confirmation.getByRole("listitem")).toHaveText([
        "ends 1 session",
        "revokes 1 API key",
      ]);
      await expect(
        confirmation.getByRole("button", { name: "Cancel" }),
      ).toBeFocused();
      await expectScreenshot(page, "user-deactivate.png");
      await expectAccessible(page);
      await confirmation.getByRole("button", { name: "Deactivate" }).click();

      await expect(confirmation).toHaveCount(0);
      await expect(
        page.getByRole("main").getByText("Inactive", { exact: true }).first(),
      ).toBeVisible();
      await expect(actionsOf(page, "Fred Leaver")).toBeFocused();

      await actionsOf(page, "Fred Leaver").click();
      await expect(actionItems(page, "Fred Leaver")).toHaveText([
        "Edit profile…",
        "Edit roles…",
        "Reset password…",
        "Reactivate",
      ]);
      await page.getByRole("menuitem", { name: "Reactivate" }).click();

      await expect(
        messageArea(page).getByText(
          "Account reactivated. Its revoked API keys stay revoked, and its unassigned Tickets stay unassigned.",
        ),
      ).toBeVisible();
      await expect(
        page.getByRole("main").getByText("Inactive", { exact: true }),
      ).toHaveCount(0);

      await page.getByRole("tab", { name: "API keys" }).click();
      const row = keyRows(page).filter({ hasText: "fictional-leaver-key" });
      await expect(row.getByRole("gridcell").first()).toHaveText("Revoked");

      await page.getByRole("tab", { name: "Identity audit log" }).click();
      await expect(
        identityEvent(page, "John Doe deactivated the account"),
      ).toBeVisible();
      await expect(
        identityEvent(page, "John Doe reactivated the account"),
      ).toBeVisible();
    },
  );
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
    await expect(page.getByRole("tablist")).toHaveCount(0);
    await expectAccessible(page);

    await page.goto("/users/asmith/api-keys");

    await expect(heading(page, "Alice Smith")).toBeVisible();
    const tabs = page.getByRole("tablist", { name: "User" });
    await expect(tabs.getByRole("tab")).toHaveText(["API keys"]);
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
      // The focus stays in the row of the key: in Chromium, React Aria's
      // table moves it as Revoke leaves to the link of who revoked it, and in
      // Firefox, where the table leaves no element with it, the row takes it
      // (docs/screens/user.md, Actions; docs/behaviors.md, Accessibility,
      // Focus after an action).
      await expect(
        browserName === "chromium"
          ? row.getByRole("link", { name: "Grace Hill", exact: true })
          : row,
      ).toBeFocused();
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
      await expectAccessible(page);

      // The identity events of the key, on the same page.
      await page.getByRole("tab", { name: "Identity audit log" }).click();

      await expect(page).toHaveURL("/users/bwilson/identity-audit-log");
      await expect(
        identityEvent(page, "Bob Wilson created the API key fictional-scanner"),
      ).toBeVisible();
      await expect(
        identityEvent(page, "John Doe revoked the API key fictional-scanner"),
      ).toBeVisible();
    },
  );
});

// The panel of the tab Identity audit log.
function identityAuditLog(page: Page) {
  return page.getByRole("tabpanel", { name: "Identity audit log" });
}

// The event of the timeline of Identity audit log whose sentence holds the
// text.
function identityEvent(page: Page, text: string) {
  return identityAuditLog(page).getByRole("listitem").filter({ hasText: text });
}

test.describe("Identity audit log", () => {
  test("lists the identity events of the signed-in user's own account, by kind and by period, and says when none match", async ({
    page,
  }) => {
    // jdoe creates asmith with the role vulnerability_analyst (Sentinel
    // docs/features/platform/example-dataset.md, Users), which records
    // user_created and role_added in one transaction, in no order that the
    // test relies on.
    await signIn(page, "asmith");

    await page.goto("/users/asmith/identity-audit-log");

    await expect(heading(page, "Alice Smith")).toBeVisible();
    await expect(
      page
        .getByRole("tablist", { name: "User" })
        .getByRole("tab", { name: "Identity audit log" }),
    ).toHaveAttribute("aria-selected", "true");
    await expect(
      identityAuditLog(page).getByText(
        "The changes to your account and who made them. Sign-ins don't show here.",
      ),
    ).toBeVisible();
    await expect(identityAuditLog(page).getByRole("searchbox")).toHaveCount(0);
    const created = identityEvent(page, "John Doe created the account @asmith");
    await expect(created).toBeVisible();
    await expect(
      created.getByRole("link", { name: "John Doe" }),
    ).toHaveAttribute("href", "/users/jdoe");
    await expect(
      identityEvent(page, "John Doe added the role Vulnerability analyst"),
    ).toBeVisible();
    await expect(
      identityAuditLog(page).getByRole("heading", { level: 2 }).first(),
    ).toHaveText(DAY);
    await expectScreenshot(page, "user-identity-audit-log.png");

    await page.getByRole("button", { name: "Filters" }).click();
    const filters = page.getByRole("dialog", { name: "Filters" });
    await filters
      .getByRole("group", { name: "Kind" })
      .getByText("Roles", { exact: true })
      .click();

    await expect(page).toHaveURL("/users/asmith/identity-audit-log?kind=roles");
    await expect(
      identityEvent(page, "John Doe added the role Vulnerability analyst"),
    ).toBeVisible();
    await expect(identityEvent(page, "created the account")).toHaveCount(0);
    await expectAccessible(page);

    // A year before the load, without events.
    await typeDate(
      page,
      filters.getByRole("group", { name: "From" }),
      "01012020",
    );
    await typeDate(
      page,
      filters.getByRole("group", { name: "To" }),
      "31122020",
    );
    await page.keyboard.press("Enter");

    await expect(page).toHaveURL(
      "/users/asmith/identity-audit-log?kind=roles&from=2020-01-01&to=2020-12-31",
    );
    await page.keyboard.press("Escape");
    await expect(filters).toBeHidden();
    await expect(
      // The message of the empty state, not its announcement.
      identityAuditLog(page)
        .getByRole("paragraph")
        .filter({ hasText: "No events match the filters." }),
    ).toBeVisible();
    await expectAccessible(page);
    await expectScreenshot(page, "user-identity-audit-log-no-match.png");

    await identityAuditLog(page)
      .getByRole("button", { name: "Clear filters" })
      .last()
      .click();

    await expect(page).toHaveURL("/users/asmith/identity-audit-log");
    await expect(created).toBeVisible();
  });

  test("lists the identity events of another user to a user who holds manage_users, and System for an event without an actor", async ({
    page,
  }) => {
    // jdoe creates eblack, then deactivates eblack with the reason example
    // dataset; the dataset creates jdoe without an acting user (Sentinel
    // docs/features/platform/example-dataset.md, Users; Tickets).
    await signIn(page);

    await page.goto("/users/eblack/identity-audit-log");

    await expect(heading(page, "Eve Black")).toBeVisible();
    await expect(
      page.getByRole("tablist", { name: "User" }).getByRole("tab"),
    ).toHaveText(["Profile", "API keys", "Identity audit log"]);
    await expect(
      identityAuditLog(page).getByText(
        "The changes to this user's account and who made them. Sign-ins don't show here.",
      ),
    ).toBeVisible();
    await expect(
      identityEvent(page, "John Doe deactivated the account · example dataset"),
    ).toBeVisible();
    await expect(
      identityEvent(page, "John Doe created the account @eblack"),
    ).toBeVisible();
    await expect(
      identityEvent(page, "John Doe added the role Vulnerability analyst"),
    ).toBeVisible();
    await expectScreenshot(page, "user-identity-audit-log-other.png");
    await expectAccessible(page);

    await page.goto("/users/jdoe/identity-audit-log");

    const own = identityEvent(page, "System created the account @jdoe");
    await expect(own).toBeVisible();
    await expect(own.getByRole("link")).toHaveCount(0);
  });

  test("hides Identity audit log on the page of another user to a user without manage_users, and shows the refusal of the API at its path", async ({
    page,
  }) => {
    await signIn(page, "dbrown");

    await page.goto("/users/asmith/identity-audit-log");

    await expect(heading(page, "Alice Smith")).toBeVisible();
    const tabs = page.getByRole("tablist", { name: "User" });
    await expect(tabs.getByRole("tab")).toHaveText(["Identity audit log"]);
    await expect(
      identityAuditLog(page).getByText("You don't have permission to do this."),
    ).toBeVisible();
    await expect(identityAuditLog(page).getByRole("listitem")).toHaveCount(0);
    await expectScreenshot(page, "user-identity-audit-log-no-access.png");
  });
});

// Signs in, through the API, as the dataset user, and returns the cookie of
// the session.
async function sessionOf(request: APIRequestContext, username: string) {
  const login = await request.post("/api/v1/auth/login", {
    data: { username, password: DATASET_PASSWORD },
  });
  expect(login.status()).toBe(200);
  const cookie = login
    .headersArray()
    .find(({ name: header }) => header.toLowerCase() === "set-cookie")
    ?.value.split(";")[0];
  expect(cookie).toBeDefined();
  return cookie ?? "";
}

// The password of the users that the tests create.
const CREATED_PASSWORD = "fictional-password-of-the-test";

// Signs in, through the API, as the user with the password, and returns the
// status of the sign-in and the cookie of the session, if any.
async function signInThroughApi(
  request: APIRequestContext,
  username: string,
  password: string,
) {
  const login = await request.post("/api/v1/auth/login", {
    data: { username, password },
  });
  const cookie = login
    .headersArray()
    .find(({ name: header }) => header.toLowerCase() === "set-cookie")
    ?.value.split(";")[0];
  return { status: login.status(), cookie: cookie ?? "" };
}

// Creates, through the API, a local user, without roles unless the test
// gives them, as jdoe, the administrator of the dataset (Sentinel
// docs/features/identity/user-management.md, Create User (Admin)).
async function createUser(
  request: APIRequestContext,
  user: { username: string; email: string; full_name: string },
  manualRoles: readonly string[] = [],
) {
  const cookie = await sessionOf(request, "jdoe");
  const created = await request.post("/api/v1/admin/users", {
    headers: { Cookie: cookie },
    data: { ...user, roles: manualRoles, password: CREATED_PASSWORD },
  });
  expect(created.status()).toBe(201);
}

// Creates, through the API, an API key of the dataset user with the name, as
// a script of that user would, with a session of their own: Sentinel creates
// a key only for the user who requests it (Sentinel
// docs/features/identity/api-key-management.md, Create API Key).
async function createKeyOf(
  request: APIRequestContext,
  username: string,
  name: string,
) {
  const cookie = await sessionOf(request, username);
  const created = await request.post("/api/v1/api-keys", {
    headers: { Cookie: cookie },
    data: { name },
  });
  expect(created.status()).toBe(201);
}
