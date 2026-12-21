import { focusManager, type QueryClient } from "@tanstack/react-query";
import { createMemoryHistory } from "@tanstack/react-router";
import { afterEach, beforeEach, expect, vi } from "vitest";
import { page, userEvent, type Locator } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import { App } from "../../app";
import type {
  AdminApiKeyData,
  AdminApiKeyListResponse,
  AdminApiKeyResponse,
  ApiKeyData,
  ApiKeyListResponse,
  ApiKeyResponse,
  CreatedApiKeyData,
  CreatedApiKeyResponse,
  CurrentUserResponse,
  OwnTicketAuditListResponse,
  PaginationMeta,
  SelfIdentityAuditListResponse,
  UserDirectoryData,
  UserReference,
} from "../../api/generated/model";
import { getGetCurrentUserProfileQueryKey } from "../../api/generated/users";
import { createQueryClient } from "../../query-client";
import { createAppRouter } from "../../router";
import { announcements, timesAnnounced } from "../../test-announcements";
import {
  directoryUserResponse,
  errorResponse,
  FICTIONAL_USER,
  fictionalDirectoryUser,
  jsonResponse,
  referenceOf,
  stubApi,
  urlOf,
} from "../../test-api";
import { focusSettledFrames, nextFrames } from "../../test-frames";

// What the test files of the tab API keys of the page of a user
// (src/routes/user-api-keys.tsx) and of its dialogs
// (src/routes/user-api-keys/) share: the paths and the messages, the
// signed-in users, the users of the pages, the keys of the tests and the
// responses of the API, the rendering of the tab, the elements of the table
// and of the dialogs, the reads again of the signed-in user, and the waits
// for its reads and for its focus to settle.

const ME = "/api/v1/users/me";
const USERS = "/api/v1/users/";
const MY_EVENTS = "/api/v1/users/me/tickets/audit-log";
// List My Identity Audit Events, which the tab Identity audit log of the
// signed-in user's own page reads.
export const MY_IDENTITY_EVENTS = "/api/v1/users/me/audit-log";
// List Identity Audit Events, which the tab Identity audit log of the page of
// another user reads.
export const ALL_IDENTITY_EVENTS = "/api/v1/admin/identity/audit-log";
// List My API Keys and List All API Keys, and the paths of their changes.
export const MY_KEYS = "/api/v1/api-keys";
export const ALL_KEYS = "/api/v1/admin/api-keys";

// The tab on the signed-in user's own page, John Doe's, and on the page of
// another user, Ana Garcia's.
export const OWN_PATH = "/users/jdoe/api-keys";
export const OTHER_PATH = "/users/agarcia/api-keys";

export const MESSAGE_UNCONFIRMED =
  "Sentinel didn't confirm this change. It may have taken effect: check before trying again.";
export const MESSAGE_CONFLICT =
  "This can't be done in the current state, which may have changed. Check it and try again.";
export const MESSAGE_GONE =
  "This no longer exists, or you no longer have access to it.";
export const MESSAGE_NOT_ACCEPTED = "Sentinel didn't accept this request.";
export const MESSAGE_FORBIDDEN = "You don't have permission to do this.";

// The backgrounds of the messages of each tone in the light theme
// (docs/design-system.md, Tones).
export const MESSAGE_TONES = {
  success: "rgb(218, 251, 225)",
  warning: "rgb(255, 248, 197)",
  danger: "rgb(255, 235, 233)",
} as const;

// John Doe, the signed-in user of FICTIONAL_USER, who holds no capability,
// as an administrator who holds manage_users.
export const ADMIN: CurrentUserResponse = {
  data: {
    ...FICTIONAL_USER.data,
    roles: ["admin"],
    capabilities: ["manage_users"],
  },
};

// The directory entries of John Doe, the signed-in user, and of Ana Garcia,
// another user, as Get User returns them.
export const JOHN: UserDirectoryData = fictionalDirectoryUser({
  id: FICTIONAL_USER.data.id,
  username: FICTIONAL_USER.data.username,
  email: FICTIONAL_USER.data.email,
  full_name: FICTIONAL_USER.data.full_name,
  roles: [],
  assignment_eligibility: "none",
});
export const ANA: UserDirectoryData = fictionalDirectoryUser();

