import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import { createMemoryHistory } from "@tanstack/react-router";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { page, type Locator } from "vitest/browser";
import { cleanup, render, renderHook } from "vitest-browser-react";
import "../styles.css";
import { App } from "../app";
import type {
  AdminApiKeyListResponse,
  ApiKeyListResponse,
  CurrentUserResponse,
  UserDirectoryData,
} from "../api/generated/model";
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

// The page of a user, User, and its tab Overview (docs/screens/user.md), at
// the browser's default text size, in the light theme.

const ME = "/api/v1/users/me";
const USERS = "/api/v1/users/";

// The id of the user of fictionalDirectoryUser, Ana Garcia.
const ANA_ID = "00000000-0000-0000-0000-000000000005";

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
  document.title = "Sentinel";
  await page.viewport(414, 896);
});

// Answers the read of the signed-in user, by default John Doe, as Get
// Current User returns it, which can hold a capability that the pinned
// contract does not list, and Get User, by default with Ana Garcia for her
// username and her id and 404 USER_NOT_FOUND for every other user, and
// returns the spy, whose calls name the requests.
function stubUser(
  respond: (identifier: string) => Response | Promise<Response> = (
    identifier,
  ) =>
    identifier === "agarcia" || identifier === ANA_ID
      ? userResponse(fictionalDirectoryUser())
      : errorResponse(404, "USER_NOT_FOUND"),
  me: object = FICTIONAL_USER,
) {
  return stubApi((request) => {
    if (request.path === ME) {
      return jsonResponse(200, me);
    }
    if (request.path.startsWith(USERS)) {
      return respond(decodeURIComponent(request.path.slice(USERS.length)));
    }
    return errorResponse(404, "RESOURCE_NOT_FOUND");
  });
}

// Get User's response for a user.
function userResponse(user: UserDirectoryData): Response {
  return jsonResponse(200, { data: user });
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

// The vertical middle of a rectangle.
function middle(box: DOMRect): number {
  return (box.top + box.bottom) / 2;
}

function boxOf(locator: Locator): DOMRect {
  return locator.element().getBoundingClientRect();
}

// The value of a field of Overview, by its term.
function valueOf(screen: Screen, term: string): HTMLElement {
  const index = screen
    .getByRole("term")
    .elements()
    .findIndex((candidate) => candidate.textContent === term);
  const element = screen.getByRole("definition").elements()[index];
  if (index === -1 || !(element instanceof HTMLElement)) {
    throw new Error(`Overview has no field ${term}`);
  }
  return element;
}

// The roles of Overview, each a label of the list of the value Roles.
function rolesOf(screen: Screen): (string | null)[] {
  return page
    .elementLocator(valueOf(screen, "Roles"))
    .getByRole("listitem")
    .elements()
    .map((item) => item.textContent);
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
    await expect
      .element(screen.getByRole("tab", { name: "Overview" }))
      .not.toBeInTheDocument();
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

  test("removes every search parameter from the URL of Overview, in place of the URL, and keeps its anchor", async () => {
    stubUser();

    const { router } = await renderUser("/users/agarcia?view=new#roles");

    expect(router.state.location.href).toBe("/users/agarcia#roles");
    expect(router.history.length).toBe(1);
  });
});

