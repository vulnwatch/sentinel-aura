import type { Locator, Page } from "@playwright/test";
import {
  expect,
  expectAccessible,
  expectAttentionCounts,
  expectScreenshot,
  expectViewCounts,
  signIn,
  test,
} from "./fixtures";

// The Ticket list (docs/screens/ticket-list.md), against a backend loaded
// with Sentinel's example dataset, whose Tickets, users, and roles the tests
// rely on as loaded (Sentinel docs/features/platform/example-dataset.md,
// Users; CVEs; Tickets; Aged Tickets; Embargoes; Priorities), except a test
// tagged @changes-data, which changes data of its own (docs/conventions.md,
// End-to-End Tests).

// The path of Get Bugzilla Needinfo Count (Sentinel
// docs/features/integrations/bugzilla-needinfo-count.md).
const NEEDINFO = "/api/v1/bugzilla/needinfo-count";

// The counts of the attention summary that are links.
function attention(page: Page) {
  return page.getByRole("list", { name: "Needs attention" }).getByRole("link");
}

// Whether a response body is a page of Tickets.
function isTicketPage(
  body: unknown,
): body is { data: { ticket_id: string }[] } {
  return (
    typeof body === "object" &&
    body !== null &&
    "data" in body &&
    Array.isArray(body.data) &&
    body.data.every(
      (ticket: unknown) =>
        typeof ticket === "object" &&
        ticket !== null &&
        "ticket_id" in ticket &&
        typeof ticket.ticket_id === "string",
    )
  );
}

// The identifiers of the Tickets that List Tickets returns for a query, in
// their order, as the signed-in user of the page.
async function ticketsOf(page: Page, query: string): Promise<string[]> {
  const response = await page.request.get(`/api/v1/tickets?${query}`);
  expect(response.ok()).toBe(true);
  const body: unknown = await response.json();
  if (!isTicketPage(body)) {
    throw new Error("List Tickets returned no page of Tickets");
  }
  return body.data.map((ticket) => ticket.ticket_id);
}

function views(page: Page) {
  return page.getByRole("tablist", { name: "Views" }).getByRole("tab");
}

function table(page: Page) {
  return page.getByRole("grid", { name: "Tickets" });
}

// The identifiers of the rows, in their order.
function identifiers(page: Page) {
  return table(page).getByRole("rowheader");
}

// The cell of the title of the row of a Ticket, after that of the CVE, in
// every view (docs/screens/ticket-list.md, Content).
function titleCell(page: Page, ticket: string) {
  return table(page)
    .getByRole("row", { name: new RegExp(`${ticket}\\b`) })
    .getByRole("gridcell")
    .nth(1);
}

// Whether a response body is a page of Tickets with the basis of their
// automatic priority.
function isBasisPage(body: unknown): body is {
  data: { priority_automatic_basis: { evidence: { value: unknown }[] } }[];
} {
  return (
    typeof body === "object" &&
    body !== null &&
    "data" in body &&
    Array.isArray(body.data) &&
    body.data.every(
      (ticket: unknown) =>
        typeof ticket === "object" &&
        ticket !== null &&
        "priority_automatic_basis" in ticket &&
        typeof ticket.priority_automatic_basis === "object" &&
        ticket.priority_automatic_basis !== null &&
        "evidence" in ticket.priority_automatic_basis &&
        Array.isArray(ticket.priority_automatic_basis.evidence),
    )
  );
}

