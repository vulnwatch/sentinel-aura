import { describe, expect, test, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import "../../styles.css";
import type { UserDirectoryResponse } from "../../api/generated/model";
import { SEARCH_DELAY_MS } from "../../components/search-combobox";
import {
  errorResponse,
  FICTIONAL_ACTORS,
  fictionalDirectoryUser,
  jsonResponse,
  urlOf,
  type stubApi,
} from "../../test-api";
import { nextFrames } from "../../test-frames";
import {
  ALL_PAGE,
  ANALYST,
  ASSIGNEES,
  assigneesPage,
  client,
  EMBARGO_ANALYST,
  later,
  openFilters,
  returnToForeground,
  prepareEachTest,
  queriesOf,
  renderApp,
  type Screen,
  stubTickets,
} from "./test-support";

// The assignee filter of the Ticket list (src/routes/tickets/assignee-filter.tsx;
// docs/screens/ticket-list.md, Content), which offers the users of List
// Ticket Assignees (Sentinel docs/features/tickets/tickets.md, List Ticket
// Assignees), at the browser's default text size, in the light theme.

prepareEachTest();

// The users of the default response of List Ticket Assignees, by username:
// Ana Garcia; Alice Smith, the signed-in analyst; a bot account; and an
// inactive user.
const [ANA, , BOT, ROBERT] = FICTIONAL_ACTORS;
const ALICE_ID = ANALYST.data.id;

// fg-muted and border in the light theme.
const FG_MUTED = "rgb(89, 99, 110)";
const BORDER = "rgb(216, 222, 228)";

// The options of the default response, as assistive technologies name them.
const OPTIONS = [
  "Any assignee",
  "Unassigned",
  "Ana Garcia @agarcia",
  "Alice Smith You @asmith",
  "Fictional Bot Bot @fictional-bot",
  "Robert Lee Inactive @rlee",
];

// Get User's response for a user of the dataset of the tests.
function directoryUser(
  user: (typeof FICTIONAL_ACTORS)[number] | undefined,
): Response {
  if (user === undefined) {
    throw new Error("No such user");
  }
  const body: UserDirectoryResponse = {
    data: fictionalDirectoryUser({
      ...user,
      email: `${user.username}@example.com`,
    }),
  };
  return jsonResponse(200, body);
}

// The field of the assignee filter in the popover of the filters.
function fieldOf(screen: Screen) {
  return screen
    .getByRole("dialog", { name: "Filters" })
    .getByRole("button", { name: /Assignee$/ });
}

function menuOf(screen: Screen) {
  return screen.getByRole("listbox", { name: "Users Assignee" });
}

function searchOf(screen: Screen) {
  return screen.getByRole("searchbox", { name: "Search users" });
}

// The names of the options of the menu, in their order.
function optionNames(screen: Screen): string[] {
  return menuOf(screen)
    .getByRole("option")
    .elements()
    .map((option) => option.textContent);
}

// The reads of List Ticket Assignees, as their queries.
function assigneeReads(spy: ReturnType<typeof stubApi>): string[] {
  return spy.mock.calls
    .map(([input]) => urlOf(input))
    .filter((url) => url.pathname === ASSIGNEES)
    .map((url) => url.search.slice(1));
}

// The reads of Get User, as their paths, without the read of the signed-in
// user.
function userReads(spy: ReturnType<typeof stubApi>): string[] {
  return spy.mock.calls
    .map(([input]) => urlOf(input).pathname)
    .filter(
      (path) =>
        path.startsWith("/api/v1/users/") && path !== "/api/v1/users/me",
    );
}

// Opens the popover of the filters and the menu of the assignee filter,
// and waits until its search field holds the focus.
async function openMenu(screen: Screen) {
  await openFilters(screen);
  await fieldOf(screen).click();
  await expect.element(searchOf(screen)).toHaveFocus();
}

describe("the assignee filter", () => {
  test.each([
    ["All", ""],
    ["Analysis", "?view=analysis"],
    ["Analyzed", "?view=analyzed"],
    ["Embargo", "?view=embargo"],
  ])(
    "comes first in the filters of %s, shows Any assignee without reading a user, and takes the focus",
    async (_, search) => {
      const { spy } = stubTickets({ user: EMBARGO_ANALYST });
      const { screen } = await renderApp(`/tickets${search}`);

      await openFilters(screen);

      await expect
        .element(fieldOf(screen))
        .toHaveAccessibleName("Any assignee Assignee");
      await expect.element(fieldOf(screen)).toHaveFocus();
      await nextFrames();
      expect(userReads(spy)).toEqual([]);
    },
  );

  test.each([
    ["New", "?view=new"],
    ["Unassigned", "?view=unassigned"],
    ["Assigned to me", "?view=assigned-to-me"],
  ])(
    "is not among the filters of %s, whose assignee the view fixes or has none",
    async (_, search) => {
      const { spy } = stubTickets();
      const { screen } = await renderApp(`/tickets${search}`);

      const dialog = await openFilters(screen);

      await expect
        .element(dialog.getByRole("group", { name: "Severity" }))
        .toBeVisible();
      // No select among the fields: the one button is Clear filters, which
      // ends the popover.
      expect(dialog.getByRole("button").elements()).toEqual([
        dialog.getByRole("button", { name: "Clear filters" }).element(),
      ]);
      expect(assigneeReads(spy)).toEqual([]);
    },
  );

  test("reads the assignees as its menu opens, and lists Any assignee, Unassigned, then the users by username, with their labels, the signed-in user with You", async () => {
    const { spy } = stubTickets();
    const { screen } = await renderApp("/tickets");
    await openFilters(screen);
    await nextFrames();
    expect(assigneeReads(spy)).toEqual([]);

    await fieldOf(screen).click();

    await expect
      .poll(() => optionNames(screen))
      .toEqual([
        "Any assignee",
        "Unassigned",
        "Ana Garcia @agarcia",
        "Alice Smith You @asmith",
        "Fictional Bot Bot @fictional-bot",
        "Robert Lee Inactive @rlee",
      ]);
    for (const name of OPTIONS) {
      await expect
        .element(menuOf(screen).getByRole("option", { name, exact: true }))
        .toBeVisible();
    }
    expect(assigneeReads(spy)).toEqual(["per_page=20"]);
    await expect.element(searchOf(screen)).toHaveFocus();
    await expect.element(searchOf(screen)).toHaveAttribute("maxlength", "500");
    // Any assignee applies, and it and Unassigned stand apart from the users
    // by a border line, as a group of options.
    await expect
      .element(menuOf(screen).getByRole("option", { name: "Any assignee" }))
      .toHaveAttribute("aria-selected", "true");
    const groups = menuOf(screen).getByRole("group");
    expect(groups.elements()).toHaveLength(2);
    expect(
      groups
        .first()
        .getByRole("option")
        .elements()
        .map((option) => option.textContent),
    ).toEqual(["Any assignee", "Unassigned"]);
    const line = getComputedStyle(groups.first().element());
    expect([
      line.borderBottomWidth,
      line.borderBottomStyle,
      line.borderBottomColor,
    ]).toEqual(["1px", "solid", BORDER]);
  });

  test("says how many more users there are, keeps them for 1 character, and reads those that match from 2 once the user stops typing, without Any assignee and Unassigned", async () => {
    const { spy } = stubTickets({
      assignees: (query) =>
        query.get("search") === "ro"
          ? assigneesPage([ROBERT!])
          : query.get("search") === "zz"
            ? assigneesPage([])
            : assigneesPage(FICTIONAL_ACTORS, { total: 63 }),
    });
    const { screen } = await renderApp("/tickets");
    await openMenu(screen);
    await expect
      .element(
        screen.getByText("The first 4 of 63 users. Type to find the others."),
      )
      .toBeVisible();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });

    await userEvent.keyboard("r");
    vi.advanceTimersByTime(SEARCH_DELAY_MS);
    await nextFrames();
    expect(assigneeReads(spy)).toEqual(["per_page=20"]);
    // A term hides the values that are not users.
    expect(optionNames(screen)).toHaveLength(4);

    await userEvent.keyboard("o");
    vi.advanceTimersByTime(SEARCH_DELAY_MS - 1);
    await nextFrames();
    expect(assigneeReads(spy)).toEqual(["per_page=20"]);
    vi.advanceTimersByTime(1);
    vi.useRealTimers();

    await expect
      .poll(() => optionNames(screen))
      .toEqual(["Robert Lee Inactive @rlee"]);
    expect(assigneeReads(spy)).toEqual([
      "per_page=20",
      "search=ro&per_page=20",
    ]);

    await userEvent.fill(searchOf(screen), "zz");
    await expect.element(screen.getByText("No users match.")).toBeVisible();
  });

  test("shows the loading indicator while the assignees load, and why they couldn't be read, with Any assignee and Unassigned", async () => {
    const response = later();
    stubTickets({ assignees: () => response.promise });
    const { screen } = await renderApp("/tickets");
    await openMenu(screen);

    await expect
      .element(menuOf(screen).getByRole("option", { name: "Unassigned" }))
      .toBeVisible();
    await expect
      .element(screen.getByRole("progressbar", { name: "Loading" }))
      .toBeVisible();
    response.resolve(errorResponse(403, "AUTH_INSUFFICIENT_PERMISSION"));

    await expect
      .element(screen.getByText("You don't have permission to do this."))
      .toBeVisible();
    expect(optionNames(screen)).toEqual(["Any assignee", "Unassigned"]);
  });

  test("applies a user at once, at the first page, as a new entry of the browser history, and shows them in the field from Get User", async () => {
    const { spy } = stubTickets({
      directoryUser: (user) =>
        directoryUser(FICTIONAL_ACTORS.find(({ id }) => id === user)),
    });
    const { router, screen } = await renderApp("/tickets?page=2");
    await openMenu(screen);

    await menuOf(screen)
      .getByRole("option", { name: "Robert Lee Inactive @rlee" })
      .click();

    await expect
      .poll(() => router.state.location.href)
      .toBe(`/tickets?assignee=${ROBERT?.id}`);
    expect(router.history.length).toBe(2);
    await expect
      .poll(() => queriesOf(spy, "list").at(-1))
      .toBe(`assignee=${ROBERT?.id}&${ALL_PAGE}`);
    await expect.element(menuOf(screen)).not.toBeInTheDocument();
    await expect
      .element(fieldOf(screen))
      .toHaveAccessibleName("Robert Lee @rlee Inactive Assignee");
    await expect.element(fieldOf(screen)).toHaveFocus();
    await expect
      .element(screen.getByRole("button", { name: "Filters 1 applied" }))
      .toBeInTheDocument();
  });

  test("applies Unassigned, removes the filter with Any assignee, and changes nothing when the value that applies is chosen", async () => {
    const { spy } = stubTickets();
    const { router, screen } = await renderApp("/tickets");
    await openMenu(screen);

    await menuOf(screen).getByRole("option", { name: "Unassigned" }).click();

    await expect
      .poll(() => router.state.location.href)
      .toBe("/tickets?assignee=none");
    await expect
      .poll(() => queriesOf(spy, "list").at(-1))
      .toBe(`assignee=none&${ALL_PAGE}`);
    await expect
      .element(fieldOf(screen))
      .toHaveAccessibleName("Unassigned Assignee");

    await fieldOf(screen).click();
    await menuOf(screen).getByRole("option", { name: "Unassigned" }).click();
    await expect.element(menuOf(screen)).not.toBeInTheDocument();
    await nextFrames();
    expect(router.history.length).toBe(2);

    await fieldOf(screen).click();
    await menuOf(screen).getByRole("option", { name: "Any assignee" }).click();

    await expect.poll(() => router.state.location.href).toBe("/tickets");
    expect(router.history.length).toBe(3);
    await expect
      .element(screen.getByRole("button", { name: "Filters", exact: true }))
      .toBeInTheDocument();
  });

  test("chooses with the arrow keys and Enter from the search field, not with Enter alone as the users of a term arrive, and Escape empties the field, then closes the menu, whose field is empty when it opens again, also after a choice with a term", async () => {
    const { spy } = stubTickets({
      assignees: (query) =>
        assigneesPage(
          query.get("search") === "ro" ? [ROBERT!] : FICTIONAL_ACTORS,
        ),
    });
    const { router, screen } = await renderApp("/tickets");
    await openMenu(screen);
    await expect
      .element(
        menuOf(screen).getByRole("option", { name: "Ana Garcia @agarcia" }),
      )
      .toBeVisible();

    await userEvent.fill(searchOf(screen), "a");
    await userEvent.keyboard("{Escape}");
    await expect.element(searchOf(screen)).toHaveValue("");
    await expect.element(menuOf(screen)).toBeVisible();

    await userEvent.keyboard("{Escape}");
    await expect.element(menuOf(screen)).not.toBeInTheDocument();
    await expect.element(fieldOf(screen)).toHaveFocus();
    // The popover of the filters stays.
    await expect
      .element(screen.getByRole("dialog", { name: "Filters" }))
      .toBeVisible();

    await userEvent.keyboard("{Enter}");
    await expect.element(searchOf(screen)).toHaveFocus();
    await expect
      .element(
        menuOf(screen).getByRole("option", { name: "Ana Garcia @agarcia" }),
      )
      .toBeVisible();
    await userEvent.keyboard("{ArrowDown}{ArrowDown}{Enter}");

    await expect
      .poll(() => router.state.location.href)
      .toBe(`/tickets?assignee=${ANA?.id}`);

    await expect.element(fieldOf(screen)).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    await expect.element(searchOf(screen)).toHaveFocus();
    await userEvent.keyboard("ro");
    await expect
      .poll(() => optionNames(screen))
      .toEqual(["Robert Lee Inactive @rlee"]);
    // Once React Aria has followed the users of the term.
    await nextFrames();
    await userEvent.keyboard("{Enter}");
    await nextFrames();
    expect(router.state.location.href).toBe(`/tickets?assignee=${ANA?.id}`);
    await expect.element(menuOf(screen)).toBeVisible();
    // Before the clock stops, no read is in progress and the screen has the
    // outcome of each.
    await expect.poll(() => client.isFetching(), { interval: 0 }).toBe(0);
    await new Promise((resolve) => {
      setTimeout(resolve, 0);
    });
    // The clock of the pause of a term, which stays where it is from the
    // close of the menu to its next read, whatever the real time between
    // them: the keyboard leaves it as it is, and the checks retry with an
    // interval of 0.
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });

    await userEvent.keyboard("{ArrowDown}{Enter}");
    await expect
      .poll(() => router.state.location.href, { interval: 0 })
      .toBe(`/tickets?assignee=${ROBERT?.id}`);
    await expect.poll(() => menuOf(screen).query(), { interval: 0 }).toBeNull();
    await expect
      .poll(() => fieldOf(screen).element(), { interval: 0 })
      .toHaveFocus();
    const before = assigneeReads(spy).length;

    // Before the pause of a term has passed: the menu searches no earlier
    // term.
    await userEvent.keyboard("{Enter}");
    await expect
      .poll(() => assigneeReads(spy).slice(before), { interval: 0 })
      .toEqual(["per_page=20"]);
    // Once the reads have ended, the tasks due now in which TanStack Query
    // gives the screen their outcomes run, which the return to the clock of
    // the page would otherwise drop.
    await expect.poll(() => client.isFetching(), { interval: 0 }).toBe(0);
    vi.advanceTimersByTime(0);
    vi.useRealTimers();
    await expect.element(searchOf(screen)).toHaveFocus();
    await expect.element(searchOf(screen)).toHaveValue("");
    await expect
      .element(menuOf(screen).getByRole("option", { name: "Any assignee" }))
      .toBeVisible();
    await expect
      .poll(() => optionNames(screen))
      .toEqual([
        "Any assignee",
        "Unassigned",
        "Ana Garcia @agarcia",
        "Alice Smith You @asmith",
        "Fictional Bot Bot @fictional-bot",
        "Robert Lee Inactive @rlee",
      ]);
    expect(
      assigneeReads(spy).filter((query) => query.startsWith("search=")),
    ).toEqual(["search=ro&per_page=20"]);
  });

  test("shows the user that the URL names, from Get User, the loading indicator while it loads, and applies the filter meanwhile", async () => {
    const user = later();
    const { spy } = stubTickets({ directoryUser: () => user.promise });
    const { screen } = await renderApp(`/tickets?assignee=${ALICE_ID}`);
    await expect
      .poll(() => queriesOf(spy, "list"))
      .toEqual([`assignee=${ALICE_ID}&${ALL_PAGE}`]);

    await openFilters(screen);

    await expect
      .element(fieldOf(screen).getByRole("progressbar", { name: "Loading" }))
      .toBeVisible();
    const alice: UserDirectoryResponse = {
      data: fictionalDirectoryUser({
        id: ALICE_ID,
        username: "asmith",
        full_name: "Alice Smith",
      }),
    };
    user.resolve(jsonResponse(200, alice));
    await expect
      .element(fieldOf(screen))
      .toHaveAccessibleName("Alice Smith @asmith You Assignee");
    expect(userReads(spy)).toEqual([`/api/v1/users/${ALICE_ID}`]);
  });

  test("shows the user that applies on one line, in a narrow window, cutting only the name with its username and keeping You whole before chevron-down", async () => {
    await page.viewport(320, 640);
    const name = "Alexandra Konstantina Papadopoulou-Fictional";
    const alice: UserDirectoryResponse = {
      data: fictionalDirectoryUser({
        id: ALICE_ID,
        username: "asmith",
        full_name: name,
      }),
    };
    stubTickets({ directoryUser: () => jsonResponse(200, alice) });
    const { screen } = await renderApp(`/tickets?assignee=${ALICE_ID}`);

    await openFilters(screen);

    const field = fieldOf(screen);
    await expect
      .element(field)
      .toHaveAccessibleName(`${name} @asmith You Assignee`);
    const box = field.element().getBoundingClientRect();
    const shown = field.getByText(`${name} @asmith`).element();
    expect(getComputedStyle(shown).textOverflow).toBe("ellipsis");
    expect(shown.scrollWidth).toBeGreaterThan(shown.clientWidth);
    // One line, in the field 40 px high.
    expect(box.height).toBe(40);
    expect(shown.getBoundingClientRect().height).toBe(24);
    // You before chevron-down: 16 px of padding, chevron-down at 16 px, and
    // 8 px between them.
    const you = field
      .getByText("You", { exact: true })
      .element()
      .getBoundingClientRect();
    expect(you.left).toBeGreaterThan(shown.getBoundingClientRect().right);
    expect(you.right).toBeLessThanOrEqual(box.right - 40);
  });

  test.each([
    ["names no user", () => errorResponse(404, "USER_NOT_FOUND")],
    [
      "cannot be read",
      () => errorResponse(403, "AUTH_INSUFFICIENT_PERMISSION"),
    ],
  ])(
    "shows Unknown user in fg-muted when the user that the URL names %s, and keeps the filter",
    async (_, respond) => {
      const { spy } = stubTickets({ directoryUser: respond });
      const { router, screen } = await renderApp(
        `/tickets?assignee=${BOT?.id}`,
      );

      await openFilters(screen);

      await expect
        .element(fieldOf(screen))
        .toHaveAccessibleName("Unknown user Assignee");
      const unknown = fieldOf(screen).getByText("Unknown user");
      expect(getComputedStyle(unknown.element()).color).toBe(FG_MUTED);
      expect(router.state.location.href).toBe(`/tickets?assignee=${BOT?.id}`);
      expect(queriesOf(spy, "list")).toEqual([
        `assignee=${BOT?.id}&${ALL_PAGE}`,
      ]);
    },
  );

  test("reads the assignees again each time its menu opens, and not when the tab returns to the foreground", async () => {
    const { spy } = stubTickets();
    const { screen } = await renderApp("/tickets");
    await openMenu(screen);
    await expect
      .element(
        menuOf(screen).getByRole("option", { name: "Ana Garcia @agarcia" }),
      )
      .toBeVisible();

    await returnToForeground();
    await userEvent.keyboard("{Escape}");
    await expect.element(menuOf(screen)).not.toBeInTheDocument();
    await returnToForeground();
    expect(assigneeReads(spy)).toEqual(["per_page=20"]);

    await fieldOf(screen).click();
    await expect.poll(() => assigneeReads(spy)).toHaveLength(2);
  });

  test("reads the user that the filter names with the list, before the popover of the filters opens, and again for each other user", async () => {
    const { spy } = stubTickets({
      directoryUser: (user) =>
        directoryUser(FICTIONAL_ACTORS.find(({ id }) => id === user)),
    });
    const { screen } = await renderApp(`/tickets?assignee=${ANA?.id}`);

    await expect
      .poll(() => userReads(spy))
      .toEqual([`/api/v1/users/${ANA?.id}`]);
    await openFilters(screen);
    await expect
      .element(fieldOf(screen))
      .toHaveAccessibleName("Ana Garcia @agarcia Assignee");

    await fieldOf(screen).click();
    await menuOf(screen)
      .getByRole("option", { name: "Robert Lee Inactive @rlee" })
      .click();

    await expect
      .element(fieldOf(screen))
      .toHaveAccessibleName("Robert Lee @rlee Inactive Assignee");
    expect(userReads(spy)).toEqual([
      `/api/v1/users/${ANA?.id}`,
      `/api/v1/users/${ROBERT?.id}`,
    ]);
  });

  test("scrolls its users beneath the search field in a menu shorter than they are", async () => {
    const twenty = Array.from({ length: 20 }, (_, index) => ({
      id: `00000000-0000-0000-0000-0000000001${String(index).padStart(2, "0")}`,
      username: `user${String(index).padStart(2, "0")}`,
      full_name: `Fictional User ${String(index).padStart(2, "0")}`,
      active: true,
      bot: false,
      avatar_url: null,
    }));
    stubTickets({ assignees: () => assigneesPage(twenty, { total: 63 }) });
    const { screen } = await renderApp("/tickets");
    await openMenu(screen);
    const last = menuOf(screen).getByRole("option", {
      name: "Fictional User 19 @user19",
    });
    await expect.element(last).toBeInTheDocument();
    const list = menuOf(screen).element();
    expect(getComputedStyle(list).overflowY).toBe("auto");
    expect(list.scrollHeight).toBeGreaterThan(list.clientHeight);

    last.element().scrollIntoView({ block: "nearest" });

    await expect
      .poll(() => last.element().getBoundingClientRect().bottom)
      .toBeLessThanOrEqual(list.getBoundingClientRect().bottom);
    // The search field stays above the list, in sight.
    const field = searchOf(screen).element().getBoundingClientRect();
    expect(field.bottom).toBeLessThanOrEqual(list.getBoundingClientRect().top);
    expect(field.top).toBeGreaterThanOrEqual(0);
  });

  test("is removed by Clear filters of the popover, after which it shows Any assignee and takes the focus, as the first field", async () => {
    stubTickets();
    const { router, screen } = await renderApp("/tickets?assignee=none");
    const dialog = await openFilters(screen);
    await expect
      .element(fieldOf(screen))
      .toHaveAccessibleName("Unassigned Assignee");
    const clear = dialog.getByRole("button", { name: "Clear filters" });
    clear.element().focus();

    await userEvent.keyboard("{Enter}");

    await expect.poll(() => router.state.location.href).toBe("/tickets");
    await expect
      .element(fieldOf(screen))
      .toHaveAccessibleName("Any assignee Assignee");
    await expect.element(fieldOf(screen)).toHaveFocus();
    await expect.element(clear).toBeDisabled();
  });
});
