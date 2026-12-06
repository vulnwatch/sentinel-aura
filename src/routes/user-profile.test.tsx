import { describe, expect, test } from "vitest";
import { page, type Locator } from "vitest/browser";
import "../styles.css";
import type { UserData } from "../api/generated/model";
import { formatDateTime } from "../components/date-time";
import { announcements } from "../test-announcements";
import { errorResponse, FICTIONAL_USER, jsonResponse } from "../test-api";
import { nextFrames } from "../test-frames";
import { later, readText } from "./user-api-keys/test-support";
import {
  ADMIN,
  ALICE,
  ANA,
  ANA_PROFILE,
  actionsButton,
  ASSIGNED_AT,
  assignment,
  BOB,
  CREATED_AT,
  entryOf,
  heading,
  JOHN_PROFILE,
  MANUAL,
  OTHER_PROFILE,
  OWN_PROFILE,
  prepareEachTest,
  profileOf,
  profilePanel,
  profilePath,
  profileResponse,
  readSignedInUserAgain,
  readsEnded,
  readsOf,
  renderApp,
  renderPage,
  returnToForeground,
  SIGNED_IN_AT,
  stubPage,
  unlistedProfileResponse,
  UPDATED_AT,
  type Screen,
} from "./user/test-support";

// The tab Profile of the page of a user (docs/screens/user.md, Access;
// Navigation; Profile; States), at the browser's default text size, in the
// light theme: the complete profile of the user, from Get User (Admin)
// (Sentinel docs/features/identity/user-management.md, Get User (Admin)), in
// two parts, Details and Roles. The page of a user, its tabs, and the
// redirects of their paths are those of src/routes/user.test.tsx. Its dates
// and times are local times of the browser, sent in UTC as the API sends
// them, so that the tests hold in every time zone.

prepareEachTest();

// fg-muted of the light theme.
const FG_MUTED = "rgb(89, 99, 110)";

const MESSAGE_FORBIDDEN = "You don't have permission to do this.";
const MESSAGE_GONE =
  "This no longer exists, or you no longer have access to it.";
const MESSAGE_UNAVAILABLE =
  "Sentinel isn't available right now. Try again later.";

// The terms of the details, in their order.
const TERMS = [
  "Type",
  "External ID",
  "Manager",
  "Assignee of",
  "Last sign-in",
  "Created",
  "Updated",
];

function detailsOf(screen: Screen) {
  return profilePanel(screen).getByRole("region", {
    name: "Details",
    exact: true,
  });
}

function rolesPart(screen: Screen) {
  return profilePanel(screen).getByRole("region", {
    name: "Roles",
    exact: true,
  });
}

function rolesTable(screen: Screen) {
  return rolesPart(screen).getByRole("grid", { name: "Roles", exact: true });
}

// The term of the details, by its text.
function termOf(screen: Screen, term: string): Element {
  const element = detailsOf(screen)
    .getByRole("term")
    .elements()
    .find((candidate) => candidate.textContent === term);
  if (element === undefined) {
    throw new Error(`The details have no term ${term}`);
  }
  return element;
}

// The value of a field of the details, by its term: the definition of the
// same rank as the term, as each term has one.
function valueOf(screen: Screen, term: string): Element {
  const details = detailsOf(screen);
  const index = details
    .getByRole("term")
    .elements()
    .findIndex((candidate) => candidate.textContent === term);
  const element = details.getByRole("definition").elements()[index];
  if (index === -1 || element === undefined) {
    throw new Error(`The details have no field ${term}`);
  }
  return element;
}

// The value of a field as assistive technologies read it.
function valueText(screen: Screen, term: string): string {
  return readText(valueOf(screen, term));
}

// The cells of each row of the table of the roles, other than its header
// row, in their order, as assistive technologies read them.
function cellsOf(screen: Screen): string[][] {
  return rolesTable(screen)
    .getByRole("row")
    .elements()
    .slice(1)
    .map((row) =>
      [...row.querySelectorAll('[role="rowheader"], [role="gridcell"]')].map(
        readText,
      ),
    );
}

