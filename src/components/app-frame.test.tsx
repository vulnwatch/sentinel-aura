import type { QueryClient } from "@tanstack/react-query";
import { createMemoryHistory } from "@tanstack/react-router";
import { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import "../styles.css";
import { App } from "../app";
import { apiRequest } from "../api/request";
import { getGetCurrentUserProfileQueryKey } from "../api/generated/users";
import { SIDEBAR_STORAGE_KEY } from "../preferences";
import { createQueryClient } from "../query-client";
import { createAppRouter } from "../router";
import { RETURN_URL_KEY, SESSION_RECORD_KEY } from "../session";
import {
  errorResponse,
  FICTIONAL_USER,
  jsonResponse,
  signedIn,
  stubApi,
  ticketPage,
  unauthorized,
} from "../test-api";
import { pointerAwayFrom } from "../test-pointer";

// The frame of every screen (docs/screen-map.md, Sidebar;
// docs/design-system.md, Page Layout; docs/behaviors.md, Accessibility).

const ME = "/api/v1/users/me";
const LOGIN = "/api/v1/auth/login";
const LOGOUT = "/api/v1/auth/logout";

let client: QueryClient;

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
  window.sessionStorage.removeItem(RETURN_URL_KEY);
  document.title = "Sentinel";
  await page.viewport(414, 896);
});

// Answers the read of the signed-in user with the session that the test
// sets, sign-in with a success that starts it, sign-out with the failure that
// the test gives, and every other request with a page without Tickets, or a
// 401 without a session.
function stubSession(
  initial: "signed-in" | "none",
  failedSignOut?: () => Response,
) {
  const session = { active: initial === "signed-in" };
  stubApi((request) => {
    if (request.path === LOGIN) {
      session.active = true;
      return signedIn();
    }
    if (request.path === LOGOUT && failedSignOut !== undefined) {
      return failedSignOut();
    }
    if (!session.active) {
      return unauthorized();
    }
    return request.path === ME
      ? jsonResponse(200, FICTIONAL_USER)
      : ticketPage([]);
  });
  return session;
}

// A path that requires a session and matches no screen, so that it shows Not
// found to a signed-in user.
const SCREEN = "/fictional/path";

// Waits until the browser has rendered two more frames, after which the
// effects of the commits before have run.
async function nextFrames() {
  await new Promise((done) => requestAnimationFrame(done));
  await new Promise((done) => requestAnimationFrame(done));
}

