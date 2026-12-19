import {
  focusManager,
  QueryClientProvider,
  type QueryClient,
} from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router";
import { useState, type ReactNode } from "react";
import { DialogTrigger } from "react-aria-components";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { page, userEvent, type Locator } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import "../styles.css";
import {
  getGetUserQueryKey,
  useGetUser,
  useListUsers,
} from "../api/generated/users";
import { createQueryClient } from "../query-client";
import {
  directoryUserResponse,
  errorResponse,
  FICTIONAL_PICTURE,
  FICTIONAL_PICTURE_COLOR,
  fictionalDirectoryUser,
  jsonResponse,
  requestsTo,
  stubApi,
  usersPage,
} from "../test-api";
import { inReach } from "../test-announcements";
import { nextFrames } from "../test-frames";
import { pointerAwayFrom, pressStartOn } from "../test-pointer";
import { screenshot } from "../test-screenshot";
import { Button } from "./button";
import { InfoPopover, PopoverTitle } from "./info-popover";
import { ModalDialog } from "./modal-dialog";
import { RouterLinks } from "./router-links";
import { SearchField } from "./search-field";
import { Tooltip, TOOLTIP_DELAY_MS } from "./tooltip";
import { User, type UserFields } from "./user";
import {
  PREVIEW_CLOSE_DELAY_MS,
  PREVIEW_DELAY_MS,
  UserAvatarLink,
  UserLink,
} from "./user-preview";

// A user who links to their page with the preview of the user, in the full
// form and in the compact form (docs/behaviors.md, Representation of a User,
// Preview of a user; docs/design-system.md, Representation of a User), at a
// wide window, at the browser's default text size, in the light theme.

// The timers of a preview are React Aria's, which it shares with tooltips:
// the delay before a preview shows, how long one that the pointer and the
// focus have left stays, and how long after one closes the next shows at
// once. React Aria keeps that last state for the whole module, and only its
// timer ends it. So the tests move those timers on a fake clock of their own,
// and each ends with every preview closed, the pointer and the focus away
// from its link, and every timer passed, so that the next test starts as the
// page does. A fake clock installed later also clears the timers that React
// Aria started on the clock of the page (Vitest's shouldClearNativeTimers).
// The reads of TanStack Query need the clock of the page, so a test returns
// to it once the preview shows, and a test that measures a delay itself
// measures it on the clock of the page.
function fakeTimers() {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
}

// A check that retries moves a fake clock by its interval before each retry,
// so a check on the fake clock before a check of a delay retries without one
// (docs/conventions.md, Tests).
const ON_FAKE_CLOCK = { interval: 0 };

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
  // Only after a test on the clock of the page: installing the fake clock
  // again would drop the timers that the test left.
  if (!vi.isFakeTimers()) {
    fakeTimers();
  }
  // The pointer first, so that a preview that it shows starts its delay to
  // close, after which React Aria's timers run, unlike after Escape.
  await pointerToCorner();
  await userEvent.keyboard("{Escape}");
  if (document.activeElement instanceof HTMLElement) {
    document.activeElement.blur();
  }
  vi.runAllTimers();
  vi.useRealTimers();
  // Before the responses go, so that the screen of the test reads nothing
  // more.
  await cleanup();
  client.clear();
  vi.restoreAllMocks();
  focusManager.setFocused(undefined);
  await page.viewport(414, 896);
});

// The colors of docs/design-system.md (Color Tokens) in the light theme.
const FG = "rgb(31, 35, 40)";
const FG_MUTED = "rgb(89, 99, 110)";
const BORDER = "rgb(216, 222, 228)";
const FOCUS = "rgb(9, 105, 218)";
const SURFACE = "#ffffff";

// React Aria's threshold of a long press on a touch screen.
const LONG_PRESS_MS = 500;

// How long React Aria keeps a preview or a tooltip that closed as the last
// one, after which the next preview waits for the delay again.
const COOL_DOWN_MS = 500;

// Ana Garcia, the user of fictionalDirectoryUser; Robert Lee, an inactive
// user; and a bot account.
const ANA: UserFields = {
  id: "00000000-0000-0000-0000-000000000005",
  username: "agarcia",
  full_name: "Ana Garcia",
  active: true,
  bot: false,
  avatar_url: null,
};
const ROBERT: UserFields = {
  id: "00000000-0000-0000-0000-000000000007",
  username: "rlee",
  full_name: "Robert Lee",
  active: false,
  bot: false,
  avatar_url: null,
};
const BOT: UserFields = {
  id: "00000000-0000-0000-0000-000000000006",
  username: "fictional-bot",
  full_name: "Fictional Bot",
  active: true,
  bot: true,
  avatar_url: null,
};

const USERS = "/api/v1/users";

// The path of Get User of a user by the user's id.
function entryPath(user: UserFields): string {
  return `${USERS}/${user.id}`;
}

// Get User's response for the user of the id among those of the tests, a
// vulnerability analyst with an email, or 404 USER_NOT_FOUND.
function entryOf(id: string): Response {
  const user = [ANA, ROBERT, BOT].find((candidate) => candidate.id === id);
  return user === undefined
    ? errorResponse(404, "USER_NOT_FOUND")
    : directoryUserResponse({ ...user, email: `${user.username}@example.com` });
}

// Answers Get User, given the user of its path, and List Users, without
// users, and returns the spy, whose calls name the requests.
function stubUsers(
  respond: (user: string) => Response | Promise<Response> = entryOf,
) {
  return stubApi(({ path }) => {
    if (path === USERS) {
      return usersPage([]);
    }
    if (path.startsWith(`${USERS}/`)) {
      return respond(decodeURIComponent(path.slice(USERS.length + 1)));
    }
    return errorResponse(404, "RESOURCE_NOT_FOUND");
  });
}

