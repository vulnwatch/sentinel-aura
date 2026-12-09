import { createMemoryHistory } from "@tanstack/react-router";
import { describe, expect, test } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import "../styles.css";
import { App } from "../app";
import { createAppRouter } from "../router";
import { screenshot, type Screenshot } from "../test-screenshot";
import { errorResponse, fictionalTicket, ticketPage } from "../test-api";
import { pointerAwayFrom } from "../test-pointer";
import {
  ALL_PAGE,
  ancestorOf,
  ANALYST,
  ATTENTION,
  client,
  countOf,
  countQuery,
  createButton,
  CREATOR,
  EMBARGO,
  EMBARGO_ANALYST,
  EMBARGO_PAGE,
  expectSummary,
  expectTabs,
  EXPIRED,
  FILTERS,
  filtersOf,
  frameOf,
  later,
  openFilters,
  prepareEachTest,
  queriesOf,
  QUEUE_SORT,
  READER,
  renderApp,
  returnToForeground,
  ROW,
  type Screen,
  stubTickets,
  summaryOf,
  tableOf,
  tabsOf,
  toggle,
  TOTALS,
  UNLISTED_CAPABILITY,
  UNLISTED_ELIGIBILITY,
  withCapabilities,
  withEligibility,
} from "./tickets/test-support";
import {
  announcedAgain,
  announcementNode,
  announcements,
} from "../test-announcements";
import { nextFrames } from "../test-frames";

// The Ticket list (docs/screens/ticket-list.md), at the browser's default
// text size, in the light theme.

prepareEachTest();

// The reference of the errors of the tests (src/test-api.ts), as the
// announcer announces it after the message of the error.
const REFERENCE = "Reference: 01890a5d-ac96-774b-bcce-b302099a8057";

// The gap between two tabs: the right edge of one, the left edge of the next,
// and the middle of their height.
interface Gap {
  from: number;
  to: number;
  middle: number;
}

// The number of columns in border, the color of the line of a group of views
// in the light theme, along the middle of a gap of a screenshot of the tabs
// whose box is origin, away from the borders of the tabs.
function borderColumnsIn(
  picture: Screenshot,
  origin: DOMRect,
  { from, to, middle }: Gap,
): number {
  return Array.from({ length: Math.round(to - from) - 4 }, (_, offset) =>
    picture.at(from + 2 - origin.left + offset + 0.5, middle - origin.top),
  ).filter((color) => color === "#d8dee4").length;
}

// The box of an element, its top, right, bottom, and left, to the nearest
// pixel.
function boxOf(element: Element): number[] {
  const { top, right, bottom, left } = element.getBoundingClientRect();
  return [top, right, bottom, left].map(Math.round);
}

describe("Create Ticket", () => {
  test.each([
    ["shows to a user who holds create_ticket", CREATOR, true],
    ["does not show to a user who does not hold create_ticket", ANALYST, false],
    [
      "does not show to a user who holds a capability that the pinned contract does not list, without create_ticket",
      withCapabilities(ANALYST, [UNLISTED_CAPABILITY, "triage_ticket"]),
      false,
    ],
  ])("%s", async (_, user, shown) => {
    stubTickets({ user });
    const { screen } = await renderApp("/tickets");

    await expectSummary(screen);
    if (shown) {
      await expect.element(createButton(screen)).toBeVisible();
    } else {
      expect(createButton(screen).query()).toBeNull();
    }
  });

  test("is a primary button at the end of the heading row, which wraps to a row of its own, at its end, where the attention summary fills the row", async () => {
    stubTickets({ user: CREATOR });
    const { screen } = await renderApp("/tickets");
    await expectSummary(screen);
    const button = createButton(screen);
    await pointerAwayFrom(button);
    const boxes = () => ({
      button: button.element().getBoundingClientRect(),
      heading: screen
        .getByRole("heading", { level: 1, name: "Tickets" })
        .element()
        .getBoundingClientRect(),
      summary: summaryOf(screen).element().getBoundingClientRect(),
      frame: frameOf(screen).getBoundingClientRect(),
    });

    // primary: accent, with on-accent (docs/design-system.md, Buttons and
    // Links).
    const style = getComputedStyle(button.element());
    expect([style.backgroundColor, style.color]).toEqual([
      "rgb(9, 105, 218)",
      "rgb(255, 255, 255)",
    ]);
    // To within the rounding of a browser.
    const wide = boxes();
    expect(wide.button.right).toBeCloseTo(wide.frame.right, 0);
    expect(wide.button.top).toBeLessThan(wide.heading.bottom);
    expect(wide.button.bottom).toBeGreaterThan(wide.heading.top);
    expect(wide.button.left).toBeGreaterThan(wide.summary.right);

    await page.viewport(414, 896);

    await expect
      .poll(() => boxes().button.top)
      .toBeGreaterThanOrEqual(boxes().summary.bottom);
    const narrow = boxes();
    expect(narrow.button.right).toBeCloseTo(narrow.frame.right, 0);
  });

  test("leaves the heading row when a read of the signed-in user tells that the user no longer holds create_ticket, and returns when one tells that the user holds it", async () => {
    const { stub } = stubTickets({ user: CREATOR });
    const { screen } = await renderApp("/tickets");
    await expect.element(createButton(screen)).toBeVisible();

    stub.user = ANALYST;
    await returnToForeground();

    await expect.element(createButton(screen)).not.toBeInTheDocument();

    stub.user = CREATOR;
    await returnToForeground();

    await expect.element(createButton(screen)).toBeVisible();
  });

  test("moves the focus to the heading when a read of the signed-in user takes create_ticket away while it holds the focus", async () => {
    const { stub } = stubTickets({ user: CREATOR });
    const { screen } = await renderApp("/tickets");
    const button = createButton(screen);
    await expect.element(button).toBeVisible();
    button.element().focus();
    await expect.element(button).toHaveFocus();

    stub.user = ANALYST;
    await returnToForeground();

    await expect.element(button).not.toBeInTheDocument();
    await expect
      .element(screen.getByRole("heading", { level: 1, name: "Tickets" }))
      .toHaveFocus();
  });
});

