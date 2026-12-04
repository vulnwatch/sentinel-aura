import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import "../styles.css";
import { createQueryClient } from "../query-client";
import {
  directoryUserResponse,
  errorResponse,
  FICTIONAL_PICTURE,
  FICTIONAL_PICTURE_COLOR,
  stubApi,
} from "../test-api";
import { screenshot } from "../test-screenshot";
import { RouterLinks } from "./router-links";
import type { UserFields } from "./user";
import { UserGroup } from "./user-group";
import { PREVIEW_DELAY_MS } from "./user-preview";

// A group of users (docs/design-system.md, Representation of a User), in the
// light theme.

let client: QueryClient;

beforeEach(() => {
  client = createQueryClient();
});

afterEach(async () => {
  // The clock of the page, after a test that failed on a fake clock.
  vi.useRealTimers();
  // Before the responses go, so that the group reads nothing more.
  await cleanup();
  client.clear();
  vi.restoreAllMocks();
});

const PERSON: UserFields = {
  id: "00000000-0000-0000-0000-000000000004",
  username: "dbrown",
  full_name: "Dave Brown",
  active: true,
  bot: false,
  avatar_url: null,
};
const INACTIVE: UserFields = {
  id: "00000000-0000-0000-0000-000000000005",
  username: "ghill",
  full_name: null,
  active: false,
  bot: false,
  avatar_url: null,
};
const BOT: UserFields = {
  id: "00000000-0000-0000-0000-000000000006",
  username: "fictional-bot",
  full_name: "Fictional Bot",
  active: false,
  bot: true,
  avatar_url: null,
};

// Renders the group between two buttons, with the router of the links and
// the user's page, waits until it shows, and answers Get User, which the
// preview of a user sends, with the entry of the inactive user.
async function renderGroup(users: UserFields[]) {
  stubApi(({ path }) =>
    path === `/api/v1/users/${INACTIVE.id}`
      ? directoryUserResponse({
          ...INACTIVE,
          email: "ghill@example.com",
          roles: ["restricted_analyst"],
        })
      : errorResponse(404, "RESOURCE_NOT_FOUND"),
  );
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
      <div className="p-8">
        <button type="button">Before</button>
        <h2 id="group-heading">Participants</h2>
        <UserGroup users={users} labelledBy="group-heading" />
        <button type="button">After</button>
      </div>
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
    .element(screen.getByRole("toolbar", { name: "Participants" }))
    .toBeVisible();
  return { router, screen };
}

type Screen = Awaited<ReturnType<typeof renderGroup>>["screen"];

// The users of the group, each a link to the user's page.
function usersOf(screen: Screen) {
  return screen
    .getByRole("toolbar", { name: "Participants" })
    .getByRole("link");
}

test("is a list in a toolbar named by its heading, each user its avatar, a link to the user's page named in the compact form", async () => {
  const { screen } = await renderGroup([PERSON, INACTIVE, BOT]);

  const group = screen.getByRole("toolbar", { name: "Participants" });
  await expect.element(group.getByRole("list")).toBeVisible();
  expect(
    usersOf(screen)
      .elements()
      .map((element) => [
        element.getAttribute("aria-label"),
        element.getAttribute("href"),
      ]),
  ).toEqual([
    ["Dave Brown", "/users/dbrown"],
    ["ghill (inactive)", "/users/ghill"],
    ["Fictional Bot (bot) (inactive)", "/users/fictional-bot"],
  ]);
  // The avatar alone, without the name.
  expect(
    usersOf(screen)
      .elements()
      .map((element) => element.textContent),
  ).toEqual(["", "", ""]);
});

