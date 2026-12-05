import { hashKey, type QueryClient } from "@tanstack/react-query";
import { createMemoryHistory } from "@tanstack/react-router";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import "../styles.css";
import { App } from "../app";
import { getLogoutMutationKey } from "../api/generated/authentication";
import type {
  ApiKeyListResponse,
  CurrentUserResponse,
  OwnTicketAuditListResponse,
} from "../api/generated/model";
import { getGetCurrentUserProfileQueryKey } from "../api/generated/users";
import { apiRequest } from "../api/request";
import { SIDEBAR_STORAGE_KEY } from "../preferences";
import { createQueryClient } from "../query-client";
import { createAppRouter } from "../router";
import {
  hasSessionRecord,
  RETURN_URL_KEY,
  SESSION_RECORD_KEY,
} from "../session";
import {
  directoryUserResponse,
  errorResponse,
  FICTIONAL_PICTURE,
  FICTIONAL_PICTURE_COLOR,
  FICTIONAL_USER,
  jsonResponse,
  requestsTo,
  stubApi,
  unauthorized,
  type ApiResponder,
} from "../test-api";
import { screenshot } from "../test-screenshot";
import {
  applyThemePreference,
  followThemePreference,
  THEME_STORAGE_KEY,
} from "../theme";

// The account button and the account menu (docs/screen-map.md, Sidebar;
// docs/design-system.md, Sidebar; Account Menu), and Sign out
// (docs/behaviors.md, Sign-out), at the browser's default text size, in the
// light theme.

const ME = "/api/v1/users/me";
const LOGOUT = "/api/v1/auth/logout";
const TICKETS = "/api/v1/tickets";
const REQUEST_ID = "01890a5d-ac96-774b-bcce-b302099a8057";
const EXPIRED = "Your session has expired. Sign in again.";

// A bot account without a full name differs from its username nowhere, so
// the tests use one with a full name.
const SCANNER: CurrentUserResponse = {
  data: {
    id: "00000000-0000-0000-0000-00000000000d",
    username: "security-scanner",
    email: "security-scanner@example.com",
    full_name: "Security Scanner",
    roles: ["restricted_analyst"],
    capabilities: ["create_ticket"],
    active: true,
    bot: true,
    avatar_url: null,
    assignment_eligibility: "none",
  },
};

let client: QueryClient;

// A read of other data of a screen, through the shared request function.
function readTickets() {
  return client
    .fetchQuery({
      queryKey: ["tickets"],
      queryFn: ({ signal }) => apiRequest(TICKETS, { method: "GET", signal }),
    })
    .catch(() => undefined);
}

// Waits until the browser has rendered two more frames, in which React has
// rendered what the outcome of the sign-out set and run the effects of that
// render.
async function nextFrames() {
  await new Promise((done) => requestAnimationFrame(done));
  await new Promise((done) => requestAnimationFrame(done));
}

// Follows the sign-out in progress, and returns the function that waits until
// it has ended, whatever its outcome, and the page has rendered what that
// outcome set. A sign-out tells the cache of changes that it has ended also
// once the end of the session has discarded it, when isMutating no longer
// counts it.
function followSignOut() {
  let ended = false;
  const unsubscribe = client.getMutationCache().subscribe((event) => {
    if (
      event.type === "updated" &&
      (event.action.type === "success" || event.action.type === "error") &&
      hashKey(event.mutation.options.mutationKey ?? []) ===
        hashKey(getLogoutMutationKey())
    ) {
      ended = true;
    }
  });
  return async () => {
    await expect.poll(() => ended).toBe(true);
    unsubscribe();
    await nextFrames();
  };
}

beforeEach(async () => {
  client = createQueryClient();
  client.setQueryDefaults(getGetCurrentUserProfileQueryKey(), {
    retryDelay: 0,
  });
  await page.viewport(1280, 800);
});

afterEach(async () => {
  // Before the responses go, so that the screen of the test reads nothing
  // more.
  await cleanup();
  client.clear();
  vi.restoreAllMocks();
  window.localStorage.removeItem(SIDEBAR_STORAGE_KEY);
  window.localStorage.removeItem(SESSION_RECORD_KEY);
  window.localStorage.removeItem(THEME_STORAGE_KEY);
  window.sessionStorage.removeItem(RETURN_URL_KEY);
  applyThemePreference("system");
  document.title = "Sentinel";
  await page.viewport(414, 896);
});