describe("the views", () => {
  test("show to an analyst the heading and the six views, in their order, with their counts", async () => {
    stubTickets();
    const { screen } = await renderApp("/tickets?view=new");

    await expectTabs(screen, [
      "New 12",
      "Unassigned 1",
      "Analysis 5",
      "Analyzed 3",
      "All 1,250",
      "Assigned to me 4",
    ]);
    expect(document.title).toBe("Tickets – Sentinel");
    await expect
      .element(screen.getByRole("tab", { name: "New 12" }))
      .toHaveAttribute("aria-selected", "true");
    await expect
      .element(screen.getByRole("tabpanel", { name: "New 12" }))
      .toBeVisible();
  });

  test("show Assigned to me to a user who can be the assignee of the non-confidential Tickets alone", async () => {
    stubTickets({ user: withEligibility(READER, "non_confidential") });
    const { screen } = await renderApp("/tickets");

    await expectTabs(screen, [
      "New 12",
      "Unassigned 1",
      "Analysis 5",
      "Analyzed 3",
      "All 1,250",
      "Assigned to me 0",
    ]);
  });

  test.each([
    ["holds no role and can be the assignee of no Ticket", READER],
    [
      "holds the vulnerability_analyst role as a bot account, which can be the assignee of no Ticket",
      withEligibility({ data: { ...ANALYST.data, bot: true } }, "none"),
    ],
    [
      "has an assignment eligibility that the pinned contract does not list",
      withEligibility(ANALYST, UNLISTED_ELIGIBILITY),
    ],
  ])("show no Assigned to me to a user who %s", async (_, user) => {
    stubTickets({ user });
    const { screen } = await renderApp("/tickets");

    await expectTabs(screen, [
      "New 12",
      "Unassigned 1",
      "Analysis 5",
      "Analyzed 3",
      "All 1,250",
    ]);
    await expect
      .element(screen.getByRole("tab", { name: "All 1,250" }))
      .toHaveAttribute("aria-selected", "true");
  });

  test.each([
    [
      "an analyst who holds manage_confidentiality, after Assigned to me",
      EMBARGO_ANALYST,
      ["Assigned to me 4", "Embargo 3"],
    ],
    [
      "a user who holds manage_confidentiality with a capability that the pinned contract does not list",
      withCapabilities(ANALYST, [
        UNLISTED_CAPABILITY,
        "manage_confidentiality",
        "triage_ticket",
      ]),
      ["Assigned to me 4", "Embargo 3"],
    ],
    [
      "a bot account that holds manage_confidentiality and can be the assignee of no Ticket, after All",
      withEligibility(
        withCapabilities(
          { data: { ...ANALYST.data, bot: true } },
          EMBARGO_ANALYST.data.capabilities,
        ),
        "none",
      ),
      ["Embargo 3"],
    ],
  ])("show Embargo last to %s, with its count", async (_, user, last) => {
    const { spy } = stubTickets({ user });
    const { screen } = await renderApp("/tickets?view=new");

    await expectTabs(screen, [
      "New 12",
      "Unassigned 1",
      "Analysis 5",
      "Analyzed 3",
      "All 1,250",
      ...last,
    ]);
    await expect
      .element(screen.getByRole("tab", { name: "Embargo 3" }))
      .toHaveAttribute("href", "/tickets?view=embargo");
    expect(queriesOf(spy, "count")).toContain(countQuery(EMBARGO));
  });

  test.each([
    ["holds triage_ticket alone", ANALYST],
    [
      "holds a capability that the pinned contract does not list, without manage_confidentiality",
      withCapabilities(ANALYST, [UNLISTED_CAPABILITY, "triage_ticket"]),
    ],
  ])(
    "show no Embargo, and read no embargo, to a user who %s",
    async (_, user) => {
      const { spy } = stubTickets({ user });
      const { screen } = await renderApp("/tickets?view=new");

      await expectTabs(screen, [
        "New 12",
        "Unassigned 1",
        "Analysis 5",
        "Analyzed 3",
        "All 1,250",
        "Assigned to me 4",
      ]);
      await expectSummary(screen);
      expect(
        [...queriesOf(spy, "count"), ...queriesOf(spy, "list")].filter(
          (query) => query.includes("is_confidential"),
        ),
      ).toEqual([]);
    },
  );

  test("read Embargo with its filter, sorted by Coordinated Release Date in ascending order, and its page of 20", async () => {
    const { spy } = stubTickets({ user: EMBARGO_ANALYST });
    const { screen } = await renderApp("/tickets?view=embargo");

    await expect
      .poll(() => queriesOf(spy, "list"))
      .toEqual([`${EMBARGO}&${EMBARGO_PAGE}`]);
    await expect
      .element(screen.getByRole("tab", { name: "Embargo 3" }))
      .toHaveAttribute("aria-selected", "true");
  });

  test.each([
    ["New", "?view=new", `${FILTERS.New}&${QUEUE_SORT}`],
    ["Unassigned", "?view=unassigned", `${FILTERS.Unassigned}&${QUEUE_SORT}`],
    ["Analysis", "?view=analysis", `${FILTERS.Analysis}&${QUEUE_SORT}`],
    ["Analyzed", "?view=analyzed", `${FILTERS.Analyzed}&${QUEUE_SORT}`],
    ["All", "", "sort_by=updated_at"],
    [
      "Assigned to me",
      "?view=assigned-to-me",
      `${FILTERS["Assigned to me"]}&${QUEUE_SORT}`,
    ],
  ])(
    "read %s with its filters, its sorting, in descending order, and its page of 20",
    async (_, search, query) => {
      const { spy } = stubTickets();
      await renderApp(`/tickets${search}`);

      await expect
        .poll(() => queriesOf(spy, "list"))
        .toEqual([`${query}&sort_order=desc&page=1&per_page=20`]);
    },
  );

  test("count each view with its filters alone, from a read of one Ticket, whatever the user refined", async () => {
    const { spy } = stubTickets();
    const { screen } = await renderApp(
      "/tickets?view=analysis&search=curl&severity=high&sort=deadline&page=2",
    );
    await expectTabs(screen, [
      "New 12",
      "Unassigned 1",
      "Analysis 5",
      "Analyzed 3",
      "All 1,250",
      "Assigned to me 4",
    ]);

    // With the counts of the attention summary, once each.
    expect(queriesOf(spy, "count").toSorted()).toEqual(
      [...Object.values(FILTERS), ...Object.values(ATTENTION)]
        .map(countQuery)
        .toSorted(),
    );
  });

  test("show the label of a view alone while its count loads", async () => {
    const pending = later();
    stubTickets({
      count: (query) =>
        filtersOf(query) === FILTERS.Analysis
          ? pending.promise
          : countOf(query),
    });
    const { screen } = await renderApp("/tickets?view=new");

    await expect
      .element(screen.getByRole("tab", { name: "All 1,250" }))
      .toBeVisible();
    await expect
      .element(screen.getByRole("tab", { name: "Analysis", exact: true }))
      .toBeVisible();

    pending.resolve(ticketPage([], { total: 5, perPage: 1 }));
    await expect
      .element(screen.getByRole("tab", { name: "Analysis 5" }))
      .toBeVisible();
  });

  test("show a count as not available when its read fails, and read it again with the next read of the list, still not available until that read succeeds", async () => {
    const { stub, spy } = stubTickets({
      count: (query) =>
        filtersOf(query) === FILTERS.Analysis
          ? errorResponse(503, "DATABASE_UNAVAILABLE")
          : countOf(query),
    });
    const { screen } = await renderApp("/tickets?view=new");
    const analysis = screen.getByRole("tab", { name: /^Analysis/ });

    await expect
      .element(screen.getByRole("tab", { name: "Analysis Not available" }))
      .toBeVisible();
    expect(analysis.element().textContent).toBe("Analysis –Not available");
    // The read and its two retries (docs/behaviors.md, Retries and
    // Unconfirmed Changes).
    const analysisCounts = () =>
      queriesOf(spy, "count").filter(
        (query) => query === `${FILTERS.Analysis}&per_page=1`,
      ).length;
    expect(analysisCounts()).toBe(3);

    const pending = later();
    stub.count = (query) =>
      filtersOf(query) === FILTERS.Analysis ? pending.promise : countOf(query);
    await screen.getByRole("tab", { name: "Analyzed 3" }).click();

    await expect.poll(analysisCounts).toBe(4);
    await nextFrames();
    expect(analysis.element().textContent).toBe("Analysis –Not available");

    pending.resolve(ticketPage([], { total: 5, perPage: 1 }));
    await expect
      .element(screen.getByRole("tab", { name: "Analysis 5" }))
      .toBeVisible();
    expect(analysisCounts()).toBe(4);
  });

  test("open on a click, Enter, or Space, and not when the arrow keys move the focus", async () => {
    stubTickets();
    const { router, screen } = await renderApp("/tickets?view=new");
    await expectTabs(screen, [
      "New 12",
      "Unassigned 1",
      "Analysis 5",
      "Analyzed 3",
      "All 1,250",
      "Assigned to me 4",
    ]);

    await screen.getByRole("tab", { name: "Unassigned 1" }).click();
    await expect
      .element(screen.getByRole("tab", { name: "Unassigned 1" }))
      .toHaveAttribute("aria-selected", "true");
    expect(router.state.location.href).toBe("/tickets?view=unassigned");

    // The arrow keys cross the line that sets the views apart.
    await userEvent.keyboard("{ArrowRight}");
    const analysis = screen.getByRole("tab", { name: "Analysis 5" });
    await expect.element(analysis).toHaveFocus();
    expect(router.state.location.href).toBe("/tickets?view=unassigned");

    await userEvent.keyboard("{Enter}");
    await expect
      .poll(() => router.state.location.href)
      .toBe("/tickets?view=analysis");
    await expect.element(analysis).toHaveAttribute("aria-selected", "true");

    await userEvent.keyboard("{ArrowRight}");
    await userEvent.keyboard(" ");
    await expect
      .poll(() => router.state.location.href)
      .toBe("/tickets?view=analyzed");
    await expect
      .element(screen.getByRole("tab", { name: "Analyzed 3" }))
      .toHaveFocus();
    // Each view is an entry of the browser history.
    expect(router.history.length).toBe(4);
  });

  test("lead each to the first page of its view", async () => {
    stubTickets();
    const { screen } = await renderApp("/tickets?view=new&page=3");

    expect(
      tabsOf(screen)
        .elements()
        .map((tab) => tab.getAttribute("href")),
    ).toEqual([
      "/tickets?view=new",
      "/tickets?view=unassigned",
      "/tickets?view=analysis",
      "/tickets?view=analyzed",
      "/tickets",
      "/tickets?view=assigned-to-me",
    ]);
  });

  test.each([
    [
      "an analyst",
      ANALYST,
      [
        "New 12",
        "Unassigned 1",
        "Analysis 5",
        "Analyzed 3",
        "All 1,250",
        "Assigned to me 4",
      ],
    ],
    [
      "a user who is not shown Assigned to me",
      READER,
      ["New 12", "Unassigned 1", "Analysis 5", "Analyzed 3", "All 1,250"],
    ],
    [
      "a user who is shown Embargo",
      EMBARGO_ANALYST,
      [
        "New 12",
        "Unassigned 1",
        "Analysis 5",
        "Analyzed 3",
        "All 1,250",
        "Assigned to me 4",
        "Embargo 3",
      ],
    ],
  ])(
    "set New and Unassigned apart from the other views for %s, with a line before Analysis alone",
    async (_, user, names) => {
      stubTickets({ user });
      const { screen } = await renderApp("/tickets?view=new");
      // Once every count has arrived and the font has loaded, which widen
      // the tabs.
      await expectTabs(screen, names);
      await document.fonts.ready;
      const boxes = tabsOf(screen)
        .elements()
        .map((tab) => tab.getBoundingClientRect());
      // The gaps between the tabs, each after the tab of its index.
      const gaps = boxes.slice(1).map((box, index) => ({
        from: boxes[index]!.right,
        to: box.left,
        middle: box.top + box.height / 2,
      }));
      // Only the gap before Analysis, the third tab, holds the line.
      const lined = [...gaps.keys()].map((index) => index === 1);

      // 25 px between Unassigned and Analysis, around the line, and 8 px
      // between the other tabs.
      expect(gaps.map(({ from, to }) => Math.round(to - from))).toEqual(
        lined.map((line) => (line ? 25 : 8)),
      );
      // The columns of border within each gap, away from the borders of the
      // tabs: one for the line, none elsewhere.
      const tabs = screen.getByRole("tablist", { name: "Views" });
      const picture = await screenshot(tabs);
      const origin = tabs.element().getBoundingClientRect();
      expect(gaps.map((gap) => borderColumnsIn(picture, origin, gap))).toEqual(
        lined.map((line) => (line ? 1 : 0)),
      );
    },
  );

  test("leave the focus on the tab, and announce the number of Tickets of the view once it shows", async () => {
    const pending = later();
    stubTickets({
      list: (query) =>
        filtersOf(query) === FILTERS.Analysis
          ? pending.promise
          : ticketPage([ROW]),
    });
    const { screen } = await renderApp("/tickets?view=new");
    const status = screen.getByText("5 Tickets");
    // The list as the screen opens is not announced.
    await expect
      .element(tableOf(screen).getByRole("rowheader", { name: "SNTL-1" }))
      .toBeVisible();
    expect(announcements()).toEqual([]);

    const analysis = screen.getByRole("tab", { name: /^Analysis/ });
    await analysis.click();
    // Nor are the rows of the previous view, while the view loads.
    await expect
      .element(screen.getByRole("progressbar", { name: "Updating" }))
      .toBeVisible();
    expect(announcements()).toEqual([]);
    pending.resolve(
      ticketPage(
        Array.from({ length: 5 }, (_, index) =>
          fictionalTicket({ ticket_id: `SNTL-${index + 1}` }),
        ),
      ),
    );

    await expect.element(status).toBeInTheDocument();
    expect(status.element().closest("output")).not.toBeNull();
    await expect.element(analysis).toHaveFocus();
  });

  test.each([
    [
      "the range of a page of a view of more than one page",
      ticketPage([ROW], { total: 21, page: 2 }),
      "?view=analysis&page=2",
      "21–21 of 21 Tickets",
    ],
    ["one Ticket", ticketPage([ROW]), "?view=analysis", "1 Ticket"],
    [
      "a view without Tickets",
      ticketPage([]),
      "?view=analysis",
      "No Tickets in this view.",
    ],
    [
      "a page beyond the last",
      ticketPage([], { total: 3, page: 5 }),
      "?view=analysis&page=5",
      "There are no Tickets on this page.",
    ],
  ])(
    "announce %s after another view or page",
    async (_, response, search, announcement) => {
      stubTickets({
        list: (query) =>
          filtersOf(query) === FILTERS.Analysis
            ? response.clone()
            : ticketPage([ROW]),
      });
      const { router, screen } = await renderApp("/tickets?view=new");
      await expect
        .element(tableOf(screen).getByRole("rowheader", { name: "SNTL-1" }))
        .toBeVisible();

      router.history.push(`/tickets${search}`);

      await expect.poll(() => announcements()).toEqual([announcement]);
    },
  );
});

