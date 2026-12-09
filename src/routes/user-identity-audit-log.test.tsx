import { getLocalTimeZone, today } from "@internationalized/date";
import { CircleQuestionMark } from "lucide-react";
import { describe, expect, test } from "vitest";
import { page, userEvent, type Locator } from "vitest/browser";
import { render } from "vitest-browser-react";
import "../styles.css";
import {
  SelfIdentityAuditEventTypeValue,
  type AdminIdentityAuditListResponse,
  type ApiKeyListResponse,
  type CurrentUserResponse,
  type OwnTicketAuditListResponse,
  type SelfIdentityAuditEventData,
  type SelfIdentityAuditListResponse,
  type UserReference,
} from "../api/generated/model";
import { formatDate } from "../components/date-time";
import { announcements } from "../test-announcements";
import {
  directoryUserResponse,
  errorResponse,
  FICTIONAL_USER,
  jsonResponse,
  OTHER_USER,
  referenceOf,
  stubApi,
  urlOf,
} from "../test-api";
import { nextFrames } from "../test-frames";
import { at, toggleKind, typesOf } from "./ticket-audit-log/test-support";
import {
  ADMIN,
  ANA,
  heading,
  JOHN,
  later,
  MESSAGE_FORBIDDEN,
  prepareEachTest,
  readSignedInUserAgain,
  readText,
  renderApp,
  returnToForeground,
  type Screen,
} from "./user-api-keys/test-support";

// The tab Identity audit log of the page of a user (docs/screens/user.md,
// Access; Navigation; Identity audit log; States), at the browser's default
// text size, in the light theme: the identity events of the user's account,
// from List My Identity Audit Events on the signed-in user's own page, and
// from List Identity Audit Events with the user as the target on the page of
// another user (Sentinel docs/features/identity/identity-audit-log.md, List
// My Identity Audit Events; List Identity Audit Events), as a timeline
// (docs/design-system.md, Timelines). The page of a user, its tabs, and the
// redirects of their paths are those of src/routes/user.test.tsx. Its dates
// and times are local times of the browser, sent in UTC as the API sends
// them, so that the tests hold in every time zone.

prepareEachTest();

const ME = "/api/v1/users/me";
// The paths of Get User, below this one.
const USERS = "/api/v1/users/";
// List My Identity Audit Events, whose path starts as those of Get User, and
// List Identity Audit Events.
const MY_EVENTS = "/api/v1/users/me/audit-log";
const ALL_EVENTS = "/api/v1/admin/identity/audit-log";
// The reads of the other tabs of the page: List My Ticket Events, of
// Activity, whose path starts as those of Get User, and the reads of API
// keys.
const MY_TICKET_EVENTS = "/api/v1/users/me/tickets/audit-log";
const MY_KEYS = "/api/v1/api-keys";
const ALL_KEYS = "/api/v1/admin/api-keys";

// The tab on the signed-in user's own page, John Doe's, and on the page of
// another user, Ana Garcia's.
const OWN_PATH = "/users/jdoe/identity-audit-log";
const OTHER_PATH = "/users/agarcia/identity-audit-log";
// The read of the first page of the events, 50 a page.
const FIRST_PAGE = "page=1&per_page=50";

// The line at the top of the tab, on the user's own page and on the page of
// another user.
const OWN_LINE =
  "The changes to your account and who made them. Sign-ins don't show here.";
const OTHER_LINE =
  "The changes to this user's account and who made them. Sign-ins don't show here.";

// fg-muted of the light theme.
const FG_MUTED = "rgb(89, 99, 110)";

const MESSAGE_UNAVAILABLE =
  "Sentinel isn't available right now. Try again later.";

// The reference of the errors of the tests (src/test-api.ts), as the
// announcer announces it after the message of the error.
const REFERENCE = "Reference: 01890a5d-ac96-774b-bcce-b302099a8057";

// The actors of the events of the tests: Alice Smith, an administrator; John
// Doe, the signed-in user; and Ana Garcia, the user of the page of another
// user, whom the events of her page name as their target.
const ALICE: UserReference = referenceOf(OTHER_USER);
const JOHN_REFERENCE: UserReference = referenceOf(FICTIONAL_USER);
const ANA_REFERENCE: UserReference = {
  id: ANA.id,
  username: ANA.username,
  full_name: ANA.full_name,
  active: ANA.active,
  bot: ANA.bot,
  avatar_url: ANA.avatar_url,
};

// The id of the API key of the events of the tests.
const KEY_ID = "00000000-0000-7000-8000-0000000000a1";

// The detail of a role of an external group (Sentinel
// docs/features/identity/identity-audit-log.md, detail JSONB Schema
// Contract).
const MAPPING = { source: "external_sync", mapping: "SecurityTeam" };
// The detail of another event of an external sync.
const EXTERNAL_SYNC = { source: "external_sync" };

// The sentence of the default event.
const RESET = "Alice Smith reset the password";

// The kinds and the event types that each sends (docs/screens/user.md,
// Identity audit log).
const KINDS = [
  [
    "Account",
    "account",
    ["user_created", "user_deactivated", "user_reactivated", "password_reset"],
  ],
  ["Roles", "roles", ["role_added", "role_removed"]],
  [
    "Profile",
    "profile",
    [
      "username_changed",
      "email_changed",
      "full_name_changed",
      "bot_changed",
      "manager_changed",
    ],
  ],
  ["API keys", "api-keys", ["api_key_created", "api_key_revoked"]],
] as const;

// A fictional identity event, as List My Identity Audit Events returns it:
// Alice Smith reset the password of the user, with the fields that a test
// sets.
function identityEvent(
  fields: Partial<SelfIdentityAuditEventData> = {},
): SelfIdentityAuditEventData {
  return {
    id: "00000000-0000-7000-8000-0000000000e1",
    event_type: "password_reset",
    old_value: null,
    new_value: null,
    detail: null,
    created_at: at(2099, 11, 8, 14, 10),
    actor: ALICE,
    ...fields,
  };
}

// The events of a page, each with an identifier of its own and the fields
// that the test sets.
function eventsOf(
  ...fields: Partial<SelfIdentityAuditEventData>[]
): SelfIdentityAuditEventData[] {
  return fields.map((field, index) =>
    identityEvent({
      id: `00000000-0000-7000-8000-${String(index + 1).padStart(12, "0")}`,
      ...field,
    }),
  );
}

// The place of a page of events in its list: the number of events of the
// list, the number of the page, and the number of events of a page.
interface PageOf {
  total?: number;
  page?: number;
  perPage?: number;
}

// A page of List My Identity Audit Events: the events, of a list of total
// events.
function eventPage(
  events: SelfIdentityAuditEventData[],
  { total = events.length, page: number = 1, perPage = 50 }: PageOf = {},
): Response {
  const body: SelfIdentityAuditListResponse = {
    data: events,
    meta: { total, page: number, per_page: perPage },
  };
  return jsonResponse(200, body);
}