// Ana Garcia as a user reference, such as who revoked a key, and the owner of
// the keys of her page.
const ANA_REFERENCE: UserReference = {
  id: ANA.id,
  username: ANA.username,
  full_name: ANA.full_name,
  active: ANA.active,
  bot: ANA.bot,
  avatar_url: ANA.avatar_url,
};

// A fictional API key, as the lists return it: ci.production, active,
// never used, without an expiration, with the fields that a test sets.
export function fictionalKey(fields: Partial<ApiKeyData> = {}): ApiKeyData {
  return {
    id: "00000000-0000-7000-8000-0000000000a1",
    prefix: "stl_ak_fict1",
    name: "ci.production",
    status: "active",
    created_at: "2099-10-09T14:05:09Z",
    last_used_at: null,
    expires_at: null,
    revoked_at: null,
    revoked_by: null,
    ...fields,
  };
}

// The keys of the tests, newest first, as Sentinel sorts them by default: an
// active key, never used and without an expiration; an expired key, used
// once; a key that Ana Garcia revoked; and a key that Sentinel revoked
// without a user, as the CLI does.
export const PRODUCTION = fictionalKey();
export const STAGING = fictionalKey({
  id: "00000000-0000-7000-8000-0000000000a2",
  prefix: "stl_ak_fict2",
  name: "ci.staging",
  status: "expired",
  created_at: "2099-10-08T09:00:00Z",
  last_used_at: "2099-10-10T08:30:00Z",
  expires_at: "2099-10-11T00:00:00Z",
});
export const LAPTOP = fictionalKey({
  id: "00000000-0000-7000-8000-0000000000a3",
  prefix: "stl_ak_fict3",
  name: "laptop",
  status: "revoked",
  created_at: "2099-10-07T07:15:00Z",
  last_used_at: "2099-10-08T18:45:00Z",
  revoked_at: "2099-10-12T10:00:00Z",
  revoked_by: ANA_REFERENCE,
});
export const SCANNER = fictionalKey({
  id: "00000000-0000-7000-8000-0000000000a4",
  prefix: "stl_ak_fict4",
  name: "scanner",
  status: "revoked",
  created_at: "2099-10-06T06:00:00Z",
  revoked_at: "2099-10-12T11:00:00Z",
});
export const EVERY_KEY = [PRODUCTION, STAGING, LAPTOP, SCANNER] as const;

// The key that Create API Key creates, ci.production, as the lists return
// it, and with the key itself, which Sentinel returns only in the response
// of the creation; its prefix is the first 12 characters of the key. It is
// built, rather than written whole, so that no scanner of secrets takes the
// fictional key for one.
export const SECRET = `stl_ak_${"fict5".padEnd(32, "0")}`;
export const NEW_LISTED = fictionalKey({
  id: "00000000-0000-7000-8000-0000000000b1",
  prefix: SECRET.slice(0, 12),
  created_at: "2099-10-13T09:00:00Z",
});
const NEW_KEY: CreatedApiKeyData = { ...NEW_LISTED, key: SECRET };

// The place of a page of keys in its list: the number of keys of the list,
// the number of the page, and the number of keys of a page.
interface PageOf {
  total?: number;
  page?: number;
  perPage?: number;
}

function metaOf(
  keys: readonly unknown[],
  { total = keys.length, page: pageNumber = 1, perPage = 20 }: PageOf,
): PaginationMeta {
  return { total, page: pageNumber, per_page: perPage };
}

// A key of Ana Garcia, as the reads and the changes of List All API Keys and
// Revoke API Key return it, with its owner.
function ownedByAna(key: ApiKeyData): AdminApiKeyData {
  return { ...key, owner: ANA_REFERENCE };
}

// A page of List My API Keys: the keys, of a list of total keys.
export function keysResponse(
  keys: readonly ApiKeyData[],
  place: PageOf = {},
): Response {
  const body: ApiKeyListResponse = { data: keys, meta: metaOf(keys, place) };
  return jsonResponse(200, body);
}

// A page of List All API Keys on the page of Ana Garcia: the keys, each with
// her as its owner, of a list of total keys.
export function adminKeysResponse(
  keys: readonly ApiKeyData[],
  place: PageOf = {},
): Response {
  const body: AdminApiKeyListResponse = {
    data: keys.map(ownedByAna),
    meta: metaOf(keys, place),
  };
  return jsonResponse(200, body);
}

