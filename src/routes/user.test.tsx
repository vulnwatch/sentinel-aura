import {
  focusManager,
  QueryClientProvider,
  type QueryClient,
} from "@tanstack/react-query";
import { createMemoryHistory } from "@tanstack/react-router";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { page, type Locator } from "vitest/browser";
import { cleanup, render, renderHook } from "vitest-browser-react";
import "../styles.css";
import { App } from "../app";
import type {
  AdminApiKeyListResponse,
  AdminIdentityAuditListResponse,
  ApiKeyListResponse,
  CurrentUserResponse,
  OwnTicketAuditListResponse,
  SelfIdentityAuditListResponse,
  UserDirectoryData,
  UserResponse,
} from "../api/generated/model";
import { getGetCurrentUserProfileQueryKey } from "../api/generated/users";
import { createQueryClient } from "../query-client";
import { createAppRouter } from "../router";
import {
  errorResponse,
  FICTIONAL_USER,
  fictionalDirectoryUser,
  jsonResponse,
  stubApi,
  urlOf,
} from "../test-api";
import { userIdentifier, useShownUser } from "./user";

// The page of a user, User (docs/screens/user.md): its heading row, its tabs,
// and where its paths lead, at the browser's default text size, in the light
// theme. The tabs themselves are those of src/routes/user-activity.test.tsx,
// src/routes/user-profile.test.tsx, src/routes/user-api-keys.test.tsx, and
// src/routes/user-identity-audit-log.test.tsx, and Actions, at the end of the
// heading row, that of src/routes/user/actions.test.tsx.

const ME = "/api/v1/users/me";
const USERS = "/api/v1/users/";
// List My Ticket Events, of Activity, and List My Identity Audit Events, of
// Identity audit log, whose paths start as those of Get User; List My API
// Keys and List All API Keys, of API keys; and List Identity Audit Events,
// of Identity audit log.
const MY_EVENTS = "/api/v1/users/me/tickets/audit-log";
const MY_IDENTITY_EVENTS = "/api/v1/users/me/audit-log";
const MY_KEYS = "/api/v1/api-keys";
const ALL_KEYS = "/api/v1/admin/api-keys";
const ALL_IDENTITY_EVENTS = "/api/v1/admin/identity/audit-log";
// The paths of Get User (Admin), of Profile, below this one.
const ADMIN_USERS = "/api/v1/admin/users/";

// The id of the user of fictionalDirectoryUser, Ana Garcia.
const ANA_ID = "00000000-0000-0000-0000-000000000005";

// The id of the signed-in user, John Doe.
const JOHN_ID = FICTIONAL_USER.data.id;

// fg-muted of the light theme.
const FG_MUTED = "rgb(89, 99, 110)";

const MESSAGE_UNAVAILABLE =
  "Sentinel isn't available right now. Try again later.";
const MESSAGE_FORBIDDEN = "You don't have permission to do this.";

let client: QueryClient;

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
  await page.viewport(414, 896);
});

// John Doe's directory entry, the signed-in user of FICTIONAL_USER.
const JOHN = fictionalDirectoryUser({
  id: JOHN_ID,
  username: "jdoe",
  email: "john.doe@example.com",
  full_name: "John Doe",
  roles: [],
  assignment_eligibility: "none",
});

// John Doe as a user who holds manage_users.
const ADMIN: CurrentUserResponse = {
  data: {
    ...FICTIONAL_USER.data,
    roles: ["admin"],
    capabilities: ["manage_users"],
  },
};

// Get User's response for a user.
function userResponse(user: UserDirectoryData): Response {
  return jsonResponse(200, { data: user });
}

// Get User's answer: John Doe and Ana Garcia by their usernames and ids, and
// 404 USER_NOT_FOUND for every other user.
function directoryEntry(identifier: string): Response {
  const user = [JOHN, fictionalDirectoryUser()].find(
    (each) => each.username === identifier || each.id === identifier,
  );
  return user === undefined
    ? errorResponse(404, "USER_NOT_FOUND")
    : userResponse(user);
}

// Whether the signed-in user, as Get Current User returns them, holds
// manage_users.
function managesUsers(me: object): boolean {
  return (
    "data" in me &&
    typeof me.data === "object" &&
    me.data !== null &&
    "capabilities" in me.data &&
    Array.isArray(me.data.capabilities) &&
    me.data.capabilities.includes("manage_users")
  );
}

// Get User (Admin)'s answer as Sentinel gives it to the signed-in user, by
// the id of the user: the complete profile of John Doe or Ana Garcia, a local
// user with the roles of their directory entry, each assigned by hand, to a
// user who holds manage_users, and 403 otherwise.
function completeProfile(id: string, me: object): Response {
  if (!managesUsers(me)) {
    return errorResponse(403, "AUTH_INSUFFICIENT_PERMISSION");
  }
  const user = [JOHN, fictionalDirectoryUser()].find((each) => each.id === id);
  if (user === undefined) {
    return errorResponse(404, "USER_NOT_FOUND");
  }
  const body: UserResponse = {
    data: {
      ...user,
      source: "local",
      external_id: null,
      manager: null,
      roles: user.roles.map((role) => ({
        role,
        group_name: "_manual",
        assigned_by: null,
        created_at: "2099-10-01T08:00:00Z",
      })),
      last_login_at: null,
      created_at: "2099-10-01T08:00:00Z",
      updated_at: "2099-10-01T08:00:00Z",
    },
  };
  return jsonResponse(200, body);
}

