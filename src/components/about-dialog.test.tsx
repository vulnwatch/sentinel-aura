import { focusManager, type QueryClient } from "@tanstack/react-query";
import { createMemoryHistory } from "@tanstack/react-router";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import "../styles.css";
import { App } from "../app";
// The Bug Report form that Report a problem opens, with its fields.
import BUG_REPORT from "../../.github/ISSUE_TEMPLATE/bug-report.yml?raw";
import type { PlatformVersionResponse } from "../api/generated/model";
import { getGetPlatformVersionQueryKey } from "../api/generated/platform";
import { createQueryClient } from "../query-client";
import { createAppRouter } from "../router";
import { SESSION_RECORD_KEY } from "../session";
import { announcements } from "../test-announcements";
import {
  errorResponse,
  FICTIONAL_USER,
  jsonResponse,
  requestsTo,
  stubApi,
  type ApiResponder,
} from "../test-api";
import { pointerAwayFrom } from "../test-pointer";

// About Sentinel, which the account menu opens (docs/screen-map.md, Sidebar;
// docs/design-system.md, Account Menu), at the browser's default text size,
// in the light theme.

// The version of the UI, which the build sets (vite.config.ts).
declare const SENTINEL_AURA_VERSION: string;

const ME = "/api/v1/users/me";
const VERSION = "/api/v1/version";
const SENTINEL_VERSION = "0.42.7";

let client: QueryClient;
let router: ReturnType<typeof createAppRouter>;

function versionResponse(version = SENTINEL_VERSION): Response {
  const body: PlatformVersionResponse = { data: { version } };
  return jsonResponse(200, body);
}

// Signs in the user, answers Get Platform Version with the responder, and
// every other request with an empty list.
function stubSession(version: ApiResponder = () => versionResponse()) {
  return stubApi((request) => {
    if (request.path === ME) {
      return jsonResponse(200, FICTIONAL_USER);
    }
    if (request.path === VERSION) {
      return version(request);
    }
    return jsonResponse(200, { data: [] });
  });
}

beforeEach(async () => {
  client = createQueryClient();
  client.setQueryDefaults(getGetPlatformVersionQueryKey(), { retryDelay: 0 });
  await page.viewport(1280, 800);
});

afterEach(async () => {
  await cleanup();
  client.clear();
  vi.restoreAllMocks();
  focusManager.setFocused(undefined);
  window.localStorage.removeItem(SESSION_RECORD_KEY);
  document.title = "Sentinel";
  await page.viewport(414, 896);
});

// Shows a path that matches no screen, which shows Not found without
// reading anything else.
async function renderApp() {
  router = createAppRouter({
    history: createMemoryHistory({
      initialEntries: ["/fictional/start", "/fictional/path"],
      initialIndex: 1,
    }),
  });
  const screen = await render(<App router={router} queryClient={client} />);
  await expect.element(screen.getByRole("heading", { level: 1 })).toBeVisible();
  return screen;
}

type Screen = Awaited<ReturnType<typeof renderApp>>;

// Waits until the browser has rendered two more frames, in which React has
// rendered what a cause set and run the effects of that render.
async function nextFrames() {
  await new Promise((done) => requestAnimationFrame(done));
  await new Promise((done) => requestAnimationFrame(done));
}

// The account button of the sidebar beside the content, or of the sidebar
// opened over it.
function accountButton(screen: Screen, over = false) {
  const sidebar = over
    ? screen
        .getByRole("dialog", { name: "Navigation" })
        .getByRole("navigation", { name: "Main" })
    : screen.getByRole("navigation", { name: "Main" });
  return sidebar.getByRole("button", { name: "John Doe" });
}

// How long after it opens a dialog of React Aria takes the focus itself when
// the focus is then on the body, as React Aria's useDialog does to have
// VoiceOver read it.
const DIALOG_REFOCUS_MS = 500;