// Renders the tab and waits until it shows the details of the profile.
async function renderProfile(path = OTHER_PROFILE, name = "Ana Garcia") {
  const rendered = await renderPage(path, name);
  await expect.element(detailsOf(rendered.screen)).toBeVisible();
  return rendered;
}

// Answers Get User (Admin) of Ana Garcia with the profile.
function showingProfile(fields: Partial<UserData>) {
  return stubPage({ profiles: [JOHN_PROFILE, profileOf(ANA, fields)] });
}

// Answers Get User (Admin) of Ana Garcia with a profile whose fields hold
// values that the pinned contract does not list, which a later Sentinel
// release can return.
function showingUnlisted(fields: Record<string, unknown>) {
  const stubbed = stubPage();
  stubbed.stub.profile = () =>
    unlistedProfileResponse({ ...ANA_PROFILE, ...fields });
  return stubbed;
}

// The rectangle of an element on the screen.
function boxOf(element: Locator | Element): DOMRect {
  return (
    "element" in element ? element.element() : element
  ).getBoundingClientRect();
}

describe("the tab", () => {
  test("reads the complete profile with Get User (Admin) by the user's id, not the username, once the user has arrived, and shows it in two parts, Details, then Roles", async () => {
    const person = later();
    const { spy } = stubPage({ person: () => person.promise });
    const { screen } = await renderApp(OTHER_PROFILE);
    await expect
      .element(screen.getByRole("tab", { name: "Profile", exact: true }))
      .toHaveAttribute("aria-selected", "true");
    // The frames in which the tab would render and send its read.
    await nextFrames();
    expect(readsOf(spy, profilePath(ANA.id))).toBe(0);

    person.resolve(jsonResponse(200, { data: entryOf(ANA_PROFILE) }));

    await expect.element(detailsOf(screen)).toBeVisible();
    expect(readsOf(spy, profilePath(ANA.id))).toBe(1);
    expect(readsOf(spy, profilePath("agarcia"))).toBe(0);
    const headings = profilePanel(screen)
      .getByRole("heading", { level: 2 })
      .elements()
      .map((element) => element.textContent);
    expect(headings).toEqual(["Details", "Roles"]);
    expect(boxOf(rolesPart(screen)).top).toBeGreaterThan(
      boxOf(detailsOf(screen)).bottom,
    );
  });

  test("shows the profile of the signed-in user on their own page to a user who holds manage_users", async () => {
    const { spy } = stubPage();

    const { screen } = await renderProfile(OWN_PROFILE, "John Doe");

    expect(readsOf(spy, profilePath(JOHN_PROFILE.id))).toBe(1);
    expect(cellsOf(screen)).toEqual([
      ["Admin", "Manual", "System", formatDateTime(ASSIGNED_AT)],
    ]);
  });
});

