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
import type { ReactNode } from "react";
import { DialogTrigger } from "react-aria-components";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { page, userEvent, type Locator } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import "../styles.css";
import { useGetUser, useListUsers } from "../api/generated/users";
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
import { pointerAwayFrom } from "../test-pointer";
import { screenshot } from "../test-screenshot";
import { Button } from "./button";
import { InfoPopover, PopoverTitle } from "./info-popover";
import { RouterLinks } from "./router-links";
import { User, type UserFields } from "./user";
import { UserAvatarButton, UserButton } from "./user-popover";

// The popover of a user and the buttons that open it, a user in the full form
// and in the compact form (docs/behaviors.md, Representation of a User,
// Popover of a user; docs/design-system.md, Representation of a User), at a
// wide window, at the browser's default text size, in the light theme.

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
  await page.viewport(414, 896);
});

// The colors of docs/design-system.md (Color Tokens) in the light theme.
const FG = "rgb(31, 35, 40)";
const FG_MUTED = "rgb(89, 99, 110)";
const BORDER = "rgb(216, 222, 228)";
const BORDER_STRONG = "rgb(129, 139, 152)";
const FOCUS = "rgb(9, 105, 218)";
const SURFACE = "#ffffff";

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

// Waits until the browser has rendered two more frames, after which the
// effects of the commits before have run, and what they set has rendered.
async function nextFrames() {
  await new Promise((done) => requestAnimationFrame(done));
  await new Promise((done) => requestAnimationFrame(done));
}

// A response that the test gives when it chooses.
function later() {
  let resolve!: (response: Response) => void;
  const promise = new Promise<Response>((done) => {
    resolve = done;
  });
  return { promise, resolve };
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
// Ticket list reads its user, which holds the entry in the cache of the
// query client.
function OtherEntryRead({ id }: OtherEntryReadProps) {
  const read = useGetUser(id);
  return <p>{read.data === undefined ? "Reading the entry" : "Entry read"}</p>;
}

// Renders the content on a fictional screen, after its heading and a button
// that the tests use first, with the router of the links and the user's page,
// and waits until the screen shows.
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
  return { router, screen };
}

type Screen = Awaited<ReturnType<typeof renderScreen>>["screen"];

// Renders the user in the full form in a line of text-14, in fg.
function renderUserButton(user: UserFields, withUsername = false) {
  return renderScreen(
    <p className="w-96 text-14 text-fg">
      <UserButton user={user} withUsername={withUsername} />
    </p>,
  );
}

// Opens the popover with a click on the button, and waits until it takes the
// focus.
async function openPopover(screen: Screen, button: string, name: string) {
  await screen.getByRole("button", { name: button, exact: true }).click();
  const popover = screen.getByRole("dialog", { name, exact: true });
  await expect.element(popover).toHaveFocus();
  return popover;
}

// The frame of a popover, around its dialog, which takes its width.
function frameOf(popover: Locator): Element {
  return popover.element().parentElement!;
}

function boxOf(element: Locator | Element): DOMRect {
  return (
    "element" in element ? element.element() : element
  ).getBoundingClientRect();
}

