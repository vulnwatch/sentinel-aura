import { describe, expect, test, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import "../../styles.css";
import type { TicketSummary } from "../../api/generated/model";
import { formatDateTime } from "../../components/date-time";
import { PREVIEW_DELAY_MS } from "../../components/user-preview";
import {
  directoryUserResponse,
  errorResponse,
  fictionalTicket,
  requestsTo,
  ticketPage,
} from "../../test-api";
import { focusSettledFrames } from "../../test-frames";
import { pointerAwayFrom } from "../../test-pointer";
import { announcements } from "../../test-announcements";
import {
  ALL_PAGE,
  ANALYST,
  ancestorOf,
  createButton,
  createDialog,
  CREATOR,
  EMBARGO_ANALYST,
  frameOf,
  openCreate,
  prepareEachTest,
  queriesOf,
  renderApp,
  returnToForeground,
  ROW,
  type Screen,
  stubTickets,
  tableOf,
} from "./test-support";

// The table of the Ticket list (src/routes/tickets/table.tsx;
// docs/screens/ticket-list.md), at the browser's default text size, in the
// light theme.

prepareEachTest();

const DAY = 24 * 60 * 60 * 1000;

// The provenance of a priority override, which Sentinel states exactly when an
// override is set (Sentinel docs/features/tickets/ticket-priority.md,
// Persistence and Effective Priority): the user who set it and when.
const OVERRIDE_BY: NonNullable<TicketSummary["priority_override_by"]> = {
  id: "00000000-0000-0000-0000-000000000003",
  username: "asmith",
  full_name: "Alice Smith",
  active: true,
  bot: false,
  avatar_url: null,
};
const OVERRIDE_AT = "2099-10-09T15:05:09Z";

// Create Ticket of the empty state, inside the frame of the table.
function emptyStateCreate(screen: Screen) {
  return page
    .elementLocator(frameOf(screen))
    .getByRole("button", { name: "Create Ticket", exact: true });
}

// Search all Tickets and Clear filters of the empty state, inside the frame
// of the table.
function searchAll(screen: Screen) {
  return page
    .elementLocator(frameOf(screen))
    .getByRole("link", { name: "Search all Tickets" });
}
function emptyStateClear(screen: Screen) {
  return page
    .elementLocator(frameOf(screen))
    .getByRole("button", { name: "Clear filters" });
}

// The list answers without Tickets in every view but All, and with one
// Ticket in the All view, which has no filter of a view.
function noneButInAll(query: URLSearchParams) {
  return query.has("status") || query.has("is_confidential")
    ? ticketPage([])
    : ticketPage([ROW]);
}

describe("the table", () => {
  // The names of the columns that every view shows first.
  const FIRST = ["Ticket", "CVE", "Title", "Packages"];
  const SORTED = "Priority";

  test.each([
    ["New", "?view=new", [...FIRST, "Severity", SORTED, "Deadline"]],
    [
      "Unassigned",
      "?view=unassigned",
      [...FIRST, "Status", "Severity", SORTED, "Deadline"],
    ],
    [
      "Analysis",
      "?view=analysis",
      [...FIRST, "Severity", SORTED, "Deadline", "Assignee"],
    ],
    [
      "Analyzed",
      "?view=analyzed",
      [...FIRST, "Severity", SORTED, "Deadline", "Assignee"],
    ],
    [
      "All",
      "",
      [
        ...FIRST,
        "Status",
        "Severity",
        "Priority",
        "Deadline",
        "Assignee",
        "Last modified",
      ],
    ],
    [
      "Assigned to me",
      "?view=assigned-to-me",
      [...FIRST, "Status", "Severity", SORTED, "Deadline"],
    ],
  ])(
    "shows in %s the columns whose value the view does not fix",
    async (_, search, names) => {
      stubTickets();
      const { screen } = await renderApp(`/tickets${search}`);
      const headers = tableOf(screen).getByRole("columnheader");

      await expect.element(headers.first()).toBeVisible();
      expect(headers.elements()).toHaveLength(names.length);
      for (const [index, name] of names.entries()) {
        await expect.element(headers.nth(index)).toHaveAccessibleName(name);
      }
    },
  );

  test("shows in Embargo the columns of its embargoes, its Coordinated Release Date marked as sorted in ascending order", async () => {
    stubTickets({ user: EMBARGO_ANALYST });
    const { screen } = await renderApp("/tickets?view=embargo");
    const headers = tableOf(screen).getByRole("columnheader");
    const names = [
      ...FIRST,
      "Status",
      "Coordinated Release Date",
      "Deadline",
      "Assignee",
    ];

    await expect.element(headers.first()).toBeVisible();
    expect(headers.elements()).toHaveLength(names.length);
    for (const [index, name] of names.entries()) {
      await expect.element(headers.nth(index)).toHaveAccessibleName(name);
    }
    const sorted = tableOf(screen).getByRole("columnheader", {
      name: "Coordinated Release Date",
    });
    await expect.element(sorted).toHaveAttribute("aria-sort", "ascending");
    const marked = headers
      .elements()
      .filter((cell) => cell.querySelector("svg") !== null);
    expect(marked).toHaveLength(1);
    expect(marked[0]).toBe(sorted.element());
  });

  test("shows in Embargo the Coordinated Release Date of a Ticket as a date and time, and an absent one as Not set", async () => {
    const created = new Date(2026, 10, 11, 14, 0);
    const release = new Date(2026, 10, 21, 14, 0);
    // The due dates divide the 10 days from the creation to the Coordinated
    // Release Date, and the QA and release due dates are that date (Sentinel
    // docs/features/tickets/ticket-deadlines.md, Coordinated Release Window).
    const due = (days: number) =>
      new Date(created.getTime() + days * DAY).toISOString();
    stubTickets({
      user: EMBARGO_ANALYST,
      list: () =>
        ticketPage([
          fictionalTicket({
            ticket_id: "SNTL-27",
            status: "analyzed",
            is_confidential: true,
            coordinated_release_at: release.toISOString(),
            created_at: created.toISOString(),
            updated_at: created.toISOString(),
            triage_due_at: due(1),
            submission_due_at: due(6),
            um_due_at: due(7),
            qa_due_at: release.toISOString(),
            release_due_at: release.toISOString(),
            // In QA on the track of its package.
            current_phase: "qa",
            package_names: ["fictional-bind"],
          }),
          fictionalTicket({ ticket_id: "SNTL-19", is_confidential: true }),
        ]),
    });
    const { screen } = await renderApp("/tickets?view=embargo");
    const rows = tableOf(screen).getByRole("row");
    const cells = (index: number) =>
      rows
        .nth(index)
        .getByRole("gridcell")
        .elements()
        .map((cell) => cell.textContent);

    await expect.element(rows.nth(2)).toBeVisible();
    // CVE, Title, Packages, Status, then the date.
    expect(cells(1).slice(3, 5)).toEqual(["Analyzed", "21 Nov 2026, 14:00"]);
    await expect
      .element(rows.nth(1).getByText("21 Nov 2026, 14:00"))
      .toHaveAttribute("datetime", release.toISOString());
    expect(cells(2)[4]).toBe("–Not set");
  });

  test.each([
    ["a queue by priority", "?view=new", "Priority"],
    ["the All view by last modification", "", "Last modified"],
  ])("marks %s as sorted in descending order", async (_, search, column) => {
    stubTickets();
    const { screen } = await renderApp(`/tickets${search}`);
    const header = tableOf(screen).getByRole("columnheader", {
      name: column,
    });

    await expect.element(header).toHaveAttribute("aria-sort", "descending");
    expect(header.element().querySelector("svg")).not.toBeNull();
    expect(
      tableOf(screen)
        .getByRole("columnheader")
        .elements()
        .filter((cell) => cell.querySelector("svg") !== null),
    ).toHaveLength(1);
  });

  test("shows the values of a Ticket in its row, with the CVE ID as text, and links to the Ticket and to its assignee alone", async () => {
    const updated = new Date(2026, 9, 9, 14, 5, 9);
    const ticket: TicketSummary = fictionalTicket({
      ticket_id: "SNTL-18",
      status: "analysis",
      severity: "critical",
      // An override of the automatic P2 of a Critical severity with a
      // likely exploitation (Sentinel docs/features/tickets/ticket-priority.md,
      // Decision Table; Automatic Priority Basis).
      priority: "p1",
      priority_override: "p1",
      priority_override_by: OVERRIDE_BY,
      priority_override_at: OVERRIDE_AT,
      priority_automatic_basis: {
        severity: "critical",
        exploitation: "likely",
        evidence: [{ kind: "ssvc_exploitation", value: "poc" }],
      },
      is_confidential: true,
      assignee: {
        id: "00000000-0000-0000-0000-000000000003",
        username: "asmith",
        full_name: "Alice Smith",
        active: true,
        bot: false,
        avatar_url: null,
      },
      cve: {
        cve_id: "CVE-2099-0018",
        title: "Fictional authentication bypass",
        cna: null,
      },
      triage_due_at: new Date(Date.now() + 3.5 * DAY).toISOString(),
      package_names: ["fictional-curl", "fictional-libcurl4"],
      updated_at: updated.toISOString(),
    });
    stubTickets({ list: () => ticketPage([ticket]) });
    const { screen } = await renderApp("/tickets");
    const row = tableOf(screen).getByRole("row").nth(1);

    await expect
      .element(row.getByRole("rowheader"))
      .toHaveTextContent("SNTL-18");
    await expect
      .element(row.getByRole("link", { name: "SNTL-18" }))
      .toHaveAttribute("href", "/tickets/SNTL-18");
    expect(
      getComputedStyle(row.getByRole("link", { name: "SNTL-18" }).element())
        .fontWeight,
    ).toBe("500");
    await expect
      .element(row.getByRole("img", { name: "Confidential" }))
      .toBeVisible();
    // A CVE has no screen of its own, and its address leads to the Ticket
    // to which the row already links (docs/screen-map.md, Links Between
    // Areas); the assignee links to the user's page.
    expect(row.getByRole("link").elements()).toEqual([
      row.getByRole("link", { name: "SNTL-18" }).element(),
      row.getByRole("link", { name: "Alice Smith", exact: true }).element(),
    ]);
    const cve = row.getByText("CVE-2099-0018", { exact: true });
    await expect.element(cve).toBeVisible();
    // At the weight of the text of a row, as an identifier that is not a
    // link (docs/design-system.md, Type Scale).
    expect(getComputedStyle(cve.element()).fontWeight).toBe("400");
    expect(
      row
        .getByRole("gridcell")
        .elements()
        .map((cell) => cell.textContent),
    ).toEqual([
      "CVE-2099-0018",
      "Fictional authentication bypass",
      "fictional-curl+1",
      "Analysis",
      "Critical",
      "P1",
      "Triage 3dTriage due in 3 days",
      "Alice Smith",
      "9 Oct 2026, 14:05",
    ]);
  });

  test("explains the priority of a row from its fields, opened from the keyboard in the table", async () => {
    stubTickets({
      list: () =>
        ticketPage([
          // An override of P3 over the automatic P1 of a High severity with
          // an active exploitation (Sentinel
          // docs/features/tickets/ticket-priority.md, Decision Table;
          // Automatic Priority Basis).
          fictionalTicket({
            ticket_id: "SNTL-13",
            priority: "p3",
            priority_automatic: "p1",
            priority_override: "p3",
            priority_override_by: OVERRIDE_BY,
            priority_override_at: OVERRIDE_AT,
            priority_automatic_basis: {
              severity: "high",
              exploitation: "active",
              evidence: [{ kind: "ssvc_exploitation", value: "active" }],
            },
          }),
          fictionalTicket({ ticket_id: "SNTL-12" }),
          fictionalTicket({ ticket_id: "SNTL-11" }),
        ]),
    });
    const { screen } = await renderApp("/tickets");
    const row = tableOf(screen).getByRole("row").nth(1);
    const priority = row.getByRole("button", {
      name: "P3, override",
      exact: true,
    });
    await expect.element(priority).toBeVisible();
    // In every row, the first, the last, and one between, the whole cell is
    // the button (docs/design-system.md, Priority, Explanation), so that the
    // cell, which takes the focus in turn as the arrow keys move in the
    // table, holds no smaller target beside it.
    for (const index of [1, 2, 3]) {
      const button = tableOf(screen)
        .getByRole("row")
        .nth(index)
        .getByRole("button", { name: /^P/ })
        .element();
      const area = button.getBoundingClientRect();
      const cell = ancestorOf(
        button,
        (element) => element.getAttribute("role") === "gridcell",
      ).getBoundingClientRect();
      expect([
        area.left <= cell.left,
        area.top <= cell.top,
        area.right >= cell.right,
        area.bottom >= cell.bottom,
      ]).toEqual([true, true, true, true]);
    }
    // The button of the last row does not reach past the table, which would
    // make it scroll vertically within its frame (docs/design-system.md,
    // Tables).
    const scroller = ancestorOf(
      tableOf(screen).element(),
      (element) => getComputedStyle(element).overflowX === "auto",
    );
    expect(scroller.scrollHeight).toBe(scroller.clientHeight);
    // From the cell of the severity, before it, as the arrow keys move in the
    // table.
    await row.getByRole("gridcell", { name: "High", exact: true }).click();
    await userEvent.keyboard("{ArrowRight}");
    await expect.element(priority).toHaveFocus();

    await userEvent.keyboard("{Enter}");

    const dialog = page.getByRole("dialog", { name: "P3, override" });
    await expect.element(dialog).toHaveFocus();
    await expect
      .element(dialog.getByRole("heading", { level: 3 }).first())
      .toHaveTextContent("Automatic priority");
    await expect
      .element(dialog.getByRole("listitem"))
      .toHaveTextContent("SSVC exploitation Active");
    // Who set the override and when, from the fields of the row.
    expect(dialog.element().textContent).toContain(
      "Override set byAlice SmithOverride set on",
    );
    await expect
      .element(dialog.getByText(formatDateTime(OVERRIDE_AT), { exact: true }))
      .toHaveAttribute("datetime", OVERRIDE_AT);
    await userEvent.keyboard("{Escape}");
    await expect.element(priority).toHaveFocus();
  });

  test("makes the assignee of a row a link to the user's page with the preview of the user, from Get User by the assignee's id, which the keyboard focus in the table shows too", async () => {
    const { spy } = stubTickets({
      list: () =>
        ticketPage([
          fictionalTicket({
            ticket_id: "SNTL-18",
            status: "analysis",
            assignee: OVERRIDE_BY,
          }),
        ]),
      directoryUser: (user) =>
        user === OVERRIDE_BY.id
          ? directoryUserResponse({
              ...OVERRIDE_BY,
              email: "alice.smith@example.com",
              roles: ["admin"],
            })
          : errorResponse(404, "USER_NOT_FOUND"),
    });
    const { screen } = await renderApp("/tickets");
    const row = tableOf(screen).getByRole("row").nth(1);
    const assignee = row.getByRole("link", {
      name: "Alice Smith",
      exact: true,
    });
    await expect.element(assignee).toHaveAttribute("href", "/users/asmith");
    // React Aria shows a preview on hover only once the user works with a
    // pointer, as a click shows, here on the cell of the last modification,
    // after the assignee.
    const last = row.getByRole("gridcell").last();
    await last.click();
    // The delay of the preview passes on a fake clock that the test moves,
    // and the read of the preview on the clock of the page.
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    await assignee.hover();
    vi.advanceTimersByTime(PREVIEW_DELAY_MS);
    vi.useRealTimers();

    const preview = page.getByRole("dialog", {
      name: "Alice Smith",
      exact: true,
    });
    await expect
      .element(preview.getByText("Admin", { exact: true }))
      .toBeVisible();
    expect(requestsTo(spy, `/api/v1/users/${OVERRIDE_BY.id}`)).toBe(1);
    await userEvent.keyboard("{Escape}");
    await expect.element(preview).not.toBeInTheDocument();

    // From the cell of the last modification, after it, as the arrow keys
    // move in the table.
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    await last.click();
    await userEvent.keyboard("{ArrowLeft}");
    await expect.element(assignee).toHaveFocus();
    vi.advanceTimersByTime(PREVIEW_DELAY_MS);
    vi.useRealTimers();

    await expect
      .element(preview.getByText("Admin", { exact: true }))
      .toBeVisible();
    expect(requestsTo(spy, `/api/v1/users/${OVERRIDE_BY.id}`)).toBe(2);
  });

  test("moves the focus to the heading when a read removes the row whose open explanation holds it", async () => {
    const { stub } = stubTickets();
    const { screen } = await renderApp("/tickets");
    await tableOf(screen)
      .getByRole("row")
      .nth(1)
      .getByRole("button", { name: "P2", exact: true })
      .click();
    const dialog = page.getByRole("dialog", { name: "P2, automatic" });
    await expect.element(dialog).toHaveFocus();
    stub.list = () => ticketPage([]);

    await returnToForeground();

    await expect.element(dialog).not.toBeInTheDocument();
    const heading = screen.getByRole("heading", { level: 1, name: "Tickets" });
    await expect.element(heading).toHaveFocus();
    // The focus stays there once it has settled.
    await focusSettledFrames();
    expect(document.activeElement).toBe(heading.element());
  });

  test("shows a Ticket without a CVE, a title, packages, or an assignee with absent values", async () => {
    stubTickets({
      list: () =>
        ticketPage([
          // Without a CVE, the automatic priority of a High severity has
          // no exploitation evidence (Sentinel
          // docs/features/tickets/ticket-priority.md, Automatic Priority
          // Basis).
          fictionalTicket({
            ticket_id: "SNTL-21",
            cve: null,
            priority: "p3",
            priority_automatic: "p3",
            priority_automatic_basis: {
              severity: "high",
              exploitation: "unknown",
              evidence: [],
            },
          }),
          fictionalTicket({
            ticket_id: "SNTL-6",
            cve: {
              cve_id: "CVE-2099-0006",
              title: null,
              cna: null,
            },
          }),
        ]),
    });
    const { screen } = await renderApp("/tickets");
    const rows = tableOf(screen).getByRole("row");
    const cells = (index: number) =>
      rows
        .nth(index)
        .getByRole("gridcell")
        .elements()
        .map((cell) => cell.textContent);

    await expect.element(rows.nth(2)).toBeVisible();
    expect(cells(1).slice(0, 3)).toEqual(["–Not set", "–Not set", "–Not set"]);
    expect(cells(1)[7]).toBe("Unassigned");
    expect(cells(2).slice(0, 2)).toEqual(["CVE-2099-0006", "–Not set"]);
  });

  test("shows as the title the Ticket's own title, otherwise the title of its CVE, or an absent value without either", async () => {
    const own = "Fictional heap overflow in fictional-lz4";
    const ofCve = "Fictional buffer overflow in fictional-curl";
    const cve = (cveId: string) => ({ cve_id: cveId, title: ofCve, cna: null });
    stubTickets({
      list: () =>
        ticketPage([
          fictionalTicket({
            ticket_id: "SNTL-34",
            title: own,
            cve: cve("CVE-2099-0034"),
          }),
          fictionalTicket({
            ticket_id: "SNTL-33",
            title: null,
            cve: cve("CVE-2099-0033"),
          }),
          fictionalTicket({ ticket_id: "SNTL-32", title: own, cve: null }),
          fictionalTicket({ ticket_id: "SNTL-31", title: null, cve: null }),
        ]),
    });
    const { screen } = await renderApp("/tickets");
    const rows = tableOf(screen).getByRole("row");
    const cells = (index: number) =>
      rows
        .nth(index)
        .getByRole("gridcell")
        .elements()
        .map((cell) => cell.textContent);

    await expect.element(rows.nth(4)).toBeVisible();
    expect([1, 2, 3, 4].map((index) => cells(index).slice(0, 2))).toEqual([
      ["CVE-2099-0034", own],
      ["CVE-2099-0033", ofCve],
      ["–Not set", own],
      ["–Not set", "–Not set"],
    ]);
  });

  test("offers Create Ticket in the All view without Tickets, not refined, to a user who holds create_ticket, as a secondary button inside the frame, which opens its dialog and takes the focus back once it closes", async () => {
    stubTickets({ user: CREATOR, list: () => ticketPage([]) });
    const { screen } = await renderApp("/tickets");
    await expect
      .element(screen.getByText("No Tickets in this view.", { exact: true }))
      .toBeVisible();
    const button = emptyStateCreate(screen);
    await expect.element(button).toBeVisible();
    // The one of the heading row, and the one of the empty state.
    expect(
      screen
        .getByRole("main")
        .getByRole("button", { name: "Create Ticket", exact: true })
        .elements(),
    ).toHaveLength(2);
    // secondary: surface, with fg and a border-strong boundary
    // (docs/design-system.md, Buttons and Links).
    await pointerAwayFrom(button);
    const style = getComputedStyle(button.element());
    expect([style.backgroundColor, style.color, style.borderTopWidth]).toEqual([
      "rgb(255, 255, 255)",
      "rgb(31, 35, 40)",
      "1px",
    ]);

    const dialog = await openCreate(screen, button);
    await userEvent.keyboard("{Escape}");

    await expect.element(dialog).not.toBeInTheDocument();
    await expect.element(button).toHaveFocus();
  });

  test("moves the focus from Create Ticket of the empty state to the heading when a read of the signed-in user takes create_ticket away", async () => {
    const { stub } = stubTickets({ user: CREATOR, list: () => ticketPage([]) });
    const { screen } = await renderApp("/tickets");
    const button = emptyStateCreate(screen);
    await expect.element(button).toBeVisible();
    button.element().focus();
    await expect.element(button).toHaveFocus();

    stub.user = ANALYST;
    await returnToForeground();

    await expect.element(button).not.toBeInTheDocument();
    await expect
      .element(screen.getByText("No Tickets in this view.", { exact: true }))
      .toBeVisible();
    await expect
      .element(screen.getByRole("heading", { level: 1, name: "Tickets" }))
      .toHaveFocus();
  });

  test.each([
    [
      "in another view without Tickets",
      CREATOR,
      "/tickets?view=new",
      () => ticketPage([]),
      "No Tickets in this view.",
    ],
    [
      "in the All view that the user refined without Tickets that match",
      CREATOR,
      "/tickets?search=curl",
      () => ticketPage([]),
      "No Tickets in this view match the search.",
    ],
    [
      "on a page beyond the last of the All view",
      CREATOR,
      "/tickets?page=3",
      () => ticketPage([], { total: 3, page: 3 }),
      "There are no Tickets on this page.",
    ],
    [
      "to a user who does not hold create_ticket, in the All view without Tickets",
      ANALYST,
      "/tickets",
      () => ticketPage([]),
      "No Tickets in this view.",
    ],
  ])(
    "offers no Create Ticket in the empty state %s",
    async (_, user, path, list, message) => {
      stubTickets({ user, list });
      const { screen } = await renderApp(path);

      await expect
        .element(screen.getByText(message, { exact: true }))
        .toBeVisible();
      expect(emptyStateCreate(screen).query()).toBeNull();
      expect(createDialog(screen).query()).toBeNull();
      if (user === CREATOR) {
        await expect.element(createButton(screen)).toBeVisible();
      }
    },
  );

  test("cuts a long title with an ellipsis, gives it at least 100 px, and scrolls within its frame in a narrow window", async () => {
    await page.viewport(800, 700);
    const title = `Fictional ${"very long ".repeat(30)}title`;
    stubTickets({
      list: () =>
        ticketPage([
          fictionalTicket({
            cve: {
              cve_id: "CVE-2099-0001",
              title,
              cna: null,
            },
          }),
        ]),
    });
    const { screen } = await renderApp("/tickets");
    const cell = tableOf(screen).getByRole("gridcell", { name: title });

    await expect.element(cell).toBeVisible();
    const text = cell.element().firstElementChild!;
    expect(text.scrollWidth).toBeGreaterThan(text.clientWidth);
    expect(getComputedStyle(text).textOverflow).toBe("ellipsis");
    expect(cell.element().getBoundingClientRect().width).toBeGreaterThanOrEqual(
      100,
    );
    const scroller = ancestorOf(
      tableOf(screen).element(),
      (element) => getComputedStyle(element).overflowX === "auto",
    );
    expect(scroller.scrollWidth).toBeGreaterThan(scroller.clientWidth);
    expect(frameOf(screen).contains(scroller)).toBe(true);
  });
});

describe("Search all Tickets", () => {
  const HEADING = { level: 1, name: "Tickets" } as const;
  const MATCH_SEARCH = "No Tickets in this view match the search.";
  const MATCH_FILTERS = "No Tickets in this view match the filters.";

  const VIEWS = [
    ["New", "view=new"],
    ["Unassigned", "view=unassigned"],
    ["Analysis", "view=analysis"],
    ["Analyzed", "view=analyzed"],
    ["Assigned to me", "view=assigned-to-me"],
    ["Embargo", "view=embargo"],
  ] as const;
  const REFINEMENTS = [
    ["a search alone", "search=fictional%20curl", MATCH_SEARCH],
    [
      "a search and filters",
      "search=fictional%20curl&severity=high&priority=p1",
      MATCH_FILTERS,
    ],
  ] as const;

  test.each(
    VIEWS.flatMap(([name, view]) =>
      REFINEMENTS.map(
        ([refined, refinement, message]) =>
          [name, refined, `${view}&${refinement}`, message] as const,
      ),
    ),
  )(
    "shows in %s, which %s leaves without Tickets, before Clear filters, as a secondary button to the All view with the search alone",
    async (_, _refined, search, message) => {
      stubTickets({ user: EMBARGO_ANALYST, list: noneButInAll });
      const { screen } = await renderApp(`/tickets?${search}`);
      const link = searchAll(screen);

      await expect
        .element(screen.getByText(message, { exact: true }))
        .toBeVisible();
      await expect
        .element(link)
        .toHaveAttribute("href", "/tickets?search=fictional+curl");
      const clear = emptyStateClear(screen);
      await expect.element(clear).toBeVisible();
      // secondary: surface, with fg and a border-strong boundary
      // (docs/design-system.md, Buttons and Links).
      await pointerAwayFrom(link);
      const style = getComputedStyle(link.element());
      expect([
        style.backgroundColor,
        style.color,
        style.borderTopWidth,
      ]).toEqual(["rgb(255, 255, 255)", "rgb(31, 35, 40)", "1px"]);
      // Search all Tickets first, then Clear filters, 8 px apart.
      const first = link.element().getBoundingClientRect();
      const second = clear.element().getBoundingClientRect();
      expect(second.top).toBeCloseTo(first.top, 1);
      expect(second.left - first.right).toBeCloseTo(8, 1);
    },
  );

  test.each([
    [
      "in the All view that a search leaves without Tickets",
      "/tickets?search=curl",
      MATCH_SEARCH,
    ],
    [
      "in the All view that a search and filters leave without Tickets",
      "/tickets?search=curl&severity=high",
      MATCH_FILTERS,
    ],
    [
      "in a view that filters alone leave without Tickets",
      "/tickets?view=new&severity=high",
      MATCH_FILTERS,
    ],
    [
      "in a view without Tickets that the user did not refine",
      "/tickets?view=new",
      "No Tickets in this view.",
    ],
  ])("offers no Search all Tickets %s", async (_, path, message) => {
    stubTickets({ list: () => ticketPage([]) });
    const { screen } = await renderApp(path);

    await expect
      .element(screen.getByText(message, { exact: true }))
      .toBeVisible();
    expect(searchAll(screen).query()).toBeNull();
  });

  test("offers no Search all Tickets on a page beyond the last of a view that a search refines", async () => {
    stubTickets({ list: () => ticketPage([], { total: 3, page: 3 }) });
    const { screen } = await renderApp("/tickets?view=new&search=curl&page=3");

    await expect
      .element(screen.getByText("There are no Tickets on this page."))
      .toBeVisible();
    expect(searchAll(screen).query()).toBeNull();
  });

  test("opens the All view with the search alone, as a new entry of the history, announced, with the focus on the heading; back returns", async () => {
    const { spy } = stubTickets({ list: noneButInAll });
    const searched =
      "/tickets?view=new&search=curl&severity=high&sort=deadline&order=desc&page=2";
    const { router, screen } = await renderApp(searched);
    const link = searchAll(screen);
    await expect.element(link).toBeVisible();
    link.element().focus();

    await userEvent.keyboard("{Enter}");

    await expect
      .element(tableOf(screen).getByRole("rowheader", { name: "SNTL-1" }))
      .toBeVisible();
    expect(router.state.location.href).toBe("/tickets?search=curl");
    expect(queriesOf(spy, "list").at(-1)).toBe(`search=curl&${ALL_PAGE}`);
    await expect
      .element(screen.getByRole("tab", { name: /^All/ }))
      .toHaveAttribute("aria-selected", "true");
    await expect
      .element(screen.getByRole("searchbox", { name: "Search Tickets" }))
      .toHaveValue("curl");
    await expect.poll(() => announcements()).toEqual(["1 Ticket"]);
    // The link left the page with the empty state.
    await expect.element(screen.getByRole("heading", HEADING)).toHaveFocus();

    router.history.back();

    await expect
      .element(screen.getByRole("link", { name: "Search all Tickets" }))
      .toBeVisible();
    expect(router.state.location.href).toBe(searched);
    await expect
      .element(screen.getByRole("tab", { name: /^New/ }))
      .toHaveAttribute("aria-selected", "true");
    await expect
      .element(
        screen.getByRole("tabpanel").getByText(MATCH_FILTERS, { exact: true }),
      )
      .toBeVisible();
  });

  test("leaves alone when the All view has no match either, and moves the focus to the heading", async () => {
    const { spy } = stubTickets({ list: () => ticketPage([]) });
    const { router, screen } = await renderApp("/tickets?view=new&search=curl");
    const link = searchAll(screen);
    await expect.element(link).toBeVisible();
    link.element().focus();

    await userEvent.keyboard("{Enter}");

    await expect
      .poll(() => queriesOf(spy, "list").at(-1))
      .toBe(`search=curl&${ALL_PAGE}`);
    await expect
      .element(screen.getByRole("link", { name: "Search all Tickets" }))
      .not.toBeInTheDocument();
    expect(router.state.location.href).toBe("/tickets?search=curl");
    await expect
      .element(screen.getByRole("tab", { name: /^All/ }))
      .toHaveAttribute("aria-selected", "true");
    await expect
      .element(
        screen.getByRole("tabpanel").getByText(MATCH_SEARCH, { exact: true }),
      )
      .toBeVisible();
    await expect.element(emptyStateClear(screen)).toBeVisible();
    await expect.poll(() => announcements()).toEqual([MATCH_SEARCH]);
    await expect.element(screen.getByRole("heading", HEADING)).toHaveFocus();
  });

  test("wraps Clear filters below Search all Tickets in a narrow window, both inside the frame", async () => {
    await page.viewport(320, 700);
    stubTickets({ list: () => ticketPage([]) });
    const { screen } = await renderApp("/tickets?view=new&search=curl");
    const link = searchAll(screen);
    const clear = emptyStateClear(screen);

    await expect.element(link).toBeVisible();
    await expect.element(clear).toBeVisible();
    const first = link.element().getBoundingClientRect();
    const second = clear.element().getBoundingClientRect();
    const frame = frameOf(screen).getBoundingClientRect();
    expect(second.top).toBeGreaterThanOrEqual(first.bottom);
    for (const action of [first, second]) {
      expect(action.left).toBeGreaterThanOrEqual(frame.left);
      expect(action.right).toBeLessThanOrEqual(frame.right);
    }
  });

  test("moves the focus to the heading when it leaves while its view and the empty state stay, such as when back removes the search", async () => {
    stubTickets({ list: () => ticketPage([]) });
    const { router, screen } = await renderApp(
      "/tickets?view=new&severity=high",
    );
    await expect
      .element(screen.getByText(MATCH_FILTERS, { exact: true }))
      .toBeVisible();
    router.history.push("/tickets?view=new&severity=high&search=curl");
    const link = searchAll(screen);
    await expect.element(link).toBeVisible();
    link.element().focus();
    await expect.element(link).toHaveFocus();

    router.history.back();

    await expect.element(link).not.toBeInTheDocument();
    await expect.element(emptyStateClear(screen)).toBeVisible();
    await expect.element(screen.getByRole("heading", HEADING)).toHaveFocus();
  });
});