test("shows every user at the medium size, 6 px apart, a person round and a bot account square", async () => {
  const { screen } = await renderGroup([PERSON, BOT]);

  const [person, bot] = usersOf(screen).elements();
  const first = person!.getBoundingClientRect();
  const second = bot!.getBoundingClientRect();
  expect([first.width, first.height]).toEqual([32, 32]);
  expect(second.left - first.right).toBe(6);
  // Round, a radius of at least half its size, and square with rounded
  // corners, 20 % of its size.
  expect(getComputedStyle(bot!).borderTopLeftRadius).toBe("20%");
  expect(
    Number.parseFloat(getComputedStyle(person!).borderTopLeftRadius),
  ).toBeGreaterThanOrEqual(16);
});

test("shows a person's profile picture as the avatar of the user, named in the compact form", async () => {
  const { screen } = await renderGroup([
    { ...PERSON, avatar_url: FICTIONAL_PICTURE },
  ]);
  const avatar = screen.getByRole("link", {
    name: "Dave Brown",
    exact: true,
  });

  expect((await screenshot(avatar)).at(16, 16)).toBe(FICTIONAL_PICTURE_COLOR);
});

test("is one stop of the Tab key, the arrow keys moving from user to user, and shows the preview of the user with the focus after the delay", async () => {
  const { screen } = await renderGroup([PERSON, INACTIVE, BOT]);
  const [person, inactive, bot] = usersOf(screen).all();
  screen.getByRole("button", { name: "Before" }).element().focus();
  // The delay of the preview passes on a fake clock that the test moves,
  // and the read of the preview on the clock of the page.
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });

  await userEvent.tab();
  await expect.element(person!).toHaveFocus();
  await userEvent.keyboard("{ArrowRight}");
  await expect.element(inactive!).toHaveFocus();
  vi.advanceTimersByTime(PREVIEW_DELAY_MS);
  vi.useRealTimers();
  const preview = page.getByRole("dialog", { name: "ghill", exact: true });
  await expect
    .element(preview.getByText("Restricted analyst", { exact: true }))
    .toBeVisible();
  await expect.element(inactive!).toHaveFocus();
  await userEvent.keyboard("{ArrowRight}");
  await expect.element(bot!).toHaveFocus();
  await userEvent.keyboard("{ArrowLeft}");
  await expect.element(inactive!).toHaveFocus();

  await userEvent.tab();
  await expect
    .element(screen.getByRole("button", { name: "After" }))
    .toHaveFocus();
  await userEvent.tab({ shift: true });
  await expect.element(inactive!).toHaveFocus();
  await userEvent.tab({ shift: true });
  await expect
    .element(screen.getByRole("button", { name: "Before" }))
    .toHaveFocus();
});

test("shows under the pointer the preview of a user, which shows the name, in place of a tooltip", async () => {
  const { screen } = await renderGroup([PERSON]);
  // React Aria shows a preview on hover only once the user works with a
  // pointer, as a click shows.
  await screen.getByRole("button", { name: "Before" }).click();
  const avatar = screen.getByRole("link", {
    name: "Dave Brown",
    exact: true,
  });
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });

  await avatar.hover();
  vi.advanceTimersByTime(PREVIEW_DELAY_MS);

  const preview = page.getByRole("dialog", { name: "Dave Brown", exact: true });
  await expect
    .element(preview.getByText("Dave Brown", { exact: true }))
    .toBeVisible();
  expect(page.getByRole("tooltip").query()).toBeNull();
  // The pointer leaves, so that it rests on no element of a later test.
  await userEvent.unhover(avatar);
});

test("leads to the page of the user who has the focus with Enter", async () => {
  const { router, screen } = await renderGroup([PERSON, INACTIVE, BOT]);
  screen.getByRole("button", { name: "Before" }).element().focus();
  // On a fake clock, so that the delay of the preview that the focus starts
  // does not outlive the group.
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  await userEvent.tab();
  await userEvent.keyboard("{ArrowRight}");
  await expect
    .element(screen.getByRole("link", { name: "ghill (inactive)" }))
    .toHaveFocus();

  await userEvent.keyboard("{Enter}");

  await expect
    .element(screen.getByRole("heading", { name: "Page of a user" }))
    .toBeVisible();
  expect(router.state.location.pathname).toBe("/users/ghill");
});