function middleOf(box: DOMRect): number {
  return (box.top + box.bottom) / 2;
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

describe("a user in the full form", () => {
  test.each([
    ["the display name", ANA, false, "Ana Garcia"],
    ["the display name and the username", ANA, true, "Ana Garcia @agarcia"],
    ["the display name and a label", ROBERT, false, "Robert Lee Inactive"],
    [
      "the display name, the username, and the labels, Bot, then Inactive",
      { ...BOT, active: false },
      true,
      "Fictional Bot @fictional-bot Bot Inactive",
    ],
    [
      "the username, as the display name, without a full name",
      { ...ANA, full_name: null },
      false,
      "agarcia",
    ],
  ])(
    "is a button named by %s",
    async (_, user: UserFields, withUsername, name) => {
      stubUsers();
      const { screen } = await renderUserButton(user, withUsername);

      await expect
        .element(screen.getByRole("button", { name, exact: true }))
        .toBeVisible();
    },
  );

  test.each([
    ["an active user's name in the color of the text around it", ANA, FG],
    ["an inactive user's name in fg-muted", ROBERT, FG_MUTED],
  ])(
    "shows %s, in its type, on a target at least 24 px high, without changing the height of its line",
    async (_, user, color) => {
      stubUsers();
      const { screen } = await renderScreen(
        <>
          <section aria-label="Opener" className="text-13 font-medium text-fg">
            <UserButton user={user} />
          </section>
          {/* The same user in a line of the same text, opening nothing. */}
          <section aria-label="Plain" className="text-13 font-medium text-fg">
            <User user={user} />
          </section>
        </>,
      );
      const button = screen.getByRole("button", {
        name: user.active ? "Ana Garcia" : "Robert Lee Inactive",
        exact: true,
      });
      const name = button.getByText(user.full_name!, { exact: true });

      await expect.element(name).toBeVisible();
      const style = getComputedStyle(name.element());
      expect([style.fontSize, style.fontWeight, style.color]).toEqual([
        "13px",
        "500",
        color,
      ]);
      expect(boxOf(button).height).toBeGreaterThanOrEqual(24);
      expect(boxOf(screen.getByRole("region", { name: "Opener" })).height).toBe(
        boxOf(screen.getByRole("region", { name: "Plain" })).height,
      );
    },
  );

  test("underlines the name alone, dotted, in border-strong 3 px below it, and in fg under the pointer anywhere on the button", async () => {
    stubUsers();
    const { screen } = await renderUserButton({ ...ROBERT, bot: true }, true);
    const button = screen.getByRole("button", {
      name: "Robert Lee @rlee Bot Inactive",
      exact: true,
    });
    const name = button.getByText("Robert Lee", { exact: true });
    const decoration = () =>
      getComputedStyle(name.element()).textDecorationColor;
    await expect.element(name).toBeVisible();
    // The pointer away from the button, where an earlier test can leave it.
    await pointerAwayFrom(button);

    const style = getComputedStyle(name.element());
    expect([
      style.textDecorationLine,
      style.textDecorationStyle,
      style.textDecorationColor,
      style.textUnderlineOffset,
    ]).toEqual(["underline", "dotted", BORDER_STRONG, "3px"]);
    for (const text of ["@rlee", "Bot", "Inactive"]) {
      expect(
        underlined(
          button.getByText(text, { exact: true }).element(),
          button.element(),
        ),
        text,
      ).toBe(false);
    }

    await button.getByText("Inactive", { exact: true }).hover();
    await expect.poll(decoration).toBe(FG);

    await pointerAwayFrom(button);
    await expect.poll(decoration).toBe(BORDER_STRONG);
  });

  test("cuts the name, with its username, with an ellipsis where its place is too narrow, and keeps the labels within it", async () => {
    stubUsers();
    const longName = "Alexandra Konstantina Papadopoulou-Fictional";
    const { screen } = await renderScreen(
      <section aria-label="Narrow place" className="flex w-40 text-14">
        <UserButton
          user={{ ...ROBERT, full_name: longName, bot: true }}
          withUsername
        />
      </section>,
    );
    const place = boxOf(screen.getByRole("region", { name: "Narrow place" }));
    const button = screen.getByRole("button", {
      name: `${longName} @rlee Bot Inactive`,
      exact: true,
    });

    await expect.element(button).toBeVisible();
    const cut = cutterOf(button.getByText(longName, { exact: true }).element());
    expect(cut.scrollWidth).toBeGreaterThan(cut.clientWidth);
    expect(boxOf(button).right).toBeLessThanOrEqual(place.right);
    for (const label of ["Bot", "Inactive"]) {
      expect(
        boxOf(button.getByText(label, { exact: true })).right,
        label,
      ).toBeLessThanOrEqual(place.right);
    }
  });

  test.each([
    ["its avatar", undefined],
    ["its username", "@rlee"],
    ["its label", "Inactive"],
  ])(
    "opens the popover of the user with a click on %s, as the whole representation is the button",
    async (_, text) => {
      stubUsers();
      const { screen } = await renderUserButton(ROBERT, true);
      const button = screen.getByRole("button", {
        name: "Robert Lee @rlee Inactive",
        exact: true,
      });
      await expect.element(button).toBeVisible();
      // The avatar, 24 px, and 6 px of space before the name, within the
      // button, which holds the labels too.
      expect(
        boxOf(button.getByText("Robert Lee", { exact: true })).left -
          boxOf(button).left,
      ).toBe(30);
      expect(
        boxOf(button.getByText("Inactive", { exact: true })).right,
      ).toBeLessThanOrEqual(boxOf(button).right);

      await (text === undefined
        ? // The middle of the avatar, 24 px wide, at the start of the button.
          button.click({
            position: { x: 12, y: boxOf(button).height / 2 },
          })
        : button.getByText(text, { exact: true }).click());

      await expect
        .element(screen.getByRole("dialog", { name: "Robert Lee" }))
        .toHaveFocus();
    },
  );
});

describe("the popover of a user", () => {
  test.each([
    ["a click", "click"],
    ["Enter", "{Enter}"],
    ["Space", " "],
  ])(
    "opens with %s, below the button and aligned to its start, 320 px wide, takes the focus itself, and is named by the display name",
    async (_, way) => {
      stubUsers();
      const { screen } = await renderUserButton(ANA, true);
      const button = screen.getByRole("button", {
        name: "Ana Garcia @agarcia",
        exact: true,
      });
      await expect.element(button).toBeVisible();

      if (way === "click") {
        await button.click();
      } else {
        screen.getByRole("button", { name: "Before" }).element().focus();
        await userEvent.tab();
        await expect.element(button).toHaveFocus();
        // The focus ring on keyboard focus.
        const ring = getComputedStyle(button.element());
        expect([
          ring.outlineStyle,
          ring.outlineWidth,
          ring.outlineColor,
        ]).toEqual(["solid", "2px", FOCUS]);
        await userEvent.keyboard(way);
      }

      const popover = screen.getByRole("dialog", {
        name: "Ana Garcia",
        exact: true,
      });
      await expect.element(popover).toHaveFocus();
      const frame = boxOf(frameOf(popover));
      expect(frame.width).toBe(320);
      expect(frame.top - boxOf(button).bottom).toBeCloseTo(4, 0);
      expect(frame.left).toBeCloseTo(boxOf(button).left, 0);
    },
  );

  test("holds one link to the user's page, its only control, named by the display name, the username, and the labels, which Tab reaches", async () => {
    stubUsers();
    const { screen } = await renderUserButton({ ...BOT, active: false });

    const popover = await openPopover(
      screen,
      "Fictional Bot Bot Inactive",
      "Fictional Bot",
    );

    const link = popover.getByRole("link", {
      name: "Fictional Bot @fictional-bot Bot Inactive",
      exact: true,
    });
    await expect.element(link).toHaveAttribute("href", "/users/fictional-bot");
    expect(popover.getByRole("link").elements()).toHaveLength(1);
    expect(popover.getByRole("button").elements()).toHaveLength(0);
    // The avatar, the name, the username, and the labels, all in the link.
    expect(link.element().textContent).toBe(
      "Fictional Bot@fictional-bot Bot Inactive",
    );

    await userEvent.tab();

    await expect.element(link).toHaveFocus();
  });

  test("shows in the link the avatar and, 12 px after it, three lines centered on it: the name in text-16, weight 600, @ and the username in text-14, fg-muted, and the labels", async () => {
    stubUsers();
    const { screen } = await renderUserButton({ ...ROBERT, bot: true });

    const popover = await openPopover(
      screen,
      "Robert Lee Bot Inactive",
      "Robert Lee",
    );

    const link = boxOf(popover.getByRole("link"));
    const name = popover.getByText("Robert Lee", { exact: true });
    const username = popover.getByText("@rlee", { exact: true });
    const bot = popover.getByText("Bot", { exact: true });
    const inactive = popover.getByText("Inactive", { exact: true });
    // The avatar of 64 px at the start of the link, then 12 px of space.
    expect(boxOf(name).left - link.left).toBe(76);
    expect(boxOf(username).left).toBe(boxOf(name).left);
    expect(boxOf(bot).left).toBe(boxOf(name).left);
    // Each on a line of its own, in this order, the labels on one line.
    expect(boxOf(username).top).toBeGreaterThanOrEqual(boxOf(name).bottom);
    expect(boxOf(bot).top).toBeGreaterThanOrEqual(boxOf(username).bottom);
    expect(boxOf(inactive).top).toBe(boxOf(bot).top);
    expect(boxOf(inactive).left).toBeGreaterThan(boxOf(bot).right);
    // Centered on the avatar, which a screenshot of the link shows, 64 px
    // high, as the pixels of its middle column that differ from the surface:
    // the three lines, taller than the avatar, set the height of the link,
    // whose middle is theirs wherever the avatar is.
    const picture = await screenshot(popover.getByRole("link"));
    const covered = Array.from(
      { length: Math.round(picture.height) },
      (_, y) => y,
    ).filter((y) => picture.at(32, y) !== SURFACE);
    const avatarTop = covered[0]!;
    const avatarBottom = covered.at(-1)! + 1;
    expect(avatarBottom - avatarTop).toBe(64);
    expect(
      Math.abs(
        (boxOf(name).top + boxOf(bot).bottom) / 2 -
          (link.top + (avatarTop + avatarBottom) / 2),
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

  test("shows an active user's name in fg, and no line of labels for a user without them", async () => {
    stubUsers();
    const { screen } = await renderUserButton(ANA);

    const popover = await openPopover(screen, "Ana Garcia", "Ana Garcia");

    const link = popover.getByRole("link", {
      name: "Ana Garcia @agarcia",
      exact: true,
    });
    expect(link.element().textContent).toBe("Ana Garcia@agarcia");
    const name = popover.getByText("Ana Garcia", { exact: true });
    expect(getComputedStyle(name.element()).color).toBe(FG);
    const username = popover.getByText("@agarcia", { exact: true });
    // The two lines alone, centered on the avatar, as high as the link.
    expect(boxOf(link).height).toBe(64);
    expect(
      Math.abs(
        (boxOf(name).top + boxOf(username).bottom) / 2 - middleOf(boxOf(link)),
      ),
    ).toBeLessThanOrEqual(1);
  });

  test("shows a person's profile picture as the avatar, at the large size, 64 px", async () => {
    stubUsers();
    const { screen } = await renderUserButton({
      ...ANA,
      avatar_url: FICTIONAL_PICTURE,
    });

    const popover = await openPopover(screen, "Ana Garcia", "Ana Garcia");

    const picture = await screenshot(popover.getByRole("link"));
    expect(picture.height).toBe(64);
    // The picture, round, through the middle of its line, from its start to
    // its end, and the surface of the popover 12 px wide after it.
    for (const x of [4, 32, 60]) {
      expect(picture.at(x, 32), `at ${x}`).toBe(FICTIONAL_PICTURE_COLOR);
    }
    expect(picture.at(32, 4)).toBe(FICTIONAL_PICTURE_COLOR);
    expect(picture.at(32, 60)).toBe(FICTIONAL_PICTURE_COLOR);
    for (const x of [66, 74]) {
      expect(picture.at(x, 32), `at ${x}`).toBe(SURFACE);
    }
  });

  test("wraps a long name and username instead of cutting them, so that the popover shows them whole", async () => {
    stubUsers();
    const longName = "Alexandra Konstantina Papadopoulou-Fictional";
    const longUsername = "apapadopoulou-of-the-fictional-directory";
    const { screen } = await renderUserButton({
      ...ANA,
      full_name: longName,
      username: longUsername,
    });

    const popover = await openPopover(screen, longName, longName);

    const bounds = boxOf(popover.getByRole("link"));
    for (const [text, line] of [
      [longName, 24],
      [`@${longUsername}`, 20],
    ] as const) {
      const element = popover.getByText(text, { exact: true }).element();
      expect(element.scrollWidth, text).toBeLessThanOrEqual(
        element.clientWidth,
      );
      expect(boxOf(element).height, text).toBeGreaterThan(line);
      expect(boxOf(element).right, text).toBeLessThanOrEqual(bounds.right);
    }
  });

  test("underlines the name under the pointer and on keyboard focus of the link, which has the focus ring with a 6 px radius", async () => {
    stubUsers();
    const { screen } = await renderUserButton(ANA);
    const popover = await openPopover(screen, "Ana Garcia", "Ana Garcia");
    const link = popover.getByRole("link");
    const name = popover.getByText("Ana Garcia", { exact: true });
    const line = () => getComputedStyle(name.element()).textDecorationLine;
    await pointerAwayFrom(link);
    await expect.poll(line).toBe("none");

    await link.hover();
    await expect.poll(line).toBe("underline");

    await pointerAwayFrom(link);
    await expect.poll(line).toBe("none");
    await userEvent.tab();
    await expect.element(link).toHaveFocus();
    await expect.poll(line).toBe("underline");
    const ring = getComputedStyle(link.element());
    expect([
      ring.outlineStyle,
      ring.outlineWidth,
      ring.outlineColor,
      ring.borderTopLeftRadius,
    ]).toEqual(["solid", "2px", FOCUS, "6px"]);
  });

  test("leads to the user's page through the router", async () => {
    stubUsers();
    const { router, screen } = await renderUserButton(ANA);
    const popover = await openPopover(screen, "Ana Garcia", "Ana Garcia");

    await popover.getByRole("link").click();

    await expect
      .element(screen.getByRole("heading", { name: "Page of a user" }))
      .toBeVisible();
    expect(router.state.location.pathname).toBe("/users/agarcia");
  });

  test.each([
    ["Escape", () => userEvent.keyboard("{Escape}")],
    [
      "a click outside it",
      (screen: Screen) =>
        screen
          .getByRole("heading", { name: "Fictional screen" })
          .click({ force: true }),
    ],
  ])("closes with %s and returns the focus to the button", async (_, close) => {
    stubUsers();
    const { screen } = await renderUserButton(ANA);
    const popover = await openPopover(screen, "Ana Garcia", "Ana Garcia");

    await close(screen);

    await expect.element(popover).not.toBeInTheDocument();
    await expect
      .element(screen.getByRole("button", { name: "Ana Garcia", exact: true }))
      .toHaveFocus();
  });
});

describe("the roles in the popover of a user", () => {
  test("are read from Get User by the user's id as the popover opens, in the order of Sentinel, named as Sentinel names them, as a list of labels named Roles, 12 px below a border line 12 px below the link, without the email", async () => {
    const spy = stubUsers((id) =>
      directoryUserResponse({
        ...ANA,
        id,
        email: "ana.garcia@example.com",
        roles: ["vulnerability_analyst", "admin", "restricted_analyst"],
      }),
    );
    const { screen } = await renderUserButton(ANA);
    await expect
      .element(screen.getByRole("button", { name: "Ana Garcia", exact: true }))
      .toBeVisible();
    // Once React has run the effects of the render of the button, in which a
    // read would start.
    await nextFrames();
    expect(requestsTo(spy, entryPath(ANA))).toBe(0);

    const popover = await openPopover(screen, "Ana Garcia", "Ana Garcia");

    const roles = popover.getByRole("list", { name: "Roles" });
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
    const line = popover.getByRole("separator");
    const lineStyle = getComputedStyle(line.element());
    expect(lineStyle.borderTopColor).toBe(BORDER);
    expect(boxOf(line).top - boxOf(popover.getByRole("link")).bottom).toBe(12);
    expect(boxOf(roles).top - boxOf(line).bottom).toBe(12);
    expect(popover.element().textContent).not.toContain("example.com");
    expect(popover.getByRole("button").elements()).toHaveLength(0);
    expect(popover.getByRole("link").elements()).toHaveLength(1);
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
    const { screen } = await renderUserButton(ANA);

    const popover = await openPopover(screen, "Ana Garcia", "Ana Garcia");

    const roles = popover.getByRole("list", { name: "Roles" });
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
    const { screen } = await renderUserButton(ANA);

    const popover = await openPopover(screen, "Ana Garcia", "Ana Garcia");

    const absence = popover.getByText("No roles", { exact: true });
    await expect.element(absence).toBeVisible();
    expect(getComputedStyle(absence.element()).color).toBe(FG_MUTED);
  });

  test("show the loading indicator in their place until Get User arrives, while the popover shows the user", async () => {
    const response = later();
    stubUsers(() => response.promise);
    const { screen } = await renderUserButton(ANA);

    const popover = await openPopover(screen, "Ana Garcia", "Ana Garcia");

    await expect
      .element(popover.getByRole("progressbar", { name: "Loading" }))
      .toBeVisible();
    await expect.element(popover.getByRole("link")).toBeVisible();
    expect(popover.getByRole("status").element().textContent).toBe("");

    response.resolve(entryOf(ANA.id));

    await expect
      .element(popover.getByText("Vulnerability analyst", { exact: true }))
      .toBeVisible();
    expect(popover.getByRole("progressbar").elements()).toHaveLength(0);
  });

  test("say that they aren't available, in fg-muted, when Get User fails, in a status region of the popover, which announces it", async () => {
    stubUsers(() => errorResponse(500, "INTERNAL_ERROR"));
    const { screen } = await renderUserButton(ANA);

    const popover = await openPopover(screen, "Ana Garcia", "Ana Garcia");

    await expect
      .element(popover.getByRole("status"))
      .toHaveTextContent("The roles aren't available.");
    expect(
      getComputedStyle(
        popover.getByText("The roles aren't available.").element(),
      ).color,
    ).toBe(FG_MUTED);
    expect(popover.getByRole("progressbar").elements()).toHaveLength(0);
    await expect.element(popover.getByRole("link")).toBeVisible();
  });

  test("are read again each time the popover opens, without showing those of the earlier opening meanwhile", async () => {
    const second = later();
    let reads = 0;
    const spy = stubUsers((id) => {
      reads += 1;
      return reads === 1
        ? directoryUserResponse({ ...ANA, id, roles: ["admin"] })
        : second.promise;
    });
    const { screen } = await renderUserButton(ANA);
    let popover = await openPopover(screen, "Ana Garcia", "Ana Garcia");
    await expect
      .element(popover.getByText("Admin", { exact: true }))
      .toBeVisible();
    await userEvent.keyboard("{Escape}");
    await expect.element(popover).not.toBeInTheDocument();

    popover = await openPopover(screen, "Ana Garcia", "Ana Garcia");

    await expect
      .element(popover.getByRole("progressbar", { name: "Loading" }))
      .toBeVisible();
    expect(popover.getByText("Admin", { exact: true }).elements()).toHaveLength(
      0,
    );
    expect(requestsTo(spy, entryPath(ANA))).toBe(2);

    second.resolve(
      directoryUserResponse({ ...ANA, roles: ["restricted_analyst"] }),
    );

    await expect
      .element(popover.getByText("Restricted analyst", { exact: true }))
      .toBeVisible();
  });

  test("are read again after a failure when the popover opens again", async () => {
    let fail = true;
    stubUsers((id) =>
      fail ? errorResponse(404, "USER_NOT_FOUND") : entryOf(id),
    );
    const { screen } = await renderUserButton(ANA);
    let popover = await openPopover(screen, "Ana Garcia", "Ana Garcia");
    await expect
      .element(popover.getByRole("status"))
      .toHaveTextContent("The roles aren't available.");
    await userEvent.keyboard("{Escape}");
    await expect.element(popover).not.toBeInTheDocument();

    fail = false;
    popover = await openPopover(screen, "Ana Garcia", "Ana Garcia");

    await expect
      .element(popover.getByText("Vulnerability analyst", { exact: true }))
      .toBeVisible();
    expect(popover.getByRole("status").element().textContent).toBe("");
  });

  test("show the loading indicator, not the roles of an earlier read that the screen holds, until the read that this opening sent arrives", async () => {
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
        <UserButton user={ANA} />
      </>,
    );
    await expect
      .element(screen.getByText("Entry read", { exact: true }))
      .toBeVisible();

    const popover = await openPopover(screen, "Ana Garcia", "Ana Garcia");

    await expect
      .element(popover.getByRole("progressbar", { name: "Loading" }))
      .toBeVisible();
    expect(popover.getByText("Admin", { exact: true }).elements()).toHaveLength(
      0,
    );
    expect(requestsTo(spy, entryPath(ANA))).toBe(2);

    own.resolve(
      directoryUserResponse({ ...ANA, roles: ["restricted_analyst"] }),
    );

    await expect
      .element(popover.getByText("Restricted analyst", { exact: true }))
      .toBeVisible();
    expect(popover.getByRole("progressbar").elements()).toHaveLength(0);
  });

  test("say that they aren't available when the read that this opening sent fails, although the screen holds an earlier read", async () => {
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
        <UserButton user={ANA} />
      </>,
    );
    await expect
      .element(screen.getByText("Entry read", { exact: true }))
      .toBeVisible();

    const popover = await openPopover(screen, "Ana Garcia", "Ana Garcia");

    await expect
      .element(popover.getByRole("status"))
      .toHaveTextContent("The roles aren't available.");
    expect(popover.getByText("Admin", { exact: true }).elements()).toHaveLength(
      0,
    );
    expect(popover.getByRole("progressbar").elements()).toHaveLength(0);
    // The read of the opening, sent again twice after a 5xx, as every read
    // (docs/behaviors.md, Retries and Unconfirmed Changes).
    expect(requestsTo(spy, entryPath(ANA))).toBe(4);
  });

  test("are not read again while the popover is open, also when the tab returns to the foreground", async () => {
    const spy = stubUsers();
    const { screen } = await renderScreen(
      <>
        <OtherRead />
        <UserButton user={ANA} />
      </>,
    );
    await expect
      .element(screen.getByText("Read", { exact: true }))
      .toBeVisible();
    const popover = await openPopover(screen, "Ana Garcia", "Ana Garcia");
    await expect
      .element(popover.getByText("Vulnerability analyst", { exact: true }))
      .toBeVisible();

    // Once no read is in progress, which the return would join rather than
    // read again.
    await expect.poll(() => client.isFetching(), { interval: 0 }).toBe(0);
    focusManager.setFocused(false);
    focusManager.setFocused(true);

    // The other read is sent again, which shows that the return took effect.
    await expect.poll(() => requestsTo(spy, USERS)).toBe(2);
    expect(requestsTo(spy, entryPath(ANA))).toBe(1);
  });
});

describe("a user in the compact form", () => {
  test.each([
    ["a person", ANA, "Ana Garcia"],
    ["an inactive user", ROBERT, "Robert Lee (inactive)"],
    ["a bot account", BOT, "Fictional Bot (bot)"],
    [
      "an inactive bot account",
      { ...BOT, active: false },
      "Fictional Bot (bot) (inactive)",
    ],
  ])(
    "is the avatar of %s alone, a button of its size named in the compact form",
    async (_, user: UserFields, name) => {
      stubUsers();
      const { screen } = await renderScreen(
        <UserAvatarButton user={user} size="medium" />,
      );

      const button = screen.getByRole("button", { name, exact: true });
      await expect.element(button).toBeVisible();
      expect(button.element().textContent).toBe("");
      expect([boxOf(button).width, boxOf(button).height]).toEqual([32, 32]);
    },
  );

  test("shows its name in a tooltip on keyboard focus, with the focus ring following the shape of the avatar, round for a person and square for a bot account", async () => {
    stubUsers();
    const { screen } = await renderScreen(
      <span className="flex gap-1.5">
        <UserAvatarButton user={ROBERT} size="small" />
        <UserAvatarButton user={BOT} size="small" />
      </span>,
    );
    const person = screen.getByRole("button", {
      name: "Robert Lee (inactive)",
      exact: true,
    });
    const bot = screen.getByRole("button", {
      name: "Fictional Bot (bot)",
      exact: true,
    });
    screen.getByRole("button", { name: "Before" }).element().focus();

    await userEvent.tab();

    await expect.element(person).toHaveFocus();
    await expect
      .element(screen.getByRole("tooltip"))
      .toHaveTextContent("Robert Lee (inactive)");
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

    await userEvent.tab();

    await expect.element(bot).toHaveFocus();
    await expect
      .element(screen.getByRole("tooltip"))
      .toHaveTextContent("Fictional Bot (bot)");
  });

  test.each([
    ["a click", "click"],
    ["Enter", "{Enter}"],
  ])(
    "opens the popover of the user with %s, and returns the focus to the avatar on Escape",
    async (_, way) => {
      stubUsers();
      const { screen } = await renderScreen(
        <UserAvatarButton user={BOT} size="medium" />,
      );
      const button = screen.getByRole("button", {
        name: "Fictional Bot (bot)",
        exact: true,
      });
      await expect.element(button).toBeVisible();

      if (way === "click") {
        await button.click();
      } else {
        screen.getByRole("button", { name: "Before" }).element().focus();
        await userEvent.tab();
        await expect.element(button).toHaveFocus();
        await userEvent.keyboard(way);
      }

      const popover = screen.getByRole("dialog", {
        name: "Fictional Bot",
        exact: true,
      });
      await expect.element(popover).toHaveFocus();
      await expect
        .element(
          popover.getByRole("link", {
            name: "Fictional Bot @fictional-bot Bot",
            exact: true,
          }),
        )
        .toHaveAttribute("href", "/users/fictional-bot");
      await expect
        .element(popover.getByText("Vulnerability analyst", { exact: true }))
        .toBeVisible();

      await userEvent.keyboard("{Escape}");

      await expect.element(popover).not.toBeInTheDocument();
      await expect.element(button).toHaveFocus();
    },
  );
});

// Opens a fictional popover that holds a user, as Maintainers does, with its
// button, then the popover of the user over it.
async function openHolder() {
  stubUsers();
  const { screen } = await renderScreen(
    <DialogTrigger>
      <Button>Holders</Button>
      <InfoPopover width="narrow">
        <PopoverTitle>Holders</PopoverTitle>
        <UserButton user={ANA} size="medium" withUsername />
      </InfoPopover>
    </DialogTrigger>,
  );
  await screen.getByRole("button", { name: "Holders", exact: true }).click();
  const holder = screen.getByRole("dialog", { name: "Holders", exact: true });
  await expect.element(holder).toHaveFocus();
  const user = holder.getByRole("button", {
    name: "Ana Garcia @agarcia",
    exact: true,
  });
  await user.click();
  const popover = screen.getByRole("dialog", {
    name: "Ana Garcia",
    exact: true,
  });
  await expect.element(popover).toHaveFocus();
  return { screen, holder, user, popover };
}

describe("a user within another popover", () => {
  test("opens the popover of the user over it, which Escape closes alone, the focus returning to the user", async () => {
    const { screen, holder, user, popover } = await openHolder();

    await userEvent.keyboard("{Escape}");

    await expect.element(popover).not.toBeInTheDocument();
    await expect.element(user).toHaveFocus();
    await expect.element(holder).toBeVisible();

    await userEvent.keyboard("{Escape}");

    await expect.element(holder).not.toBeInTheDocument();
    await expect
      .element(screen.getByRole("button", { name: "Holders", exact: true }))
      .toHaveFocus();
  });

  test("closes the popover of the user alone with a click outside it within the other popover, the focus returning to the user", async () => {
    const { holder, user, popover } = await openHolder();

    await holder.getByRole("heading", { name: "Holders" }).click({
      force: true,
    });

    await expect.element(popover).not.toBeInTheDocument();
    await expect.element(user).toHaveFocus();
    await expect.element(holder).toBeVisible();
  });
});