describe("while the list changes", () => {
  test("reads the count of the view that shows again with each read of its list, so that the tab and the list agree", async () => {
    const totals = new Map(TOTALS);
    const { spy } = stubTickets({
      count: (query) =>
        ticketPage([], {
          total: totals.get(filtersOf(query)) ?? 0,
          perPage: 1,
        }),
    });
    const { router, screen } = await renderApp("/tickets?view=new");
    await expect
      .element(screen.getByRole("tab", { name: "New 12" }))
      .toBeVisible();
    // The count is read again when a read of the list starts, once the
    // first has ended.
    await expect
      .element(tableOf(screen).getByRole("rowheader", { name: "SNTL-1" }))
      .toBeVisible();
    // Another Ticket arrives in the meantime.
    totals.set(FILTERS.New, 13);
    const countsOf = (filters: string) =>
      queriesOf(spy, "count").filter(
        (query) => query === `${filters}&per_page=1`,
      ).length;

    router.history.push("/tickets?view=new&page=2");

    await expect
      .element(screen.getByRole("tab", { name: "New 13" }))
      .toBeVisible();
    expect(countsOf(FILTERS.New)).toBe(2);
    // The counts of the other views are not read again.
    expect(countsOf(FILTERS.Analysis)).toBe(1);
  });

  test("reads the count of a view that opens while the list of another view loads", async () => {
    const pending = later();
    const { spy } = stubTickets({
      list: (query) =>
        filtersOf(query) === FILTERS.Analysis
          ? pending.promise
          : ticketPage([ROW]),
    });
    const { screen } = await renderApp("/tickets?view=new");
    await expect
      .element(screen.getByRole("tab", { name: "Analyzed 3" }))
      .toBeVisible();
    const countsOf = (filters: string) =>
      queriesOf(spy, "count").filter(
        (query) => query === `${filters}&per_page=1`,
      ).length;

    await screen.getByRole("tab", { name: /^Analysis/ }).click();
    await expect
      .element(screen.getByRole("progressbar", { name: "Updating" }))
      .toBeVisible();
    await screen.getByRole("tab", { name: /^Analyzed/ }).click();

    await expect.poll(() => countsOf(FILTERS.Analyzed)).toBe(2);
    expect(countsOf(FILTERS.Unassigned)).toBe(1);
    pending.resolve(ticketPage([ROW]));
  });

  test("keeps the columns, the sorting, and the pages of the rows that show while another view loads", async () => {
    const pending = later();
    stubTickets({
      list: (query) =>
        filtersOf(query) === FILTERS.New
          ? pending.promise
          : ticketPage([ROW], { total: 26 }),
    });
    const { screen } = await renderApp("/tickets");
    const pagination = screen.getByRole("navigation", { name: "Pagination" });
    await expect.element(pagination.getByText("1–20 of 26")).toBeVisible();

    await screen.getByRole("tab", { name: /^New/ }).click();

    await expect
      .element(screen.getByRole("progressbar", { name: "Updating" }))
      .toBeVisible();
    // The tab of the new view is selected at once.
    await expect
      .element(screen.getByRole("tab", { name: /^New/ }))
      .toHaveAttribute("aria-selected", "true");
    // The rows of the All view, under its columns and its sorting.
    await expect
      .element(
        tableOf(screen).getByRole("columnheader", { name: "Last modified" }),
      )
      .toHaveAttribute("aria-sort", "descending");
    await expect
      .element(tableOf(screen).getByRole("columnheader", { name: "Status" }))
      .toBeVisible();
    await expect
      .element(pagination.getByRole("link", { name: "Next" }))
      .toHaveAttribute("href", "/tickets?page=2");

    pending.resolve(ticketPage([fictionalTicket({ ticket_id: "SNTL-2" })]));

    await expect
      .element(tableOf(screen).getByRole("rowheader", { name: "SNTL-2" }))
      .toBeVisible();
    await expect
      .element(tableOf(screen).getByRole("columnheader", { name: "Priority" }))
      .toHaveAttribute("aria-sort", "descending");
    await expect
      .element(tableOf(screen).getByRole("columnheader", { name: "Status" }))
      .not.toBeInTheDocument();
  });

  test("announces each other view, also in the same words as the previous one", async () => {
    stubTickets({
      list: (query) =>
        filtersOf(query) === FILTERS.New ? ticketPage([ROW]) : ticketPage([]),
    });
    const { router, screen } = await renderApp("/tickets?view=new");
    await expect
      .element(tableOf(screen).getByRole("rowheader", { name: "SNTL-1" }))
      .toBeVisible();
    // The announcement in its status region.
    const announced = () =>
      screen
        .getByRole("status")
        .elements()
        .find((region) => region.textContent !== "")?.firstElementChild;

    router.history.push("/tickets?view=analysis");
    await expect
      .poll(() => announcements())
      .toEqual(["No Tickets in this view."]);
    const first = announced();

    router.history.push("/tickets?view=unassigned");

    // A new node, which assistive technologies announce although its words
    // are the same.
    await expect
      .poll(() => {
        const node = announced();
        return node !== undefined && node !== first;
      })
      .toBe(true);
    expect(announcements()).toEqual(["No Tickets in this view."]);
  });
});