// Answers the read of the signed-in user, by default John Doe, as Get
// Current User returns it, which can hold a capability that the pinned
// contract does not list, or as the function gives it at each read; Get
// User, by default with directoryEntry; and the reads of the tabs, List My
// Ticket Events, Get User (Admin) (completeProfile), List My API Keys, List
// All API Keys, List My Identity Audit Events, and List Identity Audit
// Events, without events or keys; and returns the spy, whose calls name the
// requests.
function stubUser(
  respond: (identifier: string) => Response | Promise<Response> = (
    identifier,
  ) => directoryEntry(identifier),
  me: object | (() => object) = FICTIONAL_USER,
) {
  const noEvents: OwnTicketAuditListResponse = {
    data: [],
    meta: { total: 0, page: 1, per_page: 50 },
  };
  const noKeys = { data: [], meta: { total: 0, page: 1, per_page: 20 } };
  const myKeys: ApiKeyListResponse = noKeys;
  const allKeys: AdminApiKeyListResponse = noKeys;
  const noIdentityEvents = {
    data: [],
    meta: { total: 0, page: 1, per_page: 50 },
  };
  const myIdentityEvents: SelfIdentityAuditListResponse = noIdentityEvents;
  const allIdentityEvents: AdminIdentityAuditListResponse = noIdentityEvents;
  const signedIn = () => (typeof me === "function" ? me() : me);
  return stubApi((request) => {
    if (request.path === ME) {
      return jsonResponse(200, signedIn());
    }
    if (request.path.startsWith(ADMIN_USERS)) {
      return completeProfile(
        request.path.slice(ADMIN_USERS.length),
        signedIn(),
      );
    }
    if (request.path === MY_EVENTS) {
      return jsonResponse(200, noEvents);
    }
    if (request.path === MY_IDENTITY_EVENTS) {
      return jsonResponse(200, myIdentityEvents);
    }
    if (request.path.startsWith(USERS)) {
      return respond(decodeURIComponent(request.path.slice(USERS.length)));
    }
    if (request.path === MY_KEYS) {
      return jsonResponse(200, myKeys);
    }
    if (request.path === ALL_KEYS) {
      return jsonResponse(200, allKeys);
    }
    if (request.path === ALL_IDENTITY_EVENTS) {
      return jsonResponse(200, allIdentityEvents);
    }
    return errorResponse(404, "RESOURCE_NOT_FOUND");
  });
}

// Answers Get User with the user, whatever the identifier.
function showing(user: UserDirectoryData) {
  return stubUser(() => userResponse(user));
}