async function renderApp(path: string) {
  const router = createAppRouter({
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  const screen = await render(<App router={router} queryClient={client} />);
  await expect.element(screen.getByRole("heading", { level: 1 })).toBeVisible();
  return { router, screen };
}

describe("with a signed-in user", () => {
  test("shows the sidebar as the navigation landmark and the screen as the main landmark", async () => {
    stubSession("signed-in");
    const { screen } = await renderApp(SCREEN);

    await expect
      .element(screen.getByRole("navigation", { name: "Main" }))
      .toBeVisible();
    await expect
      .element(
        screen
          .getByRole("main")
          .getByRole("heading", { level: 1, name: "Not found" }),
      )
      .toBeVisible();
    expect(screen.getByRole("main").all()).toHaveLength(1);
    expect(document.title).toBe("Not found – Sentinel");
    // 24 px of space at the top and the sides of the main content.
    const main = screen.getByRole("main").element().getBoundingClientRect();
    const heading = screen
      .getByRole("heading", { level: 1 })
      .element()
      .getBoundingClientRect();
    expect([heading.top - main.top, heading.left - main.left]).toEqual([
      24, 24,
    ]);
  });

  test("starts with the link that skips to the main content, shown only while it has the focus", async () => {
    stubSession("signed-in");
    const { screen } = await renderApp(SCREEN);
    const skip = screen.getByRole("link", { name: "Skip to main content" });
    expect(skip.element().getBoundingClientRect().width).toBeLessThanOrEqual(1);

    await userEvent.keyboard("{Tab}");

    await expect.element(skip).toHaveFocus();
    const box = skip.element().getBoundingClientRect();
    expect([box.left, box.top]).toEqual([8, 8]);
    expect(box.height).toBe(36);
    // The pointer away from the link, where an earlier test can leave it.
    await pointerAwayFrom(skip);
    // A primary button, over the sidebar: accent of the light theme.
    expect(getComputedStyle(skip.element()).backgroundColor).toBe(
      "rgb(9, 105, 218)",
    );
    expect(document.elementFromPoint(box.left + 4, box.top + 4)).toBe(
      skip.element(),
    );
  });

  test("moves the focus to the main content from the skip link", async () => {
    stubSession("signed-in");
    const { screen } = await renderApp(SCREEN);
    await userEvent.keyboard("{Tab}");
    await expect
      .element(screen.getByRole("link", { name: "Skip to main content" }))
      .toHaveFocus();

    await userEvent.keyboard("{Enter}");

    const main = screen.getByRole("main");
    await expect.element(main).toHaveFocus();
    // The focus ring inside it, in focus of the light theme.
    const style = getComputedStyle(main.element());
    expect([
      style.outlineStyle,
      style.outlineColor,
      style.outlineOffset,
    ]).toEqual(["solid", "rgb(9, 105, 218)", "-2px"]);
  });

  test("shows Not found at /auth/callback beside the sidebar", async () => {
    stubSession("signed-in");
    const { screen } = await renderApp("/auth/callback");

    await expect
      .element(screen.getByRole("heading", { level: 1, name: "Not found" }))
      .toBeVisible();
    await expect
      .element(screen.getByRole("navigation", { name: "Main" }))
      .toBeVisible();
  });
});

describe("the message area", () => {
  // The other behaviors of the area show in src/components/message-area.test.tsx.
  test.each([
    ["expanded", "expanded", 216],
    ["collapsed", "collapsed", 56],
  ])(
    "floats inside the main content, after the content of the screen, starting 24 px after the %s sidebar, as the screen's heading does",
    async (_, preference, sidebarWidth) => {
      window.localStorage.setItem(SIDEBAR_STORAGE_KEY, preference);
      // A failed sign-out shows its error in the message area
      // (docs/behaviors.md, Where Errors Appear).
      stubSession("signed-in", () =>
        errorResponse(503, "DATABASE_UNAVAILABLE"),
      );
      const { screen } = await renderApp(SCREEN);
      const sidebar = screen.getByRole("navigation", { name: "Main" });
      await sidebar.getByRole("button", { name: "John Doe" }).click();

      await screen
        .getByRole("menu", { name: "John Doe" })
        .getByRole("menuitem", { name: "Sign out" })
        .click();

      const region = screen
        .getByRole("main")
        .getByRole("region", { name: "Messages" });
      const message = region.getByRole("group", {
        name: "Sentinel isn't available right now. Try again later.",
        exact: false,
      });
      await expect.element(message).toBeVisible();
      const heading = screen.getByRole("heading", { level: 1 }).element();
      const shown = message.element().getBoundingClientRect();
      expect(sidebar.element().getBoundingClientRect().right).toBe(
        sidebarWidth,
      );
      expect(shown.left).toBe(sidebarWidth + 24);
      expect(shown.left).toBe(heading.getBoundingClientRect().left);
      expect(shown.bottom).toBe(window.innerHeight - 24);
      expect(
        heading.compareDocumentPosition(region.element()) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).not.toBe(0);
    },
  );
});

describe("without a signed-in user", () => {
  test.each([
    ["Sign in", "/login", "Sign in"],
    ["Not found at /auth/callback", "/auth/callback", "Not found"],
  ])(
    "shows %s in the column of the Sign In Page, without the sidebar",
    async (_, path, heading) => {
      stubSession("none");
      const { screen } = await renderApp(path);
      const main = screen.getByRole("main");

      await expect
        .element(main.getByRole("heading", { level: 1, name: heading }))
        .toBeVisible();
      await expect
        .element(main.getByText("Sentinel", { exact: true }))
        .toBeVisible();
      await expect
        .element(screen.getByRole("navigation"))
        .not.toBeInTheDocument();
      await expect
        .element(screen.getByRole("link", { name: "Skip to main content" }))
        .not.toBeInTheDocument();
      // The column, 400 px wide, centered in the window.
      const column = main
        .getByText("Sentinel", { exact: true })
        .element()
        .getBoundingClientRect();
      expect([column.width, column.left + column.width / 2]).toEqual([
        400, 640,
      ]);
    },
  );
});

describe("the focus after a navigation", () => {
  test.each([
    ["at the URL that the page loaded", SCREEN, "Not found"],
    ["when / leads at once to the landing", "/", "Tickets"],
  ])(
    "stays at the top of the page on the first screen that the UI shows, %s",
    async (_, path, heading) => {
      stubSession("signed-in");
      const { screen } = await renderApp(path);

      await expect
        .element(screen.getByRole("heading", { level: 1, name: heading }))
        .toBeVisible();
      expect(document.activeElement).toBe(document.body);
    },
  );

  // In strict mode, as the entry point renders the application
  // (src/main.tsx), where React shows a screen with the timing of its
  // development build.
  test("stays at the top of the page when the UI leads at once from the URL that the page loaded to Sign in", async () => {
    stubSession("none");
    const router = createAppRouter({
      history: createMemoryHistory({ initialEntries: ["/fictional/path"] }),
    });
    const screen = await render(
      <StrictMode>
        <App router={router} queryClient={client} />
      </StrictMode>,
    );

    await expect
      .element(screen.getByRole("heading", { level: 1, name: "Sign in" }))
      .toBeVisible();
    expect(router.state.location.pathname).toBe("/login");
    expect(document.activeElement).toBe(document.body);
  });

  test("moves to the heading of Sign in when the UI leads there, and to the screen after the sign-in", async () => {
    const session = stubSession("signed-in");
    const { screen } = await renderApp("/fictional/path");
    session.active = false;
    await client
      .fetchQuery({
        queryKey: ["tickets"],
        queryFn: ({ signal }) =>
          apiRequest("/api/v1/tickets", { method: "GET", signal }),
      })
      .catch(() => undefined);

    await expect
      .element(screen.getByRole("heading", { level: 1, name: "Sign in" }))
      .toHaveFocus();

    await screen.getByRole("textbox", { name: "Username" }).fill("jdoe");
    await screen.getByLabelText("Password").fill("fictional password");
    await screen.getByRole("button", { name: "Sign in" }).click();

    await expect
      .element(screen.getByRole("heading", { level: 1, name: "Not found" }))
      .toHaveFocus();
  });

  test("stays where it was when only the search of the screen changes", async () => {
    stubSession("signed-in");
    const { router, screen } = await renderApp("/fictional/path");
    const entry = screen
      .getByRole("navigation", { name: "Main" })
      .getByRole("link", { name: "Fetchers" });
    entry.element().focus();

    router.history.push("/fictional/path?page=2");

    // Once the router has shown the URL with the search, whose path the focus
    // follows, and the screen has rendered it.
    await expect
      .poll(() => router.state.resolvedLocation?.searchStr)
      .toBe("?page=2");
    await nextFrames();
    await expect.element(entry).toHaveFocus();
  });
});