describe("the URL", () => {
  // The read of the first page of the New view, and of the All view.
  const NEW = `${FILTERS.New}&${QUEUE_SORT}&sort_order=desc&page=1&per_page=20`;
  const ALL = ALL_PAGE;

  test.each([
    ["an unknown view", "?view=fictional", "/tickets", ALL],
    ["the All view by name", "?view=all", "/tickets", ALL],
    ["a page below 1", "?view=new&page=0", "/tickets?view=new", NEW],
    [
      "a page that is not a number",
      "?view=new&page=two",
      "/tickets?view=new",
      NEW,
    ],
    ["a page that is not a whole number", "?page=1.5", "/tickets", ALL],
    [
      "a page beyond the last that Sentinel accepts",
      "?page=2147483648",
      "/tickets",
      ALL,
    ],
    [
      "a parameter that the list does not accept",
      "?view=new&sort=id",
      "/tickets?view=new",
      NEW,
    ],
    ["a repeated view", "?view=new&view=analysis", "/tickets", ALL],
    ["a page with a leading zero", "?page=02", "/tickets", ALL],
    [
      "a status filter outside the All view",
      "?view=new&status=resolved",
      "/tickets?view=new",
      NEW,
    ],
    [
      "an ignore reason filter outside the All view, in a view without ignored Tickets",
      "?view=analysis&ignore_reason=cna_policy",
      "/tickets?view=analysis",
      `${FILTERS.Analysis}&${QUEUE_SORT}&sort_order=desc&page=1&per_page=20`,
    ],
    [
      "a sorting by a column that the view does not show, with its order",
      "?view=new&sort=last-modified&order=asc",
      "/tickets?view=new",
      NEW,
    ],
    [
      "an embargo filter outside the Embargo view",
      "?view=new&embargo=expired",
      "/tickets?view=new",
      NEW,
    ],
    [
      "a sorting by Coordinated Release Date outside the Embargo view, with its order",
      "?sort=coordinated-release-date&order=desc",
      "/tickets",
      ALL,
    ],
    [
      "an unknown sorting, with its order",
      "?sort=created_at&order=asc",
      "/tickets",
      ALL,
    ],
    ["an unknown order", "?order=up", "/tickets", ALL],
    ["a repeated sorting", "?sort=ticket&sort=status", "/tickets", ALL],
    ["a repeated order", "?order=asc&order=desc", "/tickets", ALL],
    ["a repeated search", "?search=curl&search=ssl", "/tickets", ALL],
    [
      "a search of more than 500 characters",
      `?search=${"a".repeat(501)}`,
      "/tickets",
      ALL,
    ],
    ["a search with U+0000", "?search=cu%00rl", "/tickets", ALL],
    ["a search of whitespace", "?search=%20%20", "/tickets", ALL],
    [
      "the values of a filter that it does not know",
      "?severity=fictional&priority=P1",
      "/tickets",
      ALL,
    ],
    ["an assignee by username", "?assignee=asmith", "/tickets", ALL],
    [
      "an assignee that is neither the id of a user nor none",
      "?assignee=NONE",
      "/tickets",
      ALL,
    ],
    ["a repeated assignee", "?assignee=none&assignee=none", "/tickets", ALL],
    [
      "an assignee filter in New",
      "?view=new&assignee=none",
      "/tickets?view=new",
      NEW,
    ],
    [
      "an assignee filter in Unassigned, which keeps the assignee of the view",
      `?view=unassigned&assignee=${ANALYST.data.id}`,
      "/tickets?view=unassigned",
      `${FILTERS.Unassigned}&${QUEUE_SORT}&sort_order=desc&page=1&per_page=20`,
    ],
    [
      "an assignee filter in Assigned to me, which keeps the assignee of the view",
      "?view=assigned-to-me&assignee=none",
      "/tickets?view=assigned-to-me",
      `${FILTERS["Assigned to me"]}&${QUEUE_SORT}&sort_order=desc&page=1&per_page=20`,
    ],
  ])(
    "drops %s, in place of the URL, and sends no request with it",
    async (_, search, accepted, read) => {
      const { spy } = stubTickets();
      const { router } = await renderApp(`/tickets${search}`);

      await expect.poll(() => router.state.location.href).toBe(accepted);
      expect(router.history.length).toBe(1);

      // Also when the URL opens after the page has loaded.
      router.history.push(`/tickets${search}`);

      await expect.poll(() => router.history.location.href).toBe(accepted);
      expect(router.state.location.href).toBe(accepted);
      expect(router.history.length).toBe(2);
      expect(queriesOf(spy, "list")).toEqual([read]);
    },
  );

  test.each([
    [
      "a search without its surrounding whitespace",
      "?search=%20fictional-curl%20",
      "/tickets?search=fictional-curl",
      `search=fictional-curl&${ALL}`,
    ],
    [
      "the values of a filter once each, in the order of the contract, without those that it does not know",
      "?severity=high&severity=fictional&severity=critical&severity=high",
      "/tickets?severity=critical&severity=high",
      `severity=critical&severity=high&${ALL}`,
    ],
    [
      "the list without the first page",
      "?view=new&page=1",
      "/tickets?view=new",
      NEW,
    ],
    [
      "the list without the sorting of the view",
      "?view=new&sort=priority",
      "/tickets?view=new",
      NEW,
    ],
    [
      "the list without the first direction of the sorting of the view",
      "?order=desc",
      "/tickets",
      ALL,
    ],
    [
      "the list without the first direction of a sorting",
      "?sort=deadline&order=asc",
      "/tickets?sort=deadline",
      "sort_by=current_due_at&sort_order=asc&page=1&per_page=20",
    ],
    [
      "the id of an assignee in lower case",
      "?assignee=0000000A-0000-0000-0000-00000000000B",
      "/tickets?assignee=0000000a-0000-0000-0000-00000000000b",
      `assignee=0000000a-0000-0000-0000-00000000000b&${ALL}`,
    ],
    [
      "the list with the other direction of the sorting of the view alone",
      "?view=new&sort=priority&order=asc",
      "/tickets?view=new&order=asc",
      `${FILTERS.New}&${QUEUE_SORT}&sort_order=asc&page=1&per_page=20`,
    ],
  ])("leads to %s, in place of the URL", async (_, search, accepted, read) => {
    const { spy } = stubTickets();
    const { router } = await renderApp(`/tickets${search}`);

    await expect.poll(() => router.state.location.href).toBe(accepted);
    expect(router.history.length).toBe(1);
    expect(queriesOf(spy, "list")).toEqual([read]);
  });

  test("keeps every parameter that it accepts, in their order, and sends them to List Tickets", async () => {
    const { spy } = stubTickets();
    const search =
      "?page=2&order=desc&sort=deadline&overdue=um&phase=um&phase=qa&priority=p1&severity=high&search=fictional-curl&view=analysis";
    const { router } = await renderApp(`/tickets${search}`);

    await expect
      .poll(() => queriesOf(spy, "list"))
      .toEqual([
        `${FILTERS.Analysis}&search=fictional-curl&severity=high&priority=p1&current_phase=um&current_phase=qa&overdue=um&sort_by=current_due_at&sort_order=desc&page=2&per_page=20`,
      ]);
    expect(router.state.location.href).toBe(`/tickets${search}`);
    expect(router.history.length).toBe(1);
  });

  test.each([
    [
      "Analysis",
      ANALYST,
      `?view=analysis&assignee=${ANALYST.data.id}`,
      `${FILTERS.Analysis}&assignee=${ANALYST.data.id}&${QUEUE_SORT}&sort_order=desc&page=1&per_page=20`,
    ],
    [
      "Analyzed",
      ANALYST,
      "?view=analyzed&assignee=none",
      `${FILTERS.Analyzed}&assignee=none&${QUEUE_SORT}&sort_order=desc&page=1&per_page=20`,
    ],
    ["All", ANALYST, "?assignee=none", `assignee=none&${ALL}`],
    [
      "Embargo",
      EMBARGO_ANALYST,
      "?view=embargo&assignee=none",
      `${EMBARGO}&assignee=none&${EMBARGO_PAGE}`,
    ],
  ])(
    "keeps the assignee filter in %s, and sends it to List Tickets",
    async (_, user, search, read) => {
      const { spy } = stubTickets({ user });
      const { router } = await renderApp(`/tickets${search}`);

      await expect.poll(() => queriesOf(spy, "list")).toEqual([read]);
      expect(router.state.location.href).toBe(`/tickets${search}`);
      expect(router.history.length).toBe(1);
    },
  );

  test("keeps a search of 500 characters", async () => {
    const { spy } = stubTickets();
    const term = "a".repeat(500);
    const { router } = await renderApp(`/tickets?search=${term}`);

    await expect
      .poll(() => queriesOf(spy, "list"))
      .toEqual([`search=${term}&${ALL}`]);
    expect(router.state.location.href).toBe(`/tickets?search=${term}`);
  });

  test("keeps the status filter in the All view", async () => {
    const { spy } = stubTickets();
    const { router } = await renderApp(
      "/tickets?status=resolved&status=ignored",
    );

    await expect
      .poll(() => queriesOf(spy, "list"))
      .toEqual([`status=resolved&status=ignored&${ALL}`]);
    expect(router.state.location.href).toBe(
      "/tickets?status=resolved&status=ignored",
    );
  });

  test("keeps the ignore reason filter in the All view, its reasons once each in the order of the contract, without a reason that it does not know, and sends it to List Tickets", async () => {
    const { spy } = stubTickets();
    const { router } = await renderApp(
      "/tickets?ignore_reason=other&ignore_reason=fictional_reason&ignore_reason=cna_policy&ignore_reason=other",
    );

    await expect
      .poll(() => router.state.location.href)
      .toBe("/tickets?ignore_reason=cna_policy&ignore_reason=other");
    expect(router.history.length).toBe(1);
    await expect
      .poll(() => queriesOf(spy, "list"))
      .toEqual([`ignore_reason=cna_policy&ignore_reason=other&${ALL}`]);
  });

  test("keeps the status, the ignore reason, and the embargo filters in the Embargo view, without a state of an embargo that it does not know, and sends them to List Tickets", async () => {
    const { spy } = stubTickets({ user: EMBARGO_ANALYST });
    const { router } = await renderApp(
      "/tickets?view=embargo&status=resolved&ignore_reason=not_shipped&embargo=running&embargo=expired",
    );

    await expect
      .poll(() => router.state.location.href)
      .toBe(
        "/tickets?view=embargo&status=resolved&ignore_reason=not_shipped&embargo=expired",
      );
    expect(router.history.length).toBe(1);
    await expect
      .poll(() => queriesOf(spy, "list"))
      .toEqual([
        `${EXPIRED}&status=resolved&ignore_reason=not_shipped&${EMBARGO_PAGE}`,
      ]);
  });

  test("keeps a page and the fragment that it accepts", async () => {
    stubTickets();
    const { router } = await renderApp("/tickets?view=new&page=2&sort=id#top");

    await expect
      .poll(() => router.state.location.href)
      .toBe("/tickets?view=new&page=2#top");
  });

  test("opens the All view for a user who is not shown Assigned to me, and drops the view", async () => {
    const { spy } = stubTickets({ user: READER });
    const { router, screen } = await renderApp(
      "/tickets?view=assigned-to-me&page=2",
    );

    await expect.poll(() => router.state.location.href).toBe("/tickets?page=2");
    expect(router.history.length).toBe(1);
    await expect
      .element(screen.getByRole("tab", { name: /^All/ }))
      .toHaveAttribute("aria-selected", "true");
    expect(queriesOf(spy, "list")).toEqual([
      "sort_by=updated_at&sort_order=desc&page=2&per_page=20",
    ]);
  });

  test("opens the All view for a user who is not shown Embargo, and drops the view with the parameters that the All view does not accept", async () => {
    const { spy } = stubTickets();
    const { router, screen } = await renderApp(
      "/tickets?view=embargo&embargo=expired&status=analysis&order=desc&page=2",
    );

    await expect
      .poll(() => router.state.location.href)
      .toBe("/tickets?status=analysis&page=2");
    expect(router.history.length).toBe(1);
    await expect
      .element(screen.getByRole("tab", { name: /^All/ }))
      .toHaveAttribute("aria-selected", "true");
    expect(queriesOf(spy, "list")).toEqual([
      "status=analysis&sort_by=updated_at&sort_order=desc&page=2&per_page=20",
    ]);
  });

  test("drops Embargo, with its filter, when a read of the signed-in user tells that the user no longer holds manage_confidentiality, and moves the focus from its tab to the heading", async () => {
    const { stub } = stubTickets({ user: EMBARGO_ANALYST });
    const { router, screen } = await renderApp(
      "/tickets?view=embargo&embargo=expired",
    );
    const tab = screen.getByRole("tab", { name: "Embargo 3" });
    await expect.element(tab).toHaveAttribute("aria-selected", "true");
    tab.element().focus();

    stub.user = ANALYST;
    await returnToForeground();

    await expect.poll(() => router.state.location.href).toBe("/tickets");
    await expect
      .element(screen.getByRole("tab", { name: /^Embargo/ }))
      .not.toBeInTheDocument();
    await expect
      .element(screen.getByRole("tab", { name: /^All/ }))
      .toHaveAttribute("aria-selected", "true");
    await expect
      .element(screen.getByRole("heading", { level: 1, name: "Tickets" }))
      .toHaveFocus();
  });

  test("drops Assigned to me when a read of the signed-in user tells that the user can no longer be the assignee of a Ticket, and moves the focus from its tab to the heading", async () => {
    const { stub } = stubTickets();
    const { router, screen } = await renderApp("/tickets?view=assigned-to-me");
    const tab = screen.getByRole("tab", { name: "Assigned to me 4" });
    await expect.element(tab).toHaveAttribute("aria-selected", "true");
    tab.element().focus();

    stub.user = withEligibility(ANALYST, "none");
    await returnToForeground();

    await expect.poll(() => router.state.location.href).toBe("/tickets");
    await expect
      .element(screen.getByRole("tab", { name: /^Assigned to me/ }))
      .not.toBeInTheDocument();
    await expect
      .element(screen.getByRole("tab", { name: /^All/ }))
      .toHaveAttribute("aria-selected", "true");
    await expect
      .element(screen.getByRole("heading", { level: 1, name: "Tickets" }))
      .toHaveFocus();
  });
});