// Signs in the user, whose session sign-out ends, answers sign-out with the
// responder, and every other request with an empty list, or a 401 once the
// session ended.
function stubSession(
  user: CurrentUserResponse = FICTIONAL_USER,
  signOut: ApiResponder = () => new Response(null, { status: 204 }),
) {
  const session = { active: true };
  const fetch = stubApi(async (request) => {
    if (request.path === LOGOUT) {
      const response = await signOut(request);
      if (response.status === 204 || response.status === 401) {
        session.active = false;
      }
      return response;
    }
    if (!session.active) {
      return unauthorized();
    }
    return request.path === ME
      ? jsonResponse(200, user)
      : jsonResponse(200, { data: [] });
  });
  return { fetch, session };
}

// Signs in John Doe, and answers the reads of his own page: Get User with his
// directory entry, List My Ticket Events without events, List My API Keys
// without keys, and every other request with 404 RESOURCE_NOT_FOUND.
function stubOwnPage() {
  return stubApi((request) => {
    if (request.path === ME) {
      return jsonResponse(200, FICTIONAL_USER);
    }
    if (request.path === "/api/v1/users/me/tickets/audit-log") {
      const events: OwnTicketAuditListResponse = {
        data: [],
        meta: { total: 0, page: 1, per_page: 50 },
      };
      return jsonResponse(200, events);
    }
    if (request.path === "/api/v1/users/jdoe") {
      return directoryUserResponse({
        id: FICTIONAL_USER.data.id,
        username: "jdoe",
        email: FICTIONAL_USER.data.email,
        full_name: "John Doe",
        roles: [],
        assignment_eligibility: "none",
      });
    }
    if (request.path === "/api/v1/api-keys") {
      const keys: ApiKeyListResponse = {
        data: [],
        meta: { total: 0, page: 1, per_page: 20 },
      };
      return jsonResponse(200, keys);
    }
    return errorResponse(404, "RESOURCE_NOT_FOUND");
  });
}

