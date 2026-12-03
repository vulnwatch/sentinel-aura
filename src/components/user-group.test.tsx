import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { userEvent } from "vitest/browser";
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
import type { UserFields } from "./user";
import { UserGroup } from "./user-group";

// A group of users (docs/design-system.md, Representation of a User), in the
// light theme.

let client: QueryClient;

beforeEach(() => {
  client = createQueryClient();
});

afterEach(async () => {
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

// Renders the group between two buttons, and answers Get User, which the
// popover of a user sends, with the entry of the inactive user.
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
  return render(
    <QueryClientProvider client={client}>
      <div className="p-8">
        <button type="button">Before</button>
        <h2 id="group-heading">Participants</h2>
        <UserGroup users={users} labelledBy="group-heading" />
        <button type="button">After</button>
      </div>
    </QueryClientProvider>,
  );
}

type Screen = Awaited<ReturnType<typeof renderGroup>>;

// The users of the group, each the button of the popover of the user.
function usersOf(screen: Screen) {
  return screen
    .getByRole("toolbar", { name: "Participants" })
    .getByRole("button");
}

test("is a list in a toolbar named by its heading, each user its avatar, a button named in the compact form", async () => {
  const screen = await renderGroup([PERSON, INACTIVE, BOT]);

  const group = screen.getByRole("toolbar", { name: "Participants" });
  await expect.element(group.getByRole("list")).toBeVisible();
  expect(
    usersOf(screen)
      .elements()
      .map((element) => element.getAttribute("aria-label")),
  ).toEqual([
    "Dave Brown",
    "ghill (inactive)",
    "Fictional Bot (bot) (inactive)",
  ]);
  // The avatar alone, without the name.
  expect(
    usersOf(screen)
      .elements()
      .map((element) => element.textContent),
  ).toEqual(["", "", ""]);
});

test("shows every user at the medium size, 6 px apart, a person round and a bot account square", async () => {
  const screen = await renderGroup([PERSON, BOT]);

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
  const screen = await renderGroup([
    { ...PERSON, avatar_url: FICTIONAL_PICTURE },
  ]);
  const avatar = screen.getByRole("button", {
    name: "Dave Brown",
    exact: true,
  });

  expect((await screenshot(avatar)).at(16, 16)).toBe(FICTIONAL_PICTURE_COLOR);
});

test("is one stop of the Tab key, the arrow keys moving from user to user, and shows the name of the user with the focus", async () => {
  const screen = await renderGroup([PERSON, INACTIVE, BOT]);
  const [person, inactive, bot] = usersOf(screen).all();
  screen.getByRole("button", { name: "Before" }).element().focus();

  await userEvent.tab();
  await expect.element(person!).toHaveFocus();
  await userEvent.keyboard("{ArrowRight}");
  await expect.element(inactive!).toHaveFocus();
  await expect
    .element(screen.getByRole("tooltip"))
    .toHaveTextContent("ghill (inactive)");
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

test("shows the name of a user under the pointer", async () => {
  const screen = await renderGroup([PERSON]);
  // React Aria shows a tooltip on hover only once the user works with a
  // pointer, as a click shows.
  await screen.getByRole("button", { name: "Before" }).click();

  const avatar = screen.getByRole("button", {
    name: "Dave Brown",
    exact: true,
  });
  await avatar.hover();

  await expect
    .element(screen.getByRole("tooltip"))
    .toHaveTextContent("Dave Brown");
  // The pointer leaves, so that it rests on no element of a later test.
  await userEvent.unhover(avatar);
});

test.each([
  ["Enter", "{Enter}"],
  ["Space", " "],
])(
  "opens the popover of the user who has the focus with %s, and returns the focus to the user on Escape",
  async (_, key) => {
    const screen = await renderGroup([PERSON, INACTIVE, BOT]);
    const inactive = screen.getByRole("button", {
      name: "ghill (inactive)",
      exact: true,
    });
    screen.getByRole("button", { name: "Before" }).element().focus();
    await userEvent.tab();
    await userEvent.keyboard("{ArrowRight}");
    await expect.element(inactive).toHaveFocus();

    await userEvent.keyboard(key);

    const popover = screen.getByRole("dialog", { name: "ghill", exact: true });
    await expect.element(popover).toHaveFocus();
    await expect
      .element(
        popover.getByRole("link", {
          name: "ghill @ghill Inactive",
          exact: true,
        }),
      )
      .toBeVisible();
    await expect
      .element(popover.getByText("Restricted analyst", { exact: true }))
      .toBeVisible();

    await userEvent.keyboard("{Escape}");

    await expect.element(popover).not.toBeInTheDocument();
    await expect.element(inactive).toHaveFocus();
  },
);