describe("a change of the assignment eligibility", () => {
  test("keeps the focus on a tab that stays when a read of the signed-in user tells that the user can be the assignee of a Ticket", async () => {
    const { stub } = stubTickets({ user: READER });
    const { router, screen } = await renderApp("/tickets?view=new");
    const fresh = screen.getByRole("tab", { name: "New 12" });
    await expect.element(fresh).toBeVisible();
    fresh.element().focus();

    // The same user, who can now be the assignee of the non-confidential
    // Tickets.
    stub.user = withEligibility(READER, "non_confidential");
    await returnToForeground();

    await expect
      .element(screen.getByRole("tab", { name: /^Assigned to me/ }))
      .toBeVisible();
    await expect.element(fresh).toHaveFocus();
    expect(router.state.location.href).toBe("/tickets?view=new");
  });

  test("keeps the focus on a row that stays when a read of the signed-in user tells that the user can no longer be the assignee of a Ticket", async () => {
    const { stub } = stubTickets();
    const { screen } = await renderApp("/tickets");
    const link = tableOf(screen).getByRole("link", { name: "SNTL-1" });
    await expect.element(link).toBeVisible();
    link.element().focus();

    stub.user = withEligibility(ANALYST, "none");
    await returnToForeground();

    await expect
      .element(screen.getByRole("tab", { name: /^Assigned to me/ }))
      .not.toBeInTheDocument();
    await expect.element(link).toHaveFocus();
  });
});

describe("a change of manage_confidentiality", () => {
  test("shows Embargo and Embargo expired, and keeps the focus on a tab that stays, when a read of the signed-in user tells that the user holds manage_confidentiality", async () => {
    const { stub } = stubTickets();
    const { router, screen } = await renderApp("/tickets?view=new");
    const fresh = screen.getByRole("tab", { name: "New 12" });
    await expect.element(fresh).toBeVisible();
    fresh.element().focus();

    stub.user = EMBARGO_ANALYST;
    await returnToForeground();

    await expect
      .element(screen.getByRole("tab", { name: "Embargo 3" }))
      .toBeVisible();
    await expect
      .element(
        summaryOf(screen).getByRole("link", { name: "1 Embargo expired" }),
      )
      .toBeVisible();
    await expect.element(fresh).toHaveFocus();
    expect(router.state.location.href).toBe("/tickets?view=new");
  });
});

// The Tickets of a page of the All view of 26 Tickets.
function pageOf(query: URLSearchParams): Response {
  const number = Number(query.get("page"));
  const count = number === 1 ? 20 : number === 2 ? 6 : 0;
  return ticketPage(
    Array.from({ length: count }, (_, index) =>
      fictionalTicket({ ticket_id: `SNTL-${(number - 1) * 20 + index + 1}` }),
    ),
    { total: 26, page: number },
  );
}

describe("the pagination", () => {
  test("shows the range and leads to the next and the previous page", async () => {
    const { spy } = stubTickets({ list: pageOf });
    const { router, screen } = await renderApp("/tickets?view=new");
    const pagination = screen.getByRole("navigation", { name: "Pagination" });
    const previous = pagination.getByRole("link", { name: "Previous" });
    const next = pagination.getByRole("link", { name: "Next" });

    await expect.element(pagination.getByText("1–20 of 26")).toBeVisible();
    await expect.element(previous).toHaveAttribute("aria-disabled", "true");
    await expect.element(previous).not.toHaveAttribute("href");
    await expect
      .element(next)
      .toHaveAttribute("href", "/tickets?view=new&page=2");

    await next.click();

    await expect.element(pagination.getByText("21–26 of 26")).toBeVisible();
    await expect.poll(() => announcements()).toEqual(["21–26 of 26 Tickets"]);
    expect(router.state.location.href).toBe("/tickets?view=new&page=2");
    expect(queriesOf(spy, "list").at(-1)).toBe(
      `${FILTERS.New}&${QUEUE_SORT}&sort_order=desc&page=2&per_page=20`,
    );
    await expect.element(next).toHaveAttribute("aria-disabled", "true");
    await expect.element(previous).toHaveAttribute("href", "/tickets?view=new");
    // Next is disabled on the last page, so the focus moves to Previous,
    // which leads back.
    await expect.element(previous).toHaveFocus();

    await userEvent.keyboard("{Enter}");

    await expect.element(pagination.getByText("1–20 of 26")).toBeVisible();
    expect(router.state.location.href).toBe("/tickets?view=new");
    await expect.element(next).toHaveFocus();
  });

  test("shows none for a list of one page", async () => {
    stubTickets({
      list: () => ticketPage([ROW], { total: 20 }),
    });
    const { screen } = await renderApp("/tickets");

    await expect.element(tableOf(screen).getByRole("row").nth(1)).toBeVisible();
    await expect
      .element(screen.getByRole("navigation", { name: "Pagination" }))
      .not.toBeInTheDocument();
  });

  test("shows that a page beyond the last has no Tickets, and leads to the first page", async () => {
    stubTickets({ list: pageOf });
    const { router, screen } = await renderApp("/tickets?view=new&page=5");
    const first = screen.getByRole("link", { name: "Go to the first page" });

    await expect
      .element(screen.getByText("There are no Tickets on this page."))
      .toBeVisible();
    await expect
      .element(screen.getByRole("navigation", { name: "Pagination" }))
      .not.toBeInTheDocument();
    await expect.element(first).toHaveAttribute("href", "/tickets?view=new");
    first.element().focus();

    await userEvent.keyboard("{Enter}");

    await expect
      .poll(() => tableOf(screen).getByRole("rowheader").elements().length)
      .toBe(20);
    expect(router.state.location.href).toBe("/tickets?view=new");
    // The link left the page with the empty state.
    await expect
      .element(screen.getByRole("heading", { level: 1, name: "Tickets" }))
      .toHaveFocus();
  });

  test("moves the focus to the heading when the read of the next page fails, which removes the pagination", async () => {
    stubTickets({
      list: (query) =>
        query.get("page") === "2"
          ? errorResponse(503, "DATABASE_UNAVAILABLE")
          : pageOf(query),
    });
    const { screen } = await renderApp("/tickets?view=new");
    const next = screen
      .getByRole("navigation", { name: "Pagination" })
      .getByRole("link", { name: "Next" });
    await expect.element(next).toBeVisible();
    next.element().focus();

    await userEvent.keyboard("{Enter}");

    await expect
      .element(
        screen
          .getByRole("main")
          .getByText("Sentinel isn't available right now. Try again later."),
      )
      .toBeVisible();
    await expect
      .element(screen.getByRole("navigation", { name: "Pagination" }))
      .not.toBeInTheDocument();
    await expect
      .element(screen.getByRole("heading", { level: 1, name: "Tickets" }))
      .toHaveFocus();
  });

  test.each([
    ["on its first page", "?view=unassigned", 1],
    ["on any other page", "?view=unassigned&page=3", 3],
  ])("shows that a view has no Tickets %s", async (_, search, pageNumber) => {
    stubTickets({ list: () => ticketPage([], { page: pageNumber }) });
    const { screen } = await renderApp(`/tickets${search}`);

    await expect
      .element(screen.getByText("No Tickets in this view."))
      .toBeVisible();
    await expect
      .element(screen.getByRole("link", { name: "Go to the first page" }))
      .not.toBeInTheDocument();
    await expect
      .element(tableOf(screen).getByRole("columnheader", { name: "Ticket" }))
      .toBeVisible();
  });
});