// A page of a list of the keys whose fields hold values that the pinned
// contract does not list, which a later Sentinel release can return.
export function unlistedKeysResponse(keys: readonly object[]): Response {
  return jsonResponse(200, { data: keys, meta: metaOf(keys, {}) });
}

// Create API Key's response.
export function createdResponse(
  created: CreatedApiKeyData = NEW_KEY,
): Response {
  const body: CreatedApiKeyResponse = { data: created };
  return jsonResponse(201, body);
}

// Revoke My API Key's response: the key, revoked by the signed-in user.
export function revokedResponse(
  key: ApiKeyData,
  user: CurrentUserResponse = FICTIONAL_USER,
): Response {
  const body: ApiKeyResponse = { data: revokedBy(key, user) };
  return jsonResponse(200, body);
}

// Revoke API Key's response on the page of Ana Garcia: her key, revoked by
// the signed-in user, who holds manage_users.
export function adminRevokedResponse(
  key: ApiKeyData,
  user: CurrentUserResponse = ADMIN,
): Response {
  const body: AdminApiKeyResponse = { data: ownedByAna(revokedBy(key, user)) };
  return jsonResponse(200, body);
}

// The response of a revocation of the key at the path: of Revoke API Key
// under the path of List All API Keys, and of Revoke My API Key otherwise.
function revocationAt(
  path: string,
  key: ApiKeyData,
  user: CurrentUserResponse,
): Response {
  return path.startsWith(`${ALL_KEYS}/`)
    ? adminRevokedResponse(key, user)
    : revokedResponse(key, user);
}

// The key as a revocation by the user leaves it.
export function revokedBy(
  key: ApiKeyData,
  user: CurrentUserResponse,
): ApiKeyData {
  return {
    ...key,
    status: "revoked",
    revoked_at: "2099-10-13T12:00:00Z",
    revoked_by: referenceOf(user),
  };
}

let client: QueryClient;

// Gives each test of the file that calls it at its top level a query client of
// its own and the viewport of the tests, and restores after it what else the
// test changed. The viewport stays as a test leaves it: the next test sets it
// again, and Vitest gives the next test file its default viewport as that
// file starts. Every change of the viewport is a chance for Chromium's
// compositor to deadlock, which stops the page of the test file for good
// (#501), so the tests change it no more often than they need.
export function prepareEachTest() {
  beforeEach(async () => {
    client = createQueryClient();
    // The delay between attempts is TanStack Query's; the tests remove it.
    client.setDefaultOptions({
      queries: { ...client.getDefaultOptions().queries, retryDelay: 0 },
    });
    await page.viewport(1280, 800);
  });

  afterEach(async () => {
    // Before the responses go, so that the screen of the test reads nothing
    // more.
    await cleanup();
    client.clear();
    vi.restoreAllMocks();
    focusManager.setFocused(undefined);
    document.title = "Sentinel";
    window.scrollTo(0, 0);
  });
}