describe("Details", () => {
  test("shows the fields of a local user in their order, an absent value, read as Not set, for its external ID and its manager, in a description list at most 560 px wide", async () => {
    stubPage();

    const { screen } = await renderProfile();

    expect(
      detailsOf(screen)
        .getByRole("term")
        .elements()
        .map((term) => term.textContent),
    ).toEqual(TERMS);
    expect(TERMS.map((term) => valueText(screen, term))).toEqual([
      "Local",
      "Not set",
      "Not set",
      "Every Ticket",
      formatDateTime(SIGNED_IN_AT),
      formatDateTime(CREATED_AT),
      formatDateTime(UPDATED_AT),
    ]);
    expect(detailsOf(screen).getByRole("link").elements()).toHaveLength(0);
    // From the start of its terms to the end of its values.
    expect(
      boxOf(valueOf(screen, "Type")).right - boxOf(termOf(screen, "Type")).left,
    ).toBe(560);
  });

  test("shows an external user as External, the identifier of the identity provider in monospace, and the manager with the username, linking to their page", async () => {
    showingProfile({
      source: "external",
      external_id: "8f14e45f-ceea-467f-a0f6-1b4c1a3b5e2d",
      manager: BOB,
    });

    const { screen } = await renderProfile();

    expect(valueText(screen, "Type")).toBe("External");
    const id = page
      .elementLocator(valueOf(screen, "External ID"))
      .getByText("8f14e45f-ceea-467f-a0f6-1b4c1a3b5e2d", { exact: true });
    await expect.element(id).toBeVisible();
    expect(getComputedStyle(id.element()).fontFamily).toMatch(/mono/i);
    const manager = page
      .elementLocator(valueOf(screen, "Manager"))
      .getByRole("link", { name: "Bob Wilson @bwilson", exact: true });
    await expect.element(manager).toHaveAttribute("href", "/users/bwilson");
  });

  test("breaks a long external ID at any character where its line is too narrow, without scrolling sideways at 320 CSS pixels", async () => {
    await page.viewport(320, 640);
    const external = "f".repeat(96);
    showingProfile({ source: "external", external_id: external });

    const { screen } = await renderProfile();

    const id = page
      .elementLocator(valueOf(screen, "External ID"))
      .getByText(external, { exact: true });
    expect(boxOf(id).height).toBeGreaterThan(30);
    const value = valueOf(screen, "External ID");
    expect(value.scrollWidth).toBeLessThanOrEqual(value.clientWidth);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(320);
  });

  test.each([
    ["all", "all", "Every Ticket"],
    [
      "non_confidential",
      "non_confidential",
      "Tickets that aren't confidential",
    ],
    ["none", "none", "No Ticket"],
    [
      "a value that the pinned contract does not list, as received",
      "fictional_eligibility",
      "fictional_eligibility",
    ],
  ])(
    "says for which Tickets the user can be the assignee for %s",
    async (_, value, words) => {
      showingUnlisted({ assignment_eligibility: value });

      const { screen } = await renderProfile();

      expect(valueText(screen, "Assignee of")).toBe(words);
    },
  );

  test("shows a type that the pinned contract does not list as received", async () => {
    showingUnlisted({ source: "fictional_source" });

    const { screen } = await renderProfile();

    expect(valueText(screen, "Type")).toBe("fictional_source");
  });

  test("says Never in fg-muted for a user who never signed in", async () => {
    showingProfile({ last_login_at: null });

    const { screen } = await renderProfile();

    const never = page
      .elementLocator(valueOf(screen, "Last sign-in"))
      .getByText("Never", { exact: true });
    await expect.element(never).toBeVisible();
    expect(getComputedStyle(never.element()).color).toBe(FG_MUTED);
  });
});