describe("loading and errors", () => {
  test("show the heading, Create Ticket, the views, and the header row at once, and the loading indicator inside the frame", async () => {
    const pending = later();
    stubTickets({ user: CREATOR, list: () => pending.promise });
    const { screen } = await renderApp("/tickets?view=new");

    await expect
      .element(screen.getByRole("tab", { name: "New 12" }))
      .toBeVisible();
    await expect.element(createButton(screen)).toBeVisible();
    await expect
      .element(tableOf(screen).getByRole("columnheader", { name: "Ticket" }))
      .toBeVisible();
    const indicator = screen.getByRole("progressbar", { name: "Loading" });
    await expect.element(indicator).toBeVisible();
    expect(frameOf(screen).contains(indicator.element())).toBe(true);

    pending.resolve(ticketPage([ROW]));
    await expect
      .element(tableOf(screen).getByRole("rowheader", { name: "SNTL-1" }))
      .toBeVisible();
  });

  test("keep the rows of the previous view, marked as being updated, while another view loads", async () => {
    const pending = later();
    stubTickets({
      list: (query) =>
        filtersOf(query) === FILTERS.Analysis
          ? pending.promise
          : ticketPage([ROW]),
    });
    const { screen } = await renderApp("/tickets?view=new");
    await expect
      .element(tableOf(screen).getByRole("rowheader", { name: "SNTL-1" }))
      .toBeVisible();

    await screen.getByRole("tab", { name: /^Analysis/ }).click();

    await expect
      .element(screen.getByRole("progressbar", { name: "Updating" }))
      .toBeVisible();
    await expect
      .element(tableOf(screen).getByRole("rowheader", { name: "SNTL-1" }))
      .toBeVisible();

    pending.resolve(ticketPage([fictionalTicket({ ticket_id: "SNTL-9" })]));
    await expect
      .element(tableOf(screen).getByRole("rowheader", { name: "SNTL-9" }))
      .toBeVisible();
    await expect
      .element(screen.getByRole("progressbar", { name: "Updating" }))
      .not.toBeInTheDocument();
  });

  test("show the error of the first read in place of the screen", async () => {
    stubTickets({ list: () => errorResponse(503, "DATABASE_UNAVAILABLE") });
    const router = createAppRouter({
      history: createMemoryHistory({ initialEntries: ["/tickets"] }),
    });
    const screen = await render(<App router={router} queryClient={client} />);

    await expect
      .element(
        screen.getByRole("heading", {
          level: 1,
          name: "This page couldn't be loaded",
        }),
      )
      .toBeVisible();
    await expect.element(screen.getByRole("tablist")).not.toBeInTheDocument();
    await expect
      .element(screen.getByRole("button", { name: "Try again" }))
      .toBeVisible();
  });

  test("show the error of the read of another view in place of its rows, inside the frame, and keep the views", async () => {
    stubTickets({
      list: (query) =>
        filtersOf(query) === FILTERS.Analysis
          ? errorResponse(503, "DATABASE_UNAVAILABLE")
          : ticketPage([ROW]),
    });
    const { screen } = await renderApp("/tickets?view=new");
    await expect
      .element(tableOf(screen).getByRole("rowheader", { name: "SNTL-1" }))
      .toBeVisible();

    await screen.getByRole("tab", { name: /^Analysis/ }).click();

    const message = screen
      .getByRole("main")
      .getByText("Sentinel isn't available right now. Try again later.");
    await expect.element(message).toBeVisible();
    expect(frameOf(screen).contains(message.element())).toBe(true);
    await expect
      .poll(() => announcements())
      .toEqual([
        `Sentinel isn't available right now. Try again later. ${REFERENCE}`,
      ]);
    await expect
      .element(tableOf(screen).getByRole("rowheader"))
      .not.toBeInTheDocument();
    await expect
      .element(tableOf(screen).getByRole("columnheader", { name: "Ticket" }))
      .toBeVisible();
    await expect
      .element(screen.getByRole("tab", { name: "Analysis 5" }))
      .toHaveAttribute("aria-selected", "true");
    await expect
      .element(screen.getByRole("button", { name: "Try again" }))
      .toBeVisible();
  });
});

function searchFieldOf(screen: Screen) {
  return screen.getByRole("searchbox", { name: "Search Tickets" });
}

describe("the search", () => {
  test("applies a term with Enter, without its surrounding whitespace, at the first page of the view, as a new entry of the browser history", async () => {
    const { spy } = stubTickets();
    const { router, screen } = await renderApp("/tickets?view=new&page=2");
    const field = searchFieldOf(screen);

    await field.fill("  fictional-curl ");
    await userEvent.keyboard("{Enter}");

    await expect
      .poll(() => router.state.location.href)
      .toBe("/tickets?view=new&search=fictional-curl");
    expect(router.history.length).toBe(2);
    await expect.element(field).toHaveValue("fictional-curl");
    await expect
      .poll(() => queriesOf(spy, "list").at(-1))
      .toBe(
        `${FILTERS.New}&search=fictional-curl&${QUEUE_SORT}&sort_order=desc&page=1&per_page=20`,
      );
  });

  test.each([
    [
      "its clear button",
      async (screen: Screen) => {
        await screen.getByRole("button", { name: "Clear search" }).click();
      },
    ],
    [
      "Escape",
      async (screen: Screen) => {
        // Away from the clear button, where an earlier test can leave the
        // pointer: Escape would first hide its tooltip.
        await screen
          .getByRole("heading", { level: 1, name: "Tickets" })
          .hover();
        await expect
          .element(screen.getByRole("tooltip"))
          .not.toBeInTheDocument();
        searchFieldOf(screen).element().focus();
        await userEvent.keyboard("{Escape}");
      },
    ],
  ])("removes the term with %s", async (_, remove) => {
    const { spy } = stubTickets();
    const { router, screen } = await renderApp(
      "/tickets?view=new&search=curl&page=2",
    );
    await expect.element(searchFieldOf(screen)).toHaveValue("curl");

    await remove(screen);

    await expect
      .poll(() => router.state.location.href)
      .toBe("/tickets?view=new");
    await expect.element(searchFieldOf(screen)).toHaveValue("");
    await expect
      .poll(() => queriesOf(spy, "list").at(-1))
      .toBe(`${FILTERS.New}&${QUEUE_SORT}&sort_order=desc&page=1&per_page=20`);
  });

  test("shows the term that applies when the URL changes, as with back", async () => {
    stubTickets();
    const { router, screen } = await renderApp("/tickets");
    const field = searchFieldOf(screen);
    await expect.element(field).toHaveValue("");

    router.history.push("/tickets?search=curl");
    await expect.element(field).toHaveValue("curl");

    router.history.back();
    await expect.element(field).toHaveValue("");
  });

  test("accepts at most 500 characters", async () => {
    stubTickets();
    const { screen } = await renderApp("/tickets");

    await expect
      .element(searchFieldOf(screen))
      .toHaveAttribute("maxlength", "500");
  });
});