export interface Stub {
  // The signed-in user.
  user: CurrentUserResponse;
  // The response to Get User, given the identifier of the address.
  person: (identifier: string) => Response | Promise<Response>;
  // The response to List My API Keys, given its query.
  mine: (query: URLSearchParams) => Response | Promise<Response>;
  // The response to List All API Keys, given its query.
  all: (query: URLSearchParams) => Response | Promise<Response>;
  // The response to Create API Key, given its body.
  create: (body: unknown) => Response | Promise<Response>;
  // The response to Revoke My API Key or to Revoke API Key, given its path.
  revoke: (path: string) => Response | Promise<Response>;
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

// List My Ticket Events's response without events, which the tab Activity
// of the signed-in user's own page reads.
const NO_EVENTS: OwnTicketAuditListResponse = {
  data: [],
  meta: { total: 0, page: 1, per_page: 50 },
};

// The response of List My Identity Audit Events and of List Identity Audit
// Events without events.
const NO_IDENTITY_EVENTS: SelfIdentityAuditListResponse = {
  data: [],
  meta: { total: 0, page: 1, per_page: 50 },
};

// Answers the read of the signed-in user, by default John Doe without a
// capability, Get User, the reads of the keys, by default with every key of
// the tests, and their changes, by default with ci.production revoked by the
// signed-in user, as the test sets them, and List My Ticket Events without
// events, and returns the stub, which a test can change, and the spy, whose
// calls name the requests.
export function stubKeys(fields: Partial<Stub> = {}) {
  const stub: Stub = {
    user: FICTIONAL_USER,
    person: directoryEntry,
    mine: () => keysResponse(EVERY_KEY),
    all: () => adminKeysResponse(EVERY_KEY),
    create: () => createdResponse(),
    revoke: (path) => revocationAt(path, PRODUCTION, stub.user),
    ...fields,
  };
  const spy = stubApi((request) => {
    if (request.path === ME) {
      return jsonResponse(200, stub.user);
    }
    // Before Get User, whose paths it shares the start of.
    if (request.path === MY_EVENTS) {
      return jsonResponse(200, NO_EVENTS);
    }
    if (
      request.path === MY_IDENTITY_EVENTS ||
      request.path === ALL_IDENTITY_EVENTS
    ) {
      return jsonResponse(200, NO_IDENTITY_EVENTS);
    }
    if (request.path.startsWith(USERS)) {
      return stub.person(decodeURIComponent(request.path.slice(USERS.length)));
    }
    if (request.path === MY_KEYS && request.method === "POST") {
      return stub.create(request.body);
    }
    if (request.path === MY_KEYS) {
      return stub.mine(request.query);
    }
    if (request.path === ALL_KEYS) {
      return stub.all(request.query);
    }
    if (
      (request.path.startsWith(`${MY_KEYS}/`) ||
        request.path.startsWith(`${ALL_KEYS}/`)) &&
      request.method === "POST"
    ) {
      return stub.revoke(request.path);
    }
    return errorResponse(404, "RESOURCE_NOT_FOUND");
  });
  return { stub, spy };
}

// Answers both reads of the keys with the keys whose status the status
// filter of the read names, all without one, and a revocation of a key with
// that key revoked by the signed-in user, which the reads then return so.
export function stubKeyring(
  keys: readonly ApiKeyData[],
  fields: Partial<Stub> = {},
) {
  let current = [...keys];
  const filtered = (query: URLSearchParams) => {
    const status = query.get("status");
    return status === null
      ? current
      : current.filter((key) => key.status === status);
  };
  const stubbed = stubKeys({
    mine: (query) => keysResponse(filtered(query)),
    all: (query) => adminKeysResponse(filtered(query)),
    ...fields,
  });
  if (fields.revoke === undefined) {
    stubbed.stub.revoke = (path) => {
      const id = path.split("/").at(-2);
      const key = current.find((each) => each.id === id);
      if (key === undefined) {
        return errorResponse(404, "AUTH_API_KEY_NOT_FOUND");
      }
      const { user } = stubbed.stub;
      current = current.map((each) =>
        each.id === id ? revokedBy(key, user) : each,
      );
      return revocationAt(path, key, user);
    };
  }
  return stubbed;
}

export async function renderApp(path: string) {
  const router = createAppRouter({
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  const screen = await render(<App router={router} queryClient={client} />);
  return { router, screen };
}

export type Screen = Awaited<ReturnType<typeof renderApp>>["screen"];
type Router = Awaited<ReturnType<typeof renderApp>>["router"];

export function heading(screen: Screen, name: string) {
  return screen.getByRole("heading", { level: 1, name, exact: true });
}

export function panelOf(screen: Screen) {
  return screen.getByRole("tabpanel", { name: "API keys" });
}

export function tableOf(screen: Screen) {
  return panelOf(screen).getByRole("grid", { name: "API keys" });
}

// The texts with which the tab ends a read of the keys without rows: its
// empty states and the refusal of the read.
const SETTLED_WITHOUT_ROWS =
  /No API keys\.|No API keys match the filters\.|There are no API keys on this page\.|You don't have permission to do this\./;

// Whether the tab shows the outcome of the read of the keys: rows, an empty
// state, or the refusal.
function settled(screen: Screen): boolean {
  const panel = panelOf(screen).query();
  return (
    panel !== null &&
    (rowsOf(screen).length > 0 ||
      SETTLED_WITHOUT_ROWS.test(panel.textContent ?? ""))
  );
}

// Renders the tab and waits until it shows the outcome of the read of the
// keys.
export async function renderTab(path = OWN_PATH) {
  const rendered = await renderApp(path);
  await expect.element(panelOf(rendered.screen)).toBeVisible();
  await expect.poll(() => settled(rendered.screen)).toBe(true);
  return rendered;
}

// The text of a node as assistive technologies read it: without what it
// hides from them, with a space around each element that is not inline.
function textOf(node: Node): string {
  if (node instanceof Text) {
    return node.data;
  }
  if (
    !(node instanceof Element) ||
    node.getAttribute("aria-hidden") === "true"
  ) {
    return "";
  }
  const text = [...node.childNodes].map(textOf).join("");
  return getComputedStyle(node).display === "inline" ? text : ` ${text} `;
}

// The text of an element as assistive technologies read it, with its spaces
// collapsed, as a line shows them.
export function readText(element: Element): string {
  return textOf(element).replace(/\s+/g, " ").trim();
}

// The rows of the table, other than its header row, in their order.
export function rowsOf(screen: Screen): Element[] {
  const table = tableOf(screen).query();
  return table === null
    ? []
    : page.elementLocator(table).getByRole("row").elements().slice(1);
}

// The cells of each row of the table, in their order, as assistive
// technologies read them.
export function cellsOf(screen: Screen): string[][] {
  return rowsOf(screen).map((row) =>
    [...row.querySelectorAll('[role="rowheader"], [role="gridcell"]')].map(
      readText,
    ),
  );
}

// The name of each row of the table: the name of its key and its prefix.
export function namesOf(screen: Screen): string[] {
  return cellsOf(screen).map((cells) => cells[0] ?? "");
}

// The name of the row of a key.
export function nameOf(key: ApiKeyData): string {
  return `${key.name} ${key.prefix}`;
}

// The row of a key, by its name.
export function rowOf(screen: Screen, key: ApiKeyData): Locator {
  return tableOf(screen)
    .getByRole("row")
    .filter({ has: page.getByText(key.name, { exact: true }) });
}

export function revokeOf(screen: Screen, key: ApiKeyData): Locator {
  return panelOf(screen).getByRole("button", {
    name: `Revoke API key ${key.name}`,
    exact: true,
  });
}

// Create API key of the toolbar.
export function createButton(screen: Screen): Locator {
  return panelOf(screen)
    .getByRole("button", { name: "Create API key", exact: true })
    .first();
}

export function confirmationOf(screen: Screen, key: ApiKeyData): Locator {
  return screen.getByRole("dialog", {
    name: `Revoke API key ${key.name}?`,
    exact: true,
  });
}

// Opens the confirmation of Revoke of a key and confirms it.
export async function revokeKey(screen: Screen, key: ApiKeyData) {
  await revokeOf(screen, key).click();
  const confirmation = confirmationOf(screen, key);
  await expect
    .element(confirmation.getByRole("button", { name: "Cancel" }))
    .toHaveFocus();
  await confirmation
    .getByRole("button", { name: "Revoke API key", exact: true })
    .click();
  return confirmation;
}

export function createDialog(screen: Screen): Locator {
  return screen.getByRole("dialog", { name: "Create API key", exact: true });
}

export function nameField(dialog: Locator): Locator {
  return dialog.getByRole("textbox", { name: "Name", exact: true });
}

// Opens Create API key from the toolbar and waits until Name has the focus.
export async function openCreate(screen: Screen) {
  await createButton(screen).click();
  const dialog = createDialog(screen);
  await expect.element(nameField(dialog)).toHaveFocus();
  return dialog;
}

// The query strings of the reads of the keys of the path, in their order.
export function keyReads(
  spy: ReturnType<typeof stubApi>,
  path: string,
): string[] {
  return spy.mock.calls
    .filter(
      ([input, init]) =>
        urlOf(input).pathname === path && (init?.method ?? "GET") === "GET",
    )
    .map(([input]) => urlOf(input).search.replace(/^\?/, ""));
}

// The query of a read of the keys with the default page, size, and sorting,
// after the parameters that come first.
export function readOf(first = "", owner?: string): string {
  return [
    first,
    "page=1&per_page=20&sort_by=created_at&sort_order=desc",
    owner === undefined ? "" : `owner=${owner}`,
  ]
    .filter((part) => part !== "")
    .join("&");
}

// The paths of the requests of the spy with the method.
export function pathsWith(
  spy: ReturnType<typeof stubApi>,
  method: string,
): string[] {
  return spy.mock.calls
    .filter(([, init]) => (init?.method ?? "GET") === method)
    .map(([input]) => urlOf(input).pathname);
}

// The bodies of the requests of the spy with the method to the path.
export function bodiesTo(
  spy: ReturnType<typeof stubApi>,
  method: string,
  path: string,
): unknown[] {
  return spy.mock.calls
    .filter(
      ([input, init]) =>
        init?.method === method && urlOf(input).pathname === path,
    )
    .map(([, init]) =>
      typeof init?.body === "string" ? JSON.parse(init.body) : undefined,
    );
}

// What the announcer of the page holds (src/test-announcements.ts).
export function announcementsOf(): string[] {
  return announcements();
}

// A response that the test gives when it chooses.
export function later() {
  let resolve!: (response: Response) => void;
  const promise = new Promise<Response>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

// The tab returns to the foreground after being hidden, once no read is in
// progress: a return during a read joins it rather than reading again
// (TanStack Query's Query.onFocus), so the reads that a test expects after
// the return do not depend on when the reads before it end.
export async function returnToForeground() {
  await expect.poll(() => client.isFetching(), { interval: 0 }).toBe(0);
  focusManager.setFocused(false);
  focusManager.setFocused(true);
}

// Reads the signed-in user again, and nothing else, as the session gate does
// after a 403 of another read (src/session-gate.tsx), once no read is in
// progress, and waits until that read has ended.
export async function readSignedInUserAgain() {
  await expect.poll(() => client.isFetching(), { interval: 0 }).toBe(0);
  await client.invalidateQueries({
    queryKey: getGetCurrentUserProfileQueryKey(),
    exact: true,
  });
}

// The reference of an error that the message of a change shows with it.
export const REFERENCE = "Reference: 01890a5d-ac96-774b-bcce-b302099a8057";

// Waits until the announcer of the page announces the words once, such as
// the message at the top of a dialog with its reference, or the errors of
// its fields each after the label of its field, and checks that the focus
// stays where it was, on the element given, such as the action that the user
// pressed (docs/behaviors.md, Accessibility, Announcements), also once the
// effects of the render that showed the errors have run.
export async function expectAnnounced(words: string, holder: Locator) {
  await expect.poll(() => timesAnnounced(words)).toBe(1);
  await expect.element(holder).toHaveFocus();
  await nextFrames();
  expect(document.activeElement).toBe(holder.element());
}

// Presses a button from the keyboard, which keeps the focus on it.
export async function press(button: Locator) {
  button.element().focus();
  await userEvent.keyboard("{Enter}");
}

// The color behind an element: the background of the nearest element, itself
// or one that contains it, that has one.
export function backgroundBehind(element: Element): string {
  for (
    let current: Element | null = element;
    current;
    current = current.parentElement
  ) {
    const background = getComputedStyle(current).backgroundColor;
    if (background !== "rgba(0, 0, 0, 0)") {
      return background;
    }
  }
  return "transparent";
}

// The element that holds the focus.
export function focused(): Element | null {
  return document.activeElement;
}

// Waits until the element has the focus, and checks that it keeps it once the
// table has settled, as React Aria's table moves the focus itself.
export async function expectFocusSettledOn(locator: Locator) {
  await expect.element(locator).toHaveFocus();
  await focusSettledFrames();
  expect(focused()).toBe(locator.element());
}

// The main content, where the message area and the tab show what they say.
export function mainContent(screen: Screen) {
  return screen.getByRole("main");
}

// A message of the message area, by its words, such as "API key
// ci.production revoked." (src/components/message-area.tsx).
export function areaMessage(screen: Screen, words: string): Locator {
  return screen
    .getByRole("region", { name: "Messages", exact: true })
    .getByRole("group", { name: words, exact: true });
}

// Leaves the tab for the Activity of the same user while a change is in
// progress.
export async function leaveForActivity(router: Router, screen: Screen) {
  await router.navigate({
    to: "/users/$username/activity",
    params: { username: "jdoe" },
  });
  await expect
    .element(screen.getByRole("tabpanel", { name: "Activity" }))
    .toBeVisible();
}