describe("Roles", () => {
  test("shows a row for each origin of each role, in the order of Sentinel: the role by its name, Manual or the external group that grants it, who assigned it, linking to their page, or System without one, and when", async () => {
    showingProfile({
      roles: [
        assignment("admin", MANUAL, ALICE),
        assignment("admin", "SecurityTeam", null, "2099-10-03T11:00:00Z"),
        assignment("vulnerability_analyst"),
      ],
    });

    const { screen } = await renderProfile();

    const table = rolesTable(screen);
    expect(
      table
        .getByRole("columnheader")
        .elements()
        .map((header) => readText(header)),
    ).toEqual(["Role", "Origin", "Assigned by", "Assigned"]);
    expect(cellsOf(screen)).toEqual([
      ["Admin", "Manual", "Alice Smith", formatDateTime(ASSIGNED_AT)],
      [
        "Admin",
        "External group SecurityTeam",
        "System",
        formatDateTime("2099-10-03T11:00:00Z"),
      ],
      [
        "Vulnerability analyst",
        "Manual",
        "System",
        formatDateTime(ASSIGNED_AT),
      ],
    ]);
    const links = table.getByRole("link").elements();
    expect(links.map((link) => link.getAttribute("aria-label"))).toEqual([
      "Alice Smith",
    ]);
    await expect
      .element(table.getByRole("link", { name: "Alice Smith", exact: true }))
      .toHaveAttribute("href", "/users/asmith");
  });

  test("breaks the name of a group that is longer than its column, within the table", async () => {
    const group = `Security${"Team".repeat(60)}`;
    showingProfile({ roles: [assignment("admin", group)] });

    const { screen } = await renderProfile();

    const origin = rolesTable(screen).getByText(`External group ${group}`, {
      exact: true,
    });
    await expect.element(origin).toBeVisible();
    expect(boxOf(origin).height).toBeGreaterThan(30);
    // Each of its lines within its cell, the group name included, which has
    // no place to break.
    const cell = origin.element().closest('[role="gridcell"]');
    if (cell === null) {
      throw new Error("The origin is in no cell");
    }
    expect(boxOf(origin).right).toBeLessThanOrEqual(boxOf(cell).right);
    expect(boxOf(rolesTable(screen)).right).toBeLessThanOrEqual(
      boxOf(profilePanel(screen)).right,
    );
  });

  test("names each row by its role", async () => {
    stubPage();

    const { screen } = await renderProfile();

    await expect
      .element(
        rolesTable(screen).getByRole("rowheader", {
          name: "Vulnerability analyst",
          exact: true,
        }),
      )
      .toBeVisible();
  });

  test("shows a role that the pinned contract does not list as received", async () => {
    showingUnlisted({
      roles: [
        assignment("admin"),
        {
          role: "fictional_role",
          group_name: MANUAL,
          assigned_by: null,
          created_at: ASSIGNED_AT,
        },
      ],
    });

    const { screen } = await renderProfile();

    await expect
      .poll(() => cellsOf(screen).map(([role]) => role))
      .toEqual(["Admin", "fictional_role"]);
  });

  test("says No roles. for a user without roles, without the table", async () => {
    showingProfile({ roles: [] });

    const { screen } = await renderProfile();

    await expect
      .element(rolesPart(screen).getByText("No roles.", { exact: true }))
      .toBeVisible();
    expect(rolesPart(screen).getByRole("grid").elements()).toHaveLength(0);
  });
});