describe("Clear filters", () => {
  test.each([
    ["a search", "?view=new&search=curl", "Filters"],
    ["a filter", "?view=new&overdue=triage", "Filters 1 applied"],
    ["an ignore reason", "?ignore_reason=cna_policy", "Filters 1 applied"],
    ["an assignee", "?view=analysis&assignee=none", "Filters 1 applied"],
    [
      "a search and filters",
      "?view=new&search=curl&severity=high&priority=p1",
      "Filters 2 applied",
    ],
  ])(
    "does not show in the toolbar with %s, which Filters ends, after the search field, at the end of its row: %s",
    async (_, search, filters) => {
      stubTickets();
      const { screen } = await renderApp(`/tickets${search}`);
      await expect
        .element(tableOf(screen).getByRole("rowheader", { name: "SNTL-1" }))
        .toBeVisible();
      const button = screen.getByRole("button", { name: filters, exact: true });
      await expect.element(button).toBeVisible();

      expect(
        searchFieldOf(screen)
          .element()
          .compareDocumentPosition(button.element()) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).not.toBe(0);
      expect(button.element().getBoundingClientRect().right).toBeCloseTo(
        screen.getByRole("tabpanel").element().getBoundingClientRect().right,
      );
      expect(
        screen.getByRole("button", { name: "Clear filters" }).elements(),
      ).toHaveLength(0);
    },
  );

  test.each([
    [
      "disabled without a filter, also with a search and a sorting",
      "?view=new&search=curl&sort=deadline",
      false,
    ],
    ["enabled with a filter", "?view=new&overdue=triage", true],
    ["enabled with an assignee", "?view=analysis&assignee=none", true],
  ])("ends the popover of the filters, %s: %s", async (_, search, enabled) => {
    stubTickets();
    const { screen } = await renderApp(`/tickets${search}`);

    const dialog = await openFilters(screen);

    const clear = dialog.getByRole("button", { name: "Clear filters" });
    if (enabled) {
      await expect.element(clear).toBeEnabled();
    } else {
      await expect.element(clear).toBeDisabled();
    }
  });

  test("of the popover removes the filters, keeps the view, the search, and the sorting, at the first page, as a new entry of the browser history, announces the Tickets, and leaves the popover open with the focus on its first field", async () => {
    const { spy } = stubTickets({
      list: (query) =>
        query.has("severity")
          ? pageOf(query)
          : ticketPage([ROW, fictionalTicket({ ticket_id: "SNTL-2" })]),
    });
    const filtered =
      "/tickets?view=new&search=curl&severity=high&phase=triage&sort=deadline&order=desc&page=2";
    const { router, screen } = await renderApp(filtered);
    await expect
      .element(tableOf(screen).getByRole("rowheader", { name: "SNTL-21" }))
      .toBeVisible();
    const dialog = await openFilters(screen);
    const clear = dialog.getByRole("button", { name: "Clear filters" });
    await expect.element(clear).toBeEnabled();
    clear.element().focus();

    await userEvent.keyboard("{Enter}");

    await expect
      .poll(() => router.state.location.href)
      .toBe("/tickets?view=new&search=curl&sort=deadline&order=desc");
    expect(router.history.length).toBe(2);
    await expect
      .poll(() => queriesOf(spy, "list").at(-1))
      .toBe(
        `${FILTERS.New}&search=curl&sort_by=current_due_at&sort_order=desc&page=1&per_page=20`,
      );
    await expect.poll(() => announcements()).toEqual(["2 Tickets"]);
    await expect.element(dialog).toBeVisible();
    await expect.element(clear).toBeDisabled();
    await expect
      .element(
        dialog
          .getByRole("group", { name: "Severity" })
          .getByRole("checkbox", { name: "Critical" }),
      )
      .toHaveFocus();
    await expect
      .element(screen.getByRole("button", { name: "Filters", exact: true }))
      .toBeVisible();
    await expect.element(searchFieldOf(screen)).toHaveValue("curl");

    router.history.back();

    await expect.poll(() => router.state.location.href).toBe(filtered);
    await expect
      .element(screen.getByRole("button", { name: "Filters 2 applied" }))
      .toBeVisible();
  });
});

// The direction of a sort order, as aria-sort names it.
function directionOf(order: string): string {
  return order === "asc" ? "ascending" : "descending";
}

describe("the sorting", () => {
  test.each([
    ["Ticket", "ticket", "ticket_id", "desc", "asc"],
    ["Status", "status", "status", "asc", "desc"],
    ["Severity", "severity", "severity", "desc", "asc"],
    ["Priority", "priority", "priority_then_current_due", "desc", "asc"],
    ["Deadline", "deadline", "current_due_at", "asc", "desc"],
  ])(
    "sorts by %s in its first direction, at the first page, then reverses it",
    async (name, column, field, first, second) => {
      const { spy } = stubTickets();
      const { router, screen } = await renderApp("/tickets?page=2");
      const header = tableOf(screen).getByRole("columnheader", { name });

      await header.click();

      await expect
        .poll(() => router.state.location.href)
        .toBe(`/tickets?sort=${column}`);
      await expect
        .element(header)
        .toHaveAttribute("aria-sort", directionOf(first));
      await expect
        .poll(() => queriesOf(spy, "list").at(-1))
        .toBe(`sort_by=${field}&sort_order=${first}&page=1&per_page=20`);
      await expect
        .element(
          tableOf(screen).getByRole("columnheader", { name: "Last modified" }),
        )
        .toHaveAttribute("aria-sort", "none");

      await header.click();

      await expect
        .poll(() => router.state.location.href)
        .toBe(`/tickets?sort=${column}&order=${second}`);
      await expect
        .element(header)
        .toHaveAttribute("aria-sort", directionOf(second));
      await expect
        .poll(() => queriesOf(spy, "list").at(-1))
        .toBe(`sort_by=${field}&sort_order=${second}&page=1&per_page=20`);
      expect(router.history.length).toBe(3);
    },
  );

  test("reverses the sorting of the view, and returns to it, which leaves the URL", async () => {
    const { spy } = stubTickets();
    const { router, screen } = await renderApp("/tickets?view=new");
    const priority = tableOf(screen).getByRole("columnheader", {
      name: "Priority",
    });
    await expect.element(priority).toHaveAttribute("aria-sort", "descending");

    await priority.click();
    await expect
      .poll(() => router.state.location.href)
      .toBe("/tickets?view=new&order=asc");
    await expect
      .poll(() => queriesOf(spy, "list").at(-1))
      .toBe(`${FILTERS.New}&${QUEUE_SORT}&sort_order=asc&page=1&per_page=20`);

    await tableOf(screen)
      .getByRole("columnheader", { name: "Deadline" })
      .click();
    await expect
      .poll(() => router.state.location.href)
      .toBe("/tickets?view=new&sort=deadline");

    await priority.click();
    await expect
      .poll(() => router.state.location.href)
      .toBe("/tickets?view=new");
    await expect.element(priority).toHaveAttribute("aria-sort", "descending");
  });

  test("reverses the sorting of the Embargo view by Coordinated Release Date, and returns to it in its first direction, which leaves the URL", async () => {
    const { spy } = stubTickets({ user: EMBARGO_ANALYST });
    const { router, screen } = await renderApp("/tickets?view=embargo");
    const release = tableOf(screen).getByRole("columnheader", {
      name: "Coordinated Release Date",
    });
    await expect.element(release).toHaveAttribute("aria-sort", "ascending");

    await release.click();
    await expect
      .poll(() => router.state.location.href)
      .toBe("/tickets?view=embargo&order=desc");
    await expect.element(release).toHaveAttribute("aria-sort", "descending");
    await expect
      .poll(() => queriesOf(spy, "list").at(-1))
      .toBe(
        `${EMBARGO}&sort_by=coordinated_release_at&sort_order=desc&page=1&per_page=20`,
      );

    await tableOf(screen)
      .getByRole("columnheader", { name: "Deadline" })
      .click();
    await expect
      .poll(() => router.state.location.href)
      .toBe("/tickets?view=embargo&sort=deadline");

    await release.click();
    await expect
      .poll(() => router.state.location.href)
      .toBe("/tickets?view=embargo");
    await expect.element(release).toHaveAttribute("aria-sort", "ascending");
  });

  test("reverses the sorting of the All view by last modification", async () => {
    stubTickets();
    const { router, screen } = await renderApp("/tickets");
    const modified = tableOf(screen).getByRole("columnheader", {
      name: "Last modified",
    });
    await expect.element(modified).toHaveAttribute("aria-sort", "descending");

    await modified.click();

    await expect
      .poll(() => router.state.location.href)
      .toBe("/tickets?order=asc");
    await expect.element(modified).toHaveAttribute("aria-sort", "ascending");
  });

  test("offers no sorting by the CVE, the title, the packages, or the assignee", async () => {
    stubTickets();
    const { router, screen } = await renderApp("/tickets");
    await expect
      .element(tableOf(screen).getByRole("rowheader", { name: "SNTL-1" }))
      .toBeVisible();

    for (const name of ["CVE", "Title", "Packages", "Assignee"]) {
      const header = tableOf(screen).getByRole("columnheader", { name });
      await expect.element(header).not.toHaveAttribute("aria-sort");
      await header.click();
    }

    expect(router.state.location.href).toBe("/tickets");
  });

  test("shows the new sorting in the header at once, while the rows of the previous one stay", async () => {
    const pending = later();
    stubTickets({
      list: (query) =>
        query.get("sort_by") === "current_due_at"
          ? pending.promise
          : ticketPage([ROW]),
    });
    const { screen } = await renderApp("/tickets?view=new");
    await expect
      .element(tableOf(screen).getByRole("rowheader", { name: "SNTL-1" }))
      .toBeVisible();
    const deadline = tableOf(screen).getByRole("columnheader", {
      name: "Deadline",
    });

    await deadline.click();

    await expect
      .element(screen.getByRole("progressbar", { name: "Updating" }))
      .toBeVisible();
    await expect.element(deadline).toHaveAttribute("aria-sort", "ascending");
    await expect
      .element(tableOf(screen).getByRole("rowheader", { name: "SNTL-1" }))
      .toBeVisible();

    pending.resolve(ticketPage([fictionalTicket({ ticket_id: "SNTL-7" })]));
    await expect
      .element(tableOf(screen).getByRole("rowheader", { name: "SNTL-7" }))
      .toBeVisible();
    // The header that the user pressed keeps the focus once the rows arrive.
    await expect.element(deadline).toHaveFocus();
  });
});