// Shows the screen at the path, by default one that matches no screen, so
// that it shows Not found without reading anything else.
async function renderApp(path = "/fictional/path") {
  const router = createAppRouter({
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  const screen = await render(<App router={router} queryClient={client} />);
  await expect.element(screen.getByRole("heading", { level: 1 })).toBeVisible();
  return { router, screen };
}

type Screen = Awaited<ReturnType<typeof renderApp>>["screen"];

function accountButton(screen: Screen, name = "John Doe") {
  return screen
    .getByRole("navigation", { name: "Main" })
    .getByRole("button", { name });
}

async function openMenu(screen: Screen, name = "John Doe") {
  await accountButton(screen, name).click();
  // Named by the account button.
  const menu = screen.getByRole("menu", { name });
  await expect.element(menu).toBeVisible();
  return menu;
}

describe("the account button", () => {
  // The avatar, its size, and chevrons-up-down show in the reference
  // screenshot ticket-list.png.
  test("shows the display name, with its pictures hidden from assistive technologies", async () => {
    stubSession();
    const { screen } = await renderApp();
    const button = accountButton(screen);

    await expect.element(button).toBeVisible();
    expect(button.element().textContent).toBe("John Doe");
    expect(button.getByRole("img").query()).toBeNull();
    expect(button.element().getBoundingClientRect().height).toBe(44);
    expect(getComputedStyle(button.element()).fontWeight).toBe("500");
    await expect.element(button).toHaveAttribute("aria-haspopup", "true");
  });

  test("cuts a long display name with an ellipsis and keeps the labels", async () => {
    stubSession({
      data: {
        ...SCANNER.data,
        full_name: "Security Scanner of the Fictional Pipelines",
      },
    });
    const { screen } = await renderApp();
    const name = screen.getByText(
      "Security Scanner of the Fictional Pipelines",
    );

    await expect.element(name).toBeVisible();
    expect(name.element().scrollWidth).toBeGreaterThan(
      name.element().clientWidth,
    );
    expect(getComputedStyle(name.element()).textOverflow).toBe("ellipsis");
    await expect
      .element(
        screen
          .getByRole("navigation", { name: "Main" })
          .getByText("Bot", { exact: true }),
      )
      .toBeVisible();
  });

  test("shows the avatar alone in the collapsed sidebar, named by the compact name, which its tooltip shows", async () => {
    window.localStorage.setItem(SIDEBAR_STORAGE_KEY, "collapsed");
    stubSession({ data: { ...SCANNER.data } });
    const { screen } = await renderApp();
    const button = accountButton(screen, "Security Scanner (bot)");

    await expect.element(button).toBeVisible();
    expect(button.element().textContent).toBe("");
    const box = button.element().getBoundingClientRect();
    expect([box.width, box.height]).toEqual([40, 44]);

    button.element().focus();
    await userEvent.keyboard("{Shift>}{Tab}{/Shift}{Tab}");
    await expect
      .element(screen.getByRole("tooltip", { name: "Security Scanner (bot)" }))
      .toBeVisible();
  });

  test("shows the profile picture of the signed-in user as the avatar", async () => {
    window.localStorage.setItem(SIDEBAR_STORAGE_KEY, "collapsed");
    stubSession({
      data: { ...FICTIONAL_USER.data, avatar_url: FICTIONAL_PICTURE },
    });
    const { screen } = await renderApp();
    const button = accountButton(screen);

    await expect.element(button).toBeVisible();
    // The avatar, 32 px, 4 px from the start of the button, 40 by 44 px.
    expect((await screenshot(button)).at(20, 22)).toBe(FICTIONAL_PICTURE_COLOR);
    expect(button.getByRole("img").query()).toBeNull();
  });
});

describe("the account menu", () => {
  test("opens upward, 256 px wide, with the signed-in user and the items of the account", async () => {
    stubSession({ data: { ...FICTIONAL_USER.data, username: "jdoe" } });
    const { screen } = await renderApp();
    const button = accountButton(screen);

    const menu = await openMenu(screen);

    // The popover of the menu, which React Aria names after the button.
    const popover = screen
      .getByRole("dialog", { name: "John Doe" })
      .element()
      .getBoundingClientRect();
    expect(popover.width).toBe(256);
    expect(popover.bottom).toBeLessThanOrEqual(
      button.element().getBoundingClientRect().top,
    );
    // The signed-in user, with the username on a line of its own.
    const popoverElement = screen.getByRole("dialog", { name: "John Doe" });
    const username = popoverElement.getByText("@jdoe", { exact: true });
    await expect.element(username).toBeVisible();
    expect(
      username.element().getBoundingClientRect().top,
    ).toBeGreaterThanOrEqual(
      popoverElement
        .getByText("John Doe", { exact: true })
        .element()
        .getBoundingClientRect().bottom,
    );
    const items = menu.getByRole("menuitem").all();
    expect(items.map((item) => item.element().textContent)).toEqual([
      "Account",
      "API keys",
      "Guides (another site)",
      "About Sentinel",
      "Sign out",
    ]);
    expect(
      items.slice(0, 2).map((item) => item.element().getAttribute("href")),
    ).toEqual(["/users/jdoe", "/users/jdoe/api-keys"]);
    const themes = menu.getByRole("menuitemradio").all();
    expect(themes.map((item) => item.element().textContent)).toEqual([
      "System",
      "Light",
      "Dark",
    ]);
    await expect
      .element(menu.getByRole("group", { name: "Theme" }))
      .toBeVisible();
  });

  test("shows the focus ring inside the item that the keyboard focuses", async () => {
    stubSession();
    const { screen } = await renderApp();
    accountButton(screen).element().focus();

    await userEvent.keyboard("{Enter}");

    const item = screen
      .getByRole("menu", { name: "John Doe" })
      .getByRole("menuitem", { name: "Account" });
    await expect.element(item).toHaveFocus();
    const style = getComputedStyle(item.element());
    // focus and surface-hover of the light theme.
    expect([
      style.outlineStyle,
      style.outlineColor,
      style.outlineOffset,
      style.backgroundColor,
    ]).toEqual(["solid", "rgb(9, 105, 218)", "-2px", "rgb(243, 245, 248)"]);
  });

  test("wraps a long name and username instead of cutting them", async () => {
    stubSession({
      data: {
        ...SCANNER.data,
        full_name: "Security Scanner of the Fictional Pipelines",
      },
    });
    const { screen } = await renderApp();

    await openMenu(screen, "Security Scanner of the Fictional Pipelines Bot");

    const name = screen
      .getByRole("dialog")
      .getByText("Security Scanner of the Fictional Pipelines", {
        exact: true,
      })
      .element();
    expect(name.scrollWidth).toBeLessThanOrEqual(name.clientWidth);
    expect(name.getBoundingClientRect().height).toBeGreaterThan(24);
    await expect
      .element(
        screen
          .getByRole("dialog")
          .getByText("@security-scanner", { exact: true }),
      )
      .toBeVisible();
  });

  test("shows the username also when it is the display name", async () => {
    stubSession({ data: { ...FICTIONAL_USER.data, full_name: null } });
    const { screen } = await renderApp();

    await openMenu(screen, "jdoe");

    await expect
      .element(screen.getByRole("dialog").getByText("@jdoe", { exact: true }))
      .toBeVisible();
  });

  test("leads with Account to the signed-in user's own page, which leads on to its first tab, Activity, in place of itself, and closes", async () => {
    stubOwnPage();
    const { router, screen } = await renderApp();
    const menu = await openMenu(screen);

    await menu.getByRole("menuitem", { name: "Account" }).click();

    await expect.element(menu).not.toBeInTheDocument();
    await expect
      .poll(() => router.state.location.pathname)
      .toBe("/users/jdoe/activity");
    expect(router.history.length).toBe(2);
    await expect
      .element(screen.getByRole("tabpanel", { name: "Activity" }))
      .toBeVisible();
    await expect
      .element(screen.getByRole("heading", { level: 1, name: "John Doe" }))
      .toHaveFocus();
  });

  test("leads with API keys to the tab of the signed-in user's API keys, and closes", async () => {
    stubOwnPage();
    const { router, screen } = await renderApp();
    const menu = await openMenu(screen);

    await menu.getByRole("menuitem", { name: "API keys" }).click();

    await expect.element(menu).not.toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/users/jdoe/api-keys");
    await expect
      .element(screen.getByRole("heading", { level: 1, name: "John Doe" }))
      .toHaveFocus();
    await expect
      .element(screen.getByRole("tab", { name: "API keys" }))
      .toHaveAttribute("aria-selected", "true");
    await expect
      .element(screen.getByRole("tabpanel", { name: "API keys" }))
      .toBeVisible();
  });

  test("builds the addresses of Account and API keys from the current username", async () => {
    stubSession({ data: { ...FICTIONAL_USER.data, username: "j.doe-2" } });
    const { screen } = await renderApp();

    const menu = await openMenu(screen);

    await expect
      .element(menu.getByRole("menuitem", { name: "Account" }))
      .toHaveAttribute("href", "/users/j.doe-2");
    await expect
      .element(menu.getByRole("menuitem", { name: "API keys" }))
      .toHaveAttribute("href", "/users/j.doe-2/api-keys");
  });

  test("leads to Guides, the tutorials of Sentinel on another site, which the browser loads, marked at its end", async () => {
    stubSession();
    const { router, screen } = await renderApp();
    const menu = await openMenu(screen);
    const item = menu.getByRole("menuitem", {
      name: "Guides (another site)",
      exact: true,
    });

    await expect
      .element(item)
      .toHaveAttribute("href", "https://howto.sentinel.suse.de/");
    // external-link at its end, 16 px, in fg-muted of the light theme, after
    // book-open, both hidden from assistive technologies.
    const icons = [...item.element().querySelectorAll("svg")];
    expect(icons).toHaveLength(2);
    const mark = icons[1];
    const box = item.element().getBoundingClientRect();
    expect(mark?.getAttribute("aria-hidden")).toBe("true");
    expect(mark?.getBoundingClientRect().width).toBe(16);
    expect(mark?.getBoundingClientRect().right).toBe(box.right - 10);
    expect(mark === undefined ? "" : getComputedStyle(mark).color).toBe(
      "rgb(89, 99, 110)",
    );
    // The browser loads it, not the router: nothing prevents the default
    // action of the click, which the test then prevents, so that the page
    // stays. The listener is on the body, in which React renders the menu,
    // after React's own, which stop the click from reaching further.
    let loads = false;
    const listener = (event: MouseEvent) => {
      loads = !event.defaultPrevented;
      event.preventDefault();
    };
    document.body.addEventListener("click", listener);
    try {
      await item.click();
    } finally {
      document.body.removeEventListener("click", listener);
    }
    expect(loads).toBe(true);
    expect(router.state.location.pathname).toBe("/fictional/path");
  });

  test("marks the theme System as selected by default, and with a stored value that it does not list", async () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, "blue");
    stubSession();
    const { screen } = await renderApp();

    const menu = await openMenu(screen);

    await expect
      .element(menu.getByRole("menuitemradio", { name: "System" }))
      .toBeChecked();
  });

  test.each([
    ["Dark", "dark"],
    ["Light", "light"],
  ] as const)(
    "applies the theme %s at once, keeps it, and marks it",
    async (name, value) => {
      stubSession();
      const { screen } = await renderApp();
      const menu = await openMenu(screen);
      // The application follows the preference as it starts (src/main.tsx).
      const stop = followThemePreference();
      try {
        await menu.getByRole("menuitemradio", { name }).click();

        expect(document.documentElement.dataset.theme).toBe(value);
        expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe(value);
        const reopened = await openMenu(screen);
        await expect
          .element(reopened.getByRole("menuitemradio", { name }))
          .toBeChecked();
        await expect
          .element(reopened.getByRole("menuitemradio", { name: "System" }))
          .not.toBeChecked();
      } finally {
        stop();
      }
    },
  );

  test("marks the theme that another tab chooses", async () => {
    stubSession();
    const { screen } = await renderApp();
    const menu = await openMenu(screen);

    window.localStorage.setItem(THEME_STORAGE_KEY, "dark");
    window.dispatchEvent(
      new StorageEvent("storage", { key: THEME_STORAGE_KEY, newValue: "dark" }),
    );

    await expect
      .element(menu.getByRole("menuitemradio", { name: "Dark" }))
      .toBeChecked();
  });
});