describe("the states", () => {
  test("shows the loading indicator in the panel while the profile loads, with the rest of the page usable", async () => {
    const profile = later();
    const { stub } = stubPage();
    stub.profile = () => profile.promise;
    const { screen } = await renderPage();

    await expect
      .element(
        profilePanel(screen).getByRole("progressbar", { name: "Loading" }),
      )
      .toBeVisible();
    await expect.element(actionsButton(screen)).toBeEnabled();

    profile.resolve(profileResponse(ANA_PROFILE));

    await expect.element(detailsOf(screen)).toBeVisible();
    await expect
      .element(profilePanel(screen).getByRole("progressbar"))
      .not.toBeInTheDocument();
  });

  test("shows the failure of the read in the panel, announced, with the heading row and the tabs", async () => {
    const { stub } = stubPage();
    stub.profile = () => errorResponse(404, "USER_NOT_FOUND");

    const { screen } = await renderPage();

    await expect
      .element(profilePanel(screen).getByText(MESSAGE_GONE, { exact: true }))
      .toBeVisible();
    await expect.poll(() => announcements()).toContain(MESSAGE_GONE);
    await expect.element(heading(screen, "Ana Garcia")).toBeVisible();
    await expect
      .element(screen.getByRole("tab", { name: "API keys", exact: true }))
      .toBeVisible();
  });

  test("shows the warning of a later read that fails at the top of the panel, and keeps the profile", async () => {
    const { stub } = stubPage();
    const { screen } = await renderProfile();

    stub.profile = () => errorResponse(503, "SERVICE_UNAVAILABLE");
    await returnToForeground();

    const warning = profilePanel(screen).getByText(
      `This couldn't be updated. ${MESSAGE_UNAVAILABLE}`,
    );
    await expect.element(warning).toBeVisible();
    expect(boxOf(warning).bottom).toBeLessThan(boxOf(detailsOf(screen)).top);
    expect(valueText(screen, "Type")).toBe("Local");
  });

  test("shows the refusal of Get User (Admin) in the panel at its path to a user without manage_users, announced, with the tab selected alone and the heading row", async () => {
    const { spy } = stubPage({ user: FICTIONAL_USER });

    const { screen } = await renderPage();

    const refusal = profilePanel(screen).getByText(MESSAGE_FORBIDDEN, {
      exact: true,
    });
    await expect.element(refusal).toBeVisible();
    await expect.poll(() => announcements()).toContain(MESSAGE_FORBIDDEN);
    expect(
      screen
        .getByRole("tablist", { name: "User" })
        .getByRole("tab")
        .elements()
        .map((tab) => tab.textContent),
    ).toEqual(["Profile"]);
    expect(readsOf(spy, profilePath(ANA.id))).toBe(1);
    expect(detailsOf(screen).query()).toBeNull();
  });

  test("reads the profile again when a read of the signed-in user tells that they now hold manage_users, which replaces the refusal", async () => {
    const { spy, stub } = stubPage({ user: FICTIONAL_USER });
    const { screen } = await renderPage();
    await expect
      .element(profilePanel(screen).getByText(MESSAGE_FORBIDDEN))
      .toBeVisible();
    await readsEnded();
    const reads = readsOf(spy, profilePath(ANA.id));

    stub.user = ADMIN;
    await readSignedInUserAgain();

    await expect.element(detailsOf(screen)).toBeVisible();
    expect(readsOf(spy, profilePath(ANA.id))).toBe(reads + 1);
    expect(
      profilePanel(screen).getByText(MESSAGE_FORBIDDEN).query(),
    ).toBeNull();
  });

  test("reads the profile again when a read of the signed-in user tells that they no longer hold manage_users, whose refusal replaces the profile", async () => {
    const { spy, stub } = stubPage();
    const { screen } = await renderProfile();
    const reads = readsOf(spy, profilePath(ANA.id));

    // Only the signed-in user is read again: the return of the tab to the
    // foreground would also read the profile again by itself, as it shows.
    stub.user = FICTIONAL_USER;
    await readSignedInUserAgain();

    await expect
      .element(
        profilePanel(screen).getByText(MESSAGE_FORBIDDEN, { exact: true }),
      )
      .toBeVisible();
    expect(readsOf(spy, profilePath(ANA.id))).toBe(reads + 1);
    expect(detailsOf(screen).query()).toBeNull();
  });

  test("does not read the profile again after a read of the signed-in user that leaves manage_users as it was", async () => {
    const { spy, stub } = stubPage();
    const { screen } = await renderProfile();
    const reads = readsOf(spy, profilePath(ANA.id));

    // The read gives the signed-in user another role, and the capability that
    // it gives, but manage_users still, so that the screen receives the
    // signed-in user anew.
    stub.user = {
      data: {
        ...ADMIN.data,
        roles: ["admin", "vulnerability_analyst"],
        capabilities: ["manage_users", "triage_ticket"],
      },
    };
    await readSignedInUserAgain();

    await readsEnded();
    await nextFrames();
    await readsEnded();
    expect(readsOf(spy, profilePath(ANA.id))).toBe(reads);
    await expect.element(detailsOf(screen)).toBeVisible();
  });
});

describe("the URL", () => {
  test("removes every search parameter, in place of the URL, keeping its anchor, before the profile is read", async () => {
    const { spy } = stubPage();

    const { router } = await renderProfile(
      "/users/agarcia/profile?page=2&status=active#roles",
    );

    expect(router.state.location.href).toBe("/users/agarcia/profile#roles");
    expect(router.history.length).toBe(1);
    expect(readsOf(spy, profilePath(ANA.id))).toBe(1);
  });

  test("opens at its path from its tab, as a new entry of the browser history", async () => {
    stubPage();
    const { router, screen } = await renderPage("/users/agarcia/api-keys");

    await screen.getByRole("tab", { name: "Profile", exact: true }).click();

    await expect.element(detailsOf(screen)).toBeVisible();
    expect(router.state.location.href).toBe(OTHER_PROFILE);
    expect(router.history.length).toBe(2);
  });
});