// A response that the test gives when it chooses.
function later() {
  let resolve!: (response: Response) => void;
  const promise = new Promise<Response>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

// Moves the pointer to the top left corner of the window, away from every
// link and preview of the tests, as pointerAwayFrom does
// (src/test-pointer.ts), also while a modal overlay covers the page.
async function pointerToCorner(): Promise<void> {
  const root = document.documentElement.getBoundingClientRect();
  await page.elementLocator(document.documentElement).hover({
    position: { x: -root.left, y: -root.top },
    force: true,
  });
}

// Another read of a screen, List Users, which the return of the tab to the
// foreground reads again, as it reads every read of a screen with data.
function OtherRead() {
  const read = useListUsers();
  return <p>{read.data === undefined ? "Reading" : "Read"}</p>;
}

interface OtherEntryReadProps {
  id: string;
}

// Another read of the directory entry of a user on the screen, Get User by
// the user's id with the defaults of a read, as the assignee filter of the
// Ticket list reads its user, which holds the entry, or its failure, in the
// cache of the query client.
function OtherEntryRead({ id }: OtherEntryReadProps) {
  const read = useGetUser(id);
  if (read.status === "error") {
    return <p>Entry failed</p>;
  }
  return <p>{read.data === undefined ? "Reading the entry" : "Entry read"}</p>;
}

// Renders the content on a fictional screen, after its heading and a button
// that the tests use first, and before a button after it, with the router of
// the links and the user's page, waits until the screen shows, and clicks
// Before: React Aria shows a preview on hover only once the user works with
// a pointer, as a click shows.
async function renderScreen(content: ReactNode) {
  const root = createRootRoute({
    component: () => (
      <RouterLinks>
        <Outlet />
      </RouterLinks>
    ),
  });
  const start = createRoute({
    getParentRoute: () => root,
    path: "/",
    component: () => (
      <main className="p-8">
        <h1 tabIndex={-1}>Fictional screen</h1>
        <Button>Before</Button>
        {content}
        <Button>After</Button>
      </main>
    ),
  });
  const userPage = createRoute({
    getParentRoute: () => root,
    path: "/users/$username",
    component: () => <h1>Page of a user</h1>,
  });
  const router = createRouter({
    routeTree: root.addChildren([start, userPage]),
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  const screen = await render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  await expect
    .element(screen.getByRole("heading", { name: "Fictional screen" }))
    .toBeVisible();
  await screen.getByRole("button", { name: "Before" }).click();
  return { router, screen };
}

type Screen = Awaited<ReturnType<typeof renderScreen>>["screen"];
type Router = Awaited<ReturnType<typeof renderScreen>>["router"];

// Leads back from the user's page to the fictional screen, then lets React
// Aria's state of previews and tooltips settle, on the fake clock, with the
// pointer passing over the link: the delay of the preview that the pointer
// or the focus started on the way to the link, or the preview that showed
// meanwhile, as an action of Vitest moves the fake clock for as long as it
// runs, outlives the link that led to the user's page, after which the next
// preview of the tests would show at once.
async function returnAndSettle(router: Router, link: Locator) {
  router.history.back();
  await expect.element(link).toBeVisible();
  if (!vi.isFakeTimers()) {
    fakeTimers();
  }
  await link.hover();
  await pointerToCorner();
  vi.runAllTimers();
}

// Renders the user in the full form in a line of text-14, in fg.
function renderUserLink(user: UserFields, withUsername = false) {
  return renderScreen(
    <p className="w-96 text-14 text-fg">
      <UserLink user={user} withUsername={withUsername} />
    </p>,
  );
}

// Renders the user in the compact form at the medium size, as an item of a
// row of users, as a group of users shows them.
function renderAvatarLink(user: UserFields) {
  return renderScreen(
    <span className="flex">
      <UserAvatarLink user={user} size="medium" />
    </span>,
  );
}

// The link of a user, by its accessible name.
function linkOf(screen: Screen, name: string): Locator {
  return screen.getByRole("link", { name, exact: true });
}

// The preview of a user, by the display name, which names it.
function previewOf(name: string): Locator {
  return page.getByRole("dialog", { name, exact: true });
}

// Rests the pointer on the link for the delay of the preview, on the fake
// clock, which stays.
async function restOn(link: Locator) {
  if (!vi.isFakeTimers()) {
    fakeTimers();
  }
  await link.hover();
  vi.advanceTimersByTime(PREVIEW_DELAY_MS);
}

// Shows the preview of a user with the pointer at rest on the link, then
// returns to the clock of the page, which the read of the preview needs, and
// waits until it shows.
async function hoverPreview(link: Locator, name: string): Promise<Locator> {
  await restOn(link);
  vi.useRealTimers();
  const preview = previewOf(name);
  await expect.element(preview).toBeVisible();
  return preview;
}

// Shows the preview of a user with the keyboard focus on the link, which
// the Tab key moves to it from the element that has the focus, for the
// delay, on the fake clock, then returns to the clock of the page and waits
// until it shows. The focus keeps the preview while the pointer moves, as a
// screenshot moves it away.
async function focusPreview(link: Locator, name: string): Promise<Locator> {
  if (!vi.isFakeTimers()) {
    fakeTimers();
  }
  await userEvent.tab();
  await expect.element(link).toHaveFocus();
  vi.advanceTimersByTime(PREVIEW_DELAY_MS);
  vi.useRealTimers();
  const preview = previewOf(name);
  await expect.element(preview).toBeVisible();
  return preview;
}

// Shows the preview of a user with the keyboard focus on the link, which the
// Tab key moves to it, on the fake clock, which stays: the focus keeps the
// preview while the pointer moves away from the link and the preview.
async function showHeldPreview(link: Locator, name: string): Promise<Locator> {
  if (!vi.isFakeTimers()) {
    fakeTimers();
  }
  await userEvent.tab();
  await expect.element(link).toHaveFocus();
  vi.advanceTimersByTime(PREVIEW_DELAY_MS);
  const preview = previewOf(name);
  await expect.element(preview).toBeVisible();
  return preview;
}

// Dispatches to the target an event of the pointer of a mouse moving over
// it or out of it, from or to the related target.
function movePointer(
  type: "pointerover" | "pointerout",
  target: Element,
  relatedTarget: Element | null,
) {
  const box = target.getBoundingClientRect();
  target.dispatchEvent(
    new PointerEvent(type, {
      bubbles: true,
      cancelable: true,
      composed: true,
      pointerId: 1,
      pointerType: "mouse",
      isPrimary: true,
      relatedTarget,
      clientX: box.left + box.width / 2,
      clientY: box.top + box.height / 2,
    }),
  );
}

// Passes the pointer over the element to the next one, with the events that
// the browser sends as the pointer enters the element and leaves it for the
// next, on the fake clock, which they leave as it is: an action of Vitest
// moves the fake clock for as long as it runs, which in a slow run exceeds
// the delay of a preview, as the clock of the page does.
function passPointerOver(element: Element, next: Element) {
  movePointer("pointerover", element, null);
  movePointer("pointerout", element, next);
  movePointer("pointerover", next, element);
}

// Closes the preview that the focus on the link shows with Escape, and
// returns the focus to the element before the link, on the fake clock,
// whose timers all pass, so that the next Tab shows the preview again after
// the delay.
async function closeFocusedPreview(preview: Locator) {
  if (!vi.isFakeTimers()) {
    fakeTimers();
  }
  await userEvent.keyboard("{Escape}");
  await expect.element(preview).not.toBeInTheDocument();
  await userEvent.tab({ shift: true });
  vi.runAllTimers();
}

function boxOf(element: Locator | Element): DOMRect {
  return (
    "element" in element ? element.element() : element
  ).getBoundingClientRect();
}

// Where the content of the preview starts, within its border and padding.
function contentLeftOf(preview: Locator): number {
  const style = getComputedStyle(preview.element());
  return (
    boxOf(preview).left +
    parseFloat(style.borderLeftWidth) +
    parseFloat(style.paddingLeft)
  );
}

// The rows of the avatar of the preview, which a screenshot of the preview
// shows, hidden from assistive technologies, as the pixels of its middle
// column that differ from the surface, above the line of the preview: its
// top and bottom, from the top of the preview.
async function avatarRowsOf(preview: Locator) {
  const picture = await screenshot(preview);
  const column = contentLeftOf(preview) - boxOf(preview).left + 32;
  const line = boxOf(preview.getByRole("separator")).top - boxOf(preview).top;
  const top = parseFloat(getComputedStyle(preview.element()).borderTopWidth);
  const covered = Array.from(
    { length: Math.floor(line - top) },
    (_, y) => y + top,
  ).filter((y) => picture.at(column, y) !== SURFACE);
  return { picture, top: covered[0]!, bottom: covered.at(-1)! + 1 };
}

// Whether a line under the text of the element shows: an underline of the
// element itself or of an element around it within the container, which
// draws its underline under the text of what it holds.
function underlined(element: Element, container: Element): boolean {
  for (
    let current: Element | null = element;
    current !== null;
    current = current.parentElement
  ) {
    if (getComputedStyle(current).textDecorationLine.includes("underline")) {
      return true;
    }
    if (current === container) {
      return false;
    }
  }
  return false;
}

// The element that cuts a text with an ellipsis: the element of the text, or
// the nearest one around it whose text ends with one.
function cutterOf(element: Element): Element {
  for (
    let current: Element | null = element;
    current !== null;
    current = current.parentElement
  ) {
    if (getComputedStyle(current).textOverflow === "ellipsis") {
      return current;
    }
  }
  throw new Error("No element cuts the text with an ellipsis");
}

// Dispatches to the element an event of a finger on a touch screen at its
// middle, as the browser of a touch screen does, a click included, which
// follows the release.
function touch(
  element: Element,
  type: "pointerover" | "pointerenter" | "pointerdown" | "pointerup" | "click",
) {
  const box = element.getBoundingClientRect();
  element.dispatchEvent(
    new PointerEvent(type, {
      bubbles: type !== "pointerenter",
      cancelable: true,
      composed: true,
      pointerId: 2,
      pointerType: "touch",
      isPrimary: true,
      width: 1,
      height: 1,
      pressure: type === "pointerdown" ? 0.5 : 0,
      button: 0,
      buttons: type === "pointerdown" ? 1 : 0,
      detail: type === "click" ? 1 : 0,
      clientX: box.left + box.width / 2,
      clientY: box.top + box.height / 2,
    }),
  );
}

// Presses the element with a finger, as the start of a tap or of a long
// press.
function pressWithFinger(element: Element) {
  touch(element, "pointerover");
  touch(element, "pointerenter");
  touch(element, "pointerdown");
}

// Lifts the finger from the element, with the click that follows.
function liftFinger(element: Element) {
  touch(element, "pointerup");
  touch(element, "click");
}

describe("a user who links to their page in the full form", () => {
  test.each([
    ["the display name", ANA, false, "Ana Garcia", "/users/agarcia"],
    [
      "the display name and the username",
      ANA,
      true,
      "Ana Garcia @agarcia",
      "/users/agarcia",
    ],
    [
      "the display name and a label",
      ROBERT,
      false,
      "Robert Lee Inactive",
      "/users/rlee",
    ],
    [
      "the display name, the username, and the labels, Bot, then Inactive",
      { ...BOT, active: false },
      true,
      "Fictional Bot @fictional-bot Bot Inactive",
      "/users/fictional-bot",
    ],
    [
      "the username, as the display name, without a full name",
      { ...ANA, full_name: null },
      false,
      "agarcia",
      "/users/agarcia",
    ],
  ])(
    "is a link to the user's page named by %s",
    async (_, user: UserFields, withUsername, name, address) => {
      stubUsers();
      const { screen } = await renderUserLink(user, withUsername);

      await expect
        .element(linkOf(screen, name))
        .toHaveAttribute("href", address);
    },
  );

  test.each([
    ["an active user's name in the color of the text around it", ANA, FG],
    ["an inactive user's name in fg-muted", ROBERT, FG_MUTED],
  ])(
    "shows %s, in its type, not in the color of a link, on a target at least 24 px high, without changing the height of its line",
    async (_, user, color) => {
      stubUsers();
      const { screen } = await renderScreen(
        <>
          <section aria-label="Linked" className="text-13 font-medium text-fg">
            <UserLink user={user} />
          </section>
          {/* The same user in a line of the same text, linking nowhere. */}
          <section aria-label="Plain" className="text-13 font-medium text-fg">
            <User user={user} />
          </section>
        </>,
      );
      const link = linkOf(
        screen,
        user.active ? "Ana Garcia" : "Robert Lee Inactive",
      );
      const name = link.getByText(user.full_name!, { exact: true });

      await expect.element(name).toBeVisible();
      await pointerAwayFrom(link);
      const style = getComputedStyle(name.element());
      expect([style.fontSize, style.fontWeight, style.color]).toEqual([
        "13px",
        "500",
        color,
      ]);
      expect(boxOf(link).height).toBeGreaterThanOrEqual(24);
      expect(boxOf(screen.getByRole("region", { name: "Linked" })).height).toBe(
        boxOf(screen.getByRole("region", { name: "Plain" })).height,
      );
    },
  );

  test("underlines the name alone, in its color, under the pointer anywhere on the link and on keyboard focus, with the focus ring, and not at rest", async () => {
    stubUsers();
    const { screen } = await renderUserLink({ ...ROBERT, bot: true }, true);
    const link = linkOf(screen, "Robert Lee @rlee Bot Inactive");
    const name = link.getByText("Robert Lee", { exact: true });
    const line = () => getComputedStyle(name.element()).textDecorationLine;
    const others = ["@rlee", "Bot", "Inactive"].map((text) =>
      link.getByText(text, { exact: true }),
    );
    await expect.element(name).toBeVisible();
    // The pointer away from the link, where an earlier test can leave it.
    await pointerAwayFrom(link);
    for (const text of [name, ...others]) {
      expect(underlined(text.element(), link.element())).toBe(false);
    }

    await link.getByText("Inactive", { exact: true }).hover();

    await expect.poll(line).toBe("underline");
    const style = getComputedStyle(name.element());
    expect([style.textDecorationStyle, style.color]).toEqual([
      "solid",
      FG_MUTED,
    ]);
    for (const text of others) {
      expect(underlined(text.element(), link.element())).toBe(false);
    }

    await pointerAwayFrom(link);
    await expect.poll(line).toBe("none");
    await userEvent.tab();
    await expect.element(link).toHaveFocus();

    await expect.poll(line).toBe("underline");
    const ring = getComputedStyle(link.element());
    expect([ring.outlineStyle, ring.outlineWidth, ring.outlineColor]).toEqual([
      "solid",
      "2px",
      FOCUS,
    ]);
    for (const text of others) {
      expect(underlined(text.element(), link.element())).toBe(false);
    }
  });

  test("cuts the name, with its username, with an ellipsis where its place is too narrow, and keeps the labels within it", async () => {
    stubUsers();
    const longName = "Alexandra Konstantina Papadopoulou-Fictional";
    const { screen } = await renderScreen(
      <section aria-label="Narrow place" className="flex w-40 text-14">
        <UserLink
          user={{ ...ROBERT, full_name: longName, bot: true }}
          withUsername
        />
      </section>,
    );
    const place = boxOf(screen.getByRole("region", { name: "Narrow place" }));
    const link = linkOf(screen, `${longName} @rlee Bot Inactive`);

    await expect.element(link).toBeVisible();
    const cut = cutterOf(link.getByText(longName, { exact: true }).element());
    expect(cut.scrollWidth).toBeGreaterThan(cut.clientWidth);
    expect(boxOf(link).right).toBeLessThanOrEqual(place.right);
    for (const label of ["Bot", "Inactive"]) {
      expect(
        boxOf(link.getByText(label, { exact: true })).right,
        label,
      ).toBeLessThanOrEqual(place.right);
    }
  });

  test.each([
    ["its avatar", undefined],
    ["its name", "Robert Lee"],
    ["its username", "@rlee"],
    ["its label", "Inactive"],
  ])(
    "leads to the user's page through the router with a click on %s, as the whole representation is the link",
    async (_, text) => {
      stubUsers();
      const { router, screen } = await renderUserLink(ROBERT, true);
      const link = linkOf(screen, "Robert Lee @rlee Inactive");
      await expect.element(link).toBeVisible();
      // The avatar, 24 px, and 6 px of space before the name, within the
      // link, which holds the labels too.
      expect(
        boxOf(link.getByText("Robert Lee", { exact: true })).left -
          boxOf(link).left,
      ).toBe(30);
      expect(
        boxOf(link.getByText("Inactive", { exact: true })).right,
      ).toBeLessThanOrEqual(boxOf(link).right);
      fakeTimers();

      await (text === undefined
        ? // The middle of the avatar, 24 px wide, at the start of the link.
          link.click({ position: { x: 12, y: boxOf(link).height / 2 } })
        : link.getByText(text, { exact: true }).click());

      await expect
        .element(screen.getByRole("heading", { name: "Page of a user" }))
        .toBeVisible();
      expect(router.state.location.pathname).toBe("/users/rlee");
      await returnAndSettle(router, link);
    },
  );

  test("leads to the user's page through the router with Enter", async () => {
    stubUsers();
    const { router, screen } = await renderUserLink(ANA);
    const link = linkOf(screen, "Ana Garcia");
    fakeTimers();
    await userEvent.tab();
    await expect.element(link).toHaveFocus();

    await userEvent.keyboard("{Enter}");

    await expect
      .element(screen.getByRole("heading", { name: "Page of a user" }))
      .toBeVisible();
    expect(router.state.location.pathname).toBe("/users/agarcia");
    await returnAndSettle(router, link);
  });
});

describe("a user who links to their page in the compact form", () => {
  test.each([
    ["a person", ANA, "Ana Garcia", "/users/agarcia"],
    ["an inactive user", ROBERT, "Robert Lee (inactive)", "/users/rlee"],
    ["a bot account", BOT, "Fictional Bot (bot)", "/users/fictional-bot"],
    [
      "an inactive bot account",
      { ...BOT, active: false },
      "Fictional Bot (bot) (inactive)",
      "/users/fictional-bot",
    ],
  ])(
    "is the avatar of %s alone, a link of its size to the user's page named in the compact form",
    async (_, user: UserFields, name, address) => {
      stubUsers();
      const { screen } = await renderAvatarLink(user);

      const link = linkOf(screen, name);
      await expect.element(link).toHaveAttribute("href", address);
      expect(link.element().textContent).toBe("");
      expect([boxOf(link).width, boxOf(link).height]).toEqual([32, 32]);
    },
  );

  test("has the focus ring following the shape of the avatar on keyboard focus, round for a person and square for a bot account", async () => {
    stubUsers();
    const { screen } = await renderScreen(
      <span className="flex gap-1.5">
        <UserAvatarLink user={ROBERT} size="small" />
        <UserAvatarLink user={BOT} size="small" />
      </span>,
    );
    const person = linkOf(screen, "Robert Lee (inactive)");
    const bot = linkOf(screen, "Fictional Bot (bot)");
    fakeTimers();

    await userEvent.tab();

    await expect.element(person).toHaveFocus();
    const ring = getComputedStyle(person.element());
    expect([ring.outlineStyle, ring.outlineWidth, ring.outlineColor]).toEqual([
      "solid",
      "2px",
      FOCUS,
    ]);
    expect([boxOf(person).width, boxOf(person).height]).toEqual([24, 24]);
    expect(getComputedStyle(bot.element()).borderTopLeftRadius).toBe("20%");
    expect(ring.borderTopLeftRadius).not.toBe("20%");
    expect(ring.borderTopLeftRadius).not.toBe("0px");
  });

  test.each([
    ["on hover", "hover"],
    ["on keyboard focus", "focus"],
  ])(
    "shows no tooltip of its name %s, but, after the delay, the preview of the user, which shows the name",
    async (_, way) => {
      stubUsers();
      const { screen } = await renderAvatarLink(BOT);
      const link = linkOf(screen, "Fictional Bot (bot)");
      await expect.element(link).toBeVisible();
      fakeTimers();

      if (way === "hover") {
        // The pointer enters the link with the events that the browser sends,
        // which leave the fake clock as it is: an action of Vitest, such as
        // hover, moves it for as long as it runs, which in a slow run passes
        // the delay of the tooltip and even that of the preview before the
        // checks below (docs/conventions.md, Tests).
        movePointer("pointerover", link.element(), null);
      } else {
        await userEvent.tab();
        await expect.element(link, ON_FAKE_CLOCK).toHaveFocus();
      }
      // The delay of a tooltip on hover; one on keyboard focus shows at once.
      vi.advanceTimersByTime(TOOLTIP_DELAY_MS);
      await nextFrames();

      expect(page.getByRole("tooltip").query()).toBeNull();
      const preview = previewOf("Fictional Bot");
      expect(preview.query()).toBeNull();
      vi.advanceTimersByTime(PREVIEW_DELAY_MS - TOOLTIP_DELAY_MS);
      // At its delay, not later: the check waits for the preview by its query,
      // without an interval, since expect.element moves the fake clock while
      // it looks for an element that is not on the page yet, as it does by
      // its interval before each retry.
      await expect.poll(() => preview.query(), ON_FAKE_CLOCK).not.toBeNull();
      await expect
        .element(
          preview.getByText("Fictional Bot", { exact: true }),
          ON_FAKE_CLOCK,
        )
        .toBeVisible();
      expect(page.getByRole("tooltip").query()).toBeNull();
      if (way === "hover") {
        // The pointer leaves the link for After, as the browser tells it.
        const after = screen.getByRole("button", { name: "After" }).element();
        movePointer("pointerout", link.element(), after);
        movePointer("pointerover", after, link.element());
      }
    },
  );

  test.each([
    ["a click", "click"],
    ["Enter", "{Enter}"],
  ])("leads to the user's page through the router with %s", async (_, way) => {
    stubUsers();
    const { router, screen } = await renderAvatarLink(BOT);
    const link = linkOf(screen, "Fictional Bot (bot)");
    await expect.element(link).toBeVisible();
    fakeTimers();

    if (way === "click") {
      await link.click();
    } else {
      await userEvent.tab();
      await expect.element(link).toHaveFocus();
      await userEvent.keyboard(way);
    }

    await expect
      .element(screen.getByRole("heading", { name: "Page of a user" }))
      .toBeVisible();
    expect(router.state.location.pathname).toBe("/users/fictional-bot");
    await returnAndSettle(router, link);
  });
});

describe("the preview of a user", () => {
  test("shows nothing and sends no read while the pointer only passes over the link", async () => {
    const spy = stubUsers();
    const { screen } = await renderUserLink(ANA);
    const link = linkOf(screen, "Ana Garcia");
    await expect.element(link).toBeVisible();
    fakeTimers();

    passPointerOver(
      link.element(),
      screen.getByRole("button", { name: "After" }).element(),
    );
    await nextFrames();

    expect(page.getByRole("dialog").query()).toBeNull();
    // Every timer of the page passes, however long React Aria waits.
    vi.runAllTimers();
    await nextFrames();
    expect(page.getByRole("dialog").query()).toBeNull();
    expect(requestsTo(spy, entryPath(ANA))).toBe(0);
  });

  test("shows once the pointer has rested on the link for 600 ms", async () => {
    stubUsers();
    const { screen } = await renderUserLink(ANA);
    const link = linkOf(screen, "Ana Garcia");
    // Measured by the clock of the page, on the timers of the page: an
    // action of Vitest, such as hover, moves a fake clock for as long as it
    // runs. When the pointer reached the link, and when the preview
    // appeared, by the clock of the page.
    let entered = 0;
    let appeared = 0;
    link.element().addEventListener("pointerenter", () => {
      entered = performance.now();
    });
    const observer = new MutationObserver(() => {
      if (appeared === 0 && document.querySelector('[role="dialog"]')) {
        appeared = performance.now();
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });

    try {
      await link.hover();
      await expect.element(previewOf("Ana Garcia")).toBeVisible();
    } finally {
      observer.disconnect();
    }

    // 600 ms, less the rounding of the clock of the page, and well before
    // React Aria's own default delay of a tooltip of 1,500 ms.
    expect(appeared - entered).toBeGreaterThanOrEqual(599);
    expect(appeared - entered).toBeLessThan(1500);
  });

  test("shows 600 ms after the link takes the keyboard focus, which stays on the link, and Tab moves on to the next control of the page, after which it closes 200 ms later", async () => {
    stubUsers();
    const { screen } = await renderUserLink(ANA);
    const link = linkOf(screen, "Ana Garcia");
    const preview = previewOf("Ana Garcia");
    fakeTimers();
    await userEvent.tab();
    await expect.element(link, ON_FAKE_CLOCK).toHaveFocus();

    vi.advanceTimersByTime(PREVIEW_DELAY_MS - 1);
    await nextFrames();
    expect(preview.query()).toBeNull();
    vi.advanceTimersByTime(1);

    // At its delay, not later: the check waits for the preview by its query,
    // since expect.element moves the fake clock while it looks for an
    // element that is not on the page yet.
    await expect.poll(() => preview.query(), ON_FAKE_CLOCK).not.toBeNull();
    await expect.element(preview, ON_FAKE_CLOCK).toBeVisible();
    await expect.element(link, ON_FAKE_CLOCK).toHaveFocus();
    // The preview holds no control, so the Tab key leaves the link for the
    // next control of the page.
    await userEvent.tab();
    await expect
      .element(screen.getByRole("button", { name: "After" }), ON_FAKE_CLOCK)
      .toHaveFocus();
    vi.advanceTimersByTime(PREVIEW_CLOSE_DELAY_MS - 1);
    await nextFrames();
    await expect.element(preview, ON_FAKE_CLOCK).toBeVisible();
    vi.advanceTimersByTime(1);
    await expect.element(preview, ON_FAKE_CLOCK).not.toBeInTheDocument();
  });

  test("shows below the link and aligned to its start, 320 px wide, named by the display name, and leaves the focus and the rest of the page as they are", async () => {
    stubUsers();
    // With room above the link too, so that the preview shows below it by
    // its placement, not for want of room above.
    const { screen } = await renderScreen(
      <p className="mt-80 w-96 text-14 text-fg">
        <UserLink user={ANA} withUsername />
      </p>,
    );
    const link = linkOf(screen, "Ana Garcia @agarcia");
    const before = screen.getByRole("button", { name: "Before" });
    await expect.element(before).toHaveFocus();

    const preview = await hoverPreview(link, "Ana Garcia");

    const frame = boxOf(preview);
    expect(frame.width).toBe(320);
    expect(frame.top - boxOf(link).bottom).toBeCloseTo(4, 0);
    expect(frame.left).toBeCloseTo(boxOf(link).left, 0);
    await expect
      .element(preview.getByText("Vulnerability analyst", { exact: true }))
      .toBeVisible();
    await expect.element(before).toHaveFocus();
    expect(inReach(before.element())).toBe(true);
    expect(inReach(link.element())).toBe(true);
  });

  test("shows the avatar and, 12 px after it, three lines centered on it: the name in text-16, weight 600, fg-muted for an inactive user, @ and the username in text-14, fg-muted, and the labels", async () => {
    stubUsers();
    const { screen } = await renderUserLink({ ...ROBERT, bot: true });

    const preview = await focusPreview(
      linkOf(screen, "Robert Lee Bot Inactive"),
      "Robert Lee",
    );

    const name = preview.getByText("Robert Lee", { exact: true });
    const username = preview.getByText("@rlee", { exact: true });
    const bot = preview.getByText("Bot", { exact: true });
    const inactive = preview.getByText("Inactive", { exact: true });
    // The avatar of 64 px at the start of the content, then 12 px of space.
    expect(boxOf(name).left - contentLeftOf(preview)).toBe(76);
    expect(boxOf(username).left).toBe(boxOf(name).left);
    expect(boxOf(bot).left).toBe(boxOf(name).left);
    // Each on a line of its own, in this order, the labels on one line.
    expect(boxOf(username).top).toBeGreaterThanOrEqual(boxOf(name).bottom);
    expect(boxOf(bot).top).toBeGreaterThanOrEqual(boxOf(username).bottom);
    expect(boxOf(inactive).top).toBe(boxOf(bot).top);
    expect(boxOf(inactive).left).toBeGreaterThan(boxOf(bot).right);
    // Centered on the avatar, 64 px high.
    const avatar = await avatarRowsOf(preview);
    expect(avatar.bottom - avatar.top).toBe(64);
    expect(
      Math.abs(
        (boxOf(name).top + boxOf(bot).bottom) / 2 -
          (boxOf(preview).top + (avatar.top + avatar.bottom) / 2),
      ),
    ).toBeLessThanOrEqual(1);
    const nameStyle = getComputedStyle(name.element());
    expect([nameStyle.fontSize, nameStyle.fontWeight, nameStyle.color]).toEqual(
      ["16px", "600", FG_MUTED],
    );
    const usernameStyle = getComputedStyle(username.element());
    expect([
      usernameStyle.fontSize,
      usernameStyle.fontWeight,
      usernameStyle.color,
    ]).toEqual(["14px", "400", FG_MUTED]);
  });

  test("shows an active user's name in fg, and no line of labels for a user without them, the two lines centered on the avatar", async () => {
    stubUsers();
    const { screen } = await renderUserLink(ANA);

    const preview = await focusPreview(
      linkOf(screen, "Ana Garcia"),
      "Ana Garcia",
    );

    const name = preview.getByText("Ana Garcia", { exact: true });
    const username = preview.getByText("@agarcia", { exact: true });
    expect(getComputedStyle(name.element()).color).toBe(FG);
    expect(preview.getByText("Bot", { exact: true }).query()).toBeNull();
    expect(preview.getByText("Inactive", { exact: true }).query()).toBeNull();
    const avatar = await avatarRowsOf(preview);
    expect(avatar.bottom - avatar.top).toBe(64);
    expect(
      Math.abs(
        (boxOf(name).top + boxOf(username).bottom) / 2 -
          (boxOf(preview).top + (avatar.top + avatar.bottom) / 2),
      ),
    ).toBeLessThanOrEqual(1);
  });

  test("shows a person's profile picture as the avatar, at the large size, 64 px", async () => {
    stubUsers();
    const { screen } = await renderUserLink({
      ...ANA,
      avatar_url: FICTIONAL_PICTURE,
    });

    const preview = await focusPreview(
      linkOf(screen, "Ana Garcia"),
      "Ana Garcia",
    );

    const { picture, top, bottom } = await avatarRowsOf(preview);
    expect(bottom - top).toBe(64);
    const left = contentLeftOf(preview) - boxOf(preview).left;
    const middle = (top + bottom) / 2;
    // The picture, round, through its middle line, from its start to its
    // end, and the surface of the preview 12 px wide after it.
    for (const x of [4, 32, 60]) {
      expect(picture.at(left + x, middle), `at ${x}`).toBe(
        FICTIONAL_PICTURE_COLOR,
      );
    }
    expect(picture.at(left + 32, top + 4)).toBe(FICTIONAL_PICTURE_COLOR);
    expect(picture.at(left + 32, bottom - 4)).toBe(FICTIONAL_PICTURE_COLOR);
    for (const x of [66, 74]) {
      expect(picture.at(left + x, middle), `at ${x}`).toBe(SURFACE);
    }
  });

  test("wraps a long name and username instead of cutting them, so that the preview shows them whole", async () => {
    stubUsers();
    const longName = "Alexandra Konstantina Papadopoulou-Fictional";
    const longUsername = "apapadopoulou-of-the-fictional-directory";
    const { screen } = await renderUserLink({
      ...ANA,
      full_name: longName,
      username: longUsername,
    });

    const preview = await focusPreview(linkOf(screen, longName), longName);

    const end = boxOf(preview).right;
    for (const [text, line] of [
      [longName, 24],
      [`@${longUsername}`, 20],
    ] as const) {
      const element = preview.getByText(text, { exact: true }).element();
      expect(element.scrollWidth, text).toBeLessThanOrEqual(
        element.clientWidth,
      );
      expect(boxOf(element).height, text).toBeGreaterThan(line);
      expect(boxOf(element).right, text).toBeLessThanOrEqual(end);
    }
  });

  test("holds no link and no control that the Tab key reaches, and no email", async () => {
    stubUsers();
    const { screen } = await renderUserLink({ ...BOT, active: false }, true);

    const preview = await focusPreview(
      linkOf(screen, "Fictional Bot @fictional-bot Bot Inactive"),
      "Fictional Bot",
    );

    await expect
      .element(preview.getByText("Vulnerability analyst", { exact: true }))
      .toBeVisible();
    expect(preview.getByRole("link").elements()).toHaveLength(0);
    // React Aria's Dismiss, for assistive technologies, which takes no stop
    // of the Tab key, is its only button.
    for (const button of preview.getByRole("button").elements()) {
      expect(button.getAttribute("aria-label")).toBe("Dismiss");
      expect(button.getAttribute("tabindex")).toBe("-1");
    }
    expect(preview.element().textContent).not.toContain("example.com");
  });

  test("shows the next preview at once right after one, which it closes, so that one shows at a time", async () => {
    stubUsers();
    const { screen } = await renderScreen(
      <p className="flex justify-between text-14">
        <UserLink user={ANA} />
        <UserLink user={ROBERT} />
      </p>,
    );
    const first = await showHeldPreview(
      linkOf(screen, "Ana Garcia"),
      "Ana Garcia",
    );
    const next = previewOf("Robert Lee");

    // The Tab key leaves the fake clock as it is (docs/conventions.md,
    // Tests): the next preview needs no delay.
    await userEvent.tab();

    // Checked once, without the retries of expect.element, which move the
    // fake clock as they wait.
    await nextFrames();
    expect(next.query()).not.toBeNull();
    await expect.element(linkOf(screen, "Robert Lee Inactive")).toHaveFocus();
    await expect.element(next).toBeVisible();
    await expect.element(first).not.toBeInTheDocument();
  });

  test("shows at once right after a tooltip, which it closes", async () => {
    stubUsers();
    const { screen } = await renderScreen(
      <p className="flex justify-between text-14">
        <Tooltip text="Fictional action" placement="top">
          <Button aria-label="Fictional action">x</Button>
        </Tooltip>
        <UserLink user={ANA} />
      </p>,
    );
    const tooltip = screen.getByRole("tooltip", { name: "Fictional action" });
    fakeTimers();
    // The tooltip shows at once on keyboard focus.
    await userEvent.tab();
    await expect.element(tooltip).toBeVisible();

    // The Tab key leaves the fake clock as it is (docs/conventions.md,
    // Tests), short of the delay.
    await userEvent.tab();

    // Checked once, without the retries of expect.element, which move the
    // fake clock as they wait.
    await nextFrames();
    expect(previewOf("Ana Garcia").query()).not.toBeNull();
    await expect.element(linkOf(screen, "Ana Garcia")).toHaveFocus();
    await expect.element(previewOf("Ana Garcia")).toBeVisible();
    await expect.element(tooltip).not.toBeInTheDocument();
  });

  test("stays while the pointer moves from the link into the preview and rests there", async () => {
    stubUsers();
    const { screen } = await renderUserLink(ANA);
    const preview = previewOf("Ana Garcia");
    await restOn(linkOf(screen, "Ana Garcia"));
    await expect.element(preview).toBeVisible();

    await preview.getByText("@agarcia", { exact: true }).hover();
    // Every timer of the page passes, however long React Aria keeps a
    // preview that the pointer has left.
    vi.runAllTimers();
    await nextFrames();

    await expect.element(preview).toBeVisible();
  });

  test("closes 200 ms after the pointer has left the link and the preview", async () => {
    stubUsers();
    const { screen } = await renderUserLink(ANA);
    const link = linkOf(screen, "Ana Garcia");
    const preview = await hoverPreview(link, "Ana Garcia");
    // Measured by the clock of the page, as the delay to show: when the
    // pointer left the link, and when the preview disappeared.
    let left = 0;
    let disappeared = 0;
    link.element().addEventListener("pointerleave", () => {
      left = performance.now();
    });
    const observer = new MutationObserver(() => {
      if (disappeared === 0 && !document.querySelector('[role="dialog"]')) {
        disappeared = performance.now();
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });

    try {
      await pointerToCorner();
      await expect.element(preview).not.toBeInTheDocument();
    } finally {
      observer.disconnect();
    }

    // 200 ms, less the rounding of the clock of the page, and well before
    // React Aria's own default of 500 ms for a tooltip.
    expect(disappeared - left).toBeGreaterThanOrEqual(199);
    expect(disappeared - left).toBeLessThan(500);
    // React Aria keeps the preview that closed as the last one on the clock
    // of the page, so the test lets that time pass on a reference that waits
    // as long, before the next test waits for the delay of a preview.
    await new Promise((done) => {
      setTimeout(done, COOL_DOWN_MS);
    });
  });
});

describe("Escape and a press outside the preview of a user", () => {
  test("Escape closes it while the pointer shows it and the focus is elsewhere, leaves the focus, and it shows again only once the pointer comes back", async () => {
    stubUsers();
    const { screen } = await renderUserLink(ANA);
    const link = linkOf(screen, "Ana Garcia");
    const before = screen.getByRole("button", { name: "Before" });
    const preview = previewOf("Ana Garcia");
    await restOn(link);
    await expect.element(preview).toBeVisible();
    await expect.element(before).toHaveFocus();

    await userEvent.keyboard("{Escape}");

    await expect.element(preview).not.toBeInTheDocument();
    await expect.element(before).toHaveFocus();
    // The pointer stays on the link while every timer passes.
    vi.runAllTimers();
    await nextFrames();
    expect(preview.query()).toBeNull();
    await pointerAwayFrom(link);
    await restOn(link);
    await expect.element(preview).toBeVisible();
  });

  test("Escape closes it while the keyboard focus on the link shows it, leaves the focus on the link, and it shows again only once the focus comes back", async () => {
    stubUsers();
    const { screen } = await renderUserLink(ANA);
    const link = linkOf(screen, "Ana Garcia");
    const preview = await focusPreview(link, "Ana Garcia");
    fakeTimers();

    await userEvent.keyboard("{Escape}");

    await expect.element(preview).not.toBeInTheDocument();
    await expect.element(link).toHaveFocus();
    vi.runAllTimers();
    await nextFrames();
    expect(preview.query()).toBeNull();
    await userEvent.tab({ shift: true });
    await userEvent.tab();
    vi.advanceTimersByTime(PREVIEW_DELAY_MS);
    await expect.element(preview).toBeVisible();
  });

  test("Escape reaches no field that has the focus, which keeps what the user typed", async () => {
    stubUsers();
    const { screen } = await renderScreen(
      <>
        <SearchField
          placeholder="Search users"
          applied=""
          onApply={() => undefined}
          maxLength={100}
        />
        <p className="text-14">
          <UserLink user={ANA} />
        </p>
      </>,
    );
    const field = screen.getByRole("searchbox", { name: "Search users" });
    await field.click();
    await userEvent.keyboard("fictional");
    // A pointer again, after the keyboard, so that React Aria shows the
    // preview on hover.
    await field.click();
    const preview = previewOf("Ana Garcia");
    await restOn(linkOf(screen, "Ana Garcia"));
    await expect.element(preview).toBeVisible();

    await userEvent.keyboard("{Escape}");

    await expect.element(preview).not.toBeInTheDocument();
    await expect.element(field).toHaveFocus();
    await expect.element(field).toHaveValue("fictional");
  });

  test("a press of the pointer outside the link and the preview closes it at once", async () => {
    stubUsers();
    const { screen } = await renderUserLink(ANA);
    const heading = screen.getByRole("heading", { name: "Fictional screen" });
    const preview = await showHeldPreview(
      linkOf(screen, "Ana Garcia"),
      "Ana Garcia",
    );
    await heading.hover();
    await expect.element(preview).toBeVisible();

    pressStartOn(heading.element());

    await expect.element(preview).not.toBeInTheDocument();
  });

  test("a press of the pointer within the preview keeps it", async () => {
    stubUsers();
    const { screen } = await renderUserLink(ANA);
    const preview = previewOf("Ana Garcia");
    await restOn(linkOf(screen, "Ana Garcia"));
    await expect.element(preview).toBeVisible();

    await preview.getByText("@agarcia", { exact: true }).click();
    vi.runAllTimers();
    await nextFrames();

    await expect.element(preview).toBeVisible();
  });
});

// A fictional popover that holds a user, as Maintainers does, with its
// button.
async function renderHolders() {
  stubUsers();
  const { screen } = await renderScreen(
    <DialogTrigger>
      <Button>Holders</Button>
      <InfoPopover width="narrow">
        <PopoverTitle>Holders</PopoverTitle>
        <UserLink user={ANA} size="medium" withUsername />
      </InfoPopover>
    </DialogTrigger>,
  );
  await screen.getByRole("button", { name: "Holders", exact: true }).click();
  const holders = screen.getByRole("dialog", { name: "Holders", exact: true });
  await expect.element(holders).toHaveFocus();
  return {
    screen,
    holders,
    opener: screen.getByRole("button", { name: "Holders", exact: true }),
    link: holders.getByRole("link", { name: "Ana Garcia @agarcia" }),
  };
}

interface GrantsDialogProps {
  // The users that the dialog holds.
  children: ReactNode;
}

// A fictional dialog that holds users, as the access grants of a Ticket do,
// with its button.
function GrantsDialog({ children }: GrantsDialogProps) {
  const [open, setOpen] = useState(false);
  const close = () => {
    setOpen(false);
  };
  return (
    <>
      <Button
        onPress={() => {
          setOpen(true);
        }}
      >
        Grants
      </Button>
      <ModalDialog
        isOpen={open}
        onClose={close}
        width="form"
        title="Grants"
        buttons={<Button onPress={close}>Close</Button>}
      >
        {children}
      </ModalDialog>
    </>
  );
}

// The dialog of fictional grants with a user, open.
async function renderGrants() {
  stubUsers();
  const { screen } = await renderScreen(
    <GrantsDialog>
      <p className="text-14">
        <UserLink user={ANA} size="medium" withUsername />
      </p>
    </GrantsDialog>,
  );
  await screen.getByRole("button", { name: "Grants", exact: true }).click();
  const holders = screen.getByRole("dialog", { name: "Grants", exact: true });
  await expect.element(holders).toBeVisible();
  return {
    screen,
    holders,
    opener: screen.getByRole("button", { name: "Grants", exact: true }),
    link: holders.getByRole("link", { name: "Ana Garcia @agarcia" }),
  };
}

describe.each([
  ["a popover, as the maintainers of a package", renderHolders],
  ["a modal dialog, as the access grants of a Ticket", renderGrants],
])("the preview of a user within %s", (_, renderHolder) => {
  test("shows the preview over it, which Escape closes alone while the focus is in what holds the link, a second Escape closing that", async () => {
    const { holders, opener, link } = await renderHolder();
    const preview = previewOf("Ana Garcia");
    await restOn(link);
    await expect.element(preview).toBeVisible();
    expect(holders.element().contains(document.activeElement)).toBe(true);

    await userEvent.keyboard("{Escape}");

    await expect.element(preview).not.toBeInTheDocument();
    vi.runAllTimers();
    await nextFrames();
    await expect.element(holders).toBeVisible();

    await userEvent.keyboard("{Escape}");

    await expect.element(holders).not.toBeInTheDocument();
    await expect.element(opener).toHaveFocus();
  });

  test("keeps the preview and what holds the link while the pointer rests on the preview and presses within it", async () => {
    const { holders, link } = await renderHolder();
    const preview = previewOf("Ana Garcia");
    await restOn(link);
    await expect.element(preview).toBeVisible();

    await preview.getByText("@agarcia", { exact: true }).hover();
    await preview.getByText("@agarcia", { exact: true }).click();
    // Every timer of the page passes, however long React Aria keeps a
    // preview that the pointer has left.
    vi.runAllTimers();
    await nextFrames();

    await expect.element(preview).toBeVisible();
    await expect.element(holders).toBeVisible();
  });

  test("closes the preview alone with a press of the pointer outside it, within what holds the link", async () => {
    const { holders, link } = await renderHolder();
    const heading = holders.getByRole("heading");
    const preview = await showHeldPreview(link, "Ana Garcia");
    await heading.hover();
    await expect.element(preview).toBeVisible();

    pressStartOn(heading.element());

    await expect.element(preview).not.toBeInTheDocument();
    vi.runAllTimers();
    await nextFrames();
    await expect.element(holders).toBeVisible();
  });
});

describe("the preview of a user on a touch screen", () => {
  test("shows after a long press on the link, in place of following it, takes the focus, and Escape returns the focus to the link", async () => {
    const spy = stubUsers();
    const { router, screen } = await renderUserLink(ANA);
    const link = linkOf(screen, "Ana Garcia");
    const preview = previewOf("Ana Garcia");
    await expect.element(link).toBeVisible();
    fakeTimers();

    pressWithFinger(link.element());
    vi.advanceTimersByTime(LONG_PRESS_MS);

    await expect.element(preview).toBeVisible();
    await expect.element(preview).toHaveFocus();
    liftFinger(link.element());
    await nextFrames();
    expect(router.state.location.pathname).toBe("/");
    await expect.element(preview).toBeVisible();
    expect(requestsTo(spy, entryPath(ANA))).toBe(1);

    await userEvent.keyboard("{Escape}");

    await expect.element(preview).not.toBeInTheDocument();
    await expect.element(link).toHaveFocus();
  });

  test("follows the link with a tap, without showing the preview", async () => {
    const spy = stubUsers();
    const { router, screen } = await renderUserLink(ANA);
    const link = linkOf(screen, "Ana Garcia");
    await expect.element(link).toBeVisible();
    fakeTimers();

    pressWithFinger(link.element());
    liftFinger(link.element());

    await expect
      .element(screen.getByRole("heading", { name: "Page of a user" }))
      .toBeVisible();
    expect(router.state.location.pathname).toBe("/users/agarcia");
    expect(page.getByRole("dialog").query()).toBeNull();
    expect(requestsTo(spy, entryPath(ANA))).toBe(0);
  });
});

describe("the roles in the preview of a user", () => {
  test("are read from Get User by the user's id as the preview shows, in the order of Sentinel, named as Sentinel names them, as a list of labels named Roles, 12 px below a border line 12 px below the avatar", async () => {
    const spy = stubUsers((id) =>
      directoryUserResponse({
        ...ANA,
        id,
        email: "ana.garcia@example.com",
        roles: ["vulnerability_analyst", "admin", "restricted_analyst"],
      }),
    );
    const { screen } = await renderUserLink(ANA);
    const link = linkOf(screen, "Ana Garcia");
    await expect.element(link).toBeVisible();
    // Once React has run the effects of the render of the link, in which a
    // read would start.
    await nextFrames();
    expect(requestsTo(spy, entryPath(ANA))).toBe(0);

    const preview = await focusPreview(link, "Ana Garcia");

    const roles = preview.getByRole("list", { name: "Roles" });
    await expect.element(roles).toBeVisible();
    const items = roles.getByRole("listitem").elements();
    expect(items.map((item) => item.textContent)).toEqual([
      "Vulnerability analyst",
      "Admin",
      "Restricted analyst",
    ]);
    // Each in the look of a label (docs/design-system.md, Labels).
    for (const item of items) {
      const style = getComputedStyle(item);
      expect([style.fontSize, style.color, style.borderTopWidth]).toEqual([
        "12px",
        FG_MUTED,
        "1px",
      ]);
    }
    expect(requestsTo(spy, entryPath(ANA))).toBe(1);
    expect(requestsTo(spy, `${USERS}/agarcia`)).toBe(0);
    const line = preview.getByRole("separator");
    expect(getComputedStyle(line.element()).borderTopColor).toBe(BORDER);
    const avatar = await avatarRowsOf(preview);
    expect(boxOf(line).top - (boxOf(preview).top + avatar.bottom)).toBe(12);
    expect(boxOf(roles).top - boxOf(line).bottom).toBe(12);
  });

  test("show a role that the pinned contract does not list as received", async () => {
    // A role that a later Sentinel release can return.
    stubUsers((id) =>
      jsonResponse(200, {
        data: {
          ...fictionalDirectoryUser({ ...ANA, id }),
          roles: ["admin", "fictional_role"],
        },
      }),
    );
    const { screen } = await renderUserLink(ANA);

    const preview = await focusPreview(
      linkOf(screen, "Ana Garcia"),
      "Ana Garcia",
    );

    const roles = preview.getByRole("list", { name: "Roles" });
    await expect.element(roles).toBeVisible();
    expect(
      roles
        .getByRole("listitem")
        .elements()
        .map((item) => item.textContent),
    ).toEqual(["Admin", "fictional_role"]);
  });

  test("say No roles in fg-muted for a user without roles", async () => {
    stubUsers((id) => directoryUserResponse({ ...ANA, id, roles: [] }));
    const { screen } = await renderUserLink(ANA);

    const preview = await focusPreview(
      linkOf(screen, "Ana Garcia"),
      "Ana Garcia",
    );

    const absence = preview.getByText("No roles", { exact: true });
    await expect.element(absence).toBeVisible();
    expect(getComputedStyle(absence.element()).color).toBe(FG_MUTED);
  });

  test("show the loading indicator in their place until Get User arrives, while the preview shows the user", async () => {
    const response = later();
    stubUsers(() => response.promise);
    const { screen } = await renderUserLink(ANA);

    const preview = await focusPreview(
      linkOf(screen, "Ana Garcia"),
      "Ana Garcia",
    );

    await expect
      .element(preview.getByRole("progressbar", { name: "Loading" }))
      .toBeVisible();
    await expect
      .element(preview.getByText("@agarcia", { exact: true }))
      .toBeVisible();

    response.resolve(entryOf(ANA.id));

    await expect
      .element(preview.getByText("Vulnerability analyst", { exact: true }))
      .toBeVisible();
    expect(preview.getByRole("progressbar").elements()).toHaveLength(0);
  });

  test("say that they aren't available, in fg-muted, when Get User fails, which nothing announces", async () => {
    stubUsers(() => errorResponse(500, "INTERNAL_ERROR"));
    const { screen } = await renderUserLink(ANA);

    const preview = await focusPreview(
      linkOf(screen, "Ana Garcia"),
      "Ana Garcia",
    );

    const failure = preview.getByText("The roles aren't available.", {
      exact: true,
    });
    await expect.element(failure).toBeVisible();
    expect(getComputedStyle(failure.element()).color).toBe(FG_MUTED);
    expect(preview.getByRole("progressbar").elements()).toHaveLength(0);
    // In no status region or other live region, which would announce it.
    expect(preview.getByRole("status").elements()).toHaveLength(0);
    expect(preview.getByRole("alert").elements()).toHaveLength(0);
    expect(failure.element().closest("[aria-live]")).toBeNull();
  });

  test("are read again each time the preview shows, without showing those of the earlier showing meanwhile", async () => {
    const second = later();
    let reads = 0;
    const spy = stubUsers((id) => {
      reads += 1;
      return reads === 1
        ? directoryUserResponse({ ...ANA, id, roles: ["admin"] })
        : second.promise;
    });
    const { screen } = await renderUserLink(ANA);
    const link = linkOf(screen, "Ana Garcia");
    let preview = await focusPreview(link, "Ana Garcia");
    await expect
      .element(preview.getByText("Admin", { exact: true }))
      .toBeVisible();
    await closeFocusedPreview(preview);

    preview = await focusPreview(link, "Ana Garcia");

    await expect
      .element(preview.getByRole("progressbar", { name: "Loading" }))
      .toBeVisible();
    expect(preview.getByText("Admin", { exact: true }).elements()).toHaveLength(
      0,
    );
    expect(requestsTo(spy, entryPath(ANA))).toBe(2);

    second.resolve(
      directoryUserResponse({ ...ANA, roles: ["restricted_analyst"] }),
    );

    await expect
      .element(preview.getByText("Restricted analyst", { exact: true }))
      .toBeVisible();
  });

  test("are read again after a failure when the preview shows again", async () => {
    let fail = true;
    stubUsers((id) =>
      fail ? errorResponse(404, "USER_NOT_FOUND") : entryOf(id),
    );
    const { screen } = await renderUserLink(ANA);
    const link = linkOf(screen, "Ana Garcia");
    let preview = await focusPreview(link, "Ana Garcia");
    await expect
      .element(
        preview.getByText("The roles aren't available.", { exact: true }),
      )
      .toBeVisible();
    await closeFocusedPreview(preview);

    fail = false;
    preview = await focusPreview(link, "Ana Garcia");

    await expect
      .element(preview.getByText("Vulnerability analyst", { exact: true }))
      .toBeVisible();
    expect(
      preview.getByText("The roles aren't available.").elements(),
    ).toHaveLength(0);
  });

  test("show the loading indicator, not the roles of an earlier read that the screen holds, until the read that this showing sent arrives", async () => {
    const own = later();
    let reads = 0;
    const spy = stubUsers((id) => {
      reads += 1;
      return reads === 1
        ? directoryUserResponse({ ...ANA, id, roles: ["admin"] })
        : own.promise;
    });
    const { screen } = await renderScreen(
      <>
        <OtherEntryRead id={ANA.id} />
        <UserLink user={ANA} />
      </>,
    );
    await expect
      .element(screen.getByText("Entry read", { exact: true }))
      .toBeVisible();

    const preview = await focusPreview(
      linkOf(screen, "Ana Garcia"),
      "Ana Garcia",
    );

    await expect
      .element(preview.getByRole("progressbar", { name: "Loading" }))
      .toBeVisible();
    expect(preview.getByText("Admin", { exact: true }).elements()).toHaveLength(
      0,
    );
    expect(requestsTo(spy, entryPath(ANA))).toBe(2);

    own.resolve(
      directoryUserResponse({ ...ANA, roles: ["restricted_analyst"] }),
    );

    await expect
      .element(preview.getByText("Restricted analyst", { exact: true }))
      .toBeVisible();
    expect(preview.getByRole("progressbar").elements()).toHaveLength(0);
  });

  test("show the loading indicator, not the failure of an earlier read that the screen holds, until the read that this showing sent arrives", async () => {
    const own = later();
    let reads = 0;
    const spy = stubUsers((id) => {
      reads += 1;
      if (reads === 1) {
        return directoryUserResponse({ ...ANA, id, roles: ["admin"] });
      }
      // A 404, which the query client does not send again.
      return reads === 2 ? errorResponse(404, "USER_NOT_FOUND") : own.promise;
    });
    const { screen } = await renderScreen(
      <>
        <OtherEntryRead id={ANA.id} />
        <UserLink user={ANA} />
      </>,
    );
    await expect
      .element(screen.getByText("Entry read", { exact: true }))
      .toBeVisible();
    // The other read of the screen reads the entry again, which fails: the
    // cache holds the entry with the failure of its latest read.
    void client.refetchQueries({ queryKey: getGetUserQueryKey(ANA.id) });
    await expect
      .element(screen.getByText("Entry failed", { exact: true }))
      .toBeVisible();

    const preview = await focusPreview(
      linkOf(screen, "Ana Garcia"),
      "Ana Garcia",
    );

    await expect
      .element(preview.getByRole("progressbar", { name: "Loading" }))
      .toBeVisible();
    expect(
      preview.getByText("The roles aren't available.").elements(),
    ).toHaveLength(0);
    expect(requestsTo(spy, entryPath(ANA))).toBe(3);

    own.resolve(
      directoryUserResponse({ ...ANA, roles: ["restricted_analyst"] }),
    );

    await expect
      .element(preview.getByText("Restricted analyst", { exact: true }))
      .toBeVisible();
    expect(preview.getByRole("progressbar").elements()).toHaveLength(0);
  });

  test("say that they aren't available when the read that this showing sent fails, although the screen holds an earlier read", async () => {
    let reads = 0;
    const spy = stubUsers((id) => {
      reads += 1;
      return reads === 1
        ? directoryUserResponse({ ...ANA, id, roles: ["admin"] })
        : errorResponse(500, "INTERNAL_ERROR");
    });
    const { screen } = await renderScreen(
      <>
        <OtherEntryRead id={ANA.id} />
        <UserLink user={ANA} />
      </>,
    );
    await expect
      .element(screen.getByText("Entry read", { exact: true }))
      .toBeVisible();

    const preview = await focusPreview(
      linkOf(screen, "Ana Garcia"),
      "Ana Garcia",
    );

    await expect
      .element(
        preview.getByText("The roles aren't available.", { exact: true }),
      )
      .toBeVisible();
    expect(preview.getByText("Admin", { exact: true }).elements()).toHaveLength(
      0,
    );
    expect(preview.getByRole("progressbar").elements()).toHaveLength(0);
    // The read of the showing, sent again twice after a 5xx, as every read
    // (docs/behaviors.md, Retries and Unconfirmed Changes).
    expect(requestsTo(spy, entryPath(ANA))).toBe(4);
  });

  test("are not read again while the preview shows, also when the tab returns to the foreground", async () => {
    const spy = stubUsers();
    const { screen } = await renderScreen(
      <>
        <OtherRead />
        <UserLink user={ANA} />
      </>,
    );
    await expect
      .element(screen.getByText("Read", { exact: true }))
      .toBeVisible();
    const preview = await focusPreview(
      linkOf(screen, "Ana Garcia"),
      "Ana Garcia",
    );
    await expect
      .element(preview.getByText("Vulnerability analyst", { exact: true }))
      .toBeVisible();

    // Once no read is in progress, which the return would join rather than
    // read again.
    await expect.poll(() => client.isFetching(), { interval: 0 }).toBe(0);
    focusManager.setFocused(false);
    focusManager.setFocused(true);

    // The other read is sent again, which shows that the return took effect.
    await expect.poll(() => requestsTo(spy, USERS)).toBe(2);
    expect(requestsTo(spy, entryPath(ANA))).toBe(1);
    await expect.element(preview).toBeVisible();
  });
});

// The users of a read of the directory, List Users, each a link to their
// page, as a screen shows the users of its record, within a dialog where
// asked.
function ReadUsers() {
  const read = useListUsers();
  return (
    <p className="text-14">
      {read.data?.data.map((user) => (
        <UserLink key={user.id} user={user} />
      ))}
    </p>
  );
}

describe("a user who links to their page and leaves it", () => {
  test("moves the focus to the screen's heading when a read removes the link that holds it", async () => {
    let users = [fictionalDirectoryUser()];
    stubApi(() => usersPage(users));
    const { screen } = await renderScreen(<ReadUsers />);
    const link = linkOf(screen, "Ana Garcia");
    await expect.element(link).toBeVisible();
    // On the fake clock, whose delay of the preview, which the focus starts,
    // goes with the link.
    fakeTimers();
    await userEvent.tab();
    await expect.element(link).toHaveFocus();
    vi.useRealTimers();

    users = [];
    await client.invalidateQueries();

    await expect.element(link).not.toBeInTheDocument();
    await expect
      .element(screen.getByRole("heading", { name: "Fictional screen" }))
      .toHaveFocus();
  });

  test("moves the focus to the dialog that holds the link when a read removes it", async () => {
    let users = [fictionalDirectoryUser()];
    stubApi(() => usersPage(users));
    const { screen } = await renderScreen(
      <GrantsDialog>
        <ReadUsers />
      </GrantsDialog>,
    );
    await screen.getByRole("button", { name: "Grants" }).click();
    const dialog = screen.getByRole("dialog", { name: "Grants" });
    const link = dialog.getByRole("link", { name: "Ana Garcia" });
    await expect.element(link).toBeVisible();
    link.element().focus();
    await expect.element(link).toHaveFocus();

    users = [];
    await client.invalidateQueries();

    await expect.element(link).not.toBeInTheDocument();
    await expect.element(dialog).toHaveFocus();
  });
});