describe("the links of the list", () => {
  test("of the tabs open each view without the search, the filters, and the sorting", async () => {
    stubTickets();
    const { screen } = await renderApp(
      "/tickets?view=analysis&search=curl&severity=high&sort=deadline",
    );

    expect(
      tabsOf(screen)
        .elements()
        .map((tab) => tab.getAttribute("href")),
    ).toEqual([
      "/tickets?view=new",
      "/tickets?view=unassigned",
      "/tickets?view=analysis",
      "/tickets?view=analyzed",
      "/tickets",
      "/tickets?view=assigned-to-me",
    ]);
  });

  test("of the pagination keep the search, the filters, and the sorting", async () => {
    stubTickets({ list: pageOf });
    const { screen } = await renderApp(
      "/tickets?search=curl&priority=p1&order=asc",
    );
    const pagination = screen.getByRole("navigation", { name: "Pagination" });

    await expect
      .element(pagination.getByRole("link", { name: "Next" }))
      .toHaveAttribute(
        "href",
        "/tickets?search=curl&priority=p1&order=asc&page=2",
      );
  });

  test("to the first page from a page beyond the last keeps the search, the filters, and the sorting", async () => {
    stubTickets({ list: pageOf });
    const { screen } = await renderApp(
      "/tickets?view=new&overdue=um&sort=ticket&page=5",
    );

    // A page beyond the last of a refined list that has Tickets.
    await expect
      .element(
        screen
          .getByRole("tabpanel")
          .getByText("There are no Tickets on this page."),
      )
      .toBeVisible();
    await expect
      .element(screen.getByRole("link", { name: "Go to the first page" }))
      .toHaveAttribute("href", "/tickets?view=new&overdue=um&sort=ticket");
  });
});

describe("a list that the user refined", () => {
  test("announces what the list shows after a change of a filter while the popover of the filters is open, or the failure of its read", async () => {
    stubTickets({
      list: (query) =>
        query.has("priority")
          ? errorResponse(503, "DATABASE_UNAVAILABLE")
          : query.has("severity")
            ? ticketPage([ROW])
            : ticketPage([ROW, fictionalTicket({ ticket_id: "SNTL-2" })]),
    });
    const { screen } = await renderApp("/tickets?view=new");
    await expect
      .element(tableOf(screen).getByRole("rowheader", { name: "SNTL-2" }))
      .toBeVisible();
    const dialog = await openFilters(screen);
    expect(announcements()).toEqual([]);

    await toggle(dialog, "Severity", "High");
    await expect.poll(() => announcements()).toEqual(["1 Ticket"]);
    const first = announcementNode("1 Ticket");
    expect(first).not.toBeNull();

    // A new node, which assistive technologies announce although its words
    // are the same.
    await toggle(dialog, "Severity", "Critical");
    await expect.poll(() => announcedAgain("1 Ticket", first)).toBe(true);
    expect(announcements()).toEqual(["1 Ticket"]);

    await toggle(dialog, "Priority", "P1");
    await expect
      .poll(() => announcements())
      .toEqual([
        `Sentinel isn't available right now. Try again later. ${REFERENCE}`,
      ]);
    await expect.element(dialog).toBeVisible();
  });

  test("announces what the list shows after a change of a filter while the popover of the filters is open, once, and leaves the focus in the popover", async () => {
    stubTickets({
      list: (query) =>
        query.has("severity")
          ? ticketPage([ROW])
          : ticketPage([ROW, fictionalTicket({ ticket_id: "SNTL-2" })]),
    });
    const { screen } = await renderApp("/tickets?view=new");
    await expect
      .element(tableOf(screen).getByRole("rowheader", { name: "SNTL-2" }))
      .toBeVisible();
    const dialog = await openFilters(screen);
    const high = dialog
      .getByRole("group", { name: "Severity" })
      .getByRole("checkbox", { name: "High" });

    await toggle(dialog, "Severity", "High");

    await expect.element(high).toBeChecked();
    await expect.element(high).toHaveFocus();
    await expect.poll(() => announcements()).toEqual(["1 Ticket"]);
    // Not again by a status region of the popover.
    expect(
      dialog.getByRole("status").filter({ hasText: "1 Ticket" }).query(),
    ).toBeNull();
    await expect
      .element(tableOf(screen).getByRole("rowheader", { name: "SNTL-2" }))
      .not.toBeInTheDocument();
    await expect.element(dialog).toBeVisible();
    await expect.element(high).toHaveFocus();
  });

  test("keeps the end of Filters, its popover, and the next filter in place as the first filter applies, where the row of Filters has room for its number", async () => {
    stubTickets({
      list: (query) =>
        query.has("severity")
          ? ticketPage([ROW])
          : ticketPage([ROW, fictionalTicket({ ticket_id: "SNTL-2" })]),
    });
    // A window in which the views, the search field, and Filters share a row
    // that has room for the number of Filters in both browsers; at 1280 px,
    // Firefox fills the row, and Filters moves to the next one with its
    // number (docs/design-system.md, Lists).
    await page.viewport(1600, 800);
    const { screen } = await renderApp("/tickets?view=new");
    // Once the counts, which move the views and the controls, have arrived.
    await expectTabs(screen, [
      "New 12",
      "Unassigned 1",
      "Analysis 5",
      "Analyzed 3",
      "All 1,250",
      "Assigned to me 4",
    ]);
    await expectSummary(screen);
    const filters = screen.getByRole("button", { name: /^Filters/ });
    const dialog = await openFilters(screen);
    const popover = ancestorOf(
      dialog.element(),
      (element) => getComputedStyle(element).borderTopWidth === "1px",
    );
    const severity = dialog.getByRole("group", { name: "Severity" });
    const place = () => {
      const [top, end] = boxOf(filters.element());
      return {
        // The row and the end of Filters, which widens toward the start with
        // its number.
        filters: [top, end],
        popover: boxOf(popover),
        next: boxOf(severity.getByRole("checkbox", { name: "High" }).element()),
      };
    };
    const before = place();

    await toggle(dialog, "Severity", "Critical");

    await expect
      .element(screen.getByRole("button", { name: "Filters 1 applied" }))
      .toBeVisible();
    await expect.poll(() => announcements()).toEqual(["1 Ticket"]);
    await nextFrames();
    expect(place()).toEqual(before);
  });

  test("announces the failure of a new read of the rows that show while the popover of the filters is open, also before any change", async () => {
    const { stub } = stubTickets();
    const { screen } = await renderApp("/tickets?view=new");
    await expect
      .element(tableOf(screen).getByRole("rowheader", { name: "SNTL-1" }))
      .toBeVisible();
    const dialog = await openFilters(screen);
    expect(announcements()).toEqual([]);

    stub.list = () => errorResponse(503, "DATABASE_UNAVAILABLE");
    await returnToForeground();

    await expect
      .poll(() => announcements())
      .toEqual([
        `This couldn't be updated. Sentinel isn't available right now. Try again later. ${REFERENCE}`,
      ]);
    await expect.element(dialog).toBeVisible();
  });

  test.each([
    [
      "a search alone",
      "?search=curl",
      "No Tickets in this view match the search.",
    ],
    [
      "a filter",
      "?severity=high",
      "No Tickets in this view match the filters.",
    ],
    [
      "a search and a filter",
      "?search=curl&severity=high",
      "No Tickets in this view match the filters.",
    ],
    [
      "a filter, on another page",
      "?view=new&priority=p4&page=3",
      "No Tickets in this view match the filters.",
    ],
    [
      // A reason matches only an ignored Ticket (Sentinel
      // docs/features/tickets/tickets.md, List Tickets).
      "an ignore reason with a status other than Ignored",
      "?status=new&ignore_reason=cna_policy",
      "No Tickets in this view match the filters.",
    ],
  ])(
    "says without Tickets that none match %s, and offers Clear filters, which moves the focus to the heading",
    async (_, search, message) => {
      stubTickets({
        list: (query) =>
          query.has("search") ||
          query.has("severity") ||
          query.has("priority") ||
          query.has("ignore_reason")
            ? ticketPage([])
            : ticketPage([ROW]),
      });
      const { router, screen } = await renderApp(`/tickets${search}`);

      await expect.element(screen.getByText(message)).toBeVisible();
      await expect
        .element(screen.getByText("No Tickets in this view.", { exact: true }))
        .not.toBeInTheDocument();
      const clear = screen.getByRole("button", { name: "Clear filters" });
      // The one of the empty state alone, inside the frame of the table: the
      // toolbar shows none.
      expect(clear.elements()).toHaveLength(1);
      expect(frameOf(screen).contains(clear.element())).toBe(true);
      clear.element().focus();

      await userEvent.keyboard("{Enter}");

      await expect
        .element(tableOf(screen).getByRole("rowheader", { name: "SNTL-1" }))
        .toBeVisible();
      expect(router.state.location.search).not.toHaveProperty("search");
      expect(router.state.location.href).not.toMatch(
        /search=|severity=|priority=|status=|ignore_reason=/,
      );
      await expect
        .element(screen.getByRole("heading", { level: 1, name: "Tickets" }))
        .toHaveFocus();
    },
  );

  test.each([
    ["a search", "?view=new&search=curl"],
    ["a filter", "?view=new&severity=high"],
    ["a sorting", "?view=new&sort=deadline"],
  ])(
    "announces the Tickets that the list shows after %s, and leaves the focus where it was",
    async (_, search) => {
      stubTickets({
        list: (query) =>
          query.get("sort_by") === "priority_then_current_due" &&
          !query.has("search") &&
          !query.has("severity")
            ? ticketPage([ROW, fictionalTicket({ ticket_id: "SNTL-2" })])
            : ticketPage([ROW]),
      });
      const { router, screen } = await renderApp("/tickets?view=new");
      await expect
        .element(tableOf(screen).getByRole("rowheader", { name: "SNTL-2" }))
        .toBeVisible();
      const tab = screen.getByRole("tab", { name: /^New/ });
      tab.element().focus();

      router.history.push(`/tickets${search}`);

      await expect.poll(() => announcements()).toEqual(["1 Ticket"]);
      await expect.element(tab).toHaveFocus();
    },
  );
});