// A page of List Identity Audit Events on the page of Ana Garcia: the
// events, each with her as its target, of a list of total events.
function adminEventPage(
  events: SelfIdentityAuditEventData[],
  { total = events.length, page: number = 1, perPage = 50 }: PageOf = {},
): Response {
  const body: AdminIdentityAuditListResponse = {
    data: events.map((event) => ({ ...event, target_user: ANA_REFERENCE })),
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
  // The response to List My Identity Audit Events, given its query.
  mine: Responder;
  // The response to List Identity Audit Events, given its query.
  all: Responder;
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

// List My Ticket Events's response without events, and the response of the
// reads of API keys without keys, which the other tabs of the page read.
const NO_TICKET_EVENTS: OwnTicketAuditListResponse = {
  data: [],
  meta: { total: 0, page: 1, per_page: 50 },
};
const NO_KEYS: ApiKeyListResponse = {
  data: [],
  meta: { total: 0, page: 1, per_page: 20 },
};

// Answers the read of the signed-in user, by default John Doe without a
// capability, Get User, and both reads of the events, by default with one
// event, as the test sets them, and the reads of the other tabs without
// events or keys, and returns the stub, which a test can change, and the
// spy, whose calls name the requests.
function stubLog(fields: Partial<Stub> = {}) {
  const stub: Stub = {
    user: FICTIONAL_USER,
    person: directoryEntry,
    mine: () => eventPage(eventsOf({})),
    all: () => adminEventPage(eventsOf({})),
    ...fields,
  };
  const spy = stubApi((request) => {
    if (request.path === ME) {
      return jsonResponse(200, stub.user);
    }
    // Before Get User, whose paths they share the start of.
    if (request.path === MY_EVENTS) {
      return stub.mine(request.query);
    }
    if (request.path === MY_TICKET_EVENTS) {
      return jsonResponse(200, NO_TICKET_EVENTS);
    }
    if (request.path.startsWith(USERS)) {
      return stub.person(decodeURIComponent(request.path.slice(USERS.length)));
    }
    if (request.path === ALL_EVENTS) {
      return stub.all(request.query);
    }
    if (request.path === MY_KEYS || request.path === ALL_KEYS) {
      return jsonResponse(200, NO_KEYS);
    }
    return errorResponse(404, "RESOURCE_NOT_FOUND");
  });
  return { stub, spy };
}

// Answers List My Identity Audit Events with the events.
function showing(...fields: Partial<SelfIdentityAuditEventData>[]) {
  return stubLog({ mine: () => eventPage(eventsOf(...fields)) });
}

// Answers List My Identity Audit Events with events whose fields hold values
// that the pinned contract does not list for it, which a later Sentinel
// release can return.
function showingUnlisted(...events: Record<string, unknown>[]) {
  return stubLog({
    mine: () =>
      jsonResponse(200, {
        data: events,
        meta: { total: events.length, page: 1, per_page: 50 },
      }),
  });
}

// The answer of List Identity Audit Events as Sentinel gives it to the
// signed-in user of the stub, as it is when the request arrives: the events
// to a user who holds manage_users, and 403 otherwise.
function forManagers(stub: Stub): Responder {
  return () =>
    stub.user.data.capabilities.includes("manage_users")
      ? adminEventPage(eventsOf({}))
      : errorResponse(403, "AUTH_INSUFFICIENT_PERMISSION");
}

// The queries of the reads of the events of the path, in their order, each
// parameter as its text.
function eventReads(spy: ReturnType<typeof stubApi>, path = MY_EVENTS) {
  return spy.mock.calls
    .map(([input]) => urlOf(input))
    .filter((url) => url.pathname === path)
    .map((url) =>
      [...url.searchParams].map(([key, value]) => `${key}=${value}`).join("&"),
    );
}

function panelOf(screen: Screen) {
  return screen.getByRole("tabpanel", { name: "Identity audit log" });
}

function tabOf(screen: Screen) {
  return screen
    .getByRole("tablist", { name: "User" })
    .getByRole("tab", { name: "Identity audit log", exact: true });
}

// Filters, without a filter that applies.
function filtersOf(screen: Screen) {
  return panelOf(screen).getByRole("button", { name: "Filters", exact: true });
}

// Renders the tab and waits until it shows the user of the page.
async function renderTab(path = OWN_PATH, name = "John Doe") {
  const rendered = await renderApp(path);
  await expect.element(heading(rendered.screen, name)).toBeVisible();
  await expect.element(panelOf(rendered.screen)).toBeVisible();
  return rendered;
}

// Renders the tab and waits until it shows its events.
async function renderEvents(path = OWN_PATH, name = "John Doe") {
  const rendered = await renderTab(path, name);
  await expect
    .element(panelOf(rendered.screen).getByRole("listitem").first())
    .toBeVisible();
  return rendered;
}

// The sentences of the events that the tab shows, in their order, each
// starting with its actor.
function sentencesOf(screen: Screen): string[] {
  return panelOf(screen)
    .getByRole("listitem")
    .elements()
    .map((item) =>
      readText(page.elementLocator(item).getByRole("paragraph").element()),
    );
}

// Opens the popover of the filters, and returns it.
async function openFilters(screen: Screen) {
  await screen.getByRole("button", { name: /^Filters/ }).click();
  const dialog = screen.getByRole("dialog", { name: "Filters" });
  await expect.element(dialog).toBeVisible();
  return dialog;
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

// Whether the second element follows the first in the page.
function follows(first: Locator, second: Locator): boolean {
  return (
    (first.element().compareDocumentPosition(second.element()) &
      Node.DOCUMENT_POSITION_FOLLOWING) !==
    0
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

// Types a date, such as 01112025, into a date field of the period, from its
// day, which the focus reaches as from the keyboard, opening no calendar.
async function typeDate(dialog: Locator, field: string, digits: string) {
  const part = dialog
    .getByRole("group", { name: field })
    .getByRole("spinbutton")
    .first()
    .element();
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
  test.each<[string, CurrentUserResponse]>([
    ["a user without manage_users", FICTIONAL_USER],
    ["a user who holds manage_users", ADMIN],
  ])(
    "reads the signed-in user's own events from List My Identity Audit Events, 50 a page, once the user has arrived, for %s, and not List Identity Audit Events",
    async (_, user) => {
      const person = later();
      const { spy } = stubLog({ user, person: () => person.promise });
      const { screen } = await renderApp(OWN_PATH);
      await expect
        .element(tabOf(screen))
        .toHaveAttribute("aria-selected", "true");
      // The frames in which the tab would render and send its read.
      await nextFrames();
      expect(eventReads(spy)).toEqual([]);

      person.resolve(directoryUserResponse(JOHN));

      await expect.poll(() => sentencesOf(screen)).toEqual([RESET]);
      expect(eventReads(spy)).toEqual([FIRST_PAGE]);
      expect(eventReads(spy, ALL_EVENTS)).toEqual([]);
    },
  );

  test("says on the user's own page what the events hold, in text-14 and fg-muted, followed by Filters, without a search field, above the events", async () => {
    stubLog();

    const { screen } = await renderEvents();

    const panel = panelOf(screen);
    const line = panel.getByText(OWN_LINE, { exact: true });
    await expect.element(line).toBeVisible();
    const style = getComputedStyle(line.element());
    expect([style.fontSize, style.color]).toEqual(["14px", FG_MUTED]);
    const filters = filtersOf(screen);
    const event = panel.getByRole("listitem");
    expect(inPageOrder(event, filters, line)).toEqual([
      line.element(),
      filters.element(),
      event.element(),
    ]);
    expect(panel.getByRole("searchbox").elements()).toHaveLength(0);
    expect(panel.getByText(OTHER_LINE).elements()).toHaveLength(0);
    expect(
      screen.getByRole("button", { name: "Clear filters" }).elements(),
    ).toHaveLength(0);
    await expect
      .element(tabOf(screen))
      .toHaveAttribute("aria-selected", "true");
    expect(document.title).toBe("John Doe – Sentinel");
  });

  test("reads the events of another user from List Identity Audit Events with the user's id, not the username, as target_user, for a user who holds manage_users, and says that they are the changes to this user's account", async () => {
    const { spy } = stubLog({ user: ADMIN });

    const { screen } = await renderEvents(OTHER_PATH, "Ana Garcia");

    expect(eventReads(spy, ALL_EVENTS)).toEqual([
      `${FIRST_PAGE}&target_user=${ANA.id}`,
    ]);
    expect(eventReads(spy)).toEqual([]);
    expect(sentencesOf(screen)).toEqual([RESET]);
    const panel = panelOf(screen);
    await expect
      .element(panel.getByText(OTHER_LINE, { exact: true }))
      .toBeVisible();
    expect(panel.getByText(OWN_LINE).elements()).toHaveLength(0);
    expect(panel.getByRole("searchbox").elements()).toHaveLength(0);
  });

  test("shows the refusal of List Identity Audit Events in place of the events on the page of another user to a user without manage_users, below the toolbar, announced, with Filters still usable", async () => {
    const { spy } = stubLog({
      all: () => errorResponse(403, "AUTH_INSUFFICIENT_PERMISSION"),
    });

    const { screen } = await renderTab(OTHER_PATH, "Ana Garcia");

    const panel = panelOf(screen);
    const refusal = panel.getByText(MESSAGE_FORBIDDEN, { exact: true });
    await expect.element(refusal).toBeVisible();
    expect(follows(filtersOf(screen), refusal)).toBe(true);
    expect(panel.getByRole("listitem").elements()).toHaveLength(0);
    await expect.poll(() => announcements()).toEqual([MESSAGE_FORBIDDEN]);
    expect(eventReads(spy, ALL_EVENTS)).toEqual([
      `${FIRST_PAGE}&target_user=${ANA.id}`,
    ]);
    expect(eventReads(spy)).toEqual([]);
    await expect
      .element(panel.getByText(OTHER_LINE, { exact: true }))
      .toBeVisible();
    await expect
      .element(tabOf(screen))
      .toHaveAttribute("aria-selected", "true");
    await openFilters(screen);
  });

  test("reads the events of another user again when a read of the signed-in user tells that they now hold manage_users, which replace the refusal", async () => {
    const { spy, stub } = stubLog();
    stub.all = forManagers(stub);
    const { screen } = await renderTab(OTHER_PATH, "Ana Garcia");
    await expect
      .element(panelOf(screen).getByText(MESSAGE_FORBIDDEN))
      .toBeVisible();
    const reads = eventReads(spy, ALL_EVENTS).length;

    stub.user = ADMIN;
    await returnToForeground();

    await expect.poll(() => sentencesOf(screen)).toEqual([RESET]);
    expect(eventReads(spy, ALL_EVENTS)).toHaveLength(reads + 1);
    expect(panelOf(screen).getByText(MESSAGE_FORBIDDEN).query()).toBeNull();
  });

  test("reads the events of another user again when a read of the signed-in user tells that they no longer hold manage_users, whose refusal replaces the events", async () => {
    const { spy, stub } = stubLog({ user: ADMIN });
    stub.all = forManagers(stub);
    const { screen } = await renderEvents(OTHER_PATH, "Ana Garcia");
    const reads = eventReads(spy, ALL_EVENTS).length;

    // Only the signed-in user is read again: the return of the tab to the
    // foreground would also read the events again by itself, as they show.
    stub.user = FICTIONAL_USER;
    await readSignedInUserAgain();

    await expect
      .element(panelOf(screen).getByText(MESSAGE_FORBIDDEN, { exact: true }))
      .toBeVisible();
    expect(eventReads(spy, ALL_EVENTS)).toHaveLength(reads + 1);
    expect(sentencesOf(screen)).toEqual([]);
  });

  test("shows the loading indicator in place of the events until they arrive, below the toolbar", async () => {
    const events = later();
    stubLog({ mine: () => events.promise });
    const { screen } = await renderTab();

    const loading = panelOf(screen).getByRole("progressbar", {
      name: "Loading",
    });
    await expect.element(loading).toBeVisible();
    await expect.element(filtersOf(screen)).toBeVisible();
    expect(follows(filtersOf(screen), loading)).toBe(true);

    events.resolve(eventPage(eventsOf({})));

    await expect.poll(() => sentencesOf(screen)).toEqual([RESET]);
    await expect
      .element(panelOf(screen).getByRole("progressbar"))
      .not.toBeInTheDocument();
  });

  test("opens at its path without parameters from its tab", async () => {
    stubLog();
    const { router, screen } = await renderEvents(`${OWN_PATH}?kind=roles`);
    const tabs = screen.getByRole("tablist", { name: "User" });
    await expect.element(tabOf(screen)).toHaveAttribute("href", OWN_PATH);

    await tabs.getByRole("tab", { name: "API keys" }).click();

    await expect
      .poll(() => router.state.location.href)
      .toBe("/users/jdoe/api-keys");
    await expect
      .element(screen.getByRole("tabpanel", { name: "API keys" }))
      .toBeVisible();

    await tabOf(screen).click();

    await expect.poll(() => router.state.location.href).toBe(OWN_PATH);
    await expect.element(filtersOf(screen)).toBeVisible();
  });
});

describe("the events", () => {
  test("are grouped by the local day of their date, newest first, each day a level-two heading with the day of the week, and each event with its time", async () => {
    showing(
      { created_at: at(2099, 11, 8, 14, 10) },
      {
        created_at: at(2099, 11, 8, 9, 5),
        actor: null,
        event_type: "manager_changed",
        old_value: null,
        new_value: "bwilson",
      },
      {
        created_at: at(2099, 11, 7, 23, 59),
        actor: JOHN_REFERENCE,
        event_type: "api_key_created",
        new_value: "ci.production",
        detail: { key_id: KEY_ID },
      },
    );

    const { screen } = await renderEvents();

    const panel = panelOf(screen);
    expect(
      inPageOrder(
        panel.getByRole("heading", { level: 2 }),
        panel.getByRole("listitem"),
      ).map(readText),
    ).toEqual([
      "Sunday, 8 Nov 2099",
      "14:10 Alice Smith reset the password",
      "09:05 System set the manager to @bwilson",
      "Saturday, 7 Nov 2099",
      "23:59 John Doe created the API key ci.production",
    ]);
    expect(
      panel
        .getByRole("list")
        .elements()
        .map(
          (list) =>
            page.elementLocator(list).getByRole("listitem").elements().length,
        ),
    ).toEqual([2, 1]);
  });

  test("start with the actor, a link to their page, or System without one, which links nowhere, and show a username that the event records as @ and the username, at weight 500, without a link", async () => {
    showing(
      {},
      {
        actor: null,
        event_type: "manager_changed",
        old_value: null,
        new_value: "bwilson",
      },
      {
        actor: JOHN_REFERENCE,
        event_type: "username_changed",
        old_value: "jdoe",
        new_value: "john.doe",
      },
    );

    const { screen } = await renderEvents();

    const [person, system, renamed] = panelOf(screen)
      .getByRole("listitem")
      .all();
    const actor = person!.getByRole("link", { name: "Alice Smith" });
    expect(person!.getByRole("link").elements()).toEqual([actor.element()]);
    await expect.element(actor).toHaveAttribute("href", "/users/asmith");
    expect(readText(system!.getByRole("paragraph").element())).toBe(
      "System set the manager to @bwilson",
    );
    expect(system!.getByRole("link").elements()).toHaveLength(0);
    const self = renamed!.getByRole("link", { name: "John Doe" });
    // The actor alone, not the usernames that the event records.
    expect(renamed!.getByRole("link").elements()).toEqual([self.element()]);
    await expect.element(self).toHaveAttribute("href", "/users/jdoe");
    for (const username of ["@jdoe", "@john.doe"]) {
      const shown = renamed!.getByText(username, { exact: true }).element();
      expect(getComputedStyle(shown).fontWeight).toBe("500");
    }
    const manager = system!.getByText("@bwilson", { exact: true }).element();
    expect(getComputedStyle(manager).fontWeight).toBe("500");
  });

  test("mark each event with the icon of its kind, as the kinds of the filters show it, and an event type that the pinned contract does not list, or one of a role mapping, with circle-question-mark", async () => {
    showingUnlisted(
      ...[
        "user_created",
        "role_added",
        "email_changed",
        "api_key_created",
        "fictional_event",
        "role_mapping_created",
      ].map((type, index) => ({
        ...identityEvent({
          id: `00000000-0000-7000-8000-00000000000${String(index + 1)}`,
        }),
        event_type: type,
      })),
    );
    const { screen } = await renderEvents();
    // The marker, hidden from assistive technologies, comes first in its
    // row, before the avatar of the actor.
    const markers = panelOf(screen)
      .getByRole("listitem")
      .elements()
      .map((item) => item.querySelector("svg"));
    const unknown = await render(<CircleQuestionMark />);
    const questionMark = unknown.container.querySelector("svg")?.innerHTML;

    const dialog = await openFilters(screen);

    const kinds = dialog.getByRole("group", { name: "Kind" });
    const icons = KINDS.map(
      ([label]) =>
        kinds.getByText(label, { exact: true }).element().querySelector("svg")
          ?.innerHTML,
    );
    expect(new Set([...icons, questionMark]).size).toBe(5);
    expect(markers.map((marker) => marker?.innerHTML)).toEqual([
      ...icons,
      questionMark,
      questionMark,
    ]);
    expect(
      markers.every(
        (marker) => marker?.closest('[aria-hidden="true"]') !== null,
      ),
    ).toBe(true);
  });

  test.each<[string, Partial<SelfIdentityAuditEventData>, string]>([
    [
      "a creation of the account",
      { event_type: "user_created", new_value: "jdoe" },
      "Alice Smith created the account @jdoe",
    ],
    [
      "a creation of the account without its username",
      { event_type: "user_created", new_value: null },
      "Alice Smith created the account",
    ],
    [
      "a deactivation, with its reason as a comment",
      {
        event_type: "user_deactivated",
        old_value: "active",
        new_value: "inactive",
        detail: { reason: "deactivated via CLI (manage-user deactivate)" },
      },
      "Alice Smith deactivated the account · deactivated via CLI (manage-user deactivate)",
    ],
    [
      "a deactivation through the API, without its reason, which says no more than the sentence",
      {
        event_type: "user_deactivated",
        old_value: "active",
        new_value: "inactive",
        detail: { reason: "deactivated by admin via API" },
      },
      "Alice Smith deactivated the account",
    ],
    [
      "a deactivation without a reason",
      {
        event_type: "user_deactivated",
        old_value: "active",
        new_value: "inactive",
        detail: null,
      },
      "Alice Smith deactivated the account",
    ],
    [
      "a deactivation with an empty reason, without a comment",
      {
        event_type: "user_deactivated",
        old_value: "active",
        new_value: "inactive",
        detail: { reason: "" },
      },
      "Alice Smith deactivated the account",
    ],
    [
      "a reactivation",
      {
        event_type: "user_reactivated",
        old_value: "inactive",
        new_value: "active",
      },
      "Alice Smith reactivated the account",
    ],
    ["a reset of the password", {}, RESET],
    [
      "an added role, by its name",
      { event_type: "role_added", new_value: "vulnerability_analyst" },
      "Alice Smith added the role Vulnerability analyst",
    ],
    [
      "a removed role, by its name",
      { event_type: "role_removed", old_value: "admin" },
      "Alice Smith removed the role Admin",
    ],
    [
      "a role added through an external group",
      {
        actor: null,
        event_type: "role_added",
        new_value: "admin",
        detail: MAPPING,
      },
      "System added the role Admin through the external group SecurityTeam",
    ],
    [
      "a role removed through an external group",
      {
        actor: null,
        event_type: "role_removed",
        old_value: "vulnerability_analyst",
        detail: MAPPING,
      },
      "System removed the role Vulnerability analyst through the external group SecurityTeam",
    ],
    [
      "an added role without its name",
      { event_type: "role_added", new_value: null },
      "Alice Smith added a role",
    ],
    [
      "a removed role without its name",
      { event_type: "role_removed", old_value: null },
      "Alice Smith removed a role",
    ],
    [
      "a role that the pinned contract does not list, as received",
      { event_type: "role_added", new_value: "fictional_role" },
      "Alice Smith added the role fictional_role",
    ],
    [
      "a change of the username",
      {
        event_type: "username_changed",
        old_value: "jdoe",
        new_value: "john.doe",
      },
      "Alice Smith changed the username from @jdoe to @john.doe",
    ],
    [
      "a change of the email",
      {
        event_type: "email_changed",
        old_value: "john.doe@example.com",
        new_value: "jdoe@example.com",
      },
      "Alice Smith changed the email from john.doe@example.com to jdoe@example.com",
    ],
    [
      "a change of the full name",
      {
        event_type: "full_name_changed",
        old_value: "John Doe",
        new_value: "John Doe-Smith",
      },
      "Alice Smith changed the full name from “John Doe” to “John Doe-Smith”",
    ],
    [
      "a full name set without an earlier one",
      {
        event_type: "full_name_changed",
        old_value: null,
        new_value: "John Doe",
      },
      "Alice Smith set the full name to “John Doe”",
    ],
    [
      "a full name removed without a new one",
      {
        event_type: "full_name_changed",
        old_value: "John Doe",
        new_value: null,
      },
      "Alice Smith removed the full name “John Doe”",
    ],
    [
      "a change of the full name without either value",
      { event_type: "full_name_changed", old_value: null, new_value: null },
      "Alice Smith changed the full name",
    ],
    [
      "the marking as a bot account",
      { event_type: "bot_changed", old_value: "false", new_value: "true" },
      "Alice Smith marked the account as a bot account",
    ],
    [
      "the marking as not a bot account",
      { event_type: "bot_changed", old_value: "true", new_value: "false" },
      "Alice Smith marked the account as not a bot account",
    ],
    [
      "a bot marker of another value, as received",
      { event_type: "bot_changed", old_value: "false", new_value: "fictional" },
      "Alice Smith changed the bot marker from false to fictional",
    ],
    [
      "a manager set without an earlier one",
      {
        actor: null,
        event_type: "manager_changed",
        old_value: null,
        new_value: "bwilson",
      },
      "System set the manager to @bwilson",
    ],
    [
      "a change of the manager",
      {
        actor: null,
        event_type: "manager_changed",
        old_value: "bwilson",
        new_value: "cwhite",
      },
      "System changed the manager from @bwilson to @cwhite",
    ],
    [
      "a manager removed without a new one",
      {
        actor: null,
        event_type: "manager_changed",
        old_value: "bwilson",
        new_value: null,
      },
      "System removed the manager @bwilson",
    ],
    [
      "a created API key",
      {
        actor: JOHN_REFERENCE,
        event_type: "api_key_created",
        new_value: "ci.production",
        detail: { key_id: KEY_ID },
      },
      "John Doe created the API key ci.production",
    ],
    [
      "a created API key without its name",
      {
        actor: JOHN_REFERENCE,
        event_type: "api_key_created",
        new_value: null,
        detail: { key_id: KEY_ID },
      },
      "John Doe created an API key",
    ],
    [
      "a revoked API key",
      {
        event_type: "api_key_revoked",
        old_value: "ci.production",
        detail: { key_id: KEY_ID },
      },
      "Alice Smith revoked the API key ci.production",
    ],
    [
      "a revocation as the account was deactivated",
      {
        actor: null,
        event_type: "api_key_revoked",
        old_value: "ci.production",
        detail: { key_id: KEY_ID, reason: "user_deactivated" },
      },
      "System revoked the API key ci.production, as the account was deactivated",
    ],
    [
      "a revoked API key without its name",
      {
        event_type: "api_key_revoked",
        old_value: null,
        detail: { key_id: KEY_ID },
      },
      "Alice Smith revoked an API key",
    ],
    [
      "a revocation of another reason, with the reason as a comment",
      {
        event_type: "api_key_revoked",
        old_value: "ci.production",
        detail: { key_id: KEY_ID, reason: "fictional_reason" },
      },
      "Alice Smith revoked the API key ci.production · fictional_reason",
    ],
    [
      "a revocation with an empty reason, without a comment",
      {
        event_type: "api_key_revoked",
        old_value: "ci.production",
        detail: { key_id: KEY_ID, reason: "" },
      },
      "Alice Smith revoked the API key ci.production",
    ],
  ])("say who made %s and what they did", async (_, fields, sentence) => {
    showing(fields);

    const { screen } = await renderEvents();

    expect(sentencesOf(screen)).toEqual([sentence]);
  });

  test.each<[string, Partial<SelfIdentityAuditEventData>, string]>([
    [
      "a creation of the account",
      { event_type: "user_created", new_value: "jdoe" },
      "System created the account @jdoe, in an external sync",
    ],
    [
      "a deactivation, before its reason",
      {
        event_type: "user_deactivated",
        old_value: "active",
        new_value: "inactive",
        detail: { reason: "external_sync_missing", ...EXTERNAL_SYNC },
      },
      "System deactivated the account, in an external sync · external_sync_missing",
    ],
    [
      "a reactivation",
      {
        event_type: "user_reactivated",
        old_value: "inactive",
        new_value: "active",
      },
      "System reactivated the account, in an external sync",
    ],
    [
      "a change of the email",
      {
        event_type: "email_changed",
        old_value: "john.doe@example.com",
        new_value: "jdoe@example.com",
      },
      "System changed the email from john.doe@example.com to jdoe@example.com, in an external sync",
    ],
    [
      "the marking as a bot account",
      { event_type: "bot_changed", old_value: "false", new_value: "true" },
      "System marked the account as a bot account, in an external sync",
    ],
  ])(
    "end the sentence of %s of an external sync, without the group of a role, with where it came from",
    async (_, fields, sentence) => {
      showing({ actor: null, detail: EXTERNAL_SYNC, ...fields });

      const { screen } = await renderEvents();

      expect(sentencesOf(screen)).toEqual([sentence]);
    },
  );

  test.each([
    [
      "an event type that the pinned contract does not list",
      {
        event_type: "fictional_event",
        old_value: "fictional-old-value",
        new_value: "fictional-new-value",
        detail: { fictional_key: "fictional-detail", ...EXTERNAL_SYNC },
      },
      "fictional_event",
      /fictional-|in an external sync/,
    ],
    [
      "an event of a role mapping, which Sentinel never returns for a user",
      {
        event_type: "role_mapping_created",
        old_value: null,
        new_value: "FictionalGroup -> admin",
        detail: {
          group_name: "FictionalGroup",
          role: "admin",
          affected_users: 5,
        },
      },
      "role_mapping_created",
      /FictionalGroup|Admin/,
    ],
  ])(
    "show %s by its actor and its type as received, with its time and none of its values",
    async (_, fields, type, values) => {
      showingUnlisted({ ...identityEvent(), ...fields });

      const { screen } = await renderEvents();

      expect(sentencesOf(screen)).toEqual([`Alice Smith ${type}`]);
      expect(readText(panelOf(screen).getByRole("listitem").element())).toBe(
        `14:10 Alice Smith ${type}`,
      );
      expect(
        panelOf(screen).getByRole("list").element().textContent,
      ).not.toMatch(values);
    },
  );

  test("stay, marked as being updated, while the events of another filter load, and then announce what the timeline shows, with the focus where it was", async () => {
    const pending = later();
    stubLog({
      mine: (query) =>
        query.has("event_type") ? pending.promise : eventPage(eventsOf({})),
    });
    const { router, screen } = await renderEvents();
    const tab = tabOf(screen);
    tab.element().focus();

    router.history.push(`${OWN_PATH}?kind=roles`);

    await expect
      .element(panelOf(screen).getByRole("progressbar", { name: "Updating" }))
      .toBeVisible();
    expect(sentencesOf(screen)).toEqual([RESET]);
    // Nothing is announced while the timeline still shows the events of the
    // filters before.
    await nextFrames();
    expect(announcements()).toEqual([]);

    pending.resolve(
      eventPage(
        eventsOf(
          { event_type: "role_added", new_value: "admin" },
          { event_type: "role_removed", old_value: "admin" },
        ),
      ),
    );

    await expect
      .poll(() => sentencesOf(screen))
      .toEqual([
        "Alice Smith added the role Admin",
        "Alice Smith removed the role Admin",
      ]);
    await expect.poll(() => announcements()).toEqual(["2 events"]);
    await expect
      .element(panelOf(screen).getByRole("progressbar"))
      .not.toBeInTheDocument();
    await expect.element(tab).toHaveFocus();
  });

  test("stay on the page of another user, marked as being updated, while the events of another filter load", async () => {
    const pending = later();
    stubLog({
      user: ADMIN,
      all: (query) =>
        query.has("event_type")
          ? pending.promise
          : adminEventPage(eventsOf({})),
    });
    const { router, screen } = await renderEvents(OTHER_PATH, "Ana Garcia");

    router.history.push(`${OTHER_PATH}?kind=roles`);

    await expect
      .element(panelOf(screen).getByRole("progressbar", { name: "Updating" }))
      .toBeVisible();
    expect(sentencesOf(screen)).toEqual([RESET]);

    pending.resolve(
      adminEventPage(
        eventsOf({ event_type: "role_added", new_value: "admin" }),
      ),
    );

    await expect
      .poll(() => sentencesOf(screen))
      .toEqual(["Alice Smith added the role Admin"]);
    await expect
      .element(panelOf(screen).getByRole("progressbar"))
      .not.toBeInTheDocument();
  });
});

describe("the filters", () => {
  test("hold the kinds Account, Roles, Profile, and API keys, none checked, then the period, both fields empty without a bound, and no actor", async () => {
    stubLog();
    const { screen } = await renderEvents();

    const dialog = await openFilters(screen);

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
    const from = dialog.getByRole("group", { name: "From" });
    expect(inPageOrder(from, kinds)).toEqual([kinds.element(), from.element()]);
    // The kinds send every event type of the log of a user once.
    expect(KINDS.flatMap(([, , types]) => types).toSorted()).toEqual(
      Object.values(SelfIdentityAuditEventTypeValue).toSorted(),
    );
  });

  test.each(KINDS)(
    "send the event types of the kind %s",
    async (_, kind, types) => {
      const { spy } = stubLog();

      await renderEvents(`${OWN_PATH}?kind=${kind}`);

      expect(eventReads(spy)).toEqual([`${typesOf(...types)}&${FIRST_PAGE}`]);
    },
  );

  test("apply a kind at once, at the first page, as a new entry of the browser history, and announce what the timeline shows while the popover is open", async () => {
    const { spy } = stubLog({
      mine: (query) =>
        query.has("event_type")
          ? pageOfEvents(12, 12)
          : eventPage(eventsOf({})),
    });
    const { router, screen } = await renderEvents(`${OWN_PATH}?page=2`);
    const dialog = await openFilters(screen);

    await toggleKind(dialog, "Roles");

    await expect
      .poll(() => router.state.location.href)
      .toBe(`${OWN_PATH}?kind=roles`);
    expect(router.history.length).toBe(2);
    await expect
      .poll(() => eventReads(spy).at(-1))
      .toBe(`${typesOf(...KINDS[1][2])}&${FIRST_PAGE}`);
    await expect.poll(() => announcements()).toEqual(["12 events"]);
    await expect.element(dialog).toBeVisible();
    await expect
      .element(screen.getByRole("button", { name: "Filters 1 applied" }))
      .toBeVisible();
  });

  test("remove the kind filter when the last kind is unchecked, as a new entry of the browser history", async () => {
    const { spy } = stubLog();
    const { router, screen } = await renderEvents(`${OWN_PATH}?kind=roles`);
    const dialog = await openFilters(screen);

    await toggleKind(dialog, "Roles");

    await expect.poll(() => router.state.location.href).toBe(OWN_PATH);
    expect(router.history.length).toBe(2);
    await expect.poll(() => eventReads(spy).at(-1)).toBe(FIRST_PAGE);
    await expect.element(filtersOf(screen)).toBeVisible();
  });

  test("apply both dates of the period with Enter, as the first and the last instant of their local days in UTC, at the first page, as a new entry of the browser history", async () => {
    const { spy } = stubLog();
    const { router, screen } = await renderEvents(`${OWN_PATH}?page=2`);
    const dialog = await openFilters(screen);

    await typeDate(dialog, "From", "01112025");
    await typeDate(dialog, "To", "08112025");
    await userEvent.keyboard("{Enter}");

    await expect
      .poll(() => router.state.location.href)
      .toBe(`${OWN_PATH}?from=2025-11-01&to=2025-11-08`);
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
      const { spy } = stubLog();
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
      expect(router.state.location.href).toBe(OWN_PATH);
      expect(router.history.length).toBe(1);
      expect(eventReads(spy)).toEqual([FIRST_PAGE]);
    },
  );

  test.each([
    ["the kinds", "?kind=account&kind=roles", 1],
    ["the start of the period", "?from=2099-11-01", 1],
    ["the end of the period", "?to=2099-11-08", 1],
    ["the kinds and the period", "?kind=profile&from=2099-11-01", 2],
  ])("count %s among the filters that apply", async (_, search, count) => {
    stubLog();
    const { screen } = await renderEvents(`${OWN_PATH}${search}`);

    await expect
      .element(
        screen.getByRole("button", {
          name: `Filters ${String(count)} applied`,
        }),
      )
      .toBeVisible();
  });

  test("send the event types of the kinds and the period to List Identity Audit Events, with the user's id, on the page of another user", async () => {
    const { spy } = stubLog({ user: ADMIN });

    await renderEvents(
      `${OTHER_PATH}?kind=account&kind=api-keys&from=2099-11-01&to=2099-11-08`,
      "Ana Garcia",
    );

    expect(eventReads(spy, ALL_EVENTS)).toEqual([
      `${typesOf(...KINDS[0][2], ...KINDS[3][2])}&from_date=${startOf("2099-11-01")}&to_date=${endOf("2099-11-08")}&${FIRST_PAGE}&target_user=${ANA.id}`,
    ]);
  });
});

describe("Clear filters", () => {
  test.each([
    ["a kind", "?kind=roles", "Filters 1 applied"],
    ["a period", "?to=2099-11-08", "Filters 1 applied"],
    ["a kind and a period", "?kind=roles&from=2099-11-01", "Filters 2 applied"],
  ])(
    "does not show in the toolbar with %s, which Filters ends, after the line, at the end of its line: %s",
    async (_, search, filters) => {
      stubLog();
      const { screen } = await renderEvents(`${OWN_PATH}${search}`);

      const panel = panelOf(screen);
      const button = panel.getByRole("button", { name: filters, exact: true });
      await expect.element(button).toBeVisible();
      const line = panel.getByText(OWN_LINE, { exact: true });
      expect(inPageOrder(button, line)).toEqual([
        line.element(),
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
    ["disabled without a filter", "", false],
    ["enabled with a filter", "?kind=roles", true],
  ])("ends the popover of the filters, %s: %s", async (_, search, enabled) => {
    stubLog();
    const { screen } = await renderEvents(`${OWN_PATH}${search}`);

    const dialog = await openFilters(screen);

    const clear = dialog.getByRole("button", { name: "Clear filters" });
    if (enabled) {
      await expect.element(clear).toBeEnabled();
    } else {
      await expect.element(clear).toBeDisabled();
    }
  });

  test("of the popover removes the filters, at the first page, as a new entry of the browser history, announces what the timeline shows, and leaves the popover open with the focus on its first field", async () => {
    const { spy } = stubLog({
      mine: (query) =>
        query.has("event_type") || query.has("from_date")
          ? eventPage(eventsOf({}))
          : pageOfEvents(12, 12),
    });
    const filtered = `${OWN_PATH}?kind=roles&from=2099-11-01&page=2`;
    const { router, screen } = await renderEvents(filtered);
    const dialog = await openFilters(screen);
    const clear = dialog.getByRole("button", { name: "Clear filters" });
    await expect.element(clear).toBeEnabled();
    clear.element().focus();

    await userEvent.keyboard("{Enter}");

    await expect.poll(() => router.state.location.href).toBe(OWN_PATH);
    expect(router.history.length).toBe(2);
    await expect.poll(() => eventReads(spy).at(-1)).toBe(FIRST_PAGE);
    await expect.poll(() => announcements()).toEqual(["12 events"]);
    await expect.element(dialog).toBeVisible();
    await expect.element(clear).toBeDisabled();
    await expect
      .element(
        dialog
          .getByRole("group", { name: "Kind" })
          .getByRole("checkbox", { name: "Account", exact: true }),
      )
      .toHaveFocus();
    expect(fieldText(dialog, "From")).toBe("dd/mm/yyyy");
    await expect.element(filtersOf(screen)).toBeVisible();

    router.history.back();

    await expect.poll(() => router.state.location.href).toBe(filtered);
    await expect
      .element(screen.getByRole("button", { name: "Filters 2 applied" }))
      .toBeVisible();
  });
});

describe("the URL", () => {
  test.each([
    [
      "a search, which Sentinel does not offer for these events",
      "?search=curl",
      OWN_PATH,
      FIRST_PAGE,
    ],
    [
      "an actor, by which the tab does not filter",
      "?actor=system",
      OWN_PATH,
      FIRST_PAGE,
    ],
    [
      "a parameter that the tab does not accept",
      "?view=new",
      OWN_PATH,
      FIRST_PAGE,
    ],
    ["a kind that it does not know", "?kind=fictional", OWN_PATH, FIRST_PAGE],
    ["a kind of Activity", "?kind=status", OWN_PATH, FIRST_PAGE],
    ["a date that does not exist", "?from=2099-02-30", OWN_PATH, FIRST_PAGE],
    ["a date before the first", "?from=1969-12-31", OWN_PATH, FIRST_PAGE],
    ["a date after the last", "?to=9999-12-31", OWN_PATH, FIRST_PAGE],
    [
      "a range whose start follows its end",
      "?from=2099-11-08&to=2099-11-01",
      OWN_PATH,
      FIRST_PAGE,
    ],
    ["a repeated date", "?to=2099-11-01&to=2099-11-02", OWN_PATH, FIRST_PAGE],
    ["the first page", "?page=1", OWN_PATH, FIRST_PAGE],
    ["a page below 1", "?page=0", OWN_PATH, FIRST_PAGE],
    [
      "a page beyond the last that Sentinel accepts",
      "?page=2147483648",
      OWN_PATH,
      FIRST_PAGE,
    ],
    [
      "the kinds once each, in their order, without one that it does not know",
      "?kind=api-keys&kind=account&kind=fictional&kind=api-keys",
      `${OWN_PATH}?kind=account&kind=api-keys`,
      `${typesOf(...KINDS[0][2], ...KINDS[3][2])}&${FIRST_PAGE}`,
    ],
    [
      "a parameter that it does not accept, keeping the anchor",
      "?search=curl#events",
      `${OWN_PATH}#events`,
      FIRST_PAGE,
    ],
  ])(
    "leads from %s to the URL that the tab gives, in place of the URL, and sends no request with it",
    async (_, search, accepted, read) => {
      const { spy } = stubLog();
      const { router } = await renderTab(`${OWN_PATH}${search}`);

      await expect.poll(() => router.state.location.href).toBe(accepted);
      expect(router.history.length).toBe(1);
      await expect.poll(() => eventReads(spy)).toEqual([read]);
    },
  );

  test("leads on the page of another user to the URL that the tab gives before it reads the events", async () => {
    const { spy } = stubLog({ user: ADMIN });
    const { router } = await renderTab(
      `${OTHER_PATH}?search=curl&kind=roles&page=1`,
      "Ana Garcia",
    );

    await expect
      .poll(() => router.state.location.href)
      .toBe(`${OTHER_PATH}?kind=roles`);
    expect(router.history.length).toBe(1);
    await expect
      .poll(() => eventReads(spy, ALL_EVENTS))
      .toEqual([
        `${typesOf(...KINDS[1][2])}&${FIRST_PAGE}&target_user=${ANA.id}`,
      ]);
  });

  test("keeps every parameter that it accepts, in any order, the first and the last date included, and sends them to List My Identity Audit Events", async () => {
    const { spy } = stubLog();
    const search =
      "?page=2&to=9999-12-30&from=1970-01-01&kind=roles&kind=profile";
    const { router } = await renderTab(`${OWN_PATH}${search}`);

    await expect
      .poll(() => eventReads(spy))
      .toEqual([
        `${typesOf(...KINDS[1][2], ...KINDS[2][2])}&from_date=${startOf("1970-01-01")}&to_date=${endOf("9999-12-30")}&page=2&per_page=50`,
      ]);
    expect(router.state.location.href).toBe(`${OWN_PATH}${search}`);
    expect(router.history.length).toBe(1);
  });
});

describe("the pagination", () => {
  test("shows the range and leads to the next and the previous page, keeping the filters", async () => {
    const { spy } = stubLog({ mine: pagesOf });
    const { router, screen } = await renderEvents(`${OWN_PATH}?kind=roles`);
    const pagination = screen.getByRole("navigation", { name: "Pagination" });
    const previous = pagination.getByRole("link", { name: "Previous" });
    const next = pagination.getByRole("link", { name: "Next" });

    await expect.element(pagination.getByText("1–50 of 63")).toBeVisible();
    expect(sentencesOf(screen)).toHaveLength(50);
    await expect.element(previous).toHaveAttribute("aria-disabled", "true");
    await expect
      .element(next)
      .toHaveAttribute("href", `${OWN_PATH}?kind=roles&page=2`);

    await next.click();

    await expect.element(pagination.getByText("51–63 of 63")).toBeVisible();
    expect(sentencesOf(screen)).toHaveLength(13);
    expect(router.state.location.href).toBe(`${OWN_PATH}?kind=roles&page=2`);
    expect(router.history.length).toBe(2);
    expect(eventReads(spy).at(-1)).toBe(
      `${typesOf(...KINDS[1][2])}&page=2&per_page=50`,
    );
    await expect.poll(() => announcements()).toEqual(["51–63 of 63 events"]);
    // Next is disabled on the last page, so the focus moves to Previous.
    await expect.element(previous).toHaveFocus();
    await expect
      .element(previous)
      .toHaveAttribute("href", `${OWN_PATH}?kind=roles`);
  });

  test("keeps the range and the links of the page that shows, with its filters, while the events of another filter load", async () => {
    const pending = later();
    stubLog({
      mine: (query) =>
        query.getAll("event_type").includes("username_changed")
          ? pending.promise
          : pagesOf(query),
    });
    const { router, screen } = await renderEvents(
      `${OWN_PATH}?kind=roles&page=2`,
    );
    const pagination = screen.getByRole("navigation", { name: "Pagination" });
    const previous = pagination.getByRole("link", { name: "Previous" });
    await expect.element(pagination.getByText("51–63 of 63")).toBeVisible();

    router.history.push(`${OWN_PATH}?kind=profile`);

    await expect
      .element(panelOf(screen).getByRole("progressbar", { name: "Updating" }))
      .toBeVisible();
    expect(router.state.location.href).toBe(`${OWN_PATH}?kind=profile`);
    expect(sentencesOf(screen)).toHaveLength(13);
    await expect.element(pagination.getByText("51–63 of 63")).toBeVisible();
    await expect
      .element(previous)
      .toHaveAttribute("href", `${OWN_PATH}?kind=roles`);

    pending.resolve(pageOfEvents(12, 12));

    await expect.poll(() => sentencesOf(screen)).toHaveLength(12);
    await expect.element(pagination).not.toBeInTheDocument();
  });

  test("shows none for a list of one page", async () => {
    stubLog({ mine: () => pageOfEvents(50, 50) });
    const { screen } = await renderEvents();

    await expect.poll(() => sentencesOf(screen)).toHaveLength(50);
    await expect
      .element(screen.getByRole("navigation", { name: "Pagination" }))
      .not.toBeInTheDocument();
  });
});

describe("the empty states", () => {
  test.each<[string, string, string, CurrentUserResponse]>([
    ["the signed-in user", OWN_PATH, "John Doe", FICTIONAL_USER],
    ["another user", OTHER_PATH, "Ana Garcia", ADMIN],
  ])(
    "say that %s has no events, without an action, below the toolbar",
    async (_, path, name, user) => {
      stubLog({
        user,
        mine: () => eventPage([]),
        all: () => adminEventPage([]),
      });
      const { screen } = await renderTab(path, name);

      const empty = panelOf(screen).getByText("No events.", { exact: true });
      await expect.element(empty).toBeVisible();
      expect(follows(filtersOf(screen), empty)).toBe(true);
      expect(
        screen.getByRole("button", { name: "Clear filters" }).elements(),
      ).toHaveLength(0);
      expect(
        panelOf(screen)
          .getByRole("button")
          .elements()
          .map((button) => readText(button)),
      ).toEqual(["Filters"]);
    },
  );

  test.each([
    ["a kind", "?kind=roles"],
    ["a period", "?from=2099-11-01"],
    ["a filter, on another page", "?kind=roles&page=3"],
  ])(
    "say without events that none match %s, and offer Clear filters, which shows every event and moves the focus to the heading",
    async (_, search) => {
      stubLog({
        mine: (query) =>
          query.has("event_type") || query.has("from_date")
            ? eventPage([], { page: Number(query.get("page")) })
            : eventPage(eventsOf({})),
      });
      const { router, screen } = await renderTab(`${OWN_PATH}${search}`);

      await expect
        .element(
          panelOf(screen).getByText("No events match the filters.", {
            exact: true,
          }),
        )
        .toBeVisible();
      // The one of the empty state alone: the toolbar shows none.
      expect(
        screen.getByRole("button", { name: "Clear filters" }).elements(),
      ).toHaveLength(1);
      clearOfEmptyState(screen).focus();

      await userEvent.keyboard("{Enter}");

      await expect.poll(() => sentencesOf(screen)).toEqual([RESET]);
      expect(router.state.location.href).toBe(OWN_PATH);
      expect(router.history.length).toBe(2);
      await expect.element(heading(screen, "John Doe")).toHaveFocus();
    },
  );

  test("keep saying that no events match the filters, with Clear filters, while the events without them load after Clear filters", async () => {
    const pending = later();
    stubLog({
      mine: (query) =>
        query.has("event_type") ? eventPage([]) : pending.promise,
    });
    const { router, screen } = await renderTab(`${OWN_PATH}?kind=roles`);
    const panel = panelOf(screen);
    const message = panel.getByText("No events match the filters.", {
      exact: true,
    });
    await expect.element(message).toBeVisible();
    clearOfEmptyState(screen).focus();

    await userEvent.keyboard("{Enter}");

    await expect.poll(() => router.state.location.href).toBe(OWN_PATH);
    await expect
      .element(panel.getByRole("progressbar", { name: "Updating" }))
      .toBeVisible();
    await expect.element(message).toBeVisible();
    expect(
      panel.getByText("No events.", { exact: true }).elements(),
    ).toHaveLength(0);
    // The action of the empty state stays with its message.
    expect(
      panel.getByRole("button", { name: "Clear filters" }).elements(),
    ).toHaveLength(1);

    pending.resolve(eventPage(eventsOf({})));

    await expect.poll(() => sentencesOf(screen)).toEqual([RESET]);
    await expect.element(message).not.toBeInTheDocument();
  });

  test("say that a page beyond the last has no events, and lead to the first page, keeping the filters, which moves the focus to the heading", async () => {
    stubLog({ mine: pagesOf });
    const { router, screen } = await renderTab(`${OWN_PATH}?kind=roles&page=5`);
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
    await expect
      .element(first)
      .toHaveAttribute("href", `${OWN_PATH}?kind=roles`);
    first.element().focus();

    await userEvent.keyboard("{Enter}");

    await expect.poll(() => sentencesOf(screen)).toHaveLength(50);
    expect(router.state.location.href).toBe(`${OWN_PATH}?kind=roles`);
    await expect.element(heading(screen, "John Doe")).toHaveFocus();
  });
});

describe("the announcements", () => {
  test("say nothing as the tab opens, also with a filter and on another page", async () => {
    stubLog({ mine: pagesOf });
    const { screen } = await renderEvents(`${OWN_PATH}?kind=roles&page=2`);

    await expect.poll(() => sentencesOf(screen)).toHaveLength(13);
    await nextFrames();
    expect(announcements()).toEqual([]);
  });

  test.each([
    ["the events of a page", () => pageOfEvents(12, 12), "12 events"],
    ["one event", () => pageOfEvents(1, 1), "1 event"],
    [
      "a page of a longer list",
      () => pageOfEvents(50, 63),
      "1–50 of 63 events",
    ],
    ["the empty state", () => eventPage([]), "No events match the filters."],
  ])(
    "say %s that the timeline shows after a change, and leave the focus where it was",
    async (_, response, announcement) => {
      // Two events as the tab opens, which no case announces, so that the
      // words of the state with which the tab opened do not pass for those
      // of the state after the change.
      stubLog({
        mine: (query) =>
          query.has("event_type") ? response() : eventPage(eventsOf({}, {})),
      });
      const { router, screen } = await renderEvents();
      const tab = tabOf(screen);
      tab.element().focus();

      router.history.push(`${OWN_PATH}?kind=roles`);

      await expect.poll(() => announcements()).toEqual([announcement]);
      await expect.element(tab).toHaveFocus();
    },
  );
});

describe("the errors", () => {
  test("show the failure of the read of the events in place of the events as soon as it arrives, announced, with Try again, below the toolbar", async () => {
    let fail = true;
    stubLog({
      mine: () =>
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
    expect(follows(filtersOf(screen), message)).toBe(true);
    fail = false;

    await panelOf(screen).getByRole("button", { name: "Try again" }).click();

    await expect.poll(() => sentencesOf(screen)).toEqual([RESET]);
  });

  test("keep the events after a new read of them fails, with its warning above them and Try again", async () => {
    const { stub } = stubLog();
    const { screen } = await renderEvents();

    stub.mine = () => errorResponse(503, "DATABASE_UNAVAILABLE");
    await returnToForeground();

    const warning = panelOf(screen).getByText(
      `This couldn't be updated. ${MESSAGE_UNAVAILABLE}`,
    );
    await expect.element(warning).toBeVisible();
    expect(sentencesOf(screen)).toEqual([RESET]);
    expect(follows(warning, panelOf(screen).getByRole("listitem"))).toBe(true);

    stub.mine = () => eventPage(eventsOf({ event_type: "user_reactivated" }));
    await panelOf(screen).getByRole("button", { name: "Try again" }).click();

    await expect
      .poll(() => sentencesOf(screen))
      .toEqual(["Alice Smith reactivated the account"]);
    expect(
      panelOf(screen)
        .getByText(/couldn't be updated/)
        .elements(),
    ).toHaveLength(0);
  });
});