// Expands the sidebar over the content, holding back the timer with which its
// dialog takes the focus itself DIALOG_REFOCUS_MS after it opens, and returns
// the function that runs it, so that a test runs it at the moment that it
// chooses.
async function openSidebarHoldingItsFocusTimer(screen: Screen) {
  const held: (() => void)[] = [];
  const setTimeout = window.setTimeout.bind(window);
  const spy = vi.spyOn(window, "setTimeout").mockImplementation(((
    handler: TimerHandler,
    timeout?: number,
    ...args: unknown[]
  ) => {
    if (timeout === DIALOG_REFOCUS_MS && typeof handler === "function") {
      held.push(() => {
        handler(...args);
      });
      return 0;
    }
    return setTimeout(handler, timeout, ...args);
  }) as typeof window.setTimeout);
  // From the keyboard, with the pointer away from the sidebar, so that no
  // tooltip that closes as the pointer leaves arms a timer of the same delay.
  const expand = screen
    .getByRole("navigation", { name: "Main" })
    .getByRole("button", { name: "Expand navigation" });
  await pointerAwayFrom(screen.getByRole("navigation", { name: "Main" }));
  expand.element().focus();
  await userEvent.keyboard("{Enter}");
  await expect
    .element(screen.getByRole("dialog", { name: "Navigation" }))
    .toBeVisible();
  // The dialog arms it in an effect after it renders, once.
  await expect.poll(() => held.length).toBe(1);
  spy.mockRestore();
  return () => {
    held[0]?.();
  };
}

// The observers of runWhenRemoved, which each test disconnects.
const observers: MutationObserver[] = [];

afterEach(() => {
  for (const observer of observers.splice(0)) {
    observer.disconnect();
  }
});

// Runs the action once, right after the element that find returns, once it
// has shown, leaves the page: in a microtask after the change of the page,
// before the next frame, in which React Aria returns the focus.
function runWhenRemoved(find: () => Element | null, action: () => void) {
  let shown = false;
  const observer = new MutationObserver(() => {
    if (find() !== null) {
      shown = true;
    } else if (shown) {
      observer.disconnect();
      action();
    }
  });
  observer.observe(document.body, { childList: true, subtree: true });
  observers.push(observer);
}

// The element of a dialog by its title, which names it.
function dialogTitled(title: string): Element | null {
  return (
    [...document.querySelectorAll('[role="dialog"]')].find(
      (dialog) =>
        document.getElementById(dialog.getAttribute("aria-labelledby") ?? "")
          ?.textContent === title,
    ) ?? null
  );
}

// Opens About Sentinel from the account menu, and returns its dialog.
async function openAbout(screen: Screen, over = false) {
  await accountButton(screen, over).click();
  await screen
    .getByRole("menu", { name: "John Doe" })
    .getByRole("menuitem", { name: "About Sentinel" })
    .click();
  const dialog = screen.getByRole("dialog", { name: "About Sentinel" });
  await expect.element(dialog).toBeVisible();
  return dialog;
}

// Opens About Sentinel from the account menu with the keyboard, and returns
// its dialog.
async function openAboutWithKeyboard(screen: Screen) {
  accountButton(screen).element().focus();
  await userEvent.keyboard("{Enter}");
  const item = screen
    .getByRole("menu", { name: "John Doe" })
    .getByRole("menuitem", { name: "About Sentinel" });
  await expect.element(item).toBeVisible();
  // About Sentinel is the item before the last, Sign out.
  await userEvent.keyboard("{End}{ArrowUp}");
  await expect.element(item).toHaveFocus();
  await userEvent.keyboard("{Enter}");
  const dialog = screen.getByRole("dialog", { name: "About Sentinel" });
  await expect.element(dialog).toBeVisible();
  return dialog;
}

