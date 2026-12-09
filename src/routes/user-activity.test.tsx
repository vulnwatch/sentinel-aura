import { getLocalTimeZone, today } from "@internationalized/date";
import { focusManager } from "@tanstack/react-query";
import { describe, expect, test } from "vitest";
import { page, userEvent, type Locator } from "vitest/browser";
import "../styles.css";
import {
  TicketAuditEventType,
  type ApiKeyListResponse,
  type CurrentUserResponse,
  type OwnTicketAuditEventData,
  type OwnTicketAuditListResponse,
  type UserDirectoryData,
} from "../api/generated/model";
import { formatDate } from "../components/date-time";
import { announcements } from "../test-announcements";
import { nextFrames } from "../test-frames";
import { pointerAwayFrom } from "../test-pointer";
import {
  cvssResponse,
  directoryUserResponse,
  errorResponse,
  FICTIONAL_USER,
  fictionalDirectoryUser,
  fictionalTicketDetail,
  jsonResponse,
  referenceOf,
  sourcesResponse,
  stubApi,
  ticketPage,
  ticketResponse,
  urlOf,
} from "../test-api";
import {
  at,
  client,
  heading,
  KINDS,
  openFilters,
  prepareEachTest,
  readText,
  renderApp,
  toggleKind,
  typesOf,
  type Screen,
} from "./ticket-audit-log/test-support";

// The tab Activity of the page of a user (docs/screens/user.md, Activity;
// States), at the browser's default text size, in the light theme: the
// signed-in user's own events on the Tickets that they can see, from List My
// Ticket Events (Sentinel docs/features/tickets/ticket-audit-log.md, List My
// Ticket Events), as a timeline of their own actions (docs/design-system.md,
// Timelines). The page of a user, its tabs, and the redirects of their paths
// are those of src/routes/user.test.tsx. Its dates and times are local times
// of the browser, sent in UTC as the API sends them, so that the tests hold
// in every time zone.

prepareEachTest();

const ME = "/api/v1/users/me";
// The paths of Get User, below this one.
const USERS = "/api/v1/users/";
const EVENTS = "/api/v1/users/me/tickets/audit-log";
const MY_KEYS = "/api/v1/api-keys";
const TICKETS = "/api/v1/tickets";
const CVSS = "/api/v1/cves/CVE-2099-0012/cvss";
const SOURCES = "/api/v1/cves/CVE-2099-0012/sources";

// The tab on the signed-in user's own page, John Doe's.
const PATH = "/users/jdoe/activity";
// The read of the first page of the events, 50 a page.
const FIRST_PAGE = "page=1&per_page=50";

// The line at the top of the tab.
const LINE =
  "Your actions on the Tickets that you can see. What Sentinel did as a result shows in the audit log of each Ticket.";

// fg-muted of the light theme.
const FG_MUTED = "rgb(89, 99, 110)";

const MESSAGE_UNAVAILABLE =
  "Sentinel isn't available right now. Try again later.";

// The reference of the errors of the tests (src/test-api.ts), as the
// announcer announces it after the message of the error.
const REFERENCE = "Reference: 01890a5d-ac96-774b-bcce-b302099a8057";

// The directory entries of John Doe, the signed-in user, and of Ana Garcia,
// another user, as Get User returns them.
const JOHN: UserDirectoryData = fictionalDirectoryUser({
  id: FICTIONAL_USER.data.id,
  username: FICTIONAL_USER.data.username,
  email: FICTIONAL_USER.data.email,
  full_name: FICTIONAL_USER.data.full_name,
  roles: [],
  assignment_eligibility: "none",
});
const ANA: UserDirectoryData = fictionalDirectoryUser();

// The package and the track of the events of the tests, and the sentence of
// the default event.
const TRACK_DETAIL = {
  package: "fictional-openssl",
  track: "SUSE:FLES-15-SP7:Update",
};
const SET_TRACK =
  "Set fictional-openssl · SUSE:FLES-15-SP7:Update from Analysis to Affected";

// A fictional event of the signed-in user, as List My Ticket Events returns
// it: John Doe set a track of SNTL-12, a Ticket with a CVE that is not
// confidential, from Analysis to Affected, with the fields that a test sets.
// Sentinel records a track status by the name of its enum member (Sentinel
// docs/features/tickets/ticket-audit-log.md, Event Type Contract, Rules).
function ownEvent(
  fields: Partial<OwnTicketAuditEventData> = {},
): OwnTicketAuditEventData {
  return {
    id: "00000000-0000-7000-8000-0000000000e1",
    ticket_id: "SNTL-12",
    cve_id: "CVE-2099-0012",
    is_confidential: false,
    event_type: "track_status_changed",
    old_value: "ANALYSIS",
    new_value: "AFFECTED",
    comment: null,
    detail: TRACK_DETAIL,
    created_at: at(2099, 11, 8, 14, 10),
    actor: referenceOf(FICTIONAL_USER),
    ...fields,
  };
}

// The events of a page, each with an identifier of its own and the fields
// that the test sets.
function eventsOf(
  ...fields: Partial<OwnTicketAuditEventData>[]
): OwnTicketAuditEventData[] {
  return fields.map((field, index) =>
    ownEvent({
      id: `00000000-0000-7000-8000-${String(index + 1).padStart(12, "0")}`,
      ...field,
    }),
  );
}

// A page of List My Ticket Events: the events, of a list of total events.
function eventPage(
  events: OwnTicketAuditEventData[],
  { total = events.length, page: number = 1, perPage = 50 } = {},
): Response {
  const body: OwnTicketAuditListResponse = {
    data: events,
    meta: { total, page: number, per_page: perPage },
  };
  return jsonResponse(200, body);
}

// A page of a number of events, of a list of total events.
function pageOfEvents(count: number, total: number, number = 1): Response {
  return eventPage(eventsOf(...Array.from({ length: count }, () => ({}))), {
    total,
    page: number,
  });
}

// The pages of a list of 63 events, 50 a page.
function pagesOf(query: URLSearchParams): Response {
  const number = Number(query.get("page"));
  const count = number === 1 ? 50 : number === 2 ? 13 : 0;
  return pageOfEvents(count, 63, number);
}

type Responder = (query: URLSearchParams) => Response | Promise<Response>;

interface Stub {
  // The signed-in user.
  user: CurrentUserResponse;
  // The response to Get User, given the identifier of the address.
  person: (identifier: string) => Response | Promise<Response>;
  // The response to List My Ticket Events, given its query.
  events: Responder;
}