const DATE = new Intl.DateTimeFormat("en-US", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

// The date on which the CISA KEV entry of the CVE of the only Ticket that a
// search finds was added, which the dataset computes from the date of its
// load (Sentinel docs/features/platform/example-dataset.md, Time Base; CVEs),
// as the explanation of a priority shows it, such as 9 Oct 2026
// (docs/behaviors.md, Dates and Times, Display).
async function kevDateOf(page: Page, search: string): Promise<string> {
  const response = await page.request.get(`/api/v1/tickets?search=${search}`);
  expect(response.ok()).toBe(true);
  const body: unknown = await response.json();
  if (!isBasisPage(body) || body.data.length !== 1) {
    throw new Error(`List Tickets found no single Ticket for ${search}`);
  }
  const value = String(
    body.data[0]?.priority_automatic_basis.evidence[0]?.value,
  );
  const parts = new Map(
    DATE.formatToParts(new Date(`${value}T00:00:00Z`)).map((part) => [
      part.type,
      part.value,
    ]),
  );
  return `${parts.get("day")} ${parts.get("month")} ${parts.get("year")}`;
}

// Whether a response body is a page of Tickets with the time at which their
// priority override was set.
function isOverridePage(body: unknown): body is {
  data: { ticket_id: string; priority_override_at: unknown }[];
} {
  return (
    isTicketPage(body) &&
    body.data.every((ticket) => "priority_override_at" in ticket)
  );
}

// The time at which the priority override of a Ticket was set, the database
// time of the operation of the dataset, shortly after its load (Sentinel
// docs/features/platform/example-dataset.md, Time Base; Priorities).
async function overrideAtOf(page: Page, ticket: string): Promise<string> {
  const response = await page.request.get(`/api/v1/tickets?search=${ticket}`);
  expect(response.ok()).toBe(true);
  const body: unknown = await response.json();
  const value = isOverridePage(body)
    ? body.data.find((row) => row.ticket_id === ticket)?.priority_override_at
    : undefined;
  if (typeof value !== "string") {
    throw new Error(`List Tickets returned no override of ${ticket}`);
  }
  return value;
}

// A date and time as the UI shows it, such as 9 Oct 2026, 14:05
// (docs/behaviors.md, Dates and Times, Display).
const DATE_TIME = /^\d{1,2} [A-Z][a-z]{2} \d{4}, \d{2}:\d{2}$/;

// The explanation of a priority that the page shows, by its name.
function explanation(page: Page, name: string) {
  return page.getByRole("dialog", { name, exact: true });
}

// Moves the pointer away from the rows, which it would mark, to the empty
// part of the sidebar, before a reference screenshot; and away from the users
// of the rows before it rests on one, so that it enters the link anew, while
// the move tells React Aria that the user works with a pointer, without which
// it shows no preview on hover (src/components/user-preview.tsx).
async function pointerAway(page: Page) {
  await page.mouse.move(100, 500);
}

test.describe("for an analyst", () => {
  test("lands on the New view, sorted by priority, then deadline, with the counts of the views", async ({
    page,
  }) => {
    // asmith holds the vulnerability_analyst role, with
    // manage_confidentiality, sees every Ticket, and can be the assignee of
    // every Ticket; SNTL-18, SNTL-19, and SNTL-27 are confidential (Tickets).
    await signIn(page, "asmith");

    await expect(
      page.getByRole("heading", { level: 1, name: "Tickets" }),
    ).toBeVisible();
    await expect(page).toHaveTitle("Tickets – Sentinel");
    await expect(views(page)).toHaveText([
      "New 10",
      "Unassigned 1",
      "Analysis 8",
      "Analyzed 5",
      "All 32",
      "Assigned to me 7",
      "Embargo 3",
    ]);
    await expect(views(page).first()).toHaveAttribute("aria-selected", "true");
    // P1, P2, P3, P4, and the Ticket without a priority last (Sentinel
    // docs/features/tickets/ticket-priority.md, Decision Table); within one
    // priority by the triage due date, earliest first, and SNTL-5, which has
    // no deadline, last. Each due date follows from the SLA tier and the
    // creation time, so within a tier the Ticket created first, the lower
    // number, comes first (Sentinel docs/features/tickets/ticket-deadlines.md,
    // Due Dates; Current Due Date; Sentinel
    // docs/features/platform/example-dataset.md, Steps and Transactions;
    // Tickets).
    await expect(identifiers(page)).toHaveText([
      "SNTL-1",
      "SNTL-7",
      "SNTL-2",
      "SNTL-24",
      "SNTL-10",
      "SNTL-3",
      "SNTL-4",
      "SNTL-23",
      "SNTL-5",
      "SNTL-6",
    ]);
    await expect(
      table(page).getByRole("columnheader", { name: "Priority" }),
    ).toHaveAttribute("aria-sort", "descending");
    // SNTL-7 is past its triage due date (Aged Tickets).
    await expect(
      table(page).getByRole("row", { name: /SNTL-7/ }),
    ).toContainText("Triage -3d");
    await expectAttentionCounts(page, true);
    await pointerAway(page);

    await expectScreenshot(page, "ticket-list.png");
  });

  test("opens a view with its tab, and the landing leads to the New view", async ({
    page,
  }) => {
    await signIn(page, "asmith");
    await expectViewCounts(page);

    await views(page).filter({ hasText: "Analysis" }).first().click();

    await expect(page).toHaveURL("/tickets?view=analysis");
    await expect(identifiers(page)).toHaveCount(8);
    // The confidential Tickets that asmith sees (Tickets).
    for (const ticket of ["SNTL-18", "SNTL-19"]) {
      await expect(
        table(page)
          .getByRole("rowheader", { name: new RegExp(ticket) })
          .getByRole("img", { name: "Confidential" }),
      ).toBeVisible();
    }
    await expect(
      table(page).getByRole("row", { name: /SNTL-9/ }),
    ).toContainText("Unassigned");
    await expectAccessible(page);
    await expectAttentionCounts(page, true);
    await pointerAway(page);

    await expectScreenshot(page, "ticket-list-analysis.png");

    await page.goto("/");
    await expect(page).toHaveURL("/tickets?view=new");
  });

  test("shows the Tickets assigned to the analyst", async ({ page }) => {
    await signIn(page, "asmith");
    await expectViewCounts(page);

    await views(page).filter({ hasText: "Assigned to me" }).click();

    await expect(page).toHaveURL("/tickets?view=assigned-to-me");
    // Among the P3 Tickets, SNTL-13, whose override P3 lies below its
    // automatic P1 (Priorities) and which is past its UM due date, and
    // SNTL-27, past its QA due date (Aged Tickets), before SNTL-21, whose
    // triage due date is still ahead, and SNTL-30, whose current due date is
    // its later release due date, as its current phase is null (Packages,
    // Tracks, and Maintainers); then SNTL-29, P4 for its medium severity
    // (Priorities).
    await expect(identifiers(page)).toHaveText([
      "SNTL-12",
      "SNTL-18",
      "SNTL-13",
      "SNTL-27",
      "SNTL-21",
      "SNTL-30",
      "SNTL-29",
    ]);
    // The deadlines of SNTL-18 and SNTL-27 divide the window up to their
    // Coordinated Release Dates instead of their SLA: the triage of SNTL-18
    // is due about 1 day 9 h 36 min after the load, and the QA of SNTL-27
    // was due 2 days before it, so its badge counts the third day begun
    // since (Embargoes; Sentinel docs/features/tickets/ticket-deadlines.md,
    // Coordinated Release Window; docs/behaviors.md, Deadlines).
    await expect(
      table(page).getByRole("row", { name: /SNTL-18/ }),
    ).toContainText("Triage 1d");
    await expect(
      table(page).getByRole("row", { name: /SNTL-27/ }),
    ).toContainText("QA -3d");
  });

  test("shows the embargoes by their Coordinated Release Dates, the earliest first", async ({
    page,
  }) => {
    await signIn(page, "asmith");
    await expectViewCounts(page);

    await views(page).filter({ hasText: "Embargo" }).click();

    await expect(page).toHaveURL("/tickets?view=embargo");
    // SNTL-27, whose embargo expired at T − 2d, then SNTL-18, which runs
    // until T + 14d, and SNTL-19, without a Coordinated Release Date, last
    // (Embargoes; Sentinel docs/features/tickets/tickets.md, List Tickets,
    // Embargo filters).
    await expect(identifiers(page)).toHaveText([
      "SNTL-27",
      "SNTL-18",
      "SNTL-19",
    ]);
    const release = table(page).getByRole("columnheader", {
      name: "Coordinated Release Date",
    });
    await expect(release).toHaveAttribute("aria-sort", "ascending");
    // The cell of the date, after the CVE, the title, the packages, and the
    // status: a date and time, which the dataset computes from its load, or
    // an absent value.
    const releaseOf = (ticket: string) =>
      table(page)
        .getByRole("row", { name: new RegExp(`${ticket}\\b`) })
        .getByRole("gridcell")
        .nth(4);
    for (const ticket of ["SNTL-27", "SNTL-18"]) {
      await expect(releaseOf(ticket)).toHaveText(
        /^\d{1,2} [A-Z][a-z]{2} \d{4}, \d{2}:\d{2}$/,
      );
    }
    await expect(releaseOf("SNTL-19")).toHaveText("–Not set");
    await expectAccessible(page);
    await expectAttentionCounts(page, true);
    await pointerAway(page);

    await expectScreenshot(page, "ticket-list-embargo.png");

    // The latest first, and still SNTL-19, without a date, last.
    await release.click();
    await expect(page).toHaveURL("/tickets?view=embargo&order=desc");
    await expect(identifiers(page)).toHaveText([
      "SNTL-18",
      "SNTL-27",
      "SNTL-19",
    ]);
  });

  test("shows the Tickets awaiting an assignee", async ({ page }) => {
    await signIn(page, "asmith");
    await expectViewCounts(page);

    await views(page).filter({ hasText: "Unassigned" }).click();

    await expect(page).toHaveURL("/tickets?view=unassigned");
    // SNTL-9, in Analysis, which the deactivation of eblack unassigned
    // (Tickets).
    await expect(identifiers(page)).toHaveText(["SNTL-9"]);
  });

  test("names at most 10 packages of a Ticket, then how many more", async ({
    page,
  }) => {
    await signIn(page, "asmith");
    await expectViewCounts(page);
    // With a click, after which React Aria shows a tooltip on hover.
    await views(page).filter({ hasText: "Analysis" }).first().click();
    await expect(page).toHaveURL("/tickets?view=analysis");

    // SNTL-11, in Analysis, has 12 packages: fictional-curl first, then the
    // others in the order of their names (Packages, Tracks, and Maintainers;
    // Sentinel docs/features/tickets/tickets.md, TicketSummary).
    const others = [
      "fictional-expat",
      "fictional-gzip",
      "fictional-jq",
      "fictional-libpng",
      "fictional-libssh",
      "fictional-libtiff",
      "fictional-ncurses",
      "fictional-pcre",
      "fictional-rsync",
      "fictional-sqlite",
      "fictional-xz",
    ];
    const row = table(page).getByRole("row", { name: /SNTL-11/ });
    const more = row.getByRole("button", {
      name: `11 more packages: ${others.slice(0, 10).join(", ")}, and 1 more`,
      exact: true,
    });
    await expect(more).toHaveText("+11");
    await expect(row).toContainText("fictional-curl+11");

    await more.hover();

    const tooltip = page.getByRole("tooltip");
    await expect(
      tooltip.getByText("12 packages", { exact: true }),
    ).toBeVisible();
    await expect(tooltip.getByRole("listitem")).toHaveText([
      "fictional-curl",
      ...others.slice(0, 9),
    ]);
    await expect(
      tooltip.getByText("…and 2 more", { exact: true }),
    ).toBeVisible();
    await expectAccessible(page);
  });

  test("explains an override of the priority with the automatic priority that it replaces", async ({
    page,
  }) => {
    await signIn(page, "asmith");
    await expectViewCounts(page);
    // In Assigned to me, whose columns hold no avatar and no date, so that no
    // mask of the rows lies over the popover: the masks of the reference
    // cover in it only the time at which the override was set, since the user
    // who set it shows without an avatar.
    await views(page).filter({ hasText: "Assigned to me" }).click();
    await expect(page).toHaveURL("/tickets?view=assigned-to-me");
    // SNTL-12, assigned to asmith, whose override P1 bwilson set over the
    // automatic P3 of its High severity without exploitation evidence
    // (Tickets; CVEs; Priorities; Sentinel
    // docs/features/tickets/ticket-priority.md, Decision Table).
    const setAt = await overrideAtOf(page, "SNTL-12");
    const priority = table(page)
      .getByRole("row", { name: /SNTL-12/ })
      .getByRole("button", { name: "P1, override", exact: true });

    await priority.click();

    const dialog = explanation(page, "P1, override");
    await expect(dialog).toBeFocused();
    await expect(dialog.getByRole("heading", { level: 3 })).toHaveText([
      "Automatic priority",
      "Evidence",
    ]);
    for (const text of [
      "Override set by",
      "Bob Wilson",
      "Override set on",
      "P3",
      "High",
      "Unknown",
      "No evidence.",
    ]) {
      await expect(dialog.getByText(text, { exact: true })).toBeVisible();
    }
    await expect(dialog.getByText(DATE_TIME)).toHaveAttribute(
      "datetime",
      setAt,
    );
    // Who set the override shows in the name form, which neither links to the
    // user's page nor shows a preview: the explanation holds no control.
    await expect(dialog.getByRole("button")).toHaveCount(0);
    await expect(dialog.getByRole("link")).toHaveCount(0);
    await expectAccessible(page);
    await expectAttentionCounts(page, true);
    await pointerAway(page);

    await expectScreenshot(page, "ticket-list-priority.png");

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(priority).toBeFocused();
  });

  test("explains an override below the automatic P1 with who set it and when", async ({
    page,
  }) => {
    await signIn(page, "asmith");
    await expectViewCounts(page);
    await views(page).filter({ hasText: "Assigned to me" }).click();
    await expect(page).toHaveURL("/tickets?view=assigned-to-me");
    // SNTL-13, whose override P3 asmith set below the automatic P1 that the
    // SSVC exploitation active of CVE-2099-0013 gives its High severity
    // (CVEs; Priorities).
    const setAt = await overrideAtOf(page, "SNTL-13");

    await table(page)
      .getByRole("row", { name: /SNTL-13/ })
      .getByRole("button", { name: "P3, override", exact: true })
      .click();

    const dialog = explanation(page, "P3, override");
    await expect(dialog).toBeFocused();
    for (const text of [
      "Override set by",
      "Alice Smith",
      "Override set on",
      "P1",
      "Active",
    ]) {
      await expect(dialog.getByText(text, { exact: true })).toBeVisible();
    }
    await expect(dialog.getByText(DATE_TIME)).toHaveAttribute(
      "datetime",
      setAt,
    );
    await expect(dialog.getByRole("listitem")).toHaveText([
      "SSVC exploitation Active",
    ]);
  });

  test("explains an automatic priority from the CISA KEV entry, opened and closed with the keyboard", async ({
    page,
  }) => {
    await signIn(page, "asmith");
    await expectViewCounts(page);
    // SNTL-1, in the New view, whose automatic P1 follows from the CISA KEV
    // entry of CVE-2099-0001 (CVEs; Sentinel
    // docs/features/tickets/ticket-priority.md, Decision Table).
    const added = await kevDateOf(page, "CVE-2099-0001");
    const row = table(page).getByRole("row", { name: /SNTL-1\b/ });
    const priority = row.getByRole("button", { name: "P1", exact: true });
    // From the cell of the severity, before it, as the arrow keys move in
    // the table.
    await row.getByRole("gridcell", { name: "Critical", exact: true }).click();
    await page.keyboard.press("ArrowRight");
    await expect(priority).toBeFocused();

    await page.keyboard.press("Enter");

    const dialog = explanation(page, "P1, automatic");
    await expect(dialog).toBeFocused();
    await expect(dialog.getByRole("heading", { level: 3 })).toHaveText([
      "Based on",
      "Evidence",
    ]);
    for (const text of ["Critical", "KEV"]) {
      await expect(dialog.getByText(text, { exact: true })).toBeVisible();
    }
    await expect(dialog.getByRole("listitem")).toHaveText([
      `Listed in CISA KEV on ${added}`,
    ]);
    await expectAccessible(page);
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(priority).toBeFocused();
  });

  for (const { ticket, name, title, basis, evidence } of [
    // SNTL-10, whose automatic P3 follows from its Medium severity, the
    // SSVC exploitation poc of CVE-2099-0010, and its EPSS percentile 0.96
    // (CVEs; Priorities).
    {
      ticket: "SNTL-10",
      name: "P3",
      title: "P3, automatic",
      basis: ["Medium", "Likely"],
      evidence: ["SSVC exploitation PoC", "EPSS percentile 0.96"],
    },
    // SNTL-6, whose CVE-2099-0006 has no CVSS data and no exploitation
    // evidence, so that it is not yet prioritizable (CVEs).
    {
      ticket: "SNTL-6",
      name: "Not set",
      title: "Not yet prioritizable",
      basis: ["Unknown", "No evidence."],
      evidence: [],
    },
  ]) {
    test(`explains the priority of ${ticket} from its basis`, async ({
      page,
    }) => {
      await signIn(page, "asmith");
      await expectViewCounts(page);

      await table(page)
        .getByRole("row", { name: new RegExp(`${ticket}\\b`) })
        .getByRole("button", { name, exact: true })
        .click();

      const dialog = explanation(page, title);
      await expect(dialog).toBeFocused();
      for (const text of basis) {
        await expect(dialog.getByText(text, { exact: true })).toBeVisible();
      }
      await expect(dialog.getByRole("listitem")).toHaveText(evidence);
    });
  }

  test("shows the preview of the assignee of a row once the pointer rests on it, with the roles of the user, and the assignee leads to the user's page", async ({
    page,
  }) => {
    await signIn(page, "asmith");
    await expectViewCounts(page);
    // In Analysis, whose columns hold no date, so that the masks of the
    // reference beneath the preview cover only the avatars.
    await views(page).filter({ hasText: "Analysis" }).first().click();
    await expect(page).toHaveURL("/tickets?view=analysis");
    // SNTL-20, assigned to cwhite, a restricted analyst (Users; Tickets): the
    // assignee is a link to the user's page.
    const assignee = table(page)
      .getByRole("row", { name: /SNTL-20\b/ })
      .getByRole("link", { name: "Carol White", exact: true });
    await expect(assignee).toHaveAttribute("href", "/users/cwhite");
    const preview = page.getByRole("dialog", {
      name: "Carol White",
      exact: true,
    });
    // Once the counts of the summary, which move the table, have arrived.
    await expectAttentionCounts(page, true);
    await pointerAway(page);

    await assignee.hover();

    // The avatar, the name, the username, and, below the line, the roles,
    // once Get User arrives; the preview holds no link and leaves the focus
    // where it was.
    await expect(
      preview.getByRole("list", { name: "Roles" }).getByRole("listitem"),
    ).toHaveText(["Restricted analyst"]);
    await expect(preview.getByText("@cwhite", { exact: true })).toBeVisible();
    await expect(preview.getByRole("link")).toHaveCount(0);
    await expect(preview).not.toBeFocused();
    await expectAccessible(page);

    // With the pointer at rest on the assignee, which keeps the preview.
    await expectScreenshot(page, "ticket-list-user-preview.png");

    await assignee.click();

    await expect(page).toHaveURL("/users/cwhite");
    await expect(
      page.getByRole("heading", { level: 1, name: "Carol White", exact: true }),
    ).toBeFocused();
  });

  test("pages the All view, sorted by last modification", async ({ page }) => {
    await signIn(page, "asmith");
    await expectViewCounts(page);
    await views(page).filter({ hasText: "All" }).click();

    await expect(page).toHaveURL("/tickets");
    await expect(identifiers(page)).toHaveCount(20);
    await expect(
      table(page).getByRole("columnheader", { name: "Last modified" }),
    ).toHaveAttribute("aria-sort", "descending");
    const pagination = page.getByRole("navigation", { name: "Pagination" });
    await expect(pagination).toContainText("1–20 of 32");
    await expectAccessible(page);
    await expectAttentionCounts(page, true);
    await pointerAway(page);

    await expectScreenshot(page, "ticket-list-all.png");

    await pagination.getByRole("link", { name: "Next" }).click();

    await expect(page).toHaveURL("/tickets?page=2");
    await expect(identifiers(page)).toHaveCount(12);
    await expect(pagination).toContainText("21–32 of 32");
    // Next is disabled on the last page, and the focus moves to Previous.
    await expect(
      pagination.getByRole("link", { name: "Previous" }),
    ).toBeFocused();
    await pointerAway(page);

    await expectScreenshot(page, "ticket-list-all-last-page.png");
  });

  test("tells that a page beyond the last has no Tickets", async ({ page }) => {
    await signIn(page, "asmith");

    await page.goto("/tickets?view=analyzed&page=3");

    await expect(
      page.getByText("There are no Tickets on this page."),
    ).toBeVisible();
    await expect(
      page.getByRole("navigation", { name: "Pagination" }),
    ).toHaveCount(0);
    await expectAccessible(page);
    await expectViewCounts(page);
    await expectAttentionCounts(page, true);
    await pointerAway(page);

    await expectScreenshot(page, "ticket-list-beyond-last-page.png");

    await page.getByRole("link", { name: "Go to the first page" }).click();

    await expect(page).toHaveURL("/tickets?view=analyzed");
    await expect(identifiers(page)).toHaveCount(5);
    await expect(
      page.getByRole("heading", { level: 1, name: "Tickets" }),
    ).toBeFocused();
  });
});

test.describe("refined by an analyst", () => {
  test("shows the attention summary, whose counts open the All view, or the Embargo view, refined to their Tickets, and the Bugzilla needinfo count as not available", async ({
    page,
  }) => {
    // The read of the Bugzilla needinfo count, which the landing sends.
    const needinfo = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === NEEDINFO &&
        response.request().method() === "GET",
    );
    await signIn(page, "asmith");
    const active = await ticketsOf(
      page,
      "priority=p1&status=new&status=analysis&status=analyzed&per_page=100",
    );

    // Right after a load, the aged Tickets are the only ones past due, each
    // in its current phase: SNTL-26 and SNTL-27 in QA, and one in each other
    // phase (Aged Tickets). The embargo of SNTL-27 has expired too, and
    // asmith holds manage_confidentiality (Embargoes).
    await expect(attention(page)).toHaveText([
      `${active.length} Active P1`,
      "1 Embargo expired",
      "1 Triage overdue",
      "1 Submission overdue",
      "1 UM overdue",
      "2 QA overdue",
    ]);
    // asmith holds triage_ticket, and the backend of the tests cannot reach
    // Bugzilla (compose.yaml), so the count, after Embargo expired, shows as
    // not available, without a link, since no read returned the address of
    // its search (Sentinel docs/features/platform/example-dataset.md,
    // Operating a Dataset Backend).
    const response = await needinfo;
    expect(response.status()).toBe(503);
    expect(await response.json()).toMatchObject({
      code: "BUGZILLA_UNAVAILABLE",
    });
    await expectAttentionCounts(page, true);
    const items = page
      .getByRole("list", { name: "Needs attention" })
      .getByRole("listitem");
    await expect(items.nth(2)).toHaveText("– Bugzilla needinfo not available");
    await expect(items.nth(2).getByRole("link")).toHaveCount(0);

    // The All view lists them by last modification, the most recent first:
    // the load sets the Coordinated Release Date of SNTL-27 last.
    for (const [count, url, tickets] of [
      ["1 Triage overdue", "/tickets?phase=triage&overdue=triage", ["SNTL-7"]],
      [
        "1 Submission overdue",
        "/tickets?phase=submission&overdue=submission",
        ["SNTL-12"],
      ],
      ["1 UM overdue", "/tickets?phase=um&overdue=um", ["SNTL-13"]],
      ["2 QA overdue", "/tickets?phase=qa&overdue=qa", ["SNTL-27", "SNTL-26"]],
    ] as const) {
      await attention(page).filter({ hasText: count }).click();
      await expect(page).toHaveURL(url);
      await expect(identifiers(page)).toHaveText(tickets);
      await expect(views(page).filter({ hasText: "All" })).toHaveAttribute(
        "aria-selected",
        "true",
      );
    }

    await attention(page).filter({ hasText: "Active P1" }).click();
    await expect(page).toHaveURL(
      "/tickets?status=new&status=analysis&status=analyzed&priority=p1",
    );
    await expect(identifiers(page)).toHaveCount(active.length);

    // The Embargo view, refined to the embargoes that have expired.
    await attention(page).filter({ hasText: "Embargo expired" }).click();
    await expect(page).toHaveURL("/tickets?view=embargo&embargo=expired");
    await expect(identifiers(page)).toHaveText(["SNTL-27"]);
    await expect(views(page).filter({ hasText: "Embargo" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
  });

  test("searches the Tickets, also by their own titles and those of their CVEs, each row showing the title that names its Ticket, tells when none match, and searches all Tickets from another view", async ({
    page,
  }) => {
    await signIn(page, "asmith");
    const search = page.getByRole("searchbox", { name: "Search Tickets" });

    // fictional-curl is a package of SNTL-11, in Analysis (Packages, Tracks,
    // and Maintainers), so the New view has none.
    await search.fill("fictional-curl");
    await search.press("Enter");

    await expect(page).toHaveURL("/tickets?view=new&search=fictional-curl");
    await expect(
      page
        .getByRole("tabpanel")
        .getByText("No Tickets in this view match the search."),
    ).toBeVisible();
    await expectAccessible(page);
    await expectViewCounts(page);
    await expectAttentionCounts(page, true);
    await pointerAway(page);

    await expectScreenshot(page, "ticket-list-no-match.png");

    // Search all Tickets opens the All view with the search, as a new entry
    // of the browser history, and back returns to the New view.
    await page
      .getByRole("tabpanel")
      .getByRole("link", { name: "Search all Tickets" })
      .click();
    await expect(page).toHaveURL("/tickets?search=fictional-curl");
    await expect(identifiers(page)).toHaveText(["SNTL-11"]);
    await expect(views(page).filter({ hasText: "All" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await expect(search).toHaveValue("fictional-curl");
    await page.goBack();
    await expect(page).toHaveURL("/tickets?view=new&search=fictional-curl");
    await expect(
      page
        .getByRole("tabpanel")
        .getByText("No Tickets in this view match the search."),
    ).toBeVisible();
    await page.goForward();

    await expect(page).toHaveURL("/tickets?search=fictional-curl");
    await expect(identifiers(page)).toHaveText(["SNTL-11"]);
    await expect(
      table(page).getByRole("row", { name: /SNTL-11/ }),
    ).toContainText("fictional-curl");
    // Neither SNTL-11 nor its CVE, known only from NVD, has a title (CVEs;
    // Tickets).
    await expect(titleCell(page, "SNTL-11")).toHaveText("–Not set");

    // Clear filters of the popover of the filters removes the filters and
    // keeps the search, once the counts have arrived, which widen the tabs
    // and can move the controls of the toolbar.
    await expectViewCounts(page);
    await expectAttentionCounts(page, true);
    await page.getByRole("button", { name: "Filters", exact: true }).click();
    const filters = page.getByRole("dialog", { name: "Filters" });
    await filters
      .getByRole("group", { name: "Status" })
      .getByText("Analysis", { exact: true })
      .click();
    await expect(page).toHaveURL(
      "/tickets?search=fictional-curl&status=analysis",
    );
    await expect(identifiers(page)).toHaveText(["SNTL-11"]);
    const clear = filters.getByRole("button", { name: "Clear filters" });

    await clear.click();

    await expect(page).toHaveURL("/tickets?search=fictional-curl");
    await expect(clear).toBeDisabled();
    await expect(filters).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Filters", exact: true }),
    ).toBeVisible();
    await expect(search).toHaveValue("fictional-curl");
    await expect(identifiers(page)).toHaveText(["SNTL-11"]);
    await expectAccessible(page);
    await page.keyboard.press("Escape");
    await expect(filters).toHaveCount(0);

    // The clear button of the search field removes the search.
    await page.getByRole("button", { name: "Clear search" }).click();
    await expect(page).toHaveURL("/tickets");
    await expect(identifiers(page)).toHaveCount(20);

    // The search matches the Ticket's own title, which its row shows: the
    // title that bwilson gave SNTL-21 (Tickets; Sentinel
    // docs/features/tickets/tickets.md, Search).
    for (const [term, ticket, title] of [
      ["heap overflow", "SNTL-21", "Fictional heap overflow in fictional-lz4"],
      // And the title of the CVE, which MITRE gave the CVE of SNTL-31, whose
      // row shows its own title instead (CVEs; Tickets).
      [
        "flaw CVE-2099-0027",
        "SNTL-31",
        "Fictional race condition in fictional-sudo",
      ],
    ] as const) {
      await search.fill(term);
      await search.press("Enter");

      await expect(page).toHaveURL(
        (url) =>
          url.pathname === "/tickets" &&
          url.searchParams.get("search") === term,
      );
      await expect(identifiers(page)).toHaveText([ticket]);
      await expect(titleCell(page, ticket)).toHaveText(title);
    }
    await expect(
      table(page).getByText("Fictional flaw CVE-2099-0027"),
    ).toHaveCount(0);
  });

  test("filters and sorts the Tickets, and shows their packages", async ({
    page,
  }) => {
    await signIn(page, "asmith");
    // Once the counts have arrived, which widen the tabs and the summary, so
    // that the popover opens below Filters where it stays.
    await expectViewCounts(page);
    await expectAttentionCounts(page, true);

    // In the New view, whose columns hold no avatar and no date, so that no
    // mask of the reference lies over the popover.
    await page.getByRole("button", { name: "Filters" }).click();
    const filters = page.getByRole("dialog", { name: "Filters" });
    await filters
      .getByRole("group", { name: "Severity" })
      .getByText("Critical", { exact: true })
      .click();

    await expect(page).toHaveURL("/tickets?view=new&severity=critical");
    await expect(identifiers(page)).toHaveText(["SNTL-1", "SNTL-7"]);
    await expectAccessible(page);

    await expectScreenshot(page, "ticket-list-filters.png");

    await page.keyboard.press("Escape");
    await expect(
      page.getByRole("button", { name: "Filters 1 applied" }),
    ).toBeFocused();

    // A tab opens its view without the filters.
    await views(page).filter({ hasText: "All" }).click();
    await expect(page).toHaveURL("/tickets");
    await page.getByRole("button", { name: "Filters", exact: true }).click();
    await filters
      .getByRole("group", { name: "Status" })
      .getByText("Analyzed", { exact: true })
      .click();

    await expect(page).toHaveURL("/tickets?status=analyzed");
    await expect(identifiers(page)).toHaveCount(5);
    // SNTL-12 has two packages (Packages, Tracks, and Maintainers).
    const packages = table(page)
      .getByRole("row", { name: /SNTL-12/ })
      .getByRole("button", { name: "1 more package: fictional-zlib" });
    await expect(packages).toBeVisible();
    await expect(
      table(page).getByRole("row", { name: /SNTL-12/ }),
    ).toContainText("fictional-openssl+1");
    // The popover with the Status filter of the All view.
    await expectAccessible(page);
    await page.keyboard.press("Escape");

    // By the due date of the current phase, earliest first, then latest
    // first, as List Tickets sorts them. The latest first differs from the
    // order of the last modification, which shows before.
    const deadline = table(page).getByRole("columnheader", {
      name: "Deadline",
    });
    for (const [order, url, direction] of [
      ["asc", "/tickets?status=analyzed&sort=deadline", "ascending"],
      [
        "desc",
        "/tickets?status=analyzed&sort=deadline&order=desc",
        "descending",
      ],
    ] as const) {
      const sorted = page.waitForResponse(
        (response) =>
          response.url().includes("sort_by=current_due_at") &&
          response.url().includes(`sort_order=${order}`),
      );
      await deadline.click();
      await sorted;

      await expect(page).toHaveURL(url);
      await expect(deadline).toHaveAttribute("aria-sort", direction);
      await expect(identifiers(page)).toHaveText(
        await ticketsOf(
          page,
          `status=analyzed&sort_by=current_due_at&sort_order=${order}`,
        ),
      );
    }
    await expect(identifiers(page)).not.toHaveText(
      await ticketsOf(
        page,
        "status=analyzed&sort_by=updated_at&sort_order=desc",
      ),
    );
  });

  test("filters the Tickets by their ignore reason, which the rows do not show", async ({
    page,
  }) => {
    await signIn(page, "asmith");
    await expectViewCounts(page);
    await views(page).filter({ hasText: "All" }).click();
    await expect(page).toHaveURL("/tickets");
    // Once the counts have arrived, which widen the tabs and the summary, so
    // that the popover opens below Filters where it stays.
    await expectAttentionCounts(page, true);

    // The auto-ignore policy of its CNA ignored SNTL-28 (Tickets; CNAs).
    await page.getByRole("button", { name: "Filters" }).click();
    const filters = page.getByRole("dialog", { name: "Filters" });
    await filters
      .getByRole("group", { name: "Ignore reason" })
      .getByText("CNA policy", { exact: true })
      .click();

    await expect(page).toHaveURL("/tickets?ignore_reason=cna_policy");
    await expect(identifiers(page)).toHaveText(["SNTL-28"]);
    // The row shows the status alone; the details of the Ticket show its
    // reason.
    await expect(
      table(page)
        .getByRole("row", { name: /SNTL-28/ })
        .getByRole("gridcell", { name: "Ignored", exact: true }),
    ).toBeVisible();
    await expectAccessible(page);

    await expectScreenshot(page, "ticket-list-ignore-reason.png");
  });

  test("filters the Tickets by their assignee, an inactive one included, and by Unassigned, in every status", async ({
    page,
  }) => {
    await signIn(page, "asmith");
    await expectViewCounts(page);
    await views(page).filter({ hasText: "All" }).click();
    await expect(page).toHaveURL("/tickets");
    // Once the counts have arrived, which widen the tabs and the summary, so
    // that the popover opens below Filters where it stays.
    await expectAttentionCounts(page, true);

    await page.getByRole("button", { name: "Filters" }).click();
    const filters = page.getByRole("dialog", { name: "Filters" });
    const field = filters.getByRole("button", { name: /Assignee$/ });
    await expect(field).toBeFocused();
    await expect(field).toHaveAccessibleName("Any assignee Assignee");
    await field.click();

    // The users who are the assignee of a Ticket that the analyst sees, by
    // username, the inactive eblack, who remains the assignee of the Ignored
    // SNTL-17, included (Sentinel docs/features/platform/example-dataset.md,
    // Tickets).
    const menu = page.getByRole("listbox", { name: "Users Assignee" });
    const options = menu.getByRole("option");
    await expect(options).toHaveText([
      "Any assignee",
      "Unassigned",
      "Alice Smith You @asmith",
      "Bob Wilson @bwilson",
      "Carol White @cwhite",
      "Eve Black Inactive @eblack",
    ]);
    await expect(
      page.getByRole("searchbox", { name: "Search users" }),
    ).toBeFocused();
    await expectAccessible(page);

    await expectScreenshot(page, "ticket-list-assignee.png");

    await menu
      .getByRole("option", { name: "Eve Black Inactive @eblack" })
      .click();

    await expect(page).toHaveURL(/\/tickets\?assignee=[0-9a-f-]{36}$/);
    await expect(identifiers(page)).toHaveText(["SNTL-17"]);
    await expect(field).toHaveAccessibleName(
      "Eve Black @eblack Inactive Assignee",
    );
    await expect(
      page.getByRole("button", { name: "Filters 1 applied" }),
    ).toBeVisible();
    // The field with the user, the labels, and the avatar.
    await expectAccessible(page);

    // Unassigned finds the closed Tickets without an assignee too, which the
    // Unassigned view leaves out.
    await field.click();
    await menu.getByRole("option", { name: "Unassigned" }).click();

    await expect(page).toHaveURL("/tickets?assignee=none");
    const unassigned = await ticketsOf(
      page,
      "assignee=none&sort_by=updated_at&sort_order=desc",
    );
    expect(unassigned).toContain("SNTL-8");
    await expect(identifiers(page)).toHaveText(unassigned);
    await page.keyboard.press("Escape");

    // A tab opens its view without the filter, and Analysis takes it.
    await views(page).filter({ hasText: "Analysis" }).click();
    await expect(page).toHaveURL("/tickets?view=analysis");
    await page.getByRole("button", { name: "Filters", exact: true }).click();
    await field.click();
    await menu.getByRole("option", { name: "Unassigned" }).click();

    await expect(page).toHaveURL("/tickets?view=analysis&assignee=none");
    await expect(identifiers(page)).toHaveText(["SNTL-9"]);
  });

  test("opens the list filtered by the assignee that the URL names, and drops the filter where the view does not take it", async ({
    page,
  }) => {
    await signIn(page, "asmith");
    const response = await page.request.get("/api/v1/users/bwilson");
    expect(response.ok()).toBe(true);
    const body: unknown = await response.json();
    const id =
      typeof body === "object" &&
      body !== null &&
      "data" in body &&
      typeof body.data === "object" &&
      body.data !== null &&
      "id" in body.data &&
      typeof body.data.id === "string"
        ? body.data.id
        : "";

    // The id in upper case takes the form of the list, in lower case.
    await page.goto(`/tickets?view=analyzed&assignee=${id.toUpperCase()}`);

    await expect(page).toHaveURL(`/tickets?view=analyzed&assignee=${id}`);
    await expect(identifiers(page)).toHaveText(
      await ticketsOf(
        page,
        `status=analyzed&assignee=${id}&sort_by=priority_then_current_due&sort_order=desc`,
      ),
    );
    await expectViewCounts(page);
    await expectAttentionCounts(page, true);
    await page.getByRole("button", { name: "Filters 1 applied" }).click();
    await expect(
      page
        .getByRole("dialog", { name: "Filters" })
        .getByRole("button", { name: /Assignee$/ }),
    ).toHaveAccessibleName("Bob Wilson @bwilson Assignee");
    await expectAccessible(page);

    // The filter in a view whose filters fix the assignee.
    await page.goto(`/tickets?view=unassigned&assignee=${id}`);
    await expect(page).toHaveURL("/tickets?view=unassigned");
  });
});

test.describe("for a restricted analyst", () => {
  test("lands on the New view, and shows the Tickets assigned to the analyst", async ({
    page,
  }) => {
    // cwhite holds the restricted_analyst role and is not a bot account, so
    // can be the assignee of the non-confidential Tickets, such as SNTL-20,
    // which cwhite created; cwhite sees the confidential SNTL-18 through an
    // access grant, without owning it (Users; Tickets).
    await signIn(page, "cwhite");

    await expect(views(page)).toHaveText([
      "New 10",
      "Unassigned 1",
      "Analysis 7",
      "Analyzed 4",
      "All 30",
      "Assigned to me 1",
    ]);
    await expect(views(page).first()).toHaveAttribute("aria-selected", "true");

    await views(page).filter({ hasText: "Assigned to me" }).click();

    await expect(page).toHaveURL("/tickets?view=assigned-to-me");
    await expect(identifiers(page)).toHaveText(["SNTL-20"]);
  });
});

test("lands a bot account on the New view, without Assigned to me", async ({
  page,
}) => {
  // security-scanner holds the restricted_analyst role, with triage_ticket,
  // and is a bot account, which can be the assignee of no Ticket (Users).
  await signIn(page, "security-scanner");

  await expect(views(page)).toHaveText([
    "New 10",
    "Unassigned 1",
    "Analysis 6",
    "Analyzed 4",
    "All 29",
  ]);
  await expect(views(page).first()).toHaveAttribute("aria-selected", "true");
});

test("lands a user without a role on the All view, which the Tickets entry opens, with the views of every user and the attention summary", async ({
  page,
}) => {
  // hgray, the reader, holds no role, maintains no package, and holds no
  // access grant, so sees the 29 non-confidential Tickets and no
  // confidential one (Users).
  const needinfo: string[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).pathname === NEEDINFO) {
      needinfo.push(request.url());
    }
  });
  await signIn(page, "hgray");

  await expect(page).toHaveURL("/tickets");
  await expect(
    page
      .getByRole("navigation", { name: "Main" })
      .getByRole("link", { name: "Tickets", exact: true }),
  ).toHaveAttribute("href", "/tickets");
  await expect(views(page)).toHaveText([
    "New 10",
    "Unassigned 1",
    "Analysis 6",
    "Analyzed 4",
    "All 29",
  ]);
  await expect(views(page).last()).toHaveAttribute("aria-selected", "true");
  // The attention summary is for every user, with the counts of the Tickets
  // that the user sees: hgray sees every aged Ticket but the confidential
  // SNTL-27, so one past due in each phase (Aged Tickets; Embargoes).
  const active = await ticketsOf(
    page,
    "priority=p1&status=new&status=analysis&status=analyzed&per_page=100",
  );
  await expect(attention(page)).toHaveText([
    `${active.length} Active P1`,
    "1 Triage overdue",
    "1 Submission overdue",
    "1 UM overdue",
    "1 QA overdue",
  ]);
  // Without triage_ticket, no Bugzilla needinfo count, and no read of it,
  // which the summary would have sent as it showed.
  await expectAttentionCounts(page, false);
  expect(needinfo).toEqual([]);

  // A view that the user is not shown opens the All view, and leaves the URL.
  await page.goto("/tickets?view=assigned-to-me");
  await expect(page).toHaveURL("/tickets");
  await expect(views(page).last()).toHaveAttribute("aria-selected", "true");

  // The landing, to which / leads.
  await page.goto("/");
  await expect(page).toHaveURL("/tickets");
  await expect(views(page).last()).toHaveAttribute("aria-selected", "true");
});

// What Create Ticket says that the creation does for a user who can be the
// assignee of the new Ticket (docs/screens/ticket-list.md, Actions).
const OPENS_ASSIGNED =
  "Once created, the Ticket opens, assigned to you, in Analysis.";

// The descriptions of the fields of Create Ticket.
const TITLE_DESCRIPTION =
  "Required without a CVE ID. It takes the place of the title of the CVE.";
const DESCRIPTION_DESCRIPTION =
  "What the issue is, who reported it, and where it is discussed. It takes the place of the description of the CVE.";
const CONFIDENTIAL_DESCRIPTION =
  "Only the users who see every Ticket, those you grant access to, and the maintainers of its packages see it. For a vulnerability under embargo.";

// Create Ticket at the end of the heading row, for a user who holds
// create_ticket.
function createButton(page: Page) {
  return page
    .getByRole("main")
    .getByRole("button", { name: "Create Ticket", exact: true });
}

function createDialog(page: Page) {
  return page.getByRole("dialog", { name: "Create Ticket", exact: true });
}

// Opens Create Ticket from the heading row, once the counts of the attention
// summary, which can move it as they arrive, have shown, and returns its
// dialog once it shows. Every user of the dataset who holds create_ticket
// also holds triage_ticket, so the summary holds Bugzilla needinfo (Sentinel
// docs/features/identity/rbac.md, Predefined Roles).
async function openCreate(page: Page) {
  await expectAttentionCounts(page, true);
  await createButton(page).click();
  const dialog = createDialog(page);
  await expect(dialog).toBeVisible();
  return dialog;
}

function titleField(dialog: Locator) {
  return dialog.getByRole("textbox", { name: "Title", exact: true });
}

function descriptionField(dialog: Locator) {
  return dialog.getByRole("textbox", {
    name: "Description (optional)",
    exact: true,
  });
}

function cveField(dialog: Locator) {
  return dialog.getByRole("textbox", {
    name: "CVE ID (optional)",
    exact: true,
  });
}

// The select of the severity, named by what it shows and by its label.
function severitySelect(dialog: Locator, shows: string) {
  return dialog.getByRole("button", {
    name: `${shows} Severity (optional)`,
    exact: true,
  });
}

function confidentialBox(dialog: Locator) {
  return dialog.getByRole("checkbox", { name: "Confidential", exact: true });
}

// The announcement of the announcer of the page that holds the words, such
// as the error of a field after its label (docs/behaviors.md, Accessibility,
// Announcements).
function announced(page: Page, words: string) {
  return page
    .getByRole("status", { name: "Announcements", exact: true })
    .getByText(words, { exact: true });
}

function submitButton(dialog: Locator) {
  return dialog.getByRole("button", { name: "Create Ticket", exact: true });
}

// Checks Confidential with a press of its label, as a user does: its box
// covers its input.
async function checkConfidential(dialog: Locator) {
  await dialog.getByText("Confidential", { exact: true }).click();
  await expect(confidentialBox(dialog)).toBeChecked();
}

// Chooses a severity in the select that shows another, once its open
// options, Not set and then the severities in their order, are checked
// (docs/conventions.md, End-to-End Tests).
async function chooseSeverity(
  page: Page,
  dialog: Locator,
  shows: string,
  name: string,
) {
  await severitySelect(dialog, shows).click();
  const options = page.getByRole("listbox", { name: "Severity (optional)" });
  await expect(options.getByRole("option")).toHaveText([
    "Not set",
    "Critical",
    "High",
    "Medium",
    "Low",
    "None",
  ]);
  await expectAccessible(page);
  await options.getByRole("option", { name, exact: true }).click();
  await expect(options).toHaveCount(0);
  await expect(severitySelect(dialog, name)).toBeEnabled();
}

// Waits until the screen of the Ticket that Create Ticket created has opened
// at its path, and returns its identifier, by which the test finds it.
async function openedTicket(page: Page): Promise<string> {
  await expect(page).toHaveURL(/\/tickets\/SNTL-\d+$/);
  const ticketId = new URL(page.url()).pathname.split("/").at(-1) ?? "";
  await expect(
    page.getByRole("heading", { level: 1, name: ticketId, exact: true }),
  ).toBeVisible();
  return ticketId;
}

// The value of a description list of the scope, by its term: the definition
// of the same rank as the first term of that name, as each term has one,
// once that term shows.
async function valueOf(scope: Locator, term: string) {
  await expect(
    scope
      .getByRole("term")
      .filter({ hasText: new RegExp(`^${term}$`) })
      .first(),
  ).toBeAttached();
  const terms = await scope.getByRole("term").allTextContents();
  return scope.getByRole("definition").nth(terms.indexOf(term));
}

// The main values of the heading row of the screen of a Ticket, which come
// first in its main content, by their terms (docs/screens/ticket.md,
// Content).
function headingValue(page: Page, term: string) {
  return valueOf(page.getByRole("main"), term);
}

// A value of the details of the screen of a Ticket, by its term.
function detail(page: Page, term: string) {
  return valueOf(
    page.getByRole("region", { name: "Details", exact: true }),
    term,
  );
}

// The events of the tab Audit log of the screen of a Ticket whose sentence
// holds the text.
function auditEvent(page: Page, text: string) {
  return page
    .getByRole("tabpanel", { name: "Audit log" })
    .getByRole("listitem")
    .filter({ hasText: text });
}

// Whether a response body is a page of a list with its total.
function isCountedPage(body: unknown): body is { meta: { total: number } } {
  return (
    typeof body === "object" &&
    body !== null &&
    "meta" in body &&
    typeof body.meta === "object" &&
    body.meta !== null &&
    "total" in body.meta &&
    typeof body.meta.total === "number"
  );
}

// The number of the Tickets that List Tickets counts for a query, as the
// signed-in user of the page.
async function totalOf(page: Page, query: string): Promise<number> {
  const response = await page.request.get(`/api/v1/tickets?${query}`);
  expect(response.ok()).toBe(true);
  const body: unknown = await response.json();
  if (!isCountedPage(body)) {
    throw new Error("List Tickets returned no total");
  }
  return body.meta.total;
}

test.describe("Create Ticket", () => {
  test("opens from the heading row with what the creation does for an analyst, its fields, and Confidential, disables Severity while CVE ID holds a CVE ID, asks for a title or a CVE ID, and asks before discarding the input", async ({
    page,
  }) => {
    // asmith holds create_ticket and manage_confidentiality, and can be the
    // assignee of every Ticket, a confidential one included (Users).
    await signIn(page, "asmith");
    // Once the rows and the counts of the views have arrived, which show
    // behind the dialog in the references.
    await expect(identifiers(page)).toHaveCount(10);
    await expectViewCounts(page);
    const create = createButton(page);

    const dialog = await openCreate(page);

    await expect(
      dialog.getByText(OPENS_ASSIGNED, { exact: true }),
    ).toBeVisible();
    const title = titleField(dialog);
    await expect(title).toBeFocused();
    await expect(title).toHaveAccessibleDescription(TITLE_DESCRIPTION);
    const description = descriptionField(dialog);
    await expect(description).toHaveAccessibleDescription(
      DESCRIPTION_DESCRIPTION,
    );
    const cve = cveField(dialog);
    await expect(cve).toHaveValue("");
    await expect(severitySelect(dialog, "Not set")).toBeEnabled();
    const confidential = confidentialBox(dialog);
    await expect(confidential).not.toBeChecked();
    await expect(confidential).toHaveAccessibleDescription(
      CONFIDENTIAL_DESCRIPTION,
    );
    const cancel = dialog.getByRole("button", { name: "Cancel", exact: true });
    await expect(cancel).toBeVisible();
    await expect(submitButton(dialog)).toBeVisible();
    await expectAccessible(page);

    // Without a title and without a CVE ID, the form asks for one at Title,
    // which it announces, while the focus stays on Create Ticket
    // (docs/behaviors.md, Accessibility, Announcements).
    await submitButton(dialog).click();

    const titleOrCve = "Enter a title or a CVE ID.";
    await expect(title).toHaveAccessibleDescription(
      `${TITLE_DESCRIPTION} ${titleOrCve}`,
    );
    await expect(announced(page, `Title: ${titleOrCve}`)).toBeAttached();
    await expect(submitButton(dialog)).toBeFocused();
    await expect(dialog.getByText(titleOrCve, { exact: true })).toBeVisible();
    await expectAccessible(page);
    await pointerAway(page);
    await expectScreenshot(page, "ticket-list-create-error.png");

    // An embargo: a title, which removes the error, a description of two
    // lines, the CVE ID that its CNA reserved, and Confidential. The CVE ID
    // disables Severity, which shows that the CVE sets it, and the severity
    // chosen before returns once CVE ID is empty again. The form is not sent.
    await title.fill("Fictional remote code execution in fictional-libgrid");
    await expect(title).toHaveAccessibleDescription(TITLE_DESCRIPTION);
    await description.fill(
      "Reported privately by a fictional researcher.\nCoordinated on a fictional distribution list until the embargo ends.",
    );
    await chooseSeverity(page, dialog, "Not set", "High");
    await cve.fill("CVE-2099-1234");
    await expect(severitySelect(dialog, "From the CVE")).toBeDisabled();
    await checkConfidential(dialog);
    await expect(
      dialog.getByText(OPENS_ASSIGNED, { exact: true }),
    ).toBeVisible();
    await expectAccessible(page);
    await pointerAway(page);
    await expectScreenshot(page, "ticket-list-create.png");

    await cve.fill("");
    await expect(severitySelect(dialog, "High")).toBeEnabled();

    await cancel.click();

    const discard = page.getByRole("dialog", { name: "Discard changes?" });
    await expect(
      discard.getByText("The Ticket that you entered isn't created.", {
        exact: true,
      }),
    ).toBeVisible();
    await expect(
      discard.getByRole("button", { name: "Keep editing" }),
    ).toBeFocused();
    await expectAccessible(page);
    await pointerAway(page);
    await expectScreenshot(page, "ticket-list-create-discard.png");
    await discard.getByRole("button", { name: "Discard", exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await expect(create).toBeFocused();
  });

  test("shows at CVE ID that another Ticket holds the CVE, as a link to that Ticket, and creates nothing", async ({
    page,
  }) => {
    // CVE-2099-0012 is the CVE of SNTL-12, and asmith sees the 32 Tickets of
    // the dataset (Tickets). Sentinel refuses a Ticket with that CVE with 409
    // TICKET_CVE_CONFLICT, which names SNTL-12, and creates nothing
    // (Sentinel docs/features/tickets/tickets.md, CVE Resolution Behavior;
    // Create Ticket).
    await signIn(page, "asmith");
    // Once the rows and the counts of the views have arrived, which show
    // behind the dialog in the reference.
    await expect(identifiers(page)).toHaveCount(10);
    await expectViewCounts(page);
    const dialog = await openCreate(page);
    const cve = cveField(dialog);
    await cve.fill("CVE-2099-0012");
    const refused = page.waitForResponse(
      (response) =>
        response.request().method() === "POST" &&
        new URL(response.url()).pathname === "/api/v1/tickets",
    );

    await submitButton(dialog).click();

    const response = await refused;
    expect(response.status()).toBe(409);
    expect(await response.json()).toMatchObject({
      code: "TICKET_CVE_CONFLICT",
      existing_ticket_id: "SNTL-12",
    });
    await expect(cve).toHaveAccessibleDescription(
      "CVE-2099-0012 is already the CVE of SNTL-12.",
    );
    await expect(
      announced(page, "CVE ID: CVE-2099-0012 is already the CVE of SNTL-12."),
    ).toBeAttached();
    await expect(submitButton(dialog)).toBeFocused();
    await expect(cve).toHaveValue("CVE-2099-0012");
    await expect(
      dialog.getByRole("link", { name: "SNTL-12", exact: true }),
    ).toHaveAttribute("href", "/tickets/SNTL-12");
    expect(await totalOf(page, "per_page=1")).toBe(32);
    await expectAccessible(page);
    await pointerAway(page);
    await expectScreenshot(page, "ticket-list-create-conflict.png");
  });

  test("offers a restricted analyst Create Ticket without Confidential, saying that the Ticket opens assigned to them", async ({
    page,
  }) => {
    // cwhite holds create_ticket without manage_confidentiality, and can be
    // the assignee of the Tickets that are not confidential (Users; Sentinel
    // docs/features/identity/rbac.md, Business Rule 10).
    await signIn(page, "cwhite");

    const dialog = await openCreate(page);

    await expect(
      dialog.getByText(OPENS_ASSIGNED, { exact: true }),
    ).toBeVisible();
    await expect(titleField(dialog)).toBeFocused();
    await expect(severitySelect(dialog, "Not set")).toBeEnabled();
    await expect(confidentialBox(dialog)).toHaveCount(0);
    await expectAccessible(page);

    // Without input, Escape closes it at once.
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(createButton(page)).toBeFocused();
  });

  test("shows a user without create_ticket no Create Ticket", async ({
    page,
  }) => {
    // dbrown holds no role, so no capability, and sees the 29 Tickets that
    // are not confidential and SNTL-18, as a maintainer of its package
    // (Users; Tickets; Packages, Tracks, and Maintainers).
    await signIn(page, "dbrown");

    // Once the rows and the heading row with the attention summary show.
    await expect(identifiers(page)).toHaveCount(20);
    await expectAttentionCounts(page, false);
    await expect(
      page.getByRole("button", { name: "Create Ticket" }),
    ).toHaveCount(0);
  });

  test(
    "creates a Ticket without a CVE with its title, its description, and its severity, whose screen then opens with them, assigned to the analyst in Analysis, and which the All view finds by its title, which its row shows",
    { tag: "@changes-data" },
    async ({ page }) => {
      // A Ticket of this test's own, which it finds by its identifier and by
      // its title, which no other Ticket holds. An analyst who creates a
      // Ticket becomes its assignee, and it starts in Analysis (Sentinel
      // docs/features/tickets/tickets.md, Manual Creation). It adds to the
      // counts of the views of every user, such as All, Analysis, and
      // Assigned to me of asmith, and moves the rows of the lists; as for the
      // Tickets that the tests of ticket.spec.ts create, no other test of
      // this project reads a count or a position in a list: those that do
      // are read-only, in the project that runs first.
      const title =
        "Fictional out-of-bounds read reported by a fictional partner";
      const description =
        "Reported by a fictional partner on a fictional mailing list.";
      await signIn(page, "asmith");
      const dialog = await openCreate(page);
      await titleField(dialog).fill(title);
      await descriptionField(dialog).fill(description);
      await chooseSeverity(page, dialog, "Not set", "Medium");

      await submitButton(dialog).click();

      const ticketId = await openedTicket(page);
      await expect(await headingValue(page, "Status")).toHaveText("Analysis");
      await expect(await headingValue(page, "Severity")).toHaveText("Medium");
      // Its title and its description, in the first part of Overview, which
      // its title names.
      await expect(
        page
          .getByRole("region", { name: title, exact: true })
          .getByText(description, { exact: true }),
      ).toBeVisible();
      await expect(
        page
          .getByRole("region", { name: "CVE", exact: true })
          .getByText("No CVE.", { exact: true }),
      ).toBeVisible();
      await expect(await detail(page, "Assignee")).toHaveText("Alice Smith");
      await expectAccessible(page);

      // Its audit log records the title and the description as typed.
      await page.goto(`/tickets/${ticketId}/audit-log?kind=text`);
      await expect(
        auditEvent(
          page,
          `Alice Smith set the title of the Ticket to “${title}”`,
        ),
      ).toBeVisible();
      await expect(
        auditEvent(
          page,
          `Alice Smith set the description of the Ticket to “${description}”`,
        ),
      ).toBeVisible();
      await expectAccessible(page);

      // The search of the All view matches the Ticket's own title, which its
      // row shows.
      await page.goto("/tickets");
      const search = page.getByRole("searchbox", { name: "Search Tickets" });
      await search.fill(title);
      await search.press("Enter");

      await expect(page).toHaveURL(
        (url) =>
          url.pathname === "/tickets" &&
          url.searchParams.get("search") === title,
      );
      await expect(identifiers(page)).toHaveText([ticketId]);
      const row = table(page).getByRole("row", {
        name: new RegExp(`${ticketId}\\b`),
      });
      await expect(row).toContainText("Analysis");
      await expect(row).toContainText("Medium");
      await expect(row).toContainText("Alice Smith");
      await expect(titleCell(page, ticketId)).toHaveText(title);
    },
  );

  test(
    "creates a confidential Ticket with a CVE ID that Sentinel does not know, typed in lowercase between spaces, whose screen then opens confidential with the CVE, assigned to the analyst in Analysis",
    { tag: "@changes-data" },
    async ({ page }) => {
      // A Ticket of this test's own, which it finds by its identifier, with a
      // CVE ID that neither the dataset nor another test holds, of which
      // Sentinel creates a record (Sentinel
      // docs/features/platform/example-dataset.md, CVEs; Sentinel
      // docs/features/tickets/tickets.md, CVE Resolution Behavior). A CVE ID
      // needs no title, and asmith can be the assignee of a confidential
      // Ticket. It adds to the views of the users who see every Ticket,
      // Embargo included, which no other test of this project reads (above).
      const cveId = "CVE-2099-4242";
      await signIn(page, "asmith");
      const dialog = await openCreate(page);
      await cveField(dialog).fill(` ${cveId.toLowerCase()} `);
      await checkConfidential(dialog);
      await expect(
        dialog.getByText(OPENS_ASSIGNED, { exact: true }),
      ).toBeVisible();

      await submitButton(dialog).click();

      await openedTicket(page);
      await expect(
        page.getByRole("main").getByText("Confidential", { exact: true }),
      ).toBeVisible();
      await expect(await headingValue(page, "CVE")).toHaveText(cveId);
      await expect(
        page.getByRole("region", { name: cveId, exact: true }),
      ).toBeVisible();
      await expect(await headingValue(page, "Status")).toHaveText("Analysis");
      await expect(await detail(page, "Assignee")).toHaveText("Alice Smith");
    },
  );

  test(
    "creates a Ticket as a restricted analyst, whose screen then opens assigned to them in Analysis",
    { tag: "@changes-data" },
    async ({ page }) => {
      // A Ticket of this test's own, which it finds by its identifier, with a
      // title alone. cwhite, who is not a bot account, can be the assignee of
      // a Ticket that is not confidential, so becomes its assignee (Users;
      // Sentinel docs/features/tickets/tickets.md, Manual Creation). It adds
      // to the views of every user, such as Assigned to me of cwhite, which
      // no other test of this project reads (above).
      await signIn(page, "cwhite");
      const dialog = await openCreate(page);
      await titleField(dialog).fill(
        "Fictional privilege escalation in fictional-cron",
      );

      await submitButton(dialog).click();

      await openedTicket(page);
      await expect(await headingValue(page, "Status")).toHaveText("Analysis");
      await expect(await detail(page, "Assignee")).toHaveText("Carol White");
    },
  );
});