describe("About Sentinel", () => {
  test("opens from the account menu once it has closed, as a dialog at most 400 px wide that takes the focus itself", async () => {
    stubSession();
    const screen = await renderApp();

    const dialog = await openAbout(screen);

    await expect.element(dialog).toHaveFocus();
    await expect
      .element(screen.getByRole("menu", { name: "John Doe" }))
      .not.toBeInTheDocument();
    expect(dialog.element().getBoundingClientRect().width).toBe(400);
    // Close is its only button.
    expect(
      dialog
        .getByRole("button")
        .all()
        .map((button) => button.element().textContent),
    ).toEqual(["Close"]);
  });

  test("shows the version of Sentinel Aura and the version of Sentinel, each a link to its release on another site", async () => {
    stubSession();
    const screen = await renderApp();

    const dialog = await openAbout(screen);

    const ui = dialog.getByRole("link", {
      name: `${SENTINEL_AURA_VERSION} (another site)`,
    });
    const sentinel = dialog.getByRole("link", {
      name: `${SENTINEL_VERSION} (another site)`,
    });
    await expect.element(sentinel).toBeVisible();
    await expect.element(ui).toBeVisible();
    await expect
      .element(ui)
      .toHaveAttribute(
        "href",
        `https://github.com/vulnwatch/sentinel-aura/releases/tag/v${SENTINEL_AURA_VERSION}`,
      );
    await expect
      .element(sentinel)
      .toHaveAttribute(
        "href",
        `https://github.com/vulnwatch/sentinel/releases/tag/v${SENTINEL_VERSION}`,
      );
    // Each version after its term, Sentinel Aura first.
    const terms = dialog.getByRole("term").all();
    expect(terms.map((term) => term.element().textContent)).toEqual([
      "Sentinel Aura",
      "Sentinel",
    ]);
    const values = dialog.getByRole("definition").all();
    expect(values).toHaveLength(2);
    expect(values[0]?.element().contains(ui.element())).toBe(true);
    expect(values[1]?.element().contains(sentinel.element())).toBe(true);
  });

  test("encodes the version of Sentinel in the address of its release", async () => {
    stubSession(() => versionResponse("1.0.0/../x?y#z"));
    const screen = await renderApp();

    const dialog = await openAbout(screen);

    await expect
      .element(
        dialog.getByRole("link", { name: "1.0.0/../x?y#z (another site)" }),
      )
      .toHaveAttribute(
        "href",
        "https://github.com/vulnwatch/sentinel/releases/tag/v1.0.0%2F..%2Fx%3Fy%23z",
      );
  });

  test("offers Report a problem below the versions, the Bug Report form of Sentinel Aura with both versions, described by the caution that the tracker is public", async () => {
    stubSession();
    const screen = await renderApp();

    const dialog = await openAbout(screen);

    const report = dialog.getByRole("link", {
      name: "Report a problem (another site)",
      exact: true,
    });
    await expect
      .element(report)
      .toHaveAttribute(
        "href",
        `https://github.com/vulnwatch/sentinel-aura/issues/new?template=bug-report.yml&version=${SENTINEL_AURA_VERSION}&sentinel-version=${SENTINEL_VERSION}`,
      );
    await expect
      .element(report)
      .toHaveAccessibleDescription(
        "The issue tracker is public: leave out confidential data, such as embargoed CVEs. Copy the reference of an error before you open the form.",
      );
    // Below the versions, and the caution below it, in text-14 and fg-muted
    // of the light theme.
    const caution = dialog.getByText(
      "The issue tracker is public: leave out confidential data, such as embargoed CVEs. Copy the reference of an error before you open the form.",
    );
    const versions = dialog.getByRole("definition").last().element();
    expect(report.element().getBoundingClientRect().top).toBeGreaterThan(
      versions.getBoundingClientRect().bottom,
    );
    expect(caution.element().getBoundingClientRect().top).toBeGreaterThan(
      report.element().getBoundingClientRect().top,
    );
    const style = getComputedStyle(caution.element());
    expect([style.fontSize, style.color]).toEqual(["14px", "rgb(89, 99, 110)"]);
  });

  // The address of the form with the version of Sentinel Aura alone.
  const UI_ONLY = `https://github.com/vulnwatch/sentinel-aura/issues/new?template=bug-report.yml&version=${SENTINEL_AURA_VERSION}`;

  test("offers Report a problem with the version of Sentinel Aura alone while the version of Sentinel loads", async () => {
    stubSession(() => new Promise<Response>(() => {}));
    const screen = await renderApp();

    const dialog = await openAbout(screen);

    await expect
      .element(dialog.getByRole("progressbar", { name: "Loading" }))
      .toBeVisible();
    await expect
      .element(
        dialog.getByRole("link", { name: "Report a problem (another site)" }),
      )
      .toHaveAttribute("href", UI_ONLY);
  });

  test("offers Report a problem with the version of Sentinel Aura alone after the read of the version of Sentinel failed", async () => {
    stubSession(() => errorResponse(503, "SERVICE_UNAVAILABLE"));
    const screen = await renderApp();

    const dialog = await openAbout(screen);

    await expect
      .element(dialog.getByRole("button", { name: "Try again" }))
      .toBeVisible();
    await expect
      .element(
        dialog.getByRole("link", { name: "Report a problem (another site)" }),
      )
      .toHaveAttribute("href", UI_ONLY);
  });

  test("encodes the version of Sentinel as the value of its parameter in the address of the form", async () => {
    stubSession(() => versionResponse("1.0.0&version=x#y z"));
    const screen = await renderApp();

    const dialog = await openAbout(screen);

    await expect
      .element(
        dialog.getByRole("link", { name: "Report a problem (another site)" }),
      )
      .toHaveAttribute(
        "href",
        `https://github.com/vulnwatch/sentinel-aura/issues/new?template=bug-report.yml&version=${SENTINEL_AURA_VERSION}&sentinel-version=1.0.0%26version%3Dx%23y%20z`,
      );
  });

  test("fills in fields that the Bug Report form of Sentinel Aura has", () => {
    // The ids that the address names, in the form that it opens.
    expect(BUG_REPORT).toMatch(/^ {4}id: version$/m);
    expect(BUG_REPORT).toMatch(/^ {4}id: sentinel-version$/m);
  });

  test("reads the version of Sentinel each time it opens, and not again while it is open, also when the tab returns to the foreground", async () => {
    let respond: () => Response | Promise<Response> = () => versionResponse();
    const fetch = stubSession(() => respond());
    const screen = await renderApp();
    let dialog = await openAbout(screen);
    await expect
      .element(
        dialog.getByRole("link", {
          name: `${SENTINEL_VERSION} (another site)`,
        }),
      )
      .toBeVisible();
    const userReads = requestsTo(fetch, ME);

    // Once no read is in progress, which the return would join rather than
    // read again.
    await expect.poll(() => client.isFetching(), { interval: 0 }).toBe(0);
    focusManager.setFocused(false);
    focusManager.setFocused(true);

    // The signed-in user is read again, which shows that the return took
    // effect.
    await expect.poll(() => requestsTo(fetch, ME)).toBe(userReads + 1);
    await expect.poll(() => client.isFetching(), { interval: 0 }).toBe(0);
    expect(requestsTo(fetch, VERSION)).toBe(1);

    await userEvent.keyboard("{Escape}");
    await expect.element(dialog).not.toBeInTheDocument();
    let answer!: (response: Response) => void;
    respond = () =>
      new Promise<Response>((resolve) => {
        answer = resolve;
      });
    dialog = await openAbout(screen);

    // The version that it showed before does not stay while it is read
    // again: the loading indicator takes its place.
    await expect
      .element(dialog.getByRole("progressbar", { name: "Loading" }))
      .toBeVisible();
    await expect
      .element(
        dialog.getByRole("link", {
          name: `${SENTINEL_VERSION} (another site)`,
        }),
      )
      .not.toBeInTheDocument();
    await expect.poll(() => requestsTo(fetch, VERSION)).toBe(2);
    answer(versionResponse("0.42.8"));
    await expect
      .element(dialog.getByRole("link", { name: "0.42.8 (another site)" }))
      .toBeVisible();
    expect(requestsTo(fetch, VERSION)).toBe(2);
  });

  test("shows the loading indicator in place of the version of Sentinel while it loads, beside the version of Sentinel Aura", async () => {
    let answer!: (response: Response) => void;
    stubSession(
      () =>
        new Promise<Response>((resolve) => {
          answer = resolve;
        }),
    );
    const screen = await renderApp();

    const dialog = await openAbout(screen);

    // In the value of Sentinel, after the value of Sentinel Aura.
    await expect
      .element(
        dialog
          .getByRole("definition")
          .last()
          .getByRole("progressbar", { name: "Loading" }),
      )
      .toBeVisible();
    await expect
      .element(
        dialog
          .getByRole("definition")
          .first()
          .getByRole("link", {
            name: `${SENTINEL_AURA_VERSION} (another site)`,
          }),
      )
      .toBeVisible();
    answer(versionResponse());
    await expect
      .element(
        dialog.getByRole("link", {
          name: `${SENTINEL_VERSION} (another site)`,
        }),
      )
      .toBeVisible();
    await expect
      .element(dialog.getByRole("progressbar"))
      .not.toBeInTheDocument();
  });

  test("shows the failure of the read in place of the version of Sentinel, with Try again, which reads it again, and keeps the version of Sentinel Aura", async () => {
    let fail = true;
    const fetch = stubSession(() =>
      fail ? errorResponse(503, "SERVICE_UNAVAILABLE") : versionResponse(),
    );
    const screen = await renderApp();

    const dialog = await openAbout(screen);

    // In the value of Sentinel, after the value of Sentinel Aura, and
    // announced through the announcer of the page, which the dialog leaves
    // in reach.
    const value = dialog.getByRole("definition").last();
    await expect
      .element(
        value.getByText("Sentinel isn't available right now. Try again later."),
      )
      .toBeVisible();
    await expect
      .element(value.getByText("01890a5d-ac96-774b-bcce-b302099a8057"))
      .toBeVisible();
    await expect
      .poll(announcements)
      .toEqual([
        "Sentinel isn't available right now. Try again later. Reference: 01890a5d-ac96-774b-bcce-b302099a8057",
      ]);
    await expect
      .element(
        dialog
          .getByRole("definition")
          .first()
          .getByRole("link", {
            name: `${SENTINEL_AURA_VERSION} (another site)`,
          }),
      )
      .toBeVisible();
    // The read and its two retries.
    expect(requestsTo(fetch, VERSION)).toBe(3);

    fail = false;
    await dialog.getByRole("button", { name: "Try again" }).click();

    await expect
      .element(
        dialog.getByRole("link", {
          name: `${SENTINEL_VERSION} (another site)`,
        }),
      )
      .toBeVisible();
    expect(requestsTo(fetch, VERSION)).toBe(4);
    // Try again left with the error, so the dialog takes the focus.
    await expect.element(dialog).toHaveFocus();
  });

  test("shows a failure that offers no Try again without it", async () => {
    stubSession(() => errorResponse(403, "AUTH_FORBIDDEN"));
    const screen = await renderApp();

    const dialog = await openAbout(screen);

    await expect
      .element(
        dialog
          .getByRole("definition")
          .last()
          .getByText("You don't have permission to do this."),
      )
      .toBeVisible();
    await expect
      .poll(announcements)
      .toEqual(["You don't have permission to do this."]);
    await expect
      .element(dialog.getByRole("button", { name: "Try again" }))
      .not.toBeInTheDocument();
  });

  test.each([
    [
      "Close",
      "the pointer",
      openAbout,
      () => page.getByRole("button", { name: "Close" }).click(),
    ],
    ["Escape", "the pointer", openAbout, () => userEvent.keyboard("{Escape}")],
    [
      "Close",
      "the keyboard",
      openAboutWithKeyboard,
      async () => {
        // Past the two versions and Report a problem to Close.
        await userEvent.keyboard("{Tab}{Tab}{Tab}{Tab}");
        await expect
          .element(page.getByRole("button", { name: "Close" }))
          .toHaveFocus();
        await userEvent.keyboard("{Enter}");
      },
    ],
    [
      "Escape",
      "the keyboard",
      openAboutWithKeyboard,
      () => userEvent.keyboard("{Escape}"),
    ],
  ])(
    "closes with %s, opened with %s, and returns the focus to the account button",
    async (_, _how, open, close) => {
      stubSession();
      const screen = await renderApp();
      const dialog = await open(screen);
      await expect.element(dialog).toHaveFocus();
      // Once both versions show, so that Tab passes their links first.
      await expect
        .element(
          dialog.getByRole("link", {
            name: `${SENTINEL_VERSION} (another site)`,
          }),
        )
        .toBeVisible();

      await close();

      await expect.element(dialog).not.toBeInTheDocument();
      await expect.element(accountButton(screen)).toHaveFocus();
    },
  );

  test("returns the focus to the account button of the sidebar over the content, which stays open", async () => {
    await page.viewport(1023, 700);
    stubSession();
    const screen = await renderApp();
    await screen
      .getByRole("navigation", { name: "Main" })
      .getByRole("button", { name: "Expand navigation" })
      .click();
    const sidebar = screen.getByRole("dialog", { name: "Navigation" });
    await expect.element(sidebar).toBeVisible();
    const dialog = await openAbout(screen, true);
    await expect.element(dialog).toHaveFocus();

    await userEvent.keyboard("{Escape}");

    await expect.element(dialog).not.toBeInTheDocument();
    await expect.element(accountButton(screen, true)).toHaveFocus();
    await expect.element(sidebar).toBeVisible();
  });

  test.each([
    ["the account menu has left the page, before About opens", "menu"],
    ["About has left the page, as it closes", "dialog"],
  ])(
    "returns the focus to the account button of the sidebar over the content also when the sidebar takes the focus as soon as %s",
    async (_, gap) => {
      await page.viewport(1023, 700);
      stubSession();
      const screen = await renderApp();
      const takeFocus = await openSidebarHoldingItsFocusTimer(screen);
      // The sidebar takes the focus in the frame in which the focus would be
      // on the body, right after the element leaves the page.
      runWhenRemoved(
        gap === "menu"
          ? () => document.querySelector('[role="menu"]')
          : () => dialogTitled("About Sentinel"),
        takeFocus,
      );

      const dialog = await openAbout(screen, true);
      await expect.element(dialog).toHaveFocus();
      await userEvent.keyboard("{Escape}");

      await expect.element(dialog).not.toBeInTheDocument();
      await expect.element(accountButton(screen, true)).toHaveFocus();
    },
  );

  test("closes on a navigation to another screen, with the focus on its heading, and does not open again when the user returns", async () => {
    stubSession();
    const screen = await renderApp();
    const dialog = await openAbout(screen);
    await expect.element(dialog).toHaveFocus();

    router.history.back();

    await expect.element(dialog).not.toBeInTheDocument();
    await expect
      .element(screen.getByRole("heading", { level: 1 }))
      .toHaveFocus();
    await expect
      .poll(() => router.state.location.pathname)
      .toBe("/fictional/start");

    router.history.forward();

    await expect
      .poll(() => router.state.location.pathname)
      .toBe("/fictional/path");
    await nextFrames();
    expect(
      screen.getByRole("dialog", { name: "About Sentinel" }).query(),
    ).toBeNull();
  });

  test("closes on a navigation that keeps the screen, and returns the focus to the account button", async () => {
    stubSession();
    const screen = await renderApp();
    const dialog = await openAbout(screen);
    await expect.element(dialog).toHaveFocus();

    router.history.push("/fictional/path?fictional=1");

    await expect.element(dialog).not.toBeInTheDocument();
    await expect.element(accountButton(screen)).toHaveFocus();
  });

  test("closes with the sidebar over the content on a navigation that keeps the screen, and returns the focus to the expand button", async () => {
    await page.viewport(1023, 700);
    stubSession();
    const screen = await renderApp();
    const expand = screen
      .getByRole("navigation", { name: "Main" })
      .getByRole("button", { name: "Expand navigation" });
    await expand.click();
    const dialog = await openAbout(screen, true);
    await expect.element(dialog).toHaveFocus();

    router.history.push("/fictional/path?fictional=1");

    await expect.element(dialog).not.toBeInTheDocument();
    await expect
      .element(screen.getByRole("dialog", { name: "Navigation" }))
      .not.toBeInTheDocument();
    await expect.element(expand).toHaveFocus();
  });

  test("closes with the sidebar over the content, which a window that grows past 1024 px closes, with the focus on the screen's heading", async () => {
    await page.viewport(1023, 700);
    stubSession();
    const screen = await renderApp();
    await screen
      .getByRole("navigation", { name: "Main" })
      .getByRole("button", { name: "Expand navigation" })
      .click();
    const dialog = await openAbout(screen, true);
    await expect.element(dialog).toHaveFocus();

    await page.viewport(1280, 700);

    await expect.element(dialog).not.toBeInTheDocument();
    await expect
      .element(screen.getByRole("dialog", { name: "Navigation" }))
      .not.toBeInTheDocument();
    await expect
      .element(screen.getByRole("heading", { level: 1 }))
      .toHaveFocus();
  });
});