// Get User's answer: John Doe and Ana Garcia by their usernames and ids, and
// 404 USER_NOT_FOUND for every other user.
function directoryEntry(identifier: string): Response {
  const user = [JOHN, ANA].find(
    (each) => each.username === identifier || each.id === identifier,
  );
  return user === undefined
    ? errorResponse(404, "USER_NOT_FOUND")
    : directoryUserResponse(user);
}

// Answers the read of the signed-in user, by default John Doe without a
// capability, Get User, List My Ticket Events, by default with one event,
// List My API Keys without keys, and the reads of the Ticket screen of a
// Ticket, as the test sets them, and returns the stub, which a test can
// change, and the spy, whose calls name the requests.
function stubActivity(fields: Partial<Stub> = {}) {
  const stub: Stub = {
    user: FICTIONAL_USER,
    person: directoryEntry,
    events: () => eventPage(eventsOf({})),
    ...fields,
  };
  const spy = stubApi((request) => {
    if (request.path === ME) {
      return jsonResponse(200, stub.user);
    }
    // Before Get User, whose paths it shares the start of.
    if (request.path === EVENTS) {
      return stub.events(request.query);
    }
    if (request.path.startsWith(USERS)) {
      return stub.person(decodeURIComponent(request.path.slice(USERS.length)));
    }
    if (request.path === MY_KEYS) {
      const keys: ApiKeyListResponse = {
        data: [],
        meta: { total: 0, page: 1, per_page: 20 },
      };
      return jsonResponse(200, keys);
    }
    if (/^\/api\/v1\/tickets\/SNTL-\d+$/.test(request.path)) {
      return ticketResponse(
        fictionalTicketDetail({
          ticket_id: request.path.slice(TICKETS.length + 1),
        }),
      );
    }
    if (request.path === TICKETS) {
      return ticketPage([]);
    }
    if (request.path === CVSS) {
      return cvssResponse();
    }
    if (request.path === SOURCES) {
      return sourcesResponse();
    }
    return errorResponse(404, "RESOURCE_NOT_FOUND");
  });
  return { stub, spy };
}

// Answers List My Ticket Events with the events.
function showing(...fields: Partial<OwnTicketAuditEventData>[]) {
  return stubActivity({ events: () => eventPage(eventsOf(...fields)) });
}

// Answers List My Ticket Events with events whose fields hold values that
// the pinned contract does not list, which a later Sentinel release can
// return.
function showingUnlisted(...events: Record<string, unknown>[]) {
  return stubActivity({
    events: () =>
      jsonResponse(200, {
        data: events,
        meta: { total: events.length, page: 1, per_page: 50 },
      }),
  });
}

// The queries of the reads of the events, in their order, each parameter as
// its text.
function eventReads(spy: ReturnType<typeof stubApi>): string[] {
  return spy.mock.calls
    .map(([input]) => urlOf(input))
    .filter((url) => url.pathname === EVENTS)
    .map((url) =>
      [...url.searchParams].map(([key, value]) => `${key}=${value}`).join("&"),
    );
}

function panelOf(screen: Screen) {
  return screen.getByRole("tabpanel", { name: "Activity" });
}

// Renders the tab and waits until it shows the signed-in user's page.
async function renderTab(path = PATH) {
  const rendered = await renderApp(path);
  await expect.element(heading(rendered.screen, "John Doe")).toBeVisible();
  await expect.element(panelOf(rendered.screen)).toBeVisible();
  return rendered;
}

// Renders the tab and waits until it shows its events.
async function renderEvents(path = PATH) {
  const rendered = await renderTab(path);
  await expect
    .element(panelOf(rendered.screen).getByRole("listitem").first())
    .toBeVisible();
  return rendered;
}

// The sentences of the events that the tab shows, in their order.
function sentencesOf(screen: Screen): string[] {
  return panelOf(screen)
    .getByRole("listitem")
    .elements()
    .map((item) =>
      readText(page.elementLocator(item).getByRole("paragraph").element()),
    );
}

function searchFieldOf(screen: Screen) {
  return screen.getByRole("searchbox", { name: "Search events" });
}