async function renderApp(path: string) {
  const router = createAppRouter({
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  const screen = await render(<App router={router} queryClient={client} />);
  return { router, screen };
}

type Screen = Awaited<ReturnType<typeof renderApp>>["screen"];

function heading(screen: Screen, name: string) {
  return screen.getByRole("heading", { level: 1, name, exact: true });
}

// Renders the page at the path and waits until it shows the user.
async function renderUser(path = "/users/agarcia", name = "Ana Garcia") {
  const rendered = await renderApp(path);
  await expect.element(heading(rendered.screen, name)).toBeVisible();
  return rendered;
}

// The paths and queries of the requests to the API, other than the read of
// the signed-in user.
function requestsOf(spy: ReturnType<typeof stubApi>): string[] {
  return spy.mock.calls
    .map(([input]) => urlOf(input))
    .filter((url) => url.pathname !== ME)
    .map((url) => `${url.pathname}${url.search}`);
}

// The identifiers with which Get User read a user, in their order.
function userReads(spy: ReturnType<typeof stubApi>): string[] {
  return spy.mock.calls
    .map(([input]) => urlOf(input).pathname)
    .filter((path) => path !== ME && /^\/api\/v1\/users\/[^/]+$/.test(path))
    .map((path) => decodeURIComponent(path.slice(USERS.length)));
}

// A response that the test gives when it chooses.
function later() {
  let resolve!: (response: Response) => void;
  const promise = new Promise<Response>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

// Waits until the browser has rendered two more frames, in which React has
// rendered what a navigation set and run the effects of that render.
async function nextFrames() {
  await new Promise((done) => requestAnimationFrame(done));
  await new Promise((done) => requestAnimationFrame(done));
}

// The tab returns to the foreground after being hidden, once no read is in
// progress: a return during a read joins it rather than reading again
// (TanStack Query's Query.onFocus).
async function returnToForeground() {
  await expect.poll(() => client.isFetching(), { interval: 0 }).toBe(0);
  focusManager.setFocused(false);
  focusManager.setFocused(true);
}

// The vertical middle of a rectangle.
function middle(box: DOMRect): number {
  return (box.top + box.bottom) / 2;
}

function boxOf(locator: Locator): DOMRect {
  return locator.element().getBoundingClientRect();
}

// The roles of the heading row, a list named Roles.
function rolesOf(screen: Screen) {
  return screen.getByRole("main").getByRole("list", { name: "Roles" });
}

// The tabs of the page, and each by its label.
function tabsOf(screen: Screen) {
  return screen.getByRole("tablist", { name: "User" });
}

function tabLabels(screen: Screen): (string | null)[] {
  return tabsOf(screen)
    .getByRole("tab")
    .elements()
    .map((tab) => tab.textContent);
}

function tabOf(screen: Screen, label: string) {
  return tabsOf(screen).getByRole("tab", { name: label, exact: true });
}

describe("the address", () => {
  test.each([
    ["a username", "agarcia", "agarcia"],
    ["a username in upper case", "AGarcia", "agarcia"],
    ["a username of 64 characters", `a${"b".repeat(63)}`, `a${"b".repeat(63)}`],
    ["a username of one letter", "a", "a"],
    [
      "a username with a dot, a hyphen, and an underscore",
      "a.b-c_1",
      "a.b-c_1",
    ],
    ["the id of a user", ANA_ID, ANA_ID],
    [
      "the id of a user in upper case",
      "0000000A-0000-0000-0000-00000000000B",
      "0000000a-0000-0000-0000-00000000000b",
    ],
  ])("reads the user of %s in lower case", (_, address, identifier) => {
    expect(userIdentifier(address)).toBe(identifier);
  });

  test.each([
    ["me, which names no user", "me"],
    ["me in upper case", "ME"],
    ["a username that starts with a digit", "1agarcia"],
    ["a username that starts with a hyphen", "-agarcia"],
    ["a username of 65 characters", `a${"b".repeat(64)}`],
    ["a username with a slash", "a/b"],
    ["a username with a space", "a b"],
    ["a username with another letter", "agarcía"],
    ["an id with a missing digit", "00000000-0000-0000-0000-00000000005"],
  ])("reads no user for %s", (_, address) => {
    expect(userIdentifier(address)).toBeUndefined();
  });

  test.each([
    ["a username that starts with a digit", "1agarcia"],
    ["a username with an encoded slash", "a%2Fb"],
    ["a username of 65 characters", `a${"b".repeat(64)}`],
  ])("shows Not found for %s, without a request", async (_, address) => {
    const spy = stubUser();

    const { screen } = await renderApp(`/users/${address}`);

    await expect.element(heading(screen, "Not found")).toBeVisible();
    expect(requestsOf(spy)).toEqual([]);
  });

  test("reads the user of a username with Get User", async () => {
    const spy = stubUser();

    const { router } = await renderUser();

    expect(requestsOf(spy)).toEqual([`${USERS}agarcia`]);
    expect(router.state.location.href).toBe("/users/agarcia");
    expect(router.history.length).toBe(1);
  });

  test.each([
    ["in upper case", "/users/AGARCIA#roles"],
    ["with the user's id", `/users/${ANA_ID}#roles`],
  ])(
    "leads from an address %s to the address with the username, in place of it, keeping the anchor",
    async (_, path) => {
      stubUser();

      const { router } = await renderUser(path);

      await expect
        .poll(() => router.state.location.href)
        .toBe("/users/agarcia#roles");
      expect(router.history.length).toBe(1);
    },
  );

  test.each([
    ["in upper case", "/users/AGARCIA"],
    ["with the user's id", `/users/${ANA_ID}`],
  ])(
    "leaves the focus where the browser starts it as the page loads at an address %s and leads to the address with the username",
    async (_, path) => {
      stubUser();

      const { router } = await renderUser(path);

      // Once the router has shown the address with the username, whose path
      // the focus follows.
      await expect
        .poll(() => router.state.resolvedLocation?.href)
        .toBe("/users/agarcia");
      await nextFrames();
      expect(document.activeElement).toBe(document.body);
    },
  );

  test("moves the focus to the heading when back returns to the address with the username from another screen", async () => {
    stubUser();
    const { router, screen } = await renderUser("/users/AGARCIA");
    await expect.poll(() => router.state.location.href).toBe("/users/agarcia");
    router.history.push("/fictional/path");
    await expect.element(heading(screen, "Not found")).toHaveFocus();
    // The focus in the sidebar, which stays on the page.
    const product = screen
      .getByRole("navigation", { name: "Main" })
      .getByRole("link", { name: "Sentinel", exact: true });
    product.element().focus();
    await expect.element(product).toHaveFocus();

    router.history.back();

    await expect.element(heading(screen, "Ana Garcia")).toHaveFocus();
  });

  test("shows Not found for a user who does not exist, without the tabs", async () => {
    stubUser();

    const { screen } = await renderApp("/users/nobody");

    await expect.element(heading(screen, "Not found")).toBeVisible();
    expect(document.title).toBe("Not found – Sentinel");
    await expect.element(tabsOf(screen)).not.toBeInTheDocument();
  });

  test("shows the error of a failed read in place of the page, with Try again", async () => {
    stubUser(() => errorResponse(500, "INTERNAL_ERROR"));

    const { screen } = await renderApp("/users/agarcia");

    await expect
      .element(heading(screen, "This page couldn't be loaded"))
      .toBeVisible();
    await expect
      .element(screen.getByRole("button", { name: "Try again" }))
      .toBeVisible();
  });
});

describe("the signed-in user's own page", () => {
  test.each<[string, string, CurrentUserResponse]>([
    ["/users/me", "/users/jdoe/activity", FICTIONAL_USER],
    ["/users/ME", "/users/jdoe/activity", FICTIONAL_USER],
    [
      "/users/me?search=curl#events",
      "/users/jdoe/activity?search=curl#events",
      FICTIONAL_USER,
    ],
    [
      "/users/me/api-keys?page=2#keys",
      "/users/jdoe/api-keys?page=2#keys",
      FICTIONAL_USER,
    ],
    ["/users/Me/Activity", "/users/jdoe/activity", FICTIONAL_USER],
    [
      "/users/me/identity-audit-log",
      "/users/jdoe/identity-audit-log",
      FICTIONAL_USER,
    ],
    // For a user who holds manage_users, whose read of Profile Sentinel
    // answers, so that no refusal reads the signed-in user again.
    ["/users/me/profile#roles", "/users/jdoe/profile#roles", ADMIN],
  ])(
    "leads from %s to the same path of the signed-in user's page, in place of it",
    async (path, href, me) => {
      const spy = stubUser(undefined, me);

      const { router } = await renderApp(path);

      await expect.poll(() => router.state.location.href).toBe(href);
      expect(router.history.length).toBe(1);
      // Never Get User with me, whose path is that of Get Current User: the
      // session reads the signed-in user once, and the page reads no user but
      // the signed-in user, by the username.
      expect(
        spy.mock.calls.filter(([input]) => urlOf(input).pathname === ME),
      ).toHaveLength(1);
      expect(userReads(spy).filter((user) => user !== "jdoe")).toEqual([]);
    },
  );

  test("shows Not found under /users/me at a path that is no tab, without leading anywhere", async () => {
    const spy = stubUser();

    const { router, screen } = await renderApp("/users/me/fictional");

    await expect.element(heading(screen, "Not found")).toBeVisible();
    // Not found of the path itself, not of a user read at another address.
    expect(router.state.location.href).toBe("/users/me/fictional");
    expect(requestsOf(spy)).toEqual([]);
  });
});

describe("the heading row", () => {
  test.each<[string, UserDirectoryData["roles"]]>([
    ["without roles", []],
    ["with roles", ["admin", "vulnerability_analyst"]],
  ])(
    "names the page User until the user arrives, with its tabs, then by the display name, and keeps its height, so that the tabs keep their place, for a user %s",
    async (_, roles) => {
      const response = later();
      stubUser(() => response.promise);

      const { screen } = await renderApp("/users/jdoe/activity");

      await expect.element(heading(screen, "User")).toBeVisible();
      expect(document.title).toBe("User – Sentinel");
      const activity = tabOf(screen, "Activity");
      await expect.element(activity).toHaveAttribute("aria-selected", "true");
      const tabsTop = boxOf(activity).top;
      // The avatar does not show, nor does its place.
      expect(
        boxOf(heading(screen, "User")).left -
          boxOf(screen.getByRole("main")).left,
      ).toBe(24);

      response.resolve(userResponse({ ...JOHN, roles }));

      await expect.element(heading(screen, "John Doe")).toBeVisible();
      expect(document.title).toBe("John Doe – Sentinel");
      expect(boxOf(activity).top).toBe(tabsTop);
    },
  );

  test("shows the avatar at the large size, hidden from assistive technologies, the display name, and below it @ and the username", async () => {
    stubUser();

    const { screen } = await renderUser();

    const avatar = screen.getByRole("main").element().querySelector("svg");
    expect(avatar?.getAttribute("aria-hidden")).toBe("true");
    expect(avatar?.getBoundingClientRect().width).toBe(64);
    const name = heading(screen, "Ana Garcia");
    const username = screen.getByText("@agarcia", { exact: true });
    await expect.element(username).toBeVisible();
    expect(boxOf(username).top).toBeGreaterThanOrEqual(boxOf(name).bottom);
    expect(
      boxOf(name).left - (avatar?.getBoundingClientRect().right ?? 0),
    ).toBe(12);
    expect(getComputedStyle(username.element()).fontSize).toBe("14px");
  });

  test("names a user without a full name by the username", async () => {
    showing(fictionalDirectoryUser({ full_name: "  " }));

    const { screen } = await renderUser("/users/agarcia", "agarcia");

    await expect
      .element(screen.getByText("@agarcia", { exact: true }))
      .toBeVisible();
  });

  test.each([
    ["a bot account", { bot: true }, ["Bot"]],
    ["an inactive user", { active: false }, ["Inactive"]],
    [
      "an inactive bot account",
      { active: false, bot: true },
      ["Bot", "Inactive"],
    ],
  ])("shows %s with its labels after the name", async (_, fields, labels) => {
    showing(fictionalDirectoryUser(fields));

    const { screen } = await renderUser();

    // Each label on the line of the name, after it and after the label
    // before it.
    const name = boxOf(heading(screen, "Ana Garcia"));
    let end = name.right;
    for (const label of labels) {
      const box = boxOf(
        screen.getByRole("main").getByText(label, { exact: true }),
      );
      expect(box.left).toBeGreaterThan(end);
      expect(Math.abs(middle(box) - middle(name))).toBeLessThan(4);
      end = box.right;
    }
    expect(
      screen
        .getByRole("main")
        .getByText(/^(Bot|Inactive)$/)
        .elements(),
    ).toHaveLength(labels.length);
  });

  test("shows an inactive user's name in fg-muted, as the username", async () => {
    showing(fictionalDirectoryUser({ active: false }));

    const { screen } = await renderUser();

    const username = screen.getByText("@agarcia", { exact: true });
    expect(
      getComputedStyle(heading(screen, "Ana Garcia").element()).color,
    ).toBe(getComputedStyle(username.element()).color);
  });

  test("shows an active user's name in another color than the username", async () => {
    stubUser();

    const { screen } = await renderUser();

    const username = screen.getByText("@agarcia", { exact: true });
    expect(
      getComputedStyle(heading(screen, "Ana Garcia").element()).color,
    ).not.toBe(getComputedStyle(username.element()).color);
  });

  test("wraps a long name and username at 320 CSS pixels rather than cut them, without scrolling sideways", async () => {
    await page.viewport(320, 640);
    const name = `Ana ${"Garcia".repeat(12)}`;
    const username = `a${"g".repeat(63)}`;
    showing(fictionalDirectoryUser({ full_name: name, username }));

    const { screen } = await renderUser(`/users/${username}`, name);

    const shown = heading(screen, name).element();
    expect(shown.scrollWidth).toBeLessThanOrEqual(shown.clientWidth);
    expect(boxOf(heading(screen, name)).height).toBeGreaterThan(30);
    const handle = screen.getByText(`@${username}`, { exact: true }).element();
    expect(handle.scrollWidth).toBeLessThanOrEqual(handle.clientWidth);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(320);
  });

  test("shows the email 12 px after the username, on its line, in its style, as text, and 4 px below them the roles, a list named Roles, each a label named as Sentinel names it, in its order", async () => {
    showing(
      fictionalDirectoryUser({
        roles: ["admin", "restricted_analyst", "vulnerability_analyst"],
      }),
    );

    const { screen } = await renderUser();

    const username = screen.getByText("@agarcia", { exact: true });
    const email = screen.getByText("ana.garcia@example.com", { exact: true });
    await expect.element(email).toBeVisible();
    expect(boxOf(email).left - boxOf(username).right).toBe(12);
    expect(middle(boxOf(email))).toBe(middle(boxOf(username)));
    const style = getComputedStyle(email.element());
    expect([style.fontSize, style.fontWeight, style.color]).toEqual([
      "14px",
      "400",
      FG_MUTED,
    ]);
    expect(screen.getByRole("main").getByRole("link").elements()).toHaveLength(
      0,
    );
    const roles = rolesOf(screen);
    expect(
      roles
        .getByRole("listitem")
        .elements()
        .map((role) => role.textContent),
    ).toEqual(["Admin", "Restricted analyst", "Vulnerability analyst"]);
    expect(boxOf(roles).top - boxOf(username).bottom).toBe(4);
    expect(boxOf(roles).left).toBe(boxOf(username).left);
  });

  test("shows a role that the pinned contract does not list as received", async () => {
    stubUser(() =>
      jsonResponse(200, {
        data: {
          ...fictionalDirectoryUser(),
          roles: ["admin", "fictional_role"],
        },
      }),
    );

    const { screen } = await renderUser();

    expect(
      rolesOf(screen)
        .getByRole("listitem")
        .elements()
        .map((role) => role.textContent),
    ).toEqual(["Admin", "fictional_role"]);
  });

  test("names the absence of roles in fg-muted, as the username, below the username", async () => {
    showing(fictionalDirectoryUser({ roles: [] }));

    const { screen } = await renderUser();

    const absence = screen.getByText("No roles", { exact: true });
    await expect.element(absence).toBeVisible();
    const username = screen.getByText("@agarcia", { exact: true });
    expect(getComputedStyle(absence.element()).color).toBe(
      getComputedStyle(username.element()).color,
    );
    expect(boxOf(absence).top).toBeGreaterThanOrEqual(boxOf(username).bottom);
    expect(rolesOf(screen).elements()).toHaveLength(0);
  });

  test("moves the email below the username where the line is too narrow, and breaks a long email at any character, without scrolling sideways at 320 CSS pixels", async () => {
    await page.viewport(320, 640);
    const address = `${"a".repeat(80)}@example.com`;
    showing(fictionalDirectoryUser({ email: address }));

    const { screen } = await renderUser();

    const username = screen.getByText("@agarcia", { exact: true });
    const email = screen.getByText(address, { exact: true });
    expect(boxOf(email).top).toBeGreaterThanOrEqual(boxOf(username).bottom);
    expect(boxOf(email).left).toBe(boxOf(username).left);
    expect(boxOf(email).height).toBeGreaterThan(20);
    expect(email.element().scrollWidth).toBeLessThanOrEqual(
      email.element().clientWidth,
    );
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(320);
  });
});

describe("the tabs", () => {
  test.each<[string, string, CurrentUserResponse, string[]]>([
    [
      "Activity, API keys, and Identity audit log, on the signed-in user's own page named by the username of the address, to a user without manage_users",
      "/users/jdoe/activity",
      FICTIONAL_USER,
      ["Activity", "API keys", "Identity audit log"],
    ],
    [
      "Activity, API keys, and Identity audit log, on the signed-in user's own page named by the id of the address, to a user without manage_users",
      `/users/${JOHN_ID}/activity`,
      FICTIONAL_USER,
      ["Activity", "API keys", "Identity audit log"],
    ],
    [
      "Activity, Profile, API keys, and Identity audit log, on the signed-in user's own page named by the username of the address, to a user who holds manage_users",
      "/users/jdoe/activity",
      ADMIN,
      ["Activity", "Profile", "API keys", "Identity audit log"],
    ],
    [
      "Activity, Profile, API keys, and Identity audit log, on the signed-in user's own page named by the id of the address, to a user who holds manage_users",
      `/users/${JOHN_ID}/activity`,
      ADMIN,
      ["Activity", "Profile", "API keys", "Identity audit log"],
    ],
  ])("show %s, at once, before the user arrives", async (_, path, me, tabs) => {
    // John Doe arrives once the test lets him, by his username and by his
    // id, as the page reads him again by the username after the id.
    let arrive!: () => void;
    const arrived = new Promise<void>((done) => {
      arrive = done;
    });
    stubUser(
      (identifier) =>
        identifier === "jdoe" || identifier === JOHN_ID
          ? arrived.then(() => userResponse(JOHN))
          : errorResponse(404, "USER_NOT_FOUND"),
      me,
    );

    const { router, screen } = await renderApp(path);

    await expect.element(heading(screen, "User")).toBeVisible();
    await expect
      .element(tabOf(screen, "Activity"))
      .toHaveAttribute("aria-selected", "true");
    expect(tabLabels(screen)).toEqual(tabs);

    arrive();

    await expect.element(heading(screen, "John Doe")).toBeVisible();
    await expect
      .poll(() => router.state.location.href)
      .toBe("/users/jdoe/activity");
    expect(tabLabels(screen)).toEqual(tabs);
    const paths: Record<string, string> = {
      Activity: "/users/jdoe/activity",
      Profile: "/users/jdoe/profile",
      "API keys": "/users/jdoe/api-keys",
      "Identity audit log": "/users/jdoe/identity-audit-log",
    };
    for (const tab of tabs) {
      await expect
        .element(tabOf(screen, tab))
        .toHaveAttribute("href", paths[tab]);
    }
  });

  test("lead from Activity to the path of the user, which shows the heading alone, once the user arrives when the user of the username is not the signed-in user, by the id", async () => {
    const response = later();
    stubUser(() => response.promise);
    const { router, screen } = await renderApp("/users/jdoe/activity?page=2");
    await expect
      .element(tabOf(screen, "API keys"))
      .toHaveAttribute("href", "/users/jdoe/api-keys");

    // Another user than the signed-in user, who holds the username now.
    response.resolve(
      userResponse(
        fictionalDirectoryUser({
          username: "jdoe",
          full_name: "Jane Doe",
          email: "jane.doe@example.com",
        }),
      ),
    );

    await expect.element(heading(screen, "Jane Doe")).toBeVisible();
    await expect.poll(() => router.state.location.href).toBe("/users/jdoe");
    expect(router.history.length).toBe(1);
    await expect.element(tabsOf(screen)).not.toBeInTheDocument();
  });

  test.each<[string, string[]]>([
    ["no capability", []],
    [
      "a capability that the pinned contract does not list",
      ["fictional_capability"],
    ],
    [
      "other capabilities",
      ["triage_ticket", "create_ticket", "manage_references"],
    ],
  ])(
    "show none on the page of another user to a user with %s",
    async (_, capabilities) => {
      stubUser(undefined, {
        data: { ...FICTIONAL_USER.data, capabilities },
      });

      const { router, screen } = await renderUser();

      await nextFrames();
      expect(tabsOf(screen).elements()).toHaveLength(0);
      expect(screen.getByRole("tabpanel").elements()).toHaveLength(0);
      expect(router.state.location.href).toBe("/users/agarcia");
    },
  );

  test("show Profile, API keys, and Identity audit log on the page of another user to a user who holds manage_users, the path of the user leading to Profile", async () => {
    stubUser(undefined, ADMIN);

    const { router, screen } = await renderUser();

    await expect
      .poll(() => router.state.location.href)
      .toBe("/users/agarcia/profile");
    expect(tabLabels(screen)).toEqual([
      "Profile",
      "API keys",
      "Identity audit log",
    ]);
    await expect
      .element(tabOf(screen, "Profile"))
      .toHaveAttribute("aria-selected", "true");
    await expect
      .element(screen.getByRole("tabpanel", { name: "Profile" }))
      .toBeVisible();
    await expect
      .element(tabOf(screen, "Profile"))
      .toHaveAttribute("href", "/users/agarcia/profile");
    await expect
      .element(tabOf(screen, "API keys"))
      .toHaveAttribute("href", "/users/agarcia/api-keys");
    await expect
      .element(tabOf(screen, "Identity audit log"))
      .toHaveAttribute("href", "/users/agarcia/identity-audit-log");
  });

  test.each([
    ["Profile", "/users/agarcia/profile"],
    ["API keys", "/users/agarcia/api-keys"],
    ["Identity audit log", "/users/agarcia/identity-audit-log"],
  ])(
    "show %s alone, selected, at its path on the page of another user to a user without manage_users, and hide the other tabs",
    async (tab, path) => {
      stubUser();

      const { router, screen } = await renderUser(path);

      await expect
        .element(tabOf(screen, tab))
        .toHaveAttribute("aria-selected", "true");
      expect(tabLabels(screen)).toEqual([tab]);
      await expect
        .element(screen.getByRole("tabpanel", { name: tab }))
        .toBeVisible();
      expect(router.state.location.href).toBe(path);
    },
  );

  test("show Profile, selected, at its path on the signed-in user's own page to a user without manage_users, among the tabs of their own page, its panel showing the refusal of the read", async () => {
    stubUser();

    const { router, screen } = await renderUser(
      "/users/jdoe/profile",
      "John Doe",
    );

    await expect
      .element(tabOf(screen, "Profile"))
      .toHaveAttribute("aria-selected", "true");
    expect(tabLabels(screen)).toEqual([
      "Activity",
      "Profile",
      "API keys",
      "Identity audit log",
    ]);
    await expect
      .element(
        screen
          .getByRole("tabpanel", { name: "Profile" })
          .getByText(MESSAGE_FORBIDDEN, { exact: true }),
      )
      .toBeVisible();
    expect(router.state.location.href).toBe("/users/jdoe/profile");
  });

  test("open API keys from its tab on the signed-in user's own page, and Activity from its own, each as a new entry of the browser history", async () => {
    stubUser();
    const { router, screen } = await renderUser("/users/jdoe", "John Doe");
    await expect
      .poll(() => router.state.location.href)
      .toBe("/users/jdoe/activity");

    await tabOf(screen, "API keys").click();

    await expect
      .poll(() => router.state.location.href)
      .toBe("/users/jdoe/api-keys");
    expect(router.history.length).toBe(2);
    await expect
      .element(tabOf(screen, "API keys"))
      .toHaveAttribute("aria-selected", "true");
    await expect
      .element(screen.getByRole("tabpanel", { name: "API keys" }))
      .toBeVisible();

    await tabOf(screen, "Activity").click();

    await expect
      .poll(() => router.state.location.href)
      .toBe("/users/jdoe/activity");
    expect(router.history.length).toBe(3);
    await expect
      .element(tabOf(screen, "Activity"))
      .toHaveAttribute("aria-selected", "true");
    await expect
      .element(screen.getByRole("tabpanel", { name: "Activity" }))
      .toBeVisible();
  });

  test.each<[string, string, CurrentUserResponse, string, string, string]>([
    [
      "API keys with the user's id, to a user who holds manage_users",
      `/users/${ANA_ID}/api-keys?status=revoked&page=2#keys`,
      ADMIN,
      "/users/agarcia/api-keys?status=revoked&page=2#keys",
      "Ana Garcia",
      "API keys",
    ],
    [
      "API keys in upper case, to a user who holds manage_users",
      "/users/AGARCIA/api-keys?status=revoked",
      ADMIN,
      "/users/agarcia/api-keys?status=revoked",
      "Ana Garcia",
      "API keys",
    ],
    [
      "Identity audit log with the user's id, to a user who holds manage_users",
      `/users/${ANA_ID}/identity-audit-log?kind=roles&page=2#events`,
      ADMIN,
      "/users/agarcia/identity-audit-log?kind=roles&page=2#events",
      "Ana Garcia",
      "Identity audit log",
    ],
    [
      "Profile with the user's id, to a user who holds manage_users",
      `/users/${ANA_ID}/profile#roles`,
      ADMIN,
      "/users/agarcia/profile#roles",
      "Ana Garcia",
      "Profile",
    ],
    [
      "Profile with the signed-in user's own id, to a user who holds manage_users",
      `/users/${JOHN_ID}/profile#details`,
      ADMIN,
      "/users/jdoe/profile#details",
      "John Doe",
      "Profile",
    ],
    [
      "Identity audit log with the signed-in user's own id",
      `/users/${JOHN_ID}/identity-audit-log?kind=account#events`,
      FICTIONAL_USER,
      "/users/jdoe/identity-audit-log?kind=account#events",
      "John Doe",
      "Identity audit log",
    ],
    [
      "API keys with the signed-in user's own id",
      `/users/${JOHN_ID}/api-keys?status=revoked&page=2#keys`,
      FICTIONAL_USER,
      "/users/jdoe/api-keys?status=revoked&page=2#keys",
      "John Doe",
      "API keys",
    ],
    [
      "Activity with the signed-in user's own id",
      `/users/${JOHN_ID}/activity?search=curl&kind=status#events`,
      FICTIONAL_USER,
      "/users/jdoe/activity?search=curl&kind=status#events",
      "John Doe",
      "Activity",
    ],
    [
      "Activity in upper case",
      "/users/JDOE/activity?page=2",
      FICTIONAL_USER,
      "/users/jdoe/activity?page=2",
      "John Doe",
      "Activity",
    ],
  ])(
    "lead from the address of %s to the address of the same tab with the username, in place of it, keeping its search parameters and its anchor",
    async (_, path, me, href, name, tab) => {
      stubUser(undefined, me);

      const { router, screen } = await renderApp(path);

      await expect.poll(() => router.state.location.href).toBe(href);
      expect(router.history.length).toBe(1);
      await expect.element(heading(screen, name)).toBeVisible();
      await expect
        .element(tabOf(screen, tab))
        .toHaveAttribute("aria-selected", "true");
      await expect
        .element(screen.getByRole("tabpanel", { name: tab }))
        .toBeVisible();
      expect(router.state.location.href).toBe(href);
    },
  );
});

describe("the path of the user", () => {
  test.each<[string, string, CurrentUserResponse, string, string, string]>([
    [
      "the signed-in user's own page to Activity",
      "/users/jdoe?search=curl#events",
      FICTIONAL_USER,
      "/users/jdoe/activity?search=curl#events",
      "/users/jdoe/activity?search=curl#events",
      "Activity",
    ],
    [
      "the signed-in user's own page, with their id, to Activity",
      `/users/${JOHN_ID}?kind=status#events`,
      FICTIONAL_USER,
      `/users/${JOHN_ID}/activity?kind=status#events`,
      "/users/jdoe/activity?kind=status#events",
      "Activity",
    ],
    [
      "the signed-in user's own page, in upper case, to Activity",
      "/users/JDOE",
      FICTIONAL_USER,
      "/users/JDOE/activity",
      "/users/jdoe/activity",
      "Activity",
    ],
    [
      "the page of another user to Profile, for a user who holds manage_users",
      "/users/agarcia#roles",
      ADMIN,
      "/users/agarcia/profile#roles",
      "/users/agarcia/profile#roles",
      "Profile",
    ],
    [
      "the signed-in user's own page, with their id, to Activity, for a user who holds manage_users",
      `/users/${JOHN_ID}?kind=status#events`,
      ADMIN,
      `/users/${JOHN_ID}/activity?kind=status#events`,
      "/users/jdoe/activity?kind=status#events",
      "Activity",
    ],
  ])(
    "leads at once, before the user arrives, from the path of %s, with the same search parameters and anchor, in place of itself, and then to the address with the username",
    async (_, path, me, first, href, tab) => {
      // The user arrives once the test lets them.
      let arrive!: () => void;
      const arrived = new Promise<void>((done) => {
        arrive = done;
      });
      stubUser(
        (identifier) => arrived.then(() => directoryEntry(identifier)),
        me,
      );

      const { router, screen } = await renderApp(path);

      await expect.poll(() => router.state.location.href).toBe(first);
      await expect.element(heading(screen, "User")).toBeVisible();
      await expect
        .element(tabOf(screen, tab))
        .toHaveAttribute("aria-selected", "true");

      arrive();

      await expect
        .element(screen.getByRole("tabpanel", { name: tab }))
        .toBeVisible();
      await expect.poll(() => router.state.location.href).toBe(href);
      expect(router.history.length).toBe(1);
    },
  );

  test("leads to Activity, whose search parameters it then removes where Activity does not accept them, keeping the anchor", async () => {
    stubUser();

    const { router } = await renderUser(
      "/users/jdoe?view=new#events",
      "John Doe",
    );

    await expect
      .poll(() => router.state.location.href)
      .toBe("/users/jdoe/activity#events");
    expect(router.history.length).toBe(1);
  });

  test("leads to Profile, whose search parameters it then removes, since Profile accepts none, keeping the anchor, in place of itself", async () => {
    stubUser(undefined, ADMIN);

    const { router, screen } = await renderUser(
      "/users/agarcia?status=revoked&page=2#roles",
    );

    await expect
      .poll(() => router.state.location.href)
      .toBe("/users/agarcia/profile#roles");
    expect(router.history.length).toBe(1);
    await expect
      .element(screen.getByRole("tabpanel", { name: "Profile" }))
      .toBeVisible();
  });

  test("leads to Profile, in place of itself, once a read of the signed-in user gives them manage_users", async () => {
    let me: CurrentUserResponse = FICTIONAL_USER;
    stubUser(undefined, () => me);
    const { router, screen } = await renderUser();
    await nextFrames();
    expect(tabsOf(screen).elements()).toHaveLength(0);

    me = ADMIN;
    await expect.poll(() => client.isFetching(), { interval: 0 }).toBe(0);
    await client.invalidateQueries({
      queryKey: getGetCurrentUserProfileQueryKey(),
      exact: true,
    });

    await expect
      .poll(() => router.state.location.href)
      .toBe("/users/agarcia/profile");
    expect(router.history.length).toBe(1);
    expect(tabLabels(screen)).toEqual([
      "Profile",
      "API keys",
      "Identity audit log",
    ]);
    await expect
      .element(screen.getByRole("tabpanel", { name: "Profile" }))
      .toBeVisible();
  });

  test("shows the heading alone, without tabs, where the signed-in user is shown none, and removes every search parameter, in place of the URL, keeping its anchor", async () => {
    stubUser();

    const { router, screen } = await renderUser(
      "/users/agarcia?view=new&page=2#roles",
    );

    await expect
      .poll(() => router.state.location.href)
      .toBe("/users/agarcia#roles");
    expect(router.history.length).toBe(1);
    expect(tabsOf(screen).elements()).toHaveLength(0);
    await expect
      .element(screen.getByText("@agarcia", { exact: true }))
      .toBeVisible();
  });

  test.each([
    [
      "of the signed-in user's own page and leads to Activity",
      "/users/jdoe",
      "/users/jdoe/activity",
      "John Doe",
    ],
    [
      "of Activity of another user and leads to the path of the user",
      "/users/agarcia/activity",
      "/users/agarcia",
      "Ana Garcia",
    ],
  ])(
    "leaves the focus where the browser starts it as the page loads at the path %s",
    async (_, path, href, name) => {
      stubUser();

      const { router } = await renderUser(path, name);

      // Once the router has shown the address to which the page leads, whose
      // path the focus follows.
      await expect.poll(() => router.state.resolvedLocation?.href).toBe(href);
      await nextFrames();
      expect(document.activeElement).toBe(document.body);
    },
  );

  test.each([
    [
      "of the signed-in user's own page, which leads to Activity",
      "/users/jdoe",
      "/users/jdoe/activity",
      "John Doe",
    ],
    [
      "of Activity of another user, which leads to the path of the user",
      "/users/agarcia/activity",
      "/users/agarcia",
      "Ana Garcia",
    ],
  ])(
    "moves the focus to the heading as a navigation from another screen opens the path %s",
    async (_, path, href, name) => {
      stubUser();
      const { router, screen } = await renderApp("/fictional/path");
      await expect.element(heading(screen, "Not found")).toBeVisible();
      // The focus in the sidebar, which stays on the page.
      const product = screen
        .getByRole("navigation", { name: "Main" })
        .getByRole("link", { name: "Sentinel", exact: true });
      product.element().focus();

      router.history.push(path);

      await expect.poll(() => router.state.location.href).toBe(href);
      expect(router.history.length).toBe(2);
      await expect.element(heading(screen, name)).toHaveFocus();
    },
  );

  test("shows the warning of a later read of the user that fails below the heading row of a page without tabs, and keeps the user", async () => {
    let fail = false;
    stubUser((identifier) =>
      fail
        ? errorResponse(503, "DATABASE_UNAVAILABLE")
        : directoryEntry(identifier),
    );
    const { screen } = await renderUser();

    fail = true;
    await returnToForeground();

    const warning = screen.getByText(
      `This couldn't be updated. ${MESSAGE_UNAVAILABLE}`,
    );
    await expect.element(warning).toBeVisible();
    expect(boxOf(warning).top).toBeGreaterThan(
      boxOf(screen.getByText("@agarcia", { exact: true })).bottom,
    );
    await expect.element(heading(screen, "Ana Garcia")).toBeVisible();
  });

  test("shows the warning of a later read of the user that fails at the top of the panel of a tab", async () => {
    let fail = false;
    stubUser((identifier) =>
      fail
        ? errorResponse(503, "DATABASE_UNAVAILABLE")
        : directoryEntry(identifier),
    );
    const { screen } = await renderUser("/users/jdoe/activity", "John Doe");
    const panel = screen.getByRole("tabpanel", { name: "Activity" });
    const search = panel.getByRole("searchbox", { name: "Search events" });
    await expect.element(search).toBeVisible();

    fail = true;
    await returnToForeground();

    const warning = panel.getByText(
      `This couldn't be updated. ${MESSAGE_UNAVAILABLE}`,
    );
    await expect.element(warning).toBeVisible();
    expect(
      warning.element().compareDocumentPosition(search.element()) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });
});

describe("Activity of another user", () => {
  test.each<[string, CurrentUserResponse, string, string[]]>([
    [
      "without manage_users, to the heading alone",
      FICTIONAL_USER,
      "/users/agarcia",
      [],
    ],
    [
      "who holds manage_users, on to Profile",
      ADMIN,
      "/users/agarcia/profile",
      ["Profile", "API keys", "Identity audit log"],
    ],
  ])(
    "leads to the path of the user, without the search parameters and the anchor of Activity, in place of itself, for a user %s",
    async (_, me, href, tabs) => {
      const spy = stubUser(undefined, me);

      const { router, screen } = await renderUser(
        "/users/agarcia/activity?search=curl#events",
      );

      await expect.poll(() => router.state.location.href).toBe(href);
      expect(router.history.length).toBe(1);
      await nextFrames();
      expect(
        tabsOf(screen)
          .getByRole("tab")
          .elements()
          .map((tab) => tab.textContent),
      ).toEqual(tabs);
      expect(
        requestsOf(spy).filter((request) => request.startsWith(MY_EVENTS)),
      ).toEqual([]);
    },
  );

  test("leads from an address with the user's id to the path of the user, and then to the address with the username", async () => {
    stubUser();

    const { router } = await renderUser(`/users/${ANA_ID}/activity?page=2`);

    await expect.poll(() => router.state.location.href).toBe("/users/agarcia");
    expect(router.history.length).toBe(1);
  });
});

test("gives a tab the user only on the page of a user", async () => {
  await expect(
    renderHook(() => useShownUser(), {
      wrapper: ({ children }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    }),
  ).rejects.toThrow("A tab of the page of a user shows outside its page");
});