describe("Sign out", () => {
  test.each([
    ["204", () => new Response(null, { status: 204 })],
    ["401, when no valid session remained", () => unauthorized()],
  ])(
    "on %s, forgets the session, discards the data, and opens Sign in in place of the screen, without a message",
    async (_, respond) => {
      const methods: string[] = [];
      stubSession(FICTIONAL_USER, (request) => {
        methods.push(request.method);
        return respond();
      });
      window.sessionStorage.setItem(RETURN_URL_KEY, "/cves");
      const { router, screen } = await renderApp("/fictional/path?page=2");
      expect(hasSessionRecord()).toBe(true);
      client.setQueryData(["records"], { data: ["fictional"] });
      const menu = await openMenu(screen);

      await menu.getByRole("menuitem", { name: "Sign out" }).click();

      await expect
        .element(screen.getByRole("heading", { level: 1, name: "Sign in" }))
        .toHaveFocus();
      expect(methods).toEqual(["POST"]);
      expect(router.state.location.pathname).toBe("/login");
      expect(router.history.length).toBe(1);
      expect(hasSessionRecord()).toBe(false);
      expect(window.sessionStorage.getItem(RETURN_URL_KEY)).toBeNull();
      expect(client.getQueryData(["records"])).toBeUndefined();
      expect(
        client.getQueryData(getGetCurrentUserProfileQueryKey()),
      ).toBeUndefined();
      await expect.element(screen.getByText(EXPIRED)).not.toBeInTheDocument();
      await expect
        .element(screen.getByRole("navigation"))
        .not.toBeInTheDocument();
    },
  );

  test("asks for no confirmation, stays in the open menu, busy, while it is in progress, and is sent once", async () => {
    let answer!: (response: Response) => void;
    const { fetch } = stubSession(
      FICTIONAL_USER,
      () =>
        new Promise<Response>((resolve) => {
          answer = resolve;
        }),
    );
    const { screen } = await renderApp();
    accountButton(screen).element().focus();
    await userEvent.keyboard("{Enter}");
    const menu = screen.getByRole("menu", { name: "John Doe" });
    const item = menu.getByRole("menuitem", { name: "Sign out" });
    await userEvent.keyboard("{End}");
    await expect.element(item).toHaveFocus();
    expect(item.element().getAnimations({ subtree: true })).toEqual([]);
    await expect.element(item).not.toHaveAccessibleDescription("Signing out");

    await userEvent.keyboard("{Enter}");
    await expect.poll(() => requestsTo(fetch, LOGOUT)).toBe(1);
    await userEvent.keyboard("{Enter}");

    // Busy: the item keeps the focus, loader-circle turns in place of its
    // icon, and assistive technologies read that it is signing out.
    await expect.element(item).toHaveFocus();
    await expect.element(item).toHaveAccessibleDescription("Signing out");
    expect(
      item
        .element()
        .getAnimations({ subtree: true })
        .map((animation) =>
          animation instanceof CSSAnimation ? animation.animationName : "",
        ),
    ).toEqual(["spin"]);
    await expect.element(menu).toBeVisible();
    // The only dialog is the popover of the menu: no confirmation.
    const dialogs = screen.getByRole("dialog").all();
    expect(dialogs).toHaveLength(1);
    expect(dialogs[0]?.element().contains(menu.element())).toBe(true);
    expect(requestsTo(fetch, LOGOUT)).toBe(1);
    // The other items are unavailable meanwhile, and the arrow keys pass
    // over them.
    for (const name of [
      "Account",
      "API keys",
      "System",
      "Light",
      "Dark",
      "Guides (another site)",
      "About Sentinel",
    ]) {
      const other = menu.getByRole(
        [
          "Account",
          "API keys",
          "Guides (another site)",
          "About Sentinel",
        ].includes(name)
          ? "menuitem"
          : "menuitemradio",
        { name, exact: true },
      );
      await expect.element(other).toHaveAttribute("aria-disabled", "true");
      expect(getComputedStyle(other.element()).opacity).toBe("0.6");
    }
    await expect.element(item).not.toHaveAttribute("aria-disabled");
    await userEvent.keyboard("{ArrowUp}");
    await expect.element(item).toHaveFocus();
    // The menu cannot be closed while Sign out is in progress.
    await userEvent.keyboard("{Escape}");
    await new Promise((done) => requestAnimationFrame(done));
    await new Promise((done) => requestAnimationFrame(done));
    await expect.element(menu).toBeVisible();
    answer(new Response(null, { status: 204 }));
    await expect
      .element(screen.getByRole("heading", { level: 1, name: "Sign in" }))
      .toBeVisible();
  });

  test("ends the session as Sign out at once when another request receives a 401 meanwhile, whatever its outcome", async () => {
    let answer!: (response: Response) => void;
    const { session } = stubSession(
      FICTIONAL_USER,
      () =>
        new Promise<Response>((resolve) => {
          answer = resolve;
        }),
    );
    const { router, screen } = await renderApp("/fictional/path");
    const menu = await openMenu(screen);
    await menu.getByRole("menuitem", { name: "Sign out" }).click();

    // Sentinel ended the session, and another read receives its 401 before
    // the response of the sign-out arrives.
    session.active = false;
    await readTickets();

    await expect
      .element(screen.getByRole("heading", { level: 1, name: "Sign in" }))
      .toBeVisible();
    expect(router.state.location.pathname).toBe("/login");
    expect(router.history.length).toBe(1);
    await expect.element(screen.getByText(EXPIRED)).not.toBeInTheDocument();
    expect(window.sessionStorage.getItem(RETURN_URL_KEY)).toBeNull();
    expect(hasSessionRecord()).toBe(false);

    const signOutEnded = followSignOut();
    answer(errorResponse(503, "DATABASE_UNAVAILABLE"));
    await signOutEnded();
    await expect
      .element(screen.getByRole("heading", { level: 1, name: "Sign in" }))
      .toBeVisible();
    expect(router.state.location.pathname).toBe("/login");
    await expect
      .element(screen.getByText(/Sentinel isn't available/))
      .not.toBeInTheDocument();
  });

  test("ends the session as Sign out when the read of the signed-in user receives a 401 meanwhile", async () => {
    let answer!: (response: Response) => void;
    const { session } = stubSession(
      FICTIONAL_USER,
      () =>
        new Promise<Response>((resolve) => {
          answer = resolve;
        }),
    );
    const { router, screen } = await renderApp("/fictional/path");
    const menu = await openMenu(screen);
    await menu.getByRole("menuitem", { name: "Sign out" }).click();

    session.active = false;
    await client.invalidateQueries({
      queryKey: getGetCurrentUserProfileQueryKey(),
    });

    await expect
      .element(screen.getByRole("heading", { level: 1, name: "Sign in" }))
      .toBeVisible();
    expect(router.state.location.pathname).toBe("/login");
    await expect.element(screen.getByText(EXPIRED)).not.toBeInTheDocument();
    const signOutEnded = followSignOut();
    answer(new Response(null, { status: 204 }));
    await signOutEnded();
    await expect
      .element(screen.getByRole("heading", { level: 1, name: "Sign in" }))
      .toBeVisible();
  });

  test("leads to Sign in as for an expired session after a 401 that follows a sign-out that failed", async () => {
    const { session } = stubSession(FICTIONAL_USER, () =>
      errorResponse(503, "DATABASE_UNAVAILABLE"),
    );
    const { router, screen } = await renderApp("/fictional/path");
    const menu = await openMenu(screen);
    await menu.getByRole("menuitem", { name: "Sign out" }).click();
    await expect
      .element(
        screen
          .getByRole("main")
          .getByText("Sentinel isn't available right now. Try again later."),
      )
      .toBeVisible();

    session.active = false;
    await readTickets();

    await expect
      .element(screen.getByRole("heading", { level: 1, name: "Sign in" }))
      .toBeVisible();
    await expect.element(screen.getByText(EXPIRED)).toBeVisible();
    expect(router.state.location.pathname).toBe("/login");
    expect(window.sessionStorage.getItem(RETURN_URL_KEY)).toBe(
      "/fictional/path",
    );
  });

  test("shows the failure of a sign-out that ends after the account menu has left the page", async () => {
    let answer!: (response: Response) => void;
    stubSession(
      FICTIONAL_USER,
      () =>
        new Promise<Response>((resolve) => {
          answer = resolve;
        }),
    );
    await page.viewport(800, 700);
    const { screen } = await renderApp("/fictional/path");
    await screen
      .getByRole("navigation", { name: "Main" })
      .getByRole("button", { name: "Expand navigation" })
      .click();
    const dialog = screen.getByRole("dialog", { name: "Navigation" });
    await dialog.getByRole("button", { name: "John Doe" }).click();
    const menu = screen.getByRole("menu", { name: "John Doe" });
    await menu.getByRole("menuitem", { name: "Sign out" }).click();

    // The window grows, which closes the sidebar over the content with its
    // account button and menu.
    await page.viewport(1280, 800);
    await expect.element(dialog).not.toBeInTheDocument();
    await expect.element(menu).not.toBeInTheDocument();
    answer(errorResponse(503, "DATABASE_UNAVAILABLE"));

    await expect
      .element(
        screen
          .getByRole("main")
          .getByText("Sentinel isn't available right now. Try again later."),
      )
      .toBeVisible();
  });

  test.each([
    [
      "a 503",
      () => errorResponse(503, "DATABASE_UNAVAILABLE"),
      "Sentinel isn't available right now. Try again later.",
      true,
    ],
    [
      "a network failure",
      () => Promise.reject(new TypeError("Failed to fetch")),
      "Sentinel can't be reached. Check your connection and try again.",
      false,
    ],
    [
      "400 AUTH_LOGOUT_NOT_APPLICABLE",
      () => errorResponse(400, "AUTH_LOGOUT_NOT_APPLICABLE"),
      "Sentinel didn't accept this request.",
      false,
    ],
    [
      "403 AUTH_CROSS_ORIGIN_REJECTED",
      () => errorResponse(403, "AUTH_CROSS_ORIGIN_REJECTED"),
      "Something went wrong in Sentinel. Try again, and if it happens again, report it with the reference below.",
      true,
    ],
    [
      "a status and a code that the pinned contract does not list",
      () => errorResponse(418, "FICTIONAL_UNLISTED_CODE"),
      "Sentinel didn't accept this request.",
      false,
    ],
  ])(
    "after %s, keeps the user signed in, closes the menu, and shows the message of its status",
    async (_, respond, message, withReference) => {
      stubSession(FICTIONAL_USER, respond);
      const { router, screen } = await renderApp("/fictional/path");
      const menu = await openMenu(screen);

      await menu.getByRole("menuitem", { name: "Sign out" }).click();

      const shown = screen.getByRole("main").getByText(message);
      await expect.element(shown).toBeVisible();
      await expect.element(menu).not.toBeInTheDocument();
      await expect.element(accountButton(screen)).toHaveFocus();
      await expect
        .element(
          screen.getByRole("main").getByRole("button", { name: "Dismiss" }),
        )
        .toBeVisible();
      if (withReference) {
        await expect
          .element(screen.getByText(`Reference: ${REQUEST_ID}`))
          .toBeVisible();
      } else {
        await expect
          .element(screen.getByText(/Reference/))
          .not.toBeInTheDocument();
      }
      expect(router.state.location.pathname).toBe("/fictional/path");
      expect(hasSessionRecord()).toBe(true);
      await expect
        .element(screen.getByRole("heading", { level: 1, name: "Not found" }))
        .toBeVisible();
    },
  );

  test("closes the sidebar opened over the content when Sign out fails from it, so that the message shows, and returns the focus to the expand button", async () => {
    await page.viewport(800, 700);
    stubSession(FICTIONAL_USER, () =>
      errorResponse(503, "DATABASE_UNAVAILABLE"),
    );
    const { screen } = await renderApp("/fictional/path");
    const expand = screen
      .getByRole("navigation", { name: "Main" })
      .getByRole("button", { name: "Expand navigation" });
    await expand.click();
    const dialog = screen.getByRole("dialog", { name: "Navigation" });
    await dialog.getByRole("button", { name: "John Doe" }).click();

    await screen
      .getByRole("menu", { name: "John Doe" })
      .getByRole("menuitem", { name: "Sign out" })
      .click();

    await expect.element(dialog).not.toBeInTheDocument();
    const message = screen
      .getByRole("main")
      .getByText("Sentinel isn't available right now. Try again later.");
    await expect.element(message).toBeVisible();
    expect(message.element().closest("[inert], [aria-hidden]")).toBeNull();
    await expect.element(expand).toHaveFocus();

    // Only the expand button opens it again, not the dismissal of the
    // message that closed it, whose press of the pointer leaves the focus
    // where it was (docs/behaviors.md, Accessibility, Focus after an
    // action).
    await screen.getByRole("button", { name: "Dismiss" }).click();
    await expect.element(message).not.toBeInTheDocument();
    await nextFrames();
    expect(screen.getByRole("dialog").query()).toBeNull();
    await expect.element(expand).toHaveFocus();
  });

  test("leaves a failure of the UI itself to the page of a failure of the UI, in the column of the Sign In Page", async () => {
    stubSession();
    const { screen } = await renderApp();
    const menu = await openMenu(screen);
    // A fault of the code that reads the response, not a failure of the
    // request.
    vi.spyOn(Headers.prototype, "get").mockImplementation(() => {
      throw new TypeError("Cannot read properties of undefined");
    });

    await menu.getByRole("menuitem", { name: "Sign out" }).click();

    await expect
      .element(
        screen.getByRole("heading", { level: 1, name: "Something went wrong" }),
      )
      .toBeVisible();
    await expect
      .element(screen.getByRole("main").getByText("Sentinel", { exact: true }))
      .toBeVisible();
    await expect
      .element(screen.getByRole("navigation"))
      .not.toBeInTheDocument();
  });
});