// A response that the test gives when it chooses.
function later() {
  let resolve!: (response: Response) => void;
  const promise = new Promise<Response>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

// The tab returns to the foreground after being hidden, once no read is in
// progress: a return during a read joins it rather than reading again
// (TanStack Query's Query.onFocus).
async function returnToForeground() {
  await expect.poll(() => client.isFetching(), { interval: 0 }).toBe(0);
  focusManager.setFocused(false);
  focusManager.setFocused(true);
}

// The elements in the order of the page.
function inPageOrder(...locators: Locator[]): Element[] {
  return locators
    .flatMap((locator) => locator.elements())
    .toSorted((first, second) =>
      first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING
        ? -1
        : 1,
    );
}

// The first and the last instant of a local day, in UTC, which a period
// sends (docs/behaviors.md, Dates and Times, Input).
function startOf(date: string): string {
  const [year = 0, month = 0, day = 0] = date.split("-").map(Number);
  return new Date(year, month - 1, day, 0, 0, 0, 0).toISOString();
}

// The microsecond before the next local day starts.
function endOf(date: string): string {
  const [year = 0, month = 0, day = 0] = date.split("-").map(Number);
  return new Date(new Date(year, month - 1, day + 1).getTime() - 1)
    .toISOString()
    .replace(/\.(\d{3})Z$/, ".$1999Z");
}

// Today, the last day of the period, and the day after it, as the digits
// that a date field takes, its day, its month, and its year.
const TODAY = today(getLocalTimeZone());
const TOMORROW = TODAY.add({ days: 1 });
const TOMORROW_DIGITS = [
  String(TOMORROW.day).padStart(2, "0"),
  String(TOMORROW.month).padStart(2, "0"),
  String(TOMORROW.year),
].join("");

// A part of a date field of the period: 0 the day, 1 the month, 2 the year.
function partOf(dialog: Locator, field: string, index: number): Locator {
  return dialog
    .getByRole("group", { name: field })
    .getByRole("spinbutton")
    .nth(index);
}

// Types a date, such as 01112025, into a date field of the period, from its
// day, which the focus reaches as from the keyboard, opening no calendar.
async function typeDate(dialog: Locator, field: string, digits: string) {
  const part = partOf(dialog, field, 0).element();
  if (part instanceof HTMLElement) {
    part.focus();
  }
  await userEvent.keyboard(digits);
}

// The text of a date field of the period, such as 08/11/2099, or its
// placeholder, dd/mm/yyyy.
function fieldText(dialog: Locator, field: string): string | null {
  return dialog.getByRole("group", { name: field }).element().textContent;
}

// The Clear filters of the empty state, the only one of the screen while the
// popover of the filters is closed.
function clearOfEmptyState(screen: Screen): HTMLElement {
  const inPlace = panelOf(screen)
    .getByRole("button", { name: "Clear filters" })
    .element();
  if (!(inPlace instanceof HTMLElement)) {
    throw new Error("No Clear filters in the empty state");
  }
  return inPlace;
}

describe("the tab", () => {
  test("shows the line, the search field, and Filters above the events, in this order, the line in text-14 and fg-muted, and reads the first 50 events", async () => {
    const { spy } = stubActivity();

    const { screen } = await renderEvents();

    const panel = panelOf(screen);
    const line = panel.getByText(LINE, { exact: true });
    await expect.element(line).toBeVisible();
    const style = getComputedStyle(line.element());
    expect([style.fontSize, style.color]).toEqual(["14px", FG_MUTED]);
    const search = searchFieldOf(screen);
    const filters = panel.getByRole("button", { name: "Filters" });
    expect(inPageOrder(filters, search, line)).toEqual([
      line.element(),
      search.element(),
      filters.element(),
    ]);
    expect(
      screen.getByRole("button", { name: "Clear filters" }).elements(),
    ).toHaveLength(0);
    expect(sentencesOf(screen)).toEqual([SET_TRACK]);
    expect(eventReads(spy)).toEqual([FIRST_PAGE]);
    await expect
      .element(screen.getByRole("tab", { name: "Activity" }))
      .toHaveAttribute("aria-selected", "true");
    expect(document.title).toBe("John Doe – Sentinel");
  });

  test("shows the loading indicator in place of the events until they arrive", async () => {
    const events = later();
    stubActivity({ events: () => events.promise });
    const { screen } = await renderTab();

    await expect
      .element(panelOf(screen).getByRole("progressbar", { name: "Loading" }))
      .toBeVisible();
    await expect.element(searchFieldOf(screen)).toBeVisible();

    events.resolve(eventPage(eventsOf({})));

    await expect.poll(() => sentencesOf(screen)).toEqual([SET_TRACK]);
    await expect
      .element(panelOf(screen).getByRole("progressbar"))
      .not.toBeInTheDocument();
  });

  test("reads the events only once the user of the page has arrived", async () => {
    const person = later();
    const { spy } = stubActivity({ person: () => person.promise });
    const { screen } = await renderApp(PATH);
    await expect
      .element(screen.getByRole("tab", { name: "Activity" }))
      .toHaveAttribute("aria-selected", "true");
    await nextFrames();
    expect(eventReads(spy)).toEqual([]);

    person.resolve(directoryUserResponse(JOHN));

    await expect.poll(() => sentencesOf(screen)).toEqual([SET_TRACK]);
    expect(eventReads(spy)).toEqual([FIRST_PAGE]);
  });

  test("opens at its path without parameters from its tab", async () => {
    stubActivity();
    const { router, screen } = await renderEvents(`${PATH}?search=curl`);
    const tabs = screen.getByRole("tablist", { name: "User" });
    await expect
      .element(tabs.getByRole("tab", { name: "Activity" }))
      .toHaveAttribute("href", PATH);

    await tabs.getByRole("tab", { name: "API keys" }).click();

    await expect
      .poll(() => router.state.location.href)
      .toBe("/users/jdoe/api-keys");
    await expect
      .element(screen.getByRole("tabpanel", { name: "API keys" }))
      .toBeVisible();

    await tabs.getByRole("tab", { name: "Activity" }).click();

    await expect.poll(() => router.state.location.href).toBe(PATH);
    await expect.element(searchFieldOf(screen)).toHaveValue("");
  });

  test("leads from Activity of another user at once, before the user arrives, to the path of the user without its search parameters and anchor, in place of it, and reads no events", async () => {
    const person = later();
    const { spy } = stubActivity({ person: () => person.promise });

    const { router, screen } = await renderApp(
      "/users/agarcia/activity?search=curl&page=2#events",
    );

    await expect.poll(() => router.state.location.href).toBe("/users/agarcia");
    await expect.element(heading(screen, "User")).toBeVisible();

    person.resolve(directoryUserResponse(ANA));

    await expect.element(heading(screen, "Ana Garcia")).toBeVisible();
    await nextFrames();
    expect(router.state.location.href).toBe("/users/agarcia");
    expect(router.history.length).toBe(1);
    expect(screen.getByRole("tablist").elements()).toHaveLength(0);
    expect(eventReads(spy)).toEqual([]);
  });
});

describe("the events", () => {
  test("are grouped by the local day of their date, each day a level-two heading with the day of the week, and within a day by each run of consecutive events of one Ticket, each a level-three heading, newest first", async () => {
    showing(
      { created_at: at(2099, 11, 8, 14, 10) },
      {
        created_at: at(2099, 11, 8, 13, 0),
        event_type: "assignment",
        old_value: null,
        new_value: "asmith",
        detail: null,
      },
      {
        created_at: at(2099, 11, 8, 12, 0),
        ticket_id: "SNTL-18",
        cve_id: "CVE-2099-0018",
        is_confidential: true,
        event_type: "access_grant_added",
        old_value: null,
        new_value: "cwhite",
        detail: null,
      },
      { created_at: at(2099, 11, 8, 11, 0) },
      { created_at: at(2099, 11, 7, 23, 59) },
      {
        created_at: at(2099, 11, 7, 9, 0),
        ticket_id: "SNTL-21",
        cve_id: null,
        event_type: "title_changed",
        old_value: null,
        new_value: "Fictional heap overflow in fictional-lz4",
        detail: null,
      },
    );

    const { screen } = await renderEvents();

    const panel = panelOf(screen);
    expect(
      inPageOrder(
        panel.getByRole("heading", { level: 2 }),
        panel.getByRole("heading", { level: 3 }),
        panel.getByRole("listitem"),
      ).map(readText),
    ).toEqual([
      "Sunday, 8 Nov 2099",
      "SNTL-12 CVE-2099-0012",
      `14:10 ${SET_TRACK}`,
      "13:00 Assigned the Ticket to @asmith",
      "SNTL-18 CVE-2099-0018",
      "12:00 Granted access to @cwhite",
      // The same Ticket again, after another one.
      "SNTL-12 CVE-2099-0012",
      `11:00 ${SET_TRACK}`,
      // The same Ticket again, on another day.
      "Saturday, 7 Nov 2099",
      "SNTL-12 CVE-2099-0012",
      `23:59 ${SET_TRACK}`,
      "SNTL-21",
      "09:00 Set the title of the Ticket to “Fictional heap overflow in fictional-lz4”",
    ]);
    expect(
      panel
        .getByRole("list")
        .elements()
        .map(
          (list) =>
            page.elementLocator(list).getByRole("listitem").elements().length,
        ),
    ).toEqual([2, 1, 1, 1, 1]);
  });

  test("name the Ticket of a group by its identifier as a link to its screen, followed by the lock of a confidential Ticket, and by its CVE ID as text, or by nothing without one", async () => {
    showing(
      {},
      { ticket_id: "SNTL-18", cve_id: "CVE-2099-0018", is_confidential: true },
      { ticket_id: "SNTL-21", cve_id: null },
    );

    const { screen } = await renderEvents();

    const [plain, confidential, withoutCve] = panelOf(screen)
      .getByRole("heading", { level: 3 })
      .all();
    await expect
      .element(plain!.getByRole("link", { name: "SNTL-12", exact: true }))
      .toHaveAttribute("href", "/tickets/SNTL-12");
    expect(plain!.getByRole("img").elements()).toHaveLength(0);
    // The CVE ID is no link, since a CVE has no screen of its own.
    expect(plain!.getByRole("link").elements()).toHaveLength(1);
    const link = confidential!
      .getByRole("link", { name: "SNTL-18", exact: true })
      .element();
    const lock = confidential!.getByRole("img", { name: "Confidential" });
    await expect.element(lock).toBeVisible();
    const cve = confidential!
      .getByText("CVE-2099-0018", { exact: true })
      .element();
    expect(lock.element().getBoundingClientRect().left).toBeGreaterThan(
      link.getBoundingClientRect().right,
    );
    expect(cve.getBoundingClientRect().left).toBeGreaterThan(
      lock.element().getBoundingClientRect().right,
    );
    await expect
      .element(withoutCve!.getByRole("link", { name: "SNTL-21", exact: true }))
      .toHaveAttribute("href", "/tickets/SNTL-21");
    expect(readText(withoutCve!.element())).toBe("SNTL-21");
  });

  test("underline the link of the Ticket of a group only under the pointer, as an identifier in a list", async () => {
    stubActivity();
    const { screen } = await renderEvents();
    const link = panelOf(screen)
      .getByRole("heading", { level: 3 })
      .getByRole("link", { name: "SNTL-12", exact: true });
    const decoration = () =>
      getComputedStyle(link.element()).textDecorationLine;

    // The pointer away from the link, where an earlier test can leave it.
    await pointerAwayFrom(link);
    await expect.poll(decoration).toBe("none");

    await link.hover();

    await expect.poll(decoration).toBe("underline");
  });

  test("show the identifier of a Ticket of another form than the contract's as text, without a link", async () => {
    showing({ ticket_id: "SNTL-0042" });

    const { screen } = await renderEvents();

    const group = panelOf(screen).getByRole("heading", { level: 3 });
    expect(readText(group.element())).toBe("SNTL-0042 CVE-2099-0012");
    expect(group.getByRole("link").elements()).toHaveLength(0);
  });

  test("open the Ticket that the heading of a group names, and move the focus to its heading", async () => {
    stubActivity();
    const { router, screen } = await renderEvents();

    await panelOf(screen)
      .getByRole("heading", { level: 3 })
      .getByRole("link", { name: "SNTL-12" })
      .click();

    await expect
      .poll(() => router.state.location.href)
      .toBe("/tickets/SNTL-12");
    await expect.element(heading(screen, "SNTL-12")).toHaveFocus();
  });

  test.each([
    ["a track status change", {}, SET_TRACK],
    [
      "an assignment",
      {
        event_type: "assignment",
        old_value: null,
        new_value: "asmith",
        detail: null,
      },
      "Assigned the Ticket to @asmith",
    ],
    [
      "a creation, whose sentence is one text",
      {
        event_type: "ticket_created",
        old_value: null,
        new_value: null,
        detail: null,
        comment: "Ticket created manually",
      },
      "Created the Ticket",
    ],
    [
      "a reopen",
      {
        event_type: "status_change",
        old_value: "Ignored",
        new_value: "Analysis",
        detail: null,
      },
      "Changed the status from Ignored to Analysis",
    ],
    [
      "an ignore",
      {
        event_type: "status_change",
        old_value: "New",
        new_value: "Ignored",
        detail: { ignore_reason: "not_shipped" },
      },
      "Ignored the Ticket as Not shipped, from New",
    ],
    [
      "a value that the pinned contract does not list, as received",
      { new_value: "FICTIONAL_STATUS" },
      "Set fictional-openssl · SUSE:FLES-15-SP7:Update from Analysis to FICTIONAL_STATUS",
    ],
    [
      "a comment that the sentence does not say, after it",
      {
        event_type: "ticket_created",
        old_value: null,
        new_value: null,
        detail: null,
        comment: "Fictional import",
      },
      "Created the Ticket · Fictional import",
    ],
  ] as const)(
    "say what the user did in %s, starting with the verb in capitals, without the actor",
    async (_, fields, sentence) => {
      showing(fields);

      const { screen } = await renderEvents();

      expect(sentencesOf(screen)).toEqual([sentence]);
      const panel = panelOf(screen);
      expect(panel.getByText("John Doe").elements()).toHaveLength(0);
      expect(
        panel
          .getByRole("listitem")
          .getByRole("link")
          .elements()
          .filter((link) => link.getAttribute("href")?.startsWith("/users/")),
      ).toHaveLength(0);
    },
  );

  test("start the sentence of every event type of the pinned contract with its verb in capitals", async () => {
    const types = Object.values(TicketAuditEventType);
    showing(
      ...types.map((type) => ({
        event_type: type,
        old_value: null,
        new_value: null,
        detail: null,
      })),
    );

    const { screen } = await renderEvents();

    await expect.poll(() => sentencesOf(screen)).toHaveLength(types.length);
    expect(
      sentencesOf(screen).filter(
        (sentence) => !/^[A-Z][a-z]+(?: |$)/.test(sentence),
      ),
    ).toEqual([]);
  });

  test("show an event type that the pinned contract does not list by its type alone, as received, with its time and none of its values", async () => {
    showingUnlisted({
      ...ownEvent(),
      event_type: "fictional_event",
      old_value: "fictional-old-value",
      new_value: "fictional-new-value",
      detail: { fictional_key: "fictional-detail" },
    });

    const { screen } = await renderEvents();

    expect(sentencesOf(screen)).toEqual(["fictional_event"]);
    const item = panelOf(screen).getByRole("listitem");
    expect(readText(item.element())).toBe("14:10 fictional_event");
    expect(panelOf(screen).element().textContent).not.toMatch(/fictional-/);
  });

  test("stay, marked as being updated, while another search loads, and then announce what the timeline shows, with the focus where it was", async () => {
    const pending = later();
    stubActivity({
      events: (query) =>
        query.has("search") ? pending.promise : eventPage(eventsOf({})),
    });
    const { screen } = await renderEvents();
    const field = searchFieldOf(screen);

    await field.fill("curl");
    await userEvent.keyboard("{Enter}");

    await expect
      .element(panelOf(screen).getByRole("progressbar", { name: "Updating" }))
      .toBeVisible();
    expect(sentencesOf(screen)).toEqual([SET_TRACK]);
    // Nothing is announced while the timeline still shows the events of the
    // search before.
    await nextFrames();
    expect(announcements()).toEqual([]);

    pending.resolve(
      eventPage(
        eventsOf({ new_value: "NOT_AFFECTED" }, { new_value: "FIXED" }),
      ),
    );

    await expect
      .poll(() => sentencesOf(screen))
      .toEqual([
        "Set fictional-openssl · SUSE:FLES-15-SP7:Update from Analysis to Not affected",
        "Set fictional-openssl · SUSE:FLES-15-SP7:Update from Analysis to Fixed",
      ]);
    await expect.poll(() => announcements()).toEqual(["2 events"]);
    await expect
      .element(panelOf(screen).getByRole("progressbar"))
      .not.toBeInTheDocument();
    await expect.element(field).toHaveFocus();
  });
});

describe("the search", () => {
  test("applies a term with Enter, without its surrounding whitespace, at the first page, as a new entry of the browser history", async () => {
    const { spy } = stubActivity();
    const { router, screen } = await renderEvents(`${PATH}?page=2`);
    const field = searchFieldOf(screen);
    await expect.element(field).toHaveAttribute("maxlength", "500");

    await field.fill("  NOT_AFFECTED ");
    await userEvent.keyboard("{Enter}");

    await expect
      .poll(() => router.state.location.href)
      .toBe(`${PATH}?search=NOT_AFFECTED`);
    expect(router.history.length).toBe(2);
    await expect.element(field).toHaveValue("NOT_AFFECTED");
    await expect
      .poll(() => eventReads(spy).at(-1))
      .toBe(`search=NOT_AFFECTED&${FIRST_PAGE}`);
  });

  test("removes the term with its clear button", async () => {
    const { spy } = stubActivity();
    const { router, screen } = await renderEvents(`${PATH}?search=curl`);
    await expect.element(searchFieldOf(screen)).toHaveValue("curl");

    await screen.getByRole("button", { name: "Clear search" }).click();

    await expect.poll(() => router.state.location.href).toBe(PATH);
    expect(router.history.length).toBe(2);
    await expect.poll(() => eventReads(spy).at(-1)).toBe(FIRST_PAGE);
  });
});

describe("the filters", () => {
  test("hold the kinds of the Audit log of a Ticket and the period, both fields empty without a bound, and no actor", async () => {
    stubActivity();
    const { screen } = await renderEvents();

    const dialog = await openFilters(screen);

    // The kinds in their order, none checked.
    const kinds = dialog.getByRole("group", { name: "Kind" });
    expect(kinds.getByRole("checkbox").elements()).toEqual(
      KINDS.map(([label]) =>
        kinds.getByRole("checkbox", { name: label, exact: true }).element(),
      ),
    );
    for (const box of kinds.getByRole("checkbox").all()) {
      await expect.element(box).not.toBeChecked();
    }
    expect(dialog.getByRole("button", { name: /Actor/ }).elements()).toEqual(
      [],
    );
    expect(fieldText(dialog, "From")).toBe("dd/mm/yyyy");
    expect(fieldText(dialog, "To")).toBe("dd/mm/yyyy");
    // The kinds, then the period.
    const from = dialog.getByRole("group", { name: "From" });
    expect(inPageOrder(from, kinds)).toEqual([kinds.element(), from.element()]);
  });

  test.each(KINDS)(
    "send the event types of the kind %s",
    async (_, kind, types) => {
      const { spy } = stubActivity();

      await renderEvents(`${PATH}?kind=${kind}`);

      expect(eventReads(spy)).toEqual([`${typesOf(...types)}&${FIRST_PAGE}`]);
    },
  );

  test("apply a kind at once, at the first page, as a new entry of the browser history, and announce what the timeline shows while the popover is open", async () => {
    const { spy } = stubActivity({
      events: (query) =>
        query.has("event_type")
          ? pageOfEvents(12, 12)
          : eventPage(eventsOf({})),
    });
    const { router, screen } = await renderEvents(`${PATH}?page=2`);
    const dialog = await openFilters(screen);

    await toggleKind(dialog, "Status");

    await expect
      .poll(() => router.state.location.href)
      .toBe(`${PATH}?kind=status`);
    expect(router.history.length).toBe(2);
    await expect
      .poll(() => eventReads(spy).at(-1))
      .toBe(`${typesOf(...KINDS[0][2])}&${FIRST_PAGE}`);
    await expect.poll(() => announcements()).toEqual(["12 events"]);
    await expect.element(dialog).toBeVisible();
    await expect
      .element(screen.getByRole("button", { name: "Filters 1 applied" }))
      .toBeVisible();
  });

  test("apply both dates of the period with Enter, as the first and the last instant of their local days in UTC, as a new entry of the browser history", async () => {
    const { spy } = stubActivity();
    const { router, screen } = await renderEvents(`${PATH}?page=2`);
    const dialog = await openFilters(screen);

    await typeDate(dialog, "From", "01112025");
    await typeDate(dialog, "To", "08112025");
    await userEvent.keyboard("{Enter}");

    await expect
      .poll(() => router.state.location.href)
      .toBe(`${PATH}?from=2025-11-01&to=2025-11-08`);
    expect(router.history.length).toBe(2);
    await expect
      .poll(() => eventReads(spy).at(-1))
      .toBe(
        `from_date=${startOf("2025-11-01")}&to_date=${endOf("2025-11-08")}&${FIRST_PAGE}`,
      );
    await expect
      .element(screen.getByRole("button", { name: "Filters 1 applied" }))
      .toBeVisible();
  });

  test.each([
    ["a day before 1 Jan 1970", "From", "31121969"],
    ["a day after today", "To", TOMORROW_DIGITS],
  ])(
    "apply nothing for %s, and say at its field that it takes the days from 1 Jan 1970 to today",
    async (_, field, digits) => {
      const { spy } = stubActivity();
      const { router, screen } = await renderEvents();
      const dialog = await openFilters(screen);

      await typeDate(dialog, field, digits);
      await userEvent.keyboard("{Enter}");

      await expect
        .element(
          dialog.getByText(
            `Enter a date from 1 Jan 1970 to ${formatDate(TODAY.toString())}.`,
            { exact: true },
          ),
        )
        .toBeVisible();
      expect(router.state.location.href).toBe(PATH);
      expect(router.history.length).toBe(1);
      expect(eventReads(spy)).toEqual([FIRST_PAGE]);
    },
  );

  test("apply the end of the period with today chosen in its calendar, which enables no later day", async () => {
    const { spy } = stubActivity();
    const { router, screen } = await renderEvents();
    const dialog = await openFilters(screen);

    await partOf(dialog, "To", 0).click();

    const calendar = page.getByRole("dialog", { name: /Calendar To/ });
    await expect.element(calendar).toBeVisible();
    await expect
      .element(calendar.getByRole("button", { name: /^Today, / }))
      .toHaveFocus();
    // The focus does not move past today.
    await userEvent.keyboard("{ArrowRight}");
    await expect
      .element(calendar.getByRole("button", { name: /^Today, / }))
      .toHaveFocus();
    await userEvent.keyboard("{Enter}");

    await expect
      .poll(() => router.state.location.href)
      .toBe(`${PATH}?to=${TODAY.toString()}`);
    await expect
      .poll(() => eventReads(spy).at(-1))
      .toBe(`to_date=${endOf(TODAY.toString())}&${FIRST_PAGE}`);
  });

  test("show a date of the URL that the fields do not take, such as a day after today, as it is, and send it", async () => {
    const { spy } = stubActivity();
    const { screen } = await renderEvents(`${PATH}?to=2099-11-08`);

    expect(eventReads(spy)).toEqual([
      `to_date=${endOf("2099-11-08")}&${FIRST_PAGE}`,
    ]);
    const dialog = await openFilters(screen);
    expect(fieldText(dialog, "From")).toBe("dd/mm/yyyy");
    expect(fieldText(dialog, "To")).toBe("08/11/2099");
    expect(dialog.getByRole("alert").elements()).toHaveLength(0);
  });

  test.each([
    ["the kinds", "?kind=status&kind=cve", 1],
    ["the start of the period", "?from=2099-11-01", 1],
    ["the end of the period", "?to=2099-11-08", 1],
    ["the whole period", "?from=2099-11-01&to=2099-11-08", 1],
    [
      "every filter, and not the search",
      "?search=curl&kind=status&from=2099-11-01",
      2,
    ],
  ])("count %s among the filters that apply", async (_, search, count) => {
    stubActivity();
    const { screen } = await renderEvents(`${PATH}${search}`);

    await expect
      .element(
        screen.getByRole("button", {
          name: `Filters ${String(count)} applied`,
        }),
      )
      .toBeVisible();
  });
});

describe("Clear filters", () => {
  test.each([
    ["a search", "?search=curl", "Filters"],
    ["a filter", "?kind=status", "Filters 1 applied"],
    [
      "a search and filters",
      "?search=curl&kind=status&from=2099-11-01",
      "Filters 2 applied",
    ],
  ])(
    "does not show in the toolbar with %s, which Filters ends, after the line and the search field, at the end of its line: %s",
    async (_, search, filters) => {
      stubActivity();
      const { screen } = await renderEvents(`${PATH}${search}`);

      const panel = panelOf(screen);
      const button = panel.getByRole("button", { name: filters, exact: true });
      await expect.element(button).toBeVisible();
      const line = panel.getByText(LINE, { exact: true });
      expect(inPageOrder(button, searchFieldOf(screen), line)).toEqual([
        line.element(),
        searchFieldOf(screen).element(),
        button.element(),
      ]);
      expect(button.element().getBoundingClientRect().right).toBeCloseTo(
        panel.element().getBoundingClientRect().right,
      );
      expect(
        screen.getByRole("button", { name: "Clear filters" }).elements(),
      ).toHaveLength(0);
    },
  );

  test.each([
    ["disabled without a filter, also with a search", "?search=curl", false],
    ["enabled with a filter", "?kind=status", true],
  ])("ends the popover of the filters, %s: %s", async (_, search, enabled) => {
    stubActivity();
    const { screen } = await renderEvents(`${PATH}${search}`);

    const dialog = await openFilters(screen);

    const clear = dialog.getByRole("button", { name: "Clear filters" });
    if (enabled) {
      await expect.element(clear).toBeEnabled();
    } else {
      await expect.element(clear).toBeDisabled();
    }
  });

  test("of the popover removes the filters, keeps the search, at the first page, as a new entry of the browser history, announces what the timeline shows, and leaves the popover open with the focus on its first field", async () => {
    const { spy } = stubActivity({
      events: (query) =>
        query.has("event_type") || query.has("from_date")
          ? eventPage(eventsOf({}))
          : pageOfEvents(12, 12),
    });
    const filtered = `${PATH}?search=curl&kind=status&from=2099-11-01&page=2`;
    const { router, screen } = await renderEvents(filtered);
    const dialog = await openFilters(screen);
    const clear = dialog.getByRole("button", { name: "Clear filters" });
    await expect.element(clear).toBeEnabled();
    clear.element().focus();

    await userEvent.keyboard("{Enter}");

    await expect
      .poll(() => router.state.location.href)
      .toBe(`${PATH}?search=curl`);
    expect(router.history.length).toBe(2);
    await expect
      .poll(() => eventReads(spy).at(-1))
      .toBe(`search=curl&${FIRST_PAGE}`);
    await expect.poll(() => announcements()).toEqual(["12 events"]);
    await expect.element(dialog).toBeVisible();
    await expect.element(clear).toBeDisabled();
    await expect
      .element(
        dialog
          .getByRole("group", { name: "Kind" })
          .getByRole("checkbox", { name: "Status", exact: true }),
      )
      .toHaveFocus();
    expect(fieldText(dialog, "From")).toBe("dd/mm/yyyy");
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

describe("the URL", () => {
  test.each([
    ["a parameter that the tab does not accept", "?view=new", PATH, FIRST_PAGE],
    [
      "an actor, by which the tab does not filter",
      "?actor=system",
      PATH,
      FIRST_PAGE,
    ],
    ["a kind that it does not know", "?kind=fictional", PATH, FIRST_PAGE],
    ["a date that does not exist", "?from=2099-02-30", PATH, FIRST_PAGE],
    ["a date in another form", "?to=2099-11-8", PATH, FIRST_PAGE],
    ["a date and time", "?from=2099-11-01T00:00:00Z", PATH, FIRST_PAGE],
    ["a date before the first", "?from=1969-12-31", PATH, FIRST_PAGE],
    ["a date after the last", "?to=9999-12-31", PATH, FIRST_PAGE],
    [
      "a range whose start follows its end",
      "?from=2099-11-08&to=2099-11-01",
      PATH,
      FIRST_PAGE,
    ],
    ["a repeated date", "?from=2099-11-01&from=2099-11-02", PATH, FIRST_PAGE],
    ["the first page", "?page=1", PATH, FIRST_PAGE],
    ["a page below 1", "?page=0", PATH, FIRST_PAGE],
    [
      "a page beyond the last that Sentinel accepts",
      "?page=2147483648",
      PATH,
      FIRST_PAGE,
    ],
    [
      "a search of more than 500 characters",
      `?search=${"a".repeat(501)}`,
      PATH,
      FIRST_PAGE,
    ],
    ["a search with U+0000", "?search=cu%00rl", PATH, FIRST_PAGE],
    ["a repeated search", "?search=curl&search=ssl", PATH, FIRST_PAGE],
    [
      "a search with surrounding whitespace, without it",
      "?search=%20curl%20",
      `${PATH}?search=curl`,
      `search=curl&${FIRST_PAGE}`,
    ],
    [
      "the kinds once each, in their order, without one that it does not know",
      "?kind=references&kind=status&kind=fictional&kind=references",
      `${PATH}?kind=status&kind=references`,
      `${typesOf(...KINDS[0][2], ...KINDS[6][2])}&${FIRST_PAGE}`,
    ],
    [
      "a parameter that it does not accept, keeping the anchor",
      "?view=new#events",
      `${PATH}#events`,
      FIRST_PAGE,
    ],
  ])(
    "leads from %s to the URL that the tab gives, in place of the URL, and sends no request with it",
    async (_, search, accepted, read) => {
      const { spy } = stubActivity();
      const { router } = await renderTab(`${PATH}${search}`);

      await expect.poll(() => router.state.location.href).toBe(accepted);
      expect(router.history.length).toBe(1);
      await expect.poll(() => eventReads(spy)).toEqual([read]);
    },
  );

  test("keeps every parameter that it accepts, in any order, the first and the last date included, and sends them to List My Ticket Events", async () => {
    const { spy } = stubActivity();
    const search = `?page=2&to=9999-12-30&from=1970-01-01&kind=priority&search=${"a".repeat(500)}`;
    const { router } = await renderTab(`${PATH}${search}`);

    await expect
      .poll(() => eventReads(spy))
      .toEqual([
        `${typesOf("priority_changed")}&search=${"a".repeat(500)}&from_date=${startOf("1970-01-01")}&to_date=${endOf("9999-12-30")}&page=2&per_page=50`,
      ]);
    expect(router.state.location.href).toBe(`${PATH}${search}`);
    expect(router.history.length).toBe(1);
  });

  test("keeps a range of one day", async () => {
    const { spy } = stubActivity();
    const { router } = await renderTab(`${PATH}?from=2099-11-08&to=2099-11-08`);

    await expect
      .poll(() => eventReads(spy))
      .toEqual([
        `from_date=${startOf("2099-11-08")}&to_date=${endOf("2099-11-08")}&${FIRST_PAGE}`,
      ]);
    expect(router.state.location.href).toBe(
      `${PATH}?from=2099-11-08&to=2099-11-08`,
    );
  });
});

describe("the pagination", () => {
  test("shows the range and leads to the next and the previous page, keeping the search and the filters", async () => {
    const { spy } = stubActivity({ events: pagesOf });
    const { router, screen } = await renderEvents(
      `${PATH}?search=curl&kind=status`,
    );
    const pagination = screen.getByRole("navigation", { name: "Pagination" });
    const previous = pagination.getByRole("link", { name: "Previous" });
    const next = pagination.getByRole("link", { name: "Next" });

    await expect.element(pagination.getByText("1–50 of 63")).toBeVisible();
    await expect.element(previous).toHaveAttribute("aria-disabled", "true");
    await expect
      .element(next)
      .toHaveAttribute("href", `${PATH}?search=curl&kind=status&page=2`);

    await next.click();

    await expect.element(pagination.getByText("51–63 of 63")).toBeVisible();
    expect(router.state.location.href).toBe(
      `${PATH}?search=curl&kind=status&page=2`,
    );
    expect(router.history.length).toBe(2);
    expect(eventReads(spy).at(-1)).toBe(
      `${typesOf(...KINDS[0][2])}&search=curl&page=2&per_page=50`,
    );
    await expect.poll(() => announcements()).toEqual(["51–63 of 63 events"]);
    // Next is disabled on the last page, so the focus moves to Previous.
    await expect.element(previous).toHaveFocus();
    await expect
      .element(previous)
      .toHaveAttribute("href", `${PATH}?search=curl&kind=status`);
  });

  test("shows none for a list of one page", async () => {
    stubActivity({ events: () => pageOfEvents(50, 50) });
    const { screen } = await renderEvents();

    await expect.poll(() => sentencesOf(screen)).toHaveLength(50);
    await expect
      .element(screen.getByRole("navigation", { name: "Pagination" }))
      .not.toBeInTheDocument();
  });

  test("goes with the events when the failure of the read of the next page takes their place, and the focus moves to the heading", async () => {
    stubActivity({
      events: (query) =>
        query.get("page") === "2"
          ? errorResponse(503, "DATABASE_UNAVAILABLE")
          : pagesOf(query),
    });
    const { screen } = await renderEvents();
    const next = screen
      .getByRole("navigation", { name: "Pagination" })
      .getByRole("link", { name: "Next" });
    next.element().focus();

    await userEvent.keyboard("{Enter}");

    await expect
      .element(panelOf(screen).getByText(MESSAGE_UNAVAILABLE))
      .toBeVisible();
    await expect
      .element(screen.getByRole("navigation", { name: "Pagination" }))
      .not.toBeInTheDocument();
    expect(panelOf(screen).getByRole("listitem").elements()).toHaveLength(0);
    await expect.element(heading(screen, "John Doe")).toHaveFocus();
  });
});

describe("the empty states", () => {
  test("say that the user has no events, without an action", async () => {
    stubActivity({ events: () => eventPage([]) });
    const { screen } = await renderTab();

    await expect
      .element(panelOf(screen).getByText("No events.", { exact: true }))
      .toBeVisible();
    expect(
      screen.getByRole("button", { name: "Clear filters" }).elements(),
    ).toHaveLength(0);
    await expect.element(searchFieldOf(screen)).toBeVisible();
    await expect.element(panelOf(screen).getByText(LINE)).toBeVisible();
  });

  test.each([
    ["a search alone", "?search=curl", "No events match the search."],
    ["a filter", "?kind=status", "No events match the filters."],
    ["a period", "?from=2099-11-01", "No events match the filters."],
    [
      "a search and a filter",
      "?search=curl&kind=status",
      "No events match the filters.",
    ],
    [
      "a filter, on another page",
      "?kind=status&page=3",
      "No events match the filters.",
    ],
  ])(
    "say without events that none match %s, and offer Clear filters, which moves the focus to the heading",
    async (_, search, message) => {
      stubActivity({
        events: (query) =>
          query.has("search") ||
          query.has("event_type") ||
          query.has("from_date")
            ? eventPage([], { page: Number(query.get("page")) })
            : eventPage(eventsOf({})),
      });
      const { router, screen } = await renderTab(`${PATH}${search}`);

      await expect
        .element(panelOf(screen).getByText(message, { exact: true }))
        .toBeVisible();
      // The one of the empty state alone: the toolbar shows none.
      expect(
        screen.getByRole("button", { name: "Clear filters" }).elements(),
      ).toHaveLength(1);
      clearOfEmptyState(screen).focus();

      await userEvent.keyboard("{Enter}");

      await expect.poll(() => sentencesOf(screen)).toEqual([SET_TRACK]);
      expect(router.state.location.href).toBe(PATH);
      expect(router.history.length).toBe(2);
      await expect.element(heading(screen, "John Doe")).toHaveFocus();
    },
  );

  test("say that a page beyond the last has no events, and lead to the first page, which moves the focus to the heading", async () => {
    stubActivity({ events: pagesOf });
    const { router, screen } = await renderTab(`${PATH}?kind=status&page=5`);
    const first = screen.getByRole("link", { name: "Go to the first page" });

    await expect
      .element(
        panelOf(screen).getByText("There are no events on this page.", {
          exact: true,
        }),
      )
      .toBeVisible();
    await expect
      .element(screen.getByRole("navigation", { name: "Pagination" }))
      .not.toBeInTheDocument();
    await expect.element(first).toHaveAttribute("href", `${PATH}?kind=status`);
    first.element().focus();

    await userEvent.keyboard("{Enter}");

    await expect.poll(() => sentencesOf(screen)).toHaveLength(50);
    expect(router.state.location.href).toBe(`${PATH}?kind=status`);
    await expect.element(heading(screen, "John Doe")).toHaveFocus();
  });
});

describe("the announcements", () => {
  test("say nothing as the tab opens", async () => {
    stubActivity({ events: () => pageOfEvents(12, 12) });
    const { screen } = await renderEvents();

    await expect.poll(() => sentencesOf(screen)).toHaveLength(12);
    await nextFrames();
    expect(announcements()).toEqual([]);
  });

  test.each([
    ["the events of a page", pageOfEvents(12, 12), "12 events"],
    ["one event", pageOfEvents(1, 1), "1 event"],
    ["a page of a longer list", pageOfEvents(50, 63), "1–50 of 63 events"],
    ["the empty state", eventPage([]), "No events match the search."],
  ])(
    "say %s that the timeline shows after a change, and leave the focus where it was",
    async (_, response, announcement) => {
      // Two events as the tab opens, which no case announces, so that the
      // words of the state with which the tab opened do not pass for those
      // of the state after the change.
      stubActivity({
        events: (query) =>
          query.has("search") ? response.clone() : eventPage(eventsOf({}, {})),
      });
      const { router, screen } = await renderEvents();
      const tab = screen.getByRole("tab", { name: "Activity" });
      tab.element().focus();

      router.history.push(`${PATH}?search=curl`);

      await expect.poll(() => announcements()).toEqual([announcement]);
      await expect.element(tab).toHaveFocus();
    },
  );
});

describe("the errors", () => {
  test("show the failure of the read of the events in place of the events as soon as it arrives, announced, with Try again, below the toolbar", async () => {
    let fail = true;
    stubActivity({
      events: () =>
        fail
          ? errorResponse(503, "DATABASE_UNAVAILABLE")
          : eventPage(eventsOf({})),
    });
    const { screen } = await renderTab();

    const message = panelOf(screen).getByText(MESSAGE_UNAVAILABLE);
    await expect.element(message).toBeVisible();
    await expect
      .poll(() => announcements())
      .toEqual([`${MESSAGE_UNAVAILABLE} ${REFERENCE}`]);
    expect(
      searchFieldOf(screen)
        .element()
        .compareDocumentPosition(message.element()) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    fail = false;

    await panelOf(screen).getByRole("button", { name: "Try again" }).click();

    await expect.poll(() => sentencesOf(screen)).toEqual([SET_TRACK]);
  });

  test.each([
    [
      "a status and a code that the contract does not list for it",
      418,
      "FICTIONAL_CODE",
      "Sentinel didn't accept this request.",
      false,
    ],
    [
      "a 5xx with a code that the contract does not list for it",
      507,
      "FICTIONAL_STORAGE_FULL",
      MESSAGE_UNAVAILABLE,
      true,
    ],
  ])(
    "show the presentation of the status of %s",
    async (_, status, code, message, retry) => {
      stubActivity({ events: () => errorResponse(status, code) });
      const { screen } = await renderTab();

      await expect
        .element(panelOf(screen).getByText(message, { exact: true }))
        .toBeVisible();
      expect(
        panelOf(screen).getByRole("button", { name: "Try again" }).elements(),
      ).toHaveLength(retry ? 1 : 0);
    },
  );

  test("keep the events after a new read of them fails, with its warning above them and Try again", async () => {
    const { stub } = stubActivity();
    const { screen } = await renderEvents();

    stub.events = () => errorResponse(503, "DATABASE_UNAVAILABLE");
    await returnToForeground();

    const warning = panelOf(screen).getByText(
      `This couldn't be updated. ${MESSAGE_UNAVAILABLE}`,
    );
    await expect.element(warning).toBeVisible();
    expect(sentencesOf(screen)).toEqual([SET_TRACK]);
    expect(
      warning
        .element()
        .compareDocumentPosition(
          panelOf(screen).getByRole("listitem").element(),
        ) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    stub.events = () => eventPage(eventsOf({ new_value: "FIXED" }));
    await panelOf(screen).getByRole("button", { name: "Try again" }).click();

    await expect
      .poll(() => sentencesOf(screen))
      .toEqual([
        "Set fictional-openssl · SUSE:FLES-15-SP7:Update from Analysis to Fixed",
      ]);
    expect(
      panelOf(screen)
        .getByText(/couldn't be updated/)
        .elements(),
    ).toHaveLength(0);
  });
});