describe("the signed-in user's own page", () => {
  test.each([
    ["/users/me", "/users/jdoe"],
    ["/users/ME", "/users/jdoe"],
    ["/users/me?view=new#roles", "/users/jdoe#roles"],
    ["/users/me/api-keys?page=2#keys", "/users/jdoe/api-keys?page=2#keys"],
    ["/users/Me/Activity", "/users/jdoe/activity"],
    ["/users/me/identity-audit-log", "/users/jdoe/identity-audit-log"],
  ])(
    "leads from %s to the same path of the signed-in user's page, in place of it",
    async (path, href) => {
      const spy = stubUser((identifier) =>
        identifier === "jdoe"
          ? userResponse(
              fictionalDirectoryUser({
                ...FICTIONAL_USER.data,
                roles: [],
              }),
            )
          : errorResponse(404, "USER_NOT_FOUND"),
      );

      const { router } = await renderApp(path);

      await expect.poll(() => router.state.location.href).toBe(href);
      expect(router.history.length).toBe(1);
      // Never Get User with me, whose read would be that of the signed-in
      // user.
      expect(
        requestsOf(spy).filter(
          (request) => request.startsWith(USERS) && request !== `${USERS}jdoe`,
        ),
      ).toEqual([]);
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
  test("names the page User until the user arrives, with its tab, then by the display name", async () => {
    const response = later();
    stubUser(() => response.promise);

    const { screen } = await renderApp("/users/agarcia");

    await expect.element(heading(screen, "User")).toBeVisible();
    expect(document.title).toBe("User – Sentinel");
    const tabs = screen.getByRole("tablist", { name: "User" });
    const overview = tabs.getByRole("tab", { name: "Overview" });
    await expect.element(overview).toHaveAttribute("aria-selected", "true");
    const tabsTop = boxOf(overview).top;

    response.resolve(userResponse(fictionalDirectoryUser()));

    await expect.element(heading(screen, "Ana Garcia")).toBeVisible();
    expect(document.title).toBe("Ana Garcia – Sentinel");
    // The row is as high as the avatar before the user arrives, so that the
    // tabs keep their place.
    expect(boxOf(overview).top).toBe(tabsTop);
    await expect.element(overview).toHaveAttribute("href", "/users/agarcia");
    expect(tabs.getByRole("tab").elements()).toHaveLength(1);
  });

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
});

// John Doe's directory entry, the signed-in user of FICTIONAL_USER.
const JOHN = fictionalDirectoryUser({
  id: FICTIONAL_USER.data.id,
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

// Answers the read of the signed-in user with the user, Get User with John
// Doe and Ana Garcia by their usernames and ids, and 404 USER_NOT_FOUND for
// every other user, and List My API Keys and List All API Keys without keys.
function stubUserAndKeys(me: CurrentUserResponse) {
  const noKeys = { data: [], meta: { total: 0, page: 1, per_page: 20 } };
  const myKeys: ApiKeyListResponse = noKeys;
  const allKeys: AdminApiKeyListResponse = noKeys;
  return stubApi((request) => {
    if (request.path === ME) {
      return jsonResponse(200, me);
    }
    if (request.path.startsWith(USERS)) {
      const identifier = decodeURIComponent(request.path.slice(USERS.length));
      const user = [JOHN, fictionalDirectoryUser()].find(
        (each) => each.username === identifier || each.id === identifier,
      );
      return user === undefined
        ? errorResponse(404, "USER_NOT_FOUND")
        : userResponse(user);
    }
    if (request.path === "/api/v1/api-keys") {
      return jsonResponse(200, myKeys);
    }
    if (request.path === "/api/v1/admin/api-keys") {
      return jsonResponse(200, allKeys);
    }
    return errorResponse(404, "RESOURCE_NOT_FOUND");
  });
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

describe("the tabs", () => {
  test.each([
    ["the username", "/users/jdoe"],
    ["the id", `/users/${FICTIONAL_USER.data.id}`],
  ])(
    "show Overview and API keys on the signed-in user's own page at once, named by %s of the address before the user arrives",
    async (_, path) => {
      // John Doe arrives once the test lets him, by his username and by his
      // id, as the page reads him again by the username after the id.
      let arrive!: () => void;
      const arrived = new Promise<void>((done) => {
        arrive = done;
      });
      stubUser((identifier) =>
        identifier === "jdoe" || identifier === FICTIONAL_USER.data.id
          ? arrived.then(() => userResponse(JOHN))
          : errorResponse(404, "USER_NOT_FOUND"),
      );

      const { router, screen } = await renderApp(path);

      await expect.element(heading(screen, "User")).toBeVisible();
      await expect
        .element(tabOf(screen, "Overview"))
        .toHaveAttribute("aria-selected", "true");
      expect(tabLabels(screen)).toEqual(["Overview", "API keys"]);

      arrive();

      await expect.element(heading(screen, "John Doe")).toBeVisible();
      await expect.poll(() => router.state.location.href).toBe("/users/jdoe");
      expect(tabLabels(screen)).toEqual(["Overview", "API keys"]);
      await expect
        .element(tabOf(screen, "Overview"))
        .toHaveAttribute("href", "/users/jdoe");
      await expect
        .element(tabOf(screen, "API keys"))
        .toHaveAttribute("href", "/users/jdoe/api-keys");
    },
  );

  test("hide API keys once the user arrives when the user of the username is not the signed-in user, by the id", async () => {
    const response = later();
    stubUser(() => response.promise);
    const { screen } = await renderApp("/users/jdoe");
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
    expect(tabLabels(screen)).toEqual(["Overview"]);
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
    "show Overview alone on the page of another user to a user with %s",
    async (_, capabilities) => {
      stubUser(undefined, {
        data: { ...FICTIONAL_USER.data, capabilities },
      });

      const { screen } = await renderUser();

      await expect
        .element(tabOf(screen, "Overview"))
        .toHaveAttribute("aria-selected", "true");
      expect(tabLabels(screen)).toEqual(["Overview"]);
    },
  );

  test("show Overview and API keys on the page of another user to a user who holds manage_users", async () => {
    stubUser(undefined, ADMIN);

    const { screen } = await renderUser();

    expect(tabLabels(screen)).toEqual(["Overview", "API keys"]);
    await expect
      .element(tabOf(screen, "Overview"))
      .toHaveAttribute("aria-selected", "true");
    await expect
      .element(tabOf(screen, "API keys"))
      .toHaveAttribute("href", "/users/agarcia/api-keys");
  });

  test("show API keys, selected, at its path on the page of another user to a user without manage_users, and hide it again on Overview", async () => {
    stubUser();
    const { router, screen } = await renderUser("/users/agarcia/api-keys");

    expect(tabLabels(screen)).toEqual(["Overview", "API keys"]);
    await expect
      .element(tabOf(screen, "API keys"))
      .toHaveAttribute("aria-selected", "true");
    await expect
      .element(screen.getByRole("tabpanel", { name: "API keys" }))
      .toBeVisible();

    await tabOf(screen, "Overview").click();

    await expect.poll(() => router.state.location.href).toBe("/users/agarcia");
    await expect
      .element(screen.getByRole("tabpanel", { name: "Overview" }))
      .toBeVisible();
    expect(tabLabels(screen)).toEqual(["Overview"]);
  });

  test("open API keys from its tab on the signed-in user's own page, and Overview from its own", async () => {
    stubUser((identifier) =>
      identifier === "jdoe"
        ? userResponse(JOHN)
        : errorResponse(404, "USER_NOT_FOUND"),
    );
    const { router, screen } = await renderUser("/users/jdoe", "John Doe");

    await tabOf(screen, "API keys").click();

    await expect
      .poll(() => router.state.location.href)
      .toBe("/users/jdoe/api-keys");
    await expect
      .element(tabOf(screen, "API keys"))
      .toHaveAttribute("aria-selected", "true");
    await expect
      .element(screen.getByRole("tabpanel", { name: "API keys" }))
      .toBeVisible();

    await tabOf(screen, "Overview").click();

    await expect.poll(() => router.state.location.href).toBe("/users/jdoe");
    await expect
      .element(tabOf(screen, "Overview"))
      .toHaveAttribute("aria-selected", "true");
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
      "API keys with the signed-in user's own id",
      `/users/${FICTIONAL_USER.data.id}/api-keys?status=revoked&page=2#keys`,
      FICTIONAL_USER,
      "/users/jdoe/api-keys?status=revoked&page=2#keys",
      "John Doe",
      "API keys",
    ],
    [
      "Overview with the user's id, to a user who holds manage_users",
      `/users/${ANA_ID}#roles`,
      ADMIN,
      "/users/agarcia#roles",
      "Ana Garcia",
      "Overview",
    ],
    [
      "Overview in upper case, to a user who holds manage_users",
      "/users/AGARCIA#roles",
      ADMIN,
      "/users/agarcia#roles",
      "Ana Garcia",
      "Overview",
    ],
  ])(
    "lead from the address of %s to the address of the same tab with the username, in place of it, keeping its search parameters and its anchor",
    async (_, path, me, href, name, tab) => {
      stubUserAndKeys(me);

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

describe("Overview", () => {
  test("shows the email and the roles, named as Sentinel names them, in its order", async () => {
    showing(
      fictionalDirectoryUser({
        roles: ["admin", "restricted_analyst", "vulnerability_analyst"],
      }),
    );

    const { screen } = await renderUser();

    expect(
      screen
        .getByRole("term")
        .elements()
        .map((term) => term.textContent),
    ).toEqual(["Email", "Roles"]);
    expect(valueOf(screen, "Email").textContent).toBe("ana.garcia@example.com");
    await expect
      .element(screen.getByRole("link", { name: "ana.garcia@example.com" }))
      .not.toBeInTheDocument();
    expect(rolesOf(screen)).toEqual([
      "Admin",
      "Restricted analyst",
      "Vulnerability analyst",
    ]);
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

    expect(rolesOf(screen)).toEqual(["Admin", "fictional_role"]);
  });

  test("names the absence of roles in fg-muted, as the username", async () => {
    showing(fictionalDirectoryUser({ roles: [] }));

    const { screen } = await renderUser();

    expect(valueOf(screen, "Roles").textContent).toBe("No roles");
    const absence = screen.getByText("No roles", { exact: true }).element();
    const username = screen.getByText("@agarcia", { exact: true }).element();
    expect(getComputedStyle(absence).color).toBe(
      getComputedStyle(username).color,
    );
  });

  test("breaks a long email where it must, without scrolling sideways at 320 CSS pixels", async () => {
    await page.viewport(320, 640);
    const email = `${"a".repeat(80)}@example.com`;
    showing(fictionalDirectoryUser({ email }));

    const { screen } = await renderUser();

    const value = valueOf(screen, "Email");
    expect(value.scrollWidth).toBeLessThanOrEqual(value.clientWidth);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(320);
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
