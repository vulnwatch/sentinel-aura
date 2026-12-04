import { describe, expect, test } from "vitest";
import { page, userEvent, type Locator } from "vitest/browser";
import "../styles.css";
import type { ApiKeyData } from "../api/generated/model";
import { formatDateTime } from "../components/date-time";
import { LAST_PAGE } from "../search-params";
import { errorResponse, FICTIONAL_USER, jsonResponse } from "../test-api";
import { timesAnnounced } from "../test-announcements";
import { queryConstraints } from "../test-contract";
import { STATUSES } from "./user-api-keys/shared";
import {
  ADMIN,
  ALL_KEYS,
  ANA,
  announcementsOf,
  areaMessage,
  backgroundBehind,
  cellsOf,
  confirmationOf,
  createButton,
  createDialog,
  EVERY_KEY,
  expectFocusOnError,
  expectFocusSettledOn,
  fictionalKey,
  focused,
  frames,
  heading,
  JOHN,
  keyReads,
  keysResponse,
  LAPTOP,
  later,
  leaveForOverview,
  mainContent,
  MESSAGE_CONFLICT,
  MESSAGE_FORBIDDEN,
  MESSAGE_GONE,
  MESSAGE_NOT_ACCEPTED,
  MESSAGE_TONES,
  MESSAGE_UNCONFIRMED,
  MY_KEYS,
  nameField,
  nameOf,
  namesOf,
  OTHER_PATH,
  OWN_PATH,
  panelOf,
  pathsWith,
  prepareEachTest,
  PRODUCTION,
  readOf,
  readText,
  renderApp,
  renderTab,
  returnToForeground,
  revokedBy,
  revokedResponse,
  revokeKey,
  revokeOf,
  rowOf,
  rowsOf,
  SCANNER,
  STAGING,
  stubKeyring,
  stubKeys,
  tableOf,
  type Screen,
  type Stub,
} from "./user-api-keys/test-support";

// The tab API keys of the page of a user (docs/screens/user.md, API keys;
// Actions; States), at the browser's default text size, in the light theme.
// Its dates and times are local times of the browser, sent in UTC as the API
// sends them, so that the tests hold in every time zone. Create API key has
// the tests of src/routes/user-api-keys/create-dialog.test.tsx.

prepareEachTest();

// fg-muted of the light theme.
const FG_MUTED = "rgb(89, 99, 110)";

// The names of the buttons of the toolbar of the tab, in their order.
function toolbarButtons(screen: Screen): string[] {
  const table = tableOf(screen).element();
  return panelOf(screen)
    .getByRole("button")
    .elements()
    .filter(
      (button) =>
        button.compareDocumentPosition(table) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    )
    .map((button) => readText(button));
}

// The accessible names of the buttons of the table, in their order.
function tableButtons(screen: Screen): (string | null)[] {
  return tableOf(screen)
    .getByRole("button")
    .elements()
    .map((button) => button.getAttribute("aria-label"));
}

function columnHeader(screen: Screen, name: string): Locator {
  return tableOf(screen).getByRole("columnheader", { name, exact: true });
}

// A number of active keys, newest first, each with a name and a prefix of
// its own.
function manyKeys(count: number, from = 1): ApiKeyData[] {
  return Array.from({ length: count }, (_, index) => {
    const number = String(from + index).padStart(4, "0");
    return fictionalKey({
      id: `00000000-0000-7000-8000-00000000${number}`,
      prefix: `stl_ak_k${number}`,
      name: `ci.key-${number}`,
    });
  });
}

// The pages of a list of 25 keys, 20 a page.
function pagesOf(query: URLSearchParams): Response {
  const number = Number(query.get("page"));
  const keys =
    number === 1 ? manyKeys(20) : number === 2 ? manyKeys(5, 21) : [];
  return keysResponse(keys, { total: 25, page: number });
}

// Opens the popover of the filters, and returns it.
async function openFilters(screen: Screen) {
  await screen.getByRole("button", { name: /^Filters/ }).click();
  const dialog = screen.getByRole("dialog", { name: "Filters" });
  await expect.element(dialog).toBeVisible();
  return dialog;
}

// Chooses a status in the select of the popover of the filters.
async function chooseStatus(dialog: Locator, status: string) {
  await dialog.getByRole("button", { name: /Status$/ }).click();
  const options = page.getByRole("listbox", { name: "Status" });
  await expect.element(options).toBeVisible();
  await options.getByRole("option", { name: status, exact: true }).click();
  await expect.element(options).not.toBeInTheDocument();
}

// The answer of List All API Keys as Sentinel gives it to the signed-in user
// of the stub, as it is when the request arrives: every key to a user who
// holds manage_users, and 403 otherwise.
function forManagers(stub: Stub) {
  return () =>
    stub.user.data.capabilities.includes("manage_users")
      ? keysResponse(EVERY_KEY)
      : errorResponse(403, "AUTH_INSUFFICIENT_PERMISSION");
}

describe("the tab", () => {
  test("reads the signed-in user's own keys from List My API Keys, a page of 20, newest first, as it opens, and not List All API Keys", async () => {
    const { spy } = stubKeys();

    await renderTab();

    expect(keyReads(spy, MY_KEYS)).toEqual([readOf()]);
    expect(keyReads(spy, ALL_KEYS)).toEqual([]);
  });

  test("reads the keys of another user from List All API Keys, with the user's id as owner, for a user who holds manage_users", async () => {
    const { spy } = stubKeys({ user: ADMIN });

    const { screen } = await renderTab(OTHER_PATH);

    expect(keyReads(spy, ALL_KEYS)).toEqual([readOf("", ANA.id)]);
    expect(keyReads(spy, MY_KEYS)).toEqual([]);
    await expect.poll(() => namesOf(screen)).toHaveLength(4);
  });

  test("reads an administrator's own keys from List My API Keys, which they create as every user does", async () => {
    const { spy } = stubKeys({ user: ADMIN });

    const { screen } = await renderTab();

    expect(keyReads(spy, MY_KEYS)).toEqual([readOf()]);
    expect(keyReads(spy, ALL_KEYS)).toEqual([]);
    await expect.element(createButton(screen)).toBeVisible();
  });

  test.each([
    ["without a filter", "", ["Create API key", "Filters"]],
    [
      "with a filter",
      "?status=active",
      ["Create API key", "Filters 1 applied", "Clear filters"],
    ],
  ])(
    "says on the user's own page that scripts act as the user, then puts Create API key, Filters, and Clear filters while a filter applies, in this order above the table, %s",
    async (_, search, names) => {
      stubKeys();

      const { screen } = await renderTab(`${OWN_PATH}${search}`);

      const line = panelOf(screen).getByText(
        "Scripts that use one of your API keys act as you, with your roles.",
        { exact: true },
      );
      await expect.element(line).toBeVisible();
      expect(getComputedStyle(line.element()).color).toBe(FG_MUTED);
      expect(getComputedStyle(line.element()).fontSize).toBe("14px");
      expect(toolbarButtons(screen)).toEqual(names);
      expect(
        panelOf(screen)
          .getByText("Only the owner of an API key can create it.")
          .query(),
      ).toBeNull();
    },
  );

  test("says on the page of another user that only the owner creates a key, without Create API key, to a user who holds manage_users", async () => {
    stubKeys({ user: ADMIN });

    const { screen } = await renderTab(OTHER_PATH);

    await expect
      .element(
        panelOf(screen).getByText(
          "Only the owner of an API key can create it.",
          { exact: true },
        ),
      )
      .toBeVisible();
    expect(toolbarButtons(screen)).toEqual(["Filters"]);
    expect(
      screen.getByRole("button", { name: "Create API key" }).query(),
    ).toBeNull();
  });

  test("shows the refusal of List All API Keys on the page of another user to a user without manage_users, inside the frame of the table, announced, with Filters still usable", async () => {
    const { spy } = stubKeys({
      all: () => errorResponse(403, "AUTH_INSUFFICIENT_PERMISSION"),
    });

    const { screen } = await renderTab(OTHER_PATH);

    const refusal = panelOf(screen).getByText(MESSAGE_FORBIDDEN, {
      exact: true,
    });
    await expect.element(refusal).toBeVisible();
    // Below the header row of the table, in place of its rows.
    expect(refusal.element().getBoundingClientRect().top).toBeGreaterThan(
      tableOf(screen).element().getBoundingClientRect().bottom,
    );
    expect(rowsOf(screen)).toEqual([]);
    await expect.poll(() => announcementsOf()).toEqual([MESSAGE_FORBIDDEN]);
    expect(keyReads(spy, ALL_KEYS)).toEqual([readOf("", ANA.id)]);
    expect(keyReads(spy, MY_KEYS)).toEqual([]);
    await expect
      .element(screen.getByRole("tab", { name: "API keys" }))
      .toHaveAttribute("aria-selected", "true");
    await openFilters(screen);
  });

  test("reads the keys of another user again when a read of the signed-in user tells that they now hold manage_users, which replace the refusal, with Revoke", async () => {
    const { spy, stub } = stubKeys();
    stub.all = forManagers(stub);
    const { screen } = await renderTab(OTHER_PATH);
    await expect
      .element(panelOf(screen).getByText(MESSAGE_FORBIDDEN))
      .toBeVisible();
    const reads = keyReads(spy, ALL_KEYS).length;

    stub.user = ADMIN;
    await returnToForeground();

    await expect.poll(() => namesOf(screen)).toEqual(EVERY_KEY.map(nameOf));
    expect(keyReads(spy, ALL_KEYS)).toHaveLength(reads + 1);
    expect(panelOf(screen).getByText(MESSAGE_FORBIDDEN).query()).toBeNull();
    await expect.element(revokeOf(screen, PRODUCTION)).toBeVisible();
  });

  test("reads the keys of another user again when a read of the signed-in user tells that they no longer hold manage_users, whose refusal replaces the keys and Revoke", async () => {
    const { stub } = stubKeys({ user: ADMIN });
    stub.all = forManagers(stub);
    const { screen } = await renderTab(OTHER_PATH);
    await expect.element(revokeOf(screen, PRODUCTION)).toBeVisible();

    stub.user = FICTIONAL_USER;
    await returnToForeground();

    await expect
      .element(panelOf(screen).getByText(MESSAGE_FORBIDDEN, { exact: true }))
      .toBeVisible();
    expect(rowsOf(screen)).toEqual([]);
    expect(
      panelOf(screen)
        .getByRole("button", { name: /^Revoke/ })
        .query(),
    ).toBeNull();
  });

  // Compared with what the pinned OpenAPI document publishes, so that a
  // change of it fails here (docs/conventions.md, Tests): the tab sends the
  // statuses of its filter and its pages, which its URL takes.
  test.each([
    ["List My API Keys", MY_KEYS],
    ["List All API Keys", ALL_KEYS],
  ])("takes the statuses and the pages that %s publishes", (_, path) => {
    const { enum: statuses, ...others } = queryConstraints(
      "get",
      path,
      "status",
    );
    expect(statuses).toEqual(STATUSES);
    // A length that every status of the filter respects.
    expect(others).toEqual({ maxLength: 500 });
    expect(
      STATUSES.every((status) => status.length <= Number(others.maxLength)),
    ).toBe(true);
    expect(queryConstraints("get", path, "page")).toEqual({
      minimum: 1,
      maximum: LAST_PAGE,
    });
  });
});

describe("the table", () => {
  test("shows each key in the order of the API: its name with its prefix, its status, when it was created, last used, and expires, and when and by whom it was revoked, with the column of the actions", async () => {
    stubKeys();

    const { screen } = await renderTab();

    expect(
      tableOf(screen)
        .getByRole("columnheader")
        .elements()
        .map((header) => header.textContent),
    ).toEqual([
      "Name",
      "Status",
      "Created",
      "Last used",
      "Expires",
      "Revoked",
      "Actions",
    ]);
    expect(cellsOf(screen)).toEqual([
      [
        "ci.production stl_ak_fict1",
        "Active",
        formatDateTime(PRODUCTION.created_at),
        "Never",
        "Never",
        "Not set",
        "",
      ],
      [
        "ci.staging stl_ak_fict2",
        "Expired",
        formatDateTime(STAGING.created_at),
        formatDateTime("2099-10-10T08:30:00Z"),
        formatDateTime("2099-10-11T00:00:00Z"),
        "Not set",
        "",
      ],
      [
        "laptop stl_ak_fict3",
        "Revoked",
        formatDateTime(LAPTOP.created_at),
        formatDateTime("2099-10-08T18:45:00Z"),
        "Never",
        `${formatDateTime("2099-10-12T10:00:00Z")} Ana Garcia`,
        "",
      ],
      [
        "scanner stl_ak_fict4",
        "Revoked",
        formatDateTime(SCANNER.created_at),
        "Never",
        "Never",
        `${formatDateTime("2099-10-12T11:00:00Z")} System`,
        "",
      ],
    ]);
  });

  test("names each row by its key, at weight 500, with its prefix below it in monospace, text-13, and fg-muted", async () => {
    stubKeys();
    const { screen } = await renderTab();
    const row = rowOf(screen, PRODUCTION);

    expect(readText(row.getByRole("rowheader").element())).toBe(
      "ci.production stl_ak_fict1",
    );
    const name = row.getByText("ci.production", { exact: true }).element();
    expect(getComputedStyle(name).fontWeight).toBe("500");
    const prefix = row.getByText("stl_ak_fict1", { exact: true }).element();
    expect(prefix.tagName).toBe("CODE");
    const style = getComputedStyle(prefix);
    expect(style.fontSize).toBe("13px");
    expect(style.color).toBe(FG_MUTED);
    expect(style.fontFamily).toMatch(/mono/i);
    expect(prefix.getBoundingClientRect().top).toBeGreaterThanOrEqual(
      name.getBoundingClientRect().bottom,
    );
  });

  test("shows Never in fg-muted for a key never used and without an expiration, and an absent value, a dash read as Not set, for a key that is not revoked", async () => {
    stubKeys({ mine: () => keysResponse([PRODUCTION]) });
    const { screen } = await renderTab();
    const row = rowOf(screen, PRODUCTION);

    const nevers = row.getByText("Never", { exact: true }).elements();
    expect(nevers).toHaveLength(2);
    for (const never of nevers) {
      expect(getComputedStyle(never).color).toBe(FG_MUTED);
    }
    const dash = row.getByText("–", { exact: true }).element();
    expect(dash.getAttribute("aria-hidden")).toBe("true");
    expect(getComputedStyle(dash).color).toBe(FG_MUTED);
  });

  test("links who revoked a key to their page, below when, and shows System for a revocation without a user, which links nowhere", async () => {
    stubKeys();
    const { screen } = await renderTab();

    const revoker = rowOf(screen, LAPTOP).getByRole("link", {
      name: "Ana Garcia",
      exact: true,
    });
    await expect.element(revoker).toHaveAttribute("href", "/users/agarcia");
    const when = rowOf(screen, LAPTOP)
      .getByText(formatDateTime("2099-10-12T10:00:00Z"), { exact: true })
      .element();
    expect(
      revoker.element().getBoundingClientRect().top,
    ).toBeGreaterThanOrEqual(when.getBoundingClientRect().bottom - 1);
    await expect
      .element(rowOf(screen, SCANNER).getByText("System", { exact: true }))
      .toBeVisible();
    expect(rowOf(screen, SCANNER).getByRole("link").elements()).toEqual([]);

    await revoker.click();

    await expect.element(heading(screen, "Ana Garcia")).toBeVisible();
  });

  test("shows a status that the pinned contract does not list as received, without Revoke, and ignores a field that it does not list", async () => {
    const unlisted = {
      ...fictionalKey({
        id: "00000000-0000-7000-8000-0000000000a9",
        prefix: "stl_ak_fict9",
        name: "fictional.key",
      }),
      status: "fictional_status",
      fictional_field: "A fictional value",
    };
    stubKeys({ mine: () => keysResponse([unlisted, PRODUCTION]) });

    const { screen } = await renderTab();

    expect(cellsOf(screen).map((cells) => cells[1])).toEqual([
      "fictional_status",
      "Active",
    ]);
    expect(tableButtons(screen)).toEqual(["Revoke API key ci.production"]);
  });

  test("offers Revoke at the end of the row of each active and expired key alone, named after the key, to the user whose keys they are", async () => {
    stubKeys();

    const { screen } = await renderTab();

    expect(tableButtons(screen)).toEqual([
      "Revoke API key ci.production",
      "Revoke API key ci.staging",
    ]);
    for (const key of [LAPTOP, SCANNER]) {
      expect(rowOf(screen, key).getByRole("button").elements()).toEqual([]);
    }
    const row = rowOf(screen, PRODUCTION).element().getBoundingClientRect();
    expect(
      Math.round(
        revokeOf(screen, PRODUCTION).element().getBoundingClientRect().right,
      ),
    ).toBe(Math.round(row.right) - 16);
  });

  test("offers Revoke on the page of another user to a user who holds manage_users", async () => {
    stubKeys({ user: ADMIN });

    const { screen } = await renderTab(OTHER_PATH);

    expect(tableButtons(screen)).toEqual([
      "Revoke API key ci.production",
      "Revoke API key ci.staging",
    ]);
  });

  test("shows Revoke alone in the tooltip of the action", async () => {
    stubKeys();
    const { screen } = await renderTab();
    // React Aria shows a tooltip on hover only once the user works with a
    // pointer, as a click shows.
    await heading(screen, "John Doe").click();

    await userEvent.hover(revokeOf(screen, PRODUCTION));

    const tooltip = page.getByRole("tooltip");
    await expect.element(tooltip).toBeVisible();
    expect(tooltip.element().textContent).toBe("Revoke");
  });
});

describe("the filters", () => {
  test("offer Any status and each status, and apply the status chosen at the first page, as a new entry of the browser history, which the read sends", async () => {
    const { spy } = stubKeys({ mine: pagesOf });
    const { router, screen } = await renderTab(`${OWN_PATH}?page=2`);
    const dialog = await openFilters(screen);
    await dialog.getByRole("button", { name: /Status$/ }).click();
    const options = page.getByRole("listbox", { name: "Status" });
    expect(
      options
        .getByRole("option")
        .elements()
        .map((option) => readText(option)),
    ).toEqual(["Any status", "Active", "Expired", "Revoked"]);

    await options.getByRole("option", { name: "Expired", exact: true }).click();

    await expect
      .poll(() => router.state.location.href)
      .toBe(`${OWN_PATH}?status=expired`);
    expect(router.history.length).toBe(2);
    await expect
      .poll(() => keyReads(spy, MY_KEYS).at(-1))
      .toBe(readOf("status=expired"));
    await expect
      .element(screen.getByRole("button", { name: "Filters 1 applied" }))
      .toBeVisible();
  });

  test("show the status that applies, and remove it with Any status", async () => {
    stubKeys();
    const { router, screen } = await renderTab(`${OWN_PATH}?status=revoked`);
    const dialog = await openFilters(screen);
    expect(
      readText(dialog.getByRole("button", { name: /Status$/ }).element()),
    ).toBe("Revoked");

    await chooseStatus(dialog, "Any status");

    await expect.poll(() => router.state.location.href).toBe(OWN_PATH);
  });

  test("send the status of the URL to List All API Keys on the page of another user", async () => {
    const { spy } = stubKeys({ user: ADMIN });

    await renderTab(`${OTHER_PATH}?status=revoked`);

    expect(keyReads(spy, ALL_KEYS)).toEqual([readOf("status=revoked", ANA.id)]);
  });

  test("Clear filters removes the status, keeping the sorting, at the first page, as a new entry of the browser history, and moves the focus to the heading", async () => {
    const { spy } = stubKeys({ mine: pagesOf });
    const { router, screen } = await renderTab(
      `${OWN_PATH}?status=active&sort=last-used&page=2`,
    );
    const clear = panelOf(screen).getByRole("button", {
      name: "Clear filters",
    });
    clear.element().focus();

    await userEvent.keyboard("{Enter}");

    await expect
      .poll(() => router.state.location.href)
      .toBe(`${OWN_PATH}?sort=last-used`);
    expect(router.history.length).toBe(2);
    await expect.element(heading(screen, "John Doe")).toHaveFocus();
    await expect
      .poll(() => keyReads(spy, MY_KEYS).at(-1))
      .toBe("page=1&per_page=20&sort_by=last_used_at&sort_order=desc");
  });
});

describe("the sorting", () => {
  test("shows the keys newest first, by Created descending", async () => {
    stubKeys();

    const { screen } = await renderTab();

    await expect
      .element(columnHeader(screen, "Created"))
      .toHaveAttribute("aria-sort", "descending");
    await expect
      .element(columnHeader(screen, "Last used"))
      .toHaveAttribute("aria-sort", "none");
    for (const name of ["Name", "Status", "Expires", "Revoked"]) {
      await expect
        .element(columnHeader(screen, name))
        .not.toHaveAttribute("aria-sort");
    }
  });

  test("sorts by Last used, descending, at the first page, then reverses it, each as a new entry of the browser history", async () => {
    const { spy } = stubKeys({ mine: pagesOf });
    const { router, screen } = await renderTab(`${OWN_PATH}?page=2`);
    const lastUsed = columnHeader(screen, "Last used");

    await lastUsed.click();

    await expect
      .poll(() => router.state.location.href)
      .toBe(`${OWN_PATH}?sort=last-used`);
    await expect.element(lastUsed).toHaveAttribute("aria-sort", "descending");
    await expect
      .element(columnHeader(screen, "Created"))
      .toHaveAttribute("aria-sort", "none");
    await expect
      .poll(() => keyReads(spy, MY_KEYS).at(-1))
      .toBe("page=1&per_page=20&sort_by=last_used_at&sort_order=desc");

    await lastUsed.click();

    await expect
      .poll(() => router.state.location.href)
      .toBe(`${OWN_PATH}?sort=last-used&order=asc`);
    await expect.element(lastUsed).toHaveAttribute("aria-sort", "ascending");
    await expect
      .poll(() => keyReads(spy, MY_KEYS).at(-1))
      .toBe("page=1&per_page=20&sort_by=last_used_at&sort_order=asc");
    expect(router.history.length).toBe(3);
  });

  test("reverses the sorting by Created, and returns to it from Last used in its first direction, which leaves the URL", async () => {
    const { spy } = stubKeys();
    const { router, screen } = await renderTab(`${OWN_PATH}?status=active`);
    const created = columnHeader(screen, "Created");

    await created.click();

    await expect
      .poll(() => router.state.location.href)
      .toBe(`${OWN_PATH}?status=active&order=asc`);
    await expect.element(created).toHaveAttribute("aria-sort", "ascending");
    await expect
      .poll(() => keyReads(spy, MY_KEYS).at(-1))
      .toBe(
        "status=active&page=1&per_page=20&sort_by=created_at&sort_order=asc",
      );

    await columnHeader(screen, "Last used").click();
    await expect
      .poll(() => router.state.location.href)
      .toBe(`${OWN_PATH}?status=active&sort=last-used`);

    await created.click();

    await expect
      .poll(() => router.state.location.href)
      .toBe(`${OWN_PATH}?status=active`);
    await expect.element(created).toHaveAttribute("aria-sort", "descending");
  });

  test("sends the sorting to List All API Keys on the page of another user", async () => {
    const { spy } = stubKeys({ user: ADMIN });

    await renderTab(`${OTHER_PATH}?sort=last-used&order=asc`);

    expect(keyReads(spy, ALL_KEYS)).toEqual([
      `page=1&per_page=20&sort_by=last_used_at&sort_order=asc&owner=${ANA.id}`,
    ]);
  });
});

describe("the URL", () => {
  test.each([
    ["a parameter that the tab does not accept", "?view=new", ""],
    ["a status that it does not know", "?status=bogus", ""],
    ["a status in another letter case", "?status=Active", ""],
    ["a repeated status", "?status=active&status=expired", ""],
    [
      "a sorting that it does not know, with its order",
      "?sort=bogus&order=asc",
      "",
    ],
    ["the sorting by Created", "?sort=created", ""],
    ["the descending order", "?order=desc", ""],
    [
      "an order that it does not know",
      "?sort=last-used&order=up",
      "?sort=last-used",
    ],
    [
      "the descending order of Last used",
      "?sort=last-used&order=desc",
      "?sort=last-used",
    ],
    ["the first page", "?page=1", ""],
    ["a page below 1", "?page=0", ""],
    ["a page beyond the last that Sentinel accepts", "?page=2147483648", ""],
    ["a page that is no whole number", "?page=1.5", ""],
  ])(
    "leads from %s to the URL that the tab gives, in place of the URL, before it reads the keys",
    async (_, search, accepted) => {
      const { spy } = stubKeys();

      const { router } = await renderTab(`${OWN_PATH}${search}`);

      await expect
        .poll(() => router.state.location.href)
        .toBe(`${OWN_PATH}${accepted}`);
      expect(router.history.length).toBe(1);
      expect(keyReads(spy, MY_KEYS)).toEqual([
        accepted === ""
          ? readOf()
          : "page=1&per_page=20&sort_by=last_used_at&sort_order=desc",
      ]);
    },
  );

  test("keeps every parameter that it accepts, in any order, the last page included, and sends them", async () => {
    const { spy } = stubKeys({ mine: () => keysResponse([], { total: 3 }) });
    const search = `?page=${String(LAST_PAGE)}&order=asc&sort=last-used&status=revoked`;

    const { router } = await renderTab(`${OWN_PATH}${search}`);

    expect(router.state.location.href).toBe(`${OWN_PATH}${search}`);
    expect(router.history.length).toBe(1);
    expect(keyReads(spy, MY_KEYS)).toEqual([
      `status=revoked&page=${String(LAST_PAGE)}&per_page=20&sort_by=last_used_at&sort_order=asc`,
    ]);
  });

  test.each([
    ["the first page", "?page=1#keys"],
    ["a parameter that the tab does not accept", "?view=new#keys"],
  ])(
    "keeps the anchor of a URL that it leads from, with %s",
    async (_, search) => {
      stubKeys();

      const { router } = await renderTab(`${OWN_PATH}${search}`);

      await expect
        .poll(() => router.state.location.href)
        .toBe(`${OWN_PATH}#keys`);
    },
  );
});

describe("the pagination", () => {
  test("shows the range and leads to the next and the previous page, keeping the filter and the sorting", async () => {
    const { spy } = stubKeys({ mine: pagesOf });
    const { router, screen } = await renderTab(
      `${OWN_PATH}?status=active&sort=last-used`,
    );
    const pagination = screen.getByRole("navigation", { name: "Pagination" });
    const previous = pagination.getByRole("link", { name: "Previous" });
    const next = pagination.getByRole("link", { name: "Next" });

    await expect.element(pagination.getByText("1–20 of 25")).toBeVisible();
    expect(rowsOf(screen)).toHaveLength(20);
    await expect.element(previous).toHaveAttribute("aria-disabled", "true");
    await expect
      .element(next)
      .toHaveAttribute(
        "href",
        `${OWN_PATH}?status=active&sort=last-used&page=2`,
      );

    await next.click();

    await expect.element(pagination.getByText("21–25 of 25")).toBeVisible();
    expect(rowsOf(screen)).toHaveLength(5);
    expect(router.history.length).toBe(2);
    expect(keyReads(spy, MY_KEYS).at(-1)).toBe(
      "status=active&page=2&per_page=20&sort_by=last_used_at&sort_order=desc",
    );
    await expect
      .poll(() => announcementsOf())
      .toEqual(["21–25 of 25 API keys"]);
    await expect
      .element(previous)
      .toHaveAttribute("href", `${OWN_PATH}?status=active&sort=last-used`);
  });

  test("shows none for a list of one page", async () => {
    stubKeys({ mine: () => keysResponse(manyKeys(20)) });

    const { screen } = await renderTab();

    expect(rowsOf(screen)).toHaveLength(20);
    expect(
      screen.getByRole("navigation", { name: "Pagination" }).query(),
    ).toBeNull();
  });
});

describe("the empty states", () => {
  test("say that the signed-in user has no keys, with Create API key, which opens the dialog", async () => {
    stubKeys({ mine: () => keysResponse([]) });
    const { screen } = await renderTab();

    await expect
      .element(panelOf(screen).getByText("No API keys.", { exact: true }))
      .toBeVisible();
    const creates = panelOf(screen).getByRole("button", {
      name: "Create API key",
    });
    // The one of the toolbar, and the one of the empty state.
    expect(creates.elements()).toHaveLength(2);
    expect(
      panelOf(screen).getByRole("button", { name: "Clear filters" }).query(),
    ).toBeNull();

    await creates.nth(1).click();

    await expect.element(nameField(createDialog(screen))).toHaveFocus();
  });

  test("say that another user has no keys, without an action", async () => {
    stubKeys({ user: ADMIN, all: () => keysResponse([]) });

    const { screen } = await renderTab(OTHER_PATH);

    await expect
      .element(panelOf(screen).getByText("No API keys.", { exact: true }))
      .toBeVisible();
    expect(toolbarButtons(screen)).toEqual(["Filters"]);
    expect(
      panelOf(screen)
        .getByRole("button")
        .elements()
        .map((button) => readText(button)),
    ).toEqual(["Filters"]);
  });

  test("say that no keys match the filter, with Clear filters, which shows every key and moves the focus to the heading", async () => {
    stubKeys({
      mine: (query) =>
        query.has("status") ? keysResponse([]) : keysResponse(EVERY_KEY),
    });
    const { router, screen } = await renderTab(`${OWN_PATH}?status=expired`);

    await expect
      .element(
        panelOf(screen).getByText("No API keys match the filters.", {
          exact: true,
        }),
      )
      .toBeVisible();
    const clear = panelOf(screen).getByRole("button", {
      name: "Clear filters",
    });
    // The one of the toolbar, and the one of the empty state.
    expect(clear.elements()).toHaveLength(2);
    expect(
      panelOf(screen).getByText("No API keys.", { exact: true }).query(),
    ).toBeNull();
    const inPlace = clear.elements()[1];
    if (!(inPlace instanceof HTMLElement)) {
      throw new Error("No Clear filters in the empty state");
    }
    inPlace.focus();

    await userEvent.keyboard("{Enter}");

    await expect.poll(() => namesOf(screen)).toEqual(EVERY_KEY.map(nameOf));
    expect(router.state.location.href).toBe(OWN_PATH);
    await expect.element(heading(screen, "John Doe")).toHaveFocus();
  });

  test("say that a page beyond the last has no keys, and lead to the first page, keeping the filter", async () => {
    stubKeys({
      mine: (query) =>
        query.get("page") === "1"
          ? keysResponse([PRODUCTION], { total: 3 })
          : keysResponse([], { total: 3, page: 3 }),
    });
    const { router, screen } = await renderTab(
      `${OWN_PATH}?status=active&page=3`,
    );

    await expect
      .element(
        panelOf(screen).getByText("There are no API keys on this page.", {
          exact: true,
        }),
      )
      .toBeVisible();
    expect(
      screen.getByRole("navigation", { name: "Pagination" }).query(),
    ).toBeNull();
    const first = panelOf(screen).getByRole("link", {
      name: "Go to the first page",
    });
    await expect
      .element(first)
      .toHaveAttribute("href", `${OWN_PATH}?status=active`);

    await first.click();

    await expect.poll(() => namesOf(screen)).toEqual([nameOf(PRODUCTION)]);
    expect(router.state.location.href).toBe(`${OWN_PATH}?status=active`);
  });
});

describe("the announcements", () => {
  test("say nothing as the tab opens, also with a filter and on another page", async () => {
    stubKeys({ mine: pagesOf });

    const { screen } = await renderTab(`${OWN_PATH}?status=active&page=2`);

    expect(rowsOf(screen)).toHaveLength(5);
    await frames();
    expect(announcementsOf()).toEqual([]);
  });

  test.each([
    [
      "the keys of a filter",
      "?status=active",
      () => keysResponse([PRODUCTION, ...manyKeys(2)]),
      "3 API keys",
    ],
    ["one key", "?status=expired", () => keysResponse([STAGING]), "1 API key"],
    [
      "the empty state of a filter",
      "?status=revoked",
      () => keysResponse([]),
      "No API keys match the filters.",
    ],
    ["a page of a longer list", "?page=2", pagesOf, "21–25 of 25 API keys"],
    [
      "another sorting",
      "?sort=last-used",
      () => keysResponse(EVERY_KEY),
      "4 API keys",
    ],
  ])(
    "say %s that the table shows after a change, and leave the focus where it was",
    async (_, search, response, announcement) => {
      stubKeys({
        mine: (query) =>
          query.get("sort_by") === "created_at" &&
          !query.has("status") &&
          query.get("page") === "1"
            ? keysResponse(EVERY_KEY)
            : response(query),
      });
      const { router, screen } = await renderTab();
      const tab = screen.getByRole("tab", { name: "API keys" });
      tab.element().focus();

      router.history.push(`${OWN_PATH}${search}`);

      await expect.poll(() => announcementsOf()).toEqual([announcement]);
      await expect.element(tab).toHaveFocus();
    },
  );

  test("say nothing while the keys after a change load, as the table still shows those before it, and then what it shows", async () => {
    const response = later();
    const { spy } = stubKeys({
      mine: (query) =>
        query.has("status") ? response.promise : keysResponse(EVERY_KEY),
    });
    const { router, screen } = await renderTab();

    router.history.push(`${OWN_PATH}?status=active`);

    await expect
      .element(screen.getByRole("button", { name: "Filters 1 applied" }))
      .toBeVisible();
    await expect
      .poll(() => keyReads(spy, MY_KEYS).at(-1))
      .toBe(readOf("status=active"));
    await frames();
    expect(namesOf(screen)).toEqual(EVERY_KEY.map(nameOf));
    expect(announcementsOf()).toEqual([]);

    response.resolve(keysResponse([PRODUCTION]));

    await expect.poll(() => announcementsOf()).toEqual(["1 API key"]);
  });
});

// Revokes ci.production among the active keys of the path, and waits
// until the read after it has taken it away from the table.
async function revokeAmong(
  keys: readonly ApiKeyData[],
  path = `${OWN_PATH}?status=active`,
  user = FICTIONAL_USER,
) {
  stubKeyring(keys, { user });
  const rendered = await renderTab(path);

  await revokeKey(rendered.screen, PRODUCTION);

  await expect
    .poll(() => rowOf(rendered.screen, PRODUCTION).query())
    .toBeNull();
  return rendered;
}

describe("Revoke", () => {
  test("asks for confirmation, naming the key, with the consequence, Cancel, which takes the focus, and Revoke API key as a danger button", async () => {
    stubKeys();
    const { screen } = await renderTab();

    await revokeOf(screen, PRODUCTION).click();

    const confirmation = confirmationOf(screen, PRODUCTION);
    await expect
      .element(confirmation.getByRole("button", { name: "Cancel" }))
      .toHaveFocus();
    await expect
      .element(
        confirmation.getByText(
          "Scripts that use this key stop working at once. This can't be undone.",
          { exact: true },
        ),
      )
      .toBeVisible();
    const action = confirmation.getByRole("button", {
      name: "Revoke API key",
      exact: true,
    });
    expect(getComputedStyle(action.element()).backgroundColor).toBe(
      "rgb(207, 34, 46)",
    );
    expect(confirmation.element().getBoundingClientRect().width).toBe(400);
  });

  test("revokes the signed-in user's own key with Revoke My API Key, then shows it as Revoked, without Revoke, once the keys are read again, announces it, and moves the focus to its row", async () => {
    const { spy } = stubKeyring(EVERY_KEY);
    const { screen } = await renderTab();
    const reads = keyReads(spy, MY_KEYS).length;

    const confirmation = await revokeKey(screen, PRODUCTION);

    await expect.element(confirmation).not.toBeInTheDocument();
    expect(pathsWith(spy, "POST")).toEqual([
      `${MY_KEYS}/${PRODUCTION.id}/revoke`,
    ]);
    await expect.poll(() => cellsOf(screen)[0]?.[1]).toBe("Revoked");
    expect(keyReads(spy, MY_KEYS)).toHaveLength(reads + 1);
    expect(revokeOf(screen, PRODUCTION).query()).toBeNull();
    expect(cellsOf(screen)[0]?.[5]).toBe(
      `${formatDateTime("2099-10-13T12:00:00Z")} John Doe`,
    );
    await expect
      .poll(() => announcementsOf())
      .toEqual(["API key ci.production revoked."]);
    await expectFocusSettledOn(rowOf(screen, PRODUCTION));
    // The table shows it, so the message area does not.
    expect(
      mainContent(screen).getByText("API key ci.production revoked.").query(),
    ).toBeNull();
  });

  test("announces the revocation and moves the focus from its Revoke to its row only once the read of the keys after it arrives", async () => {
    const reread = later();
    let revoked = false;
    stubKeys({
      mine: () => (revoked ? reread.promise : keysResponse(EVERY_KEY)),
      revoke: () => {
        revoked = true;
        return revokedResponse(PRODUCTION);
      },
    });
    const { screen } = await renderTab();

    const confirmation = await revokeKey(screen, PRODUCTION);

    await expect.element(confirmation).not.toBeInTheDocument();
    await expect.element(revokeOf(screen, PRODUCTION)).toHaveFocus();
    await frames();
    expect(announcementsOf()).toEqual([]);
    expect(cellsOf(screen)[0]?.[1]).toBe("Active");

    reread.resolve(
      keysResponse([
        revokedBy(PRODUCTION, FICTIONAL_USER),
        STAGING,
        LAPTOP,
        SCANNER,
      ]),
    );

    await expect
      .poll(() => announcementsOf())
      .toEqual(["API key ci.production revoked."]);
    expect(cellsOf(screen)[0]?.[1]).toBe("Revoked");
    await expectFocusSettledOn(rowOf(screen, PRODUCTION));
  });

  test("moves the focus to the row of the revoked key also when the table moves it, as Revoke leaves, to another element of the row, such as the link of who revoked it", async () => {
    const reread = later();
    let revoked = false;
    stubKeys({
      mine: () => (revoked ? reread.promise : keysResponse(EVERY_KEY)),
      revoke: () => {
        revoked = true;
        return revokedResponse(PRODUCTION);
      },
    });
    const { screen } = await renderTab();
    const confirmation = await revokeKey(screen, PRODUCTION);
    await expect.element(confirmation).not.toBeInTheDocument();
    await expect.element(revokeOf(screen, PRODUCTION)).toHaveFocus();
    // In a browser, React Aria's table moves the focus from Revoke, as it
    // leaves the page, to another element of its row; here, as soon as
    // Revoke has left, to the link of who revoked the key.
    const revoker = rowOf(screen, PRODUCTION).getByRole("link", {
      name: "John Doe",
      exact: true,
    });
    let moved = false;
    const table = new MutationObserver(() => {
      const link = revoker.query();
      if (
        revokeOf(screen, PRODUCTION).query() === null &&
        link instanceof HTMLElement
      ) {
        table.disconnect();
        link.focus();
        moved = document.activeElement === link;
      }
    });
    table.observe(tableOf(screen).element(), {
      childList: true,
      subtree: true,
    });

    try {
      reread.resolve(
        keysResponse([
          revokedBy(PRODUCTION, FICTIONAL_USER),
          STAGING,
          LAPTOP,
          SCANNER,
        ]),
      );

      await expect.poll(() => cellsOf(screen)[0]?.[1]).toBe("Revoked");
      expect(moved).toBe(true);
      await expectFocusSettledOn(rowOf(screen, PRODUCTION));
    } finally {
      table.disconnect();
    }
  });

  test("moves the focus to the row of the revoked key only once the read after Revoke arrives, also when keys read before it show meanwhile, as after going back to another sorting", async () => {
    // ci.production as the sorting by Last used read it, used once.
    const usedAt = "2099-10-12T08:00:00Z";
    const used = { ...PRODUCTION, last_used_at: usedAt };
    const rereads: ReturnType<typeof later>[] = [];
    let revoked = false;
    stubKeys({
      mine: (query) => {
        if (revoked) {
          const reread = later();
          rereads.push(reread);
          return reread.promise;
        }
        return keysResponse(
          query.get("sort_by") === "last_used_at"
            ? [used, STAGING, LAPTOP, SCANNER]
            : EVERY_KEY,
        );
      },
      revoke: () => {
        revoked = true;
        return revokedResponse(PRODUCTION);
      },
    });
    const { router, screen } = await renderTab(`${OWN_PATH}?sort=last-used`);
    router.history.push(OWN_PATH);
    await expect.poll(() => cellsOf(screen)[0]?.[3]).toBe("Never");
    const confirmation = await revokeKey(screen, PRODUCTION);
    await expect.element(confirmation).not.toBeInTheDocument();
    await expect.element(revokeOf(screen, PRODUCTION)).toHaveFocus();
    await expect.poll(() => rereads).toHaveLength(1);

    // The keys of the sorting by Last used, read before Revoke, show at once
    // while they are read again.
    router.history.back();

    await expect
      .poll(() => cellsOf(screen)[0]?.[3])
      .toBe(formatDateTime(usedAt));
    await expect.poll(() => rereads).toHaveLength(2);
    await frames();
    expect(focused()).toBe(revokeOf(screen, PRODUCTION).element());

    rereads[1]?.resolve(
      keysResponse([revokedBy(used, FICTIONAL_USER), STAGING, LAPTOP, SCANNER]),
    );

    await expect.poll(() => cellsOf(screen)[0]?.[1]).toBe("Revoked");
    await expectFocusSettledOn(rowOf(screen, PRODUCTION));
  });

  test("revokes an expired key, which keeps its name until it is revoked", async () => {
    const { spy } = stubKeyring(EVERY_KEY);
    const { screen } = await renderTab();

    await revokeKey(screen, STAGING);

    await expect.poll(() => cellsOf(screen)[1]?.[1]).toBe("Revoked");
    expect(pathsWith(spy, "POST")).toEqual([`${MY_KEYS}/${STAGING.id}/revoke`]);
    await expect
      .poll(() => announcementsOf())
      .toEqual(["API key ci.staging revoked."]);
    await expectFocusSettledOn(rowOf(screen, STAGING));
  });

  test("revokes a key of another user with Revoke API Key, to a user who holds manage_users", async () => {
    const { spy } = stubKeyring(EVERY_KEY, { user: ADMIN });
    const { screen } = await renderTab(OTHER_PATH);
    const reads = keyReads(spy, ALL_KEYS).length;

    await revokeKey(screen, PRODUCTION);

    await expect.poll(() => cellsOf(screen)[0]?.[1]).toBe("Revoked");
    expect(pathsWith(spy, "POST")).toEqual([
      `${ALL_KEYS}/${PRODUCTION.id}/revoke`,
    ]);
    expect(keyReads(spy, ALL_KEYS)).toHaveLength(reads + 1);
    await expect
      .poll(() => announcementsOf())
      .toEqual(["API key ci.production revoked."]);
    await expectFocusSettledOn(rowOf(screen, PRODUCTION));
  });

  test("keeps the key after Cancel, without a request, and returns the focus to its Revoke", async () => {
    const { spy } = stubKeys();
    const { screen } = await renderTab();

    await revokeOf(screen, PRODUCTION).click();
    await confirmationOf(screen, PRODUCTION)
      .getByRole("button", { name: "Cancel" })
      .click();

    await expect
      .element(confirmationOf(screen, PRODUCTION))
      .not.toBeInTheDocument();
    expect(pathsWith(spy, "POST")).toEqual([]);
    await expect.element(revokeOf(screen, PRODUCTION)).toHaveFocus();
  });

  test("keeps the confirmation open while Revoke is in progress", async () => {
    const response = later();
    stubKeys({ revoke: () => response.promise });
    const { screen } = await renderTab();

    const confirmation = await revokeKey(screen, PRODUCTION);

    await expect
      .element(
        confirmation.getByRole("button", {
          name: "Revoke API key",
          exact: true,
        }),
      )
      .toHaveAttribute("aria-disabled", "true");
    await userEvent.keyboard("{Escape}");
    await expect.element(confirmation).toBeVisible();
    response.resolve(revokedResponse(PRODUCTION));
    await expect.element(confirmation).not.toBeInTheDocument();
  });

  describe("with a status filter that hides the revoked key", () => {
    test("shows the outcome in the message area, as a success, announced once, not in the table", async () => {
      const { screen } = await revokeAmong([PRODUCTION, ...manyKeys(2)]);

      const message = areaMessage(screen, "API key ci.production revoked.");
      await expect.element(message).toBeVisible();
      expect(backgroundBehind(message.element())).toBe(MESSAGE_TONES.success);
      expect(panelOf(screen).element().contains(message.element())).toBe(false);
      await frames();
      expect(timesAnnounced("API key ci.production revoked.")).toBe(1);
    });

    test("moves the focus to the Revoke of the row that takes its place", async () => {
      const [next] = manyKeys(1);
      if (next === undefined) {
        throw new Error("No key");
      }
      const { screen } = await revokeAmong([
        PRODUCTION,
        next,
        ...manyKeys(1, 2),
      ]);

      await expectFocusSettledOn(revokeOf(screen, next));
    });

    test("moves the focus to the row that takes its place when it has no Revoke, such as a key of a status that the pinned contract does not list", async () => {
      const unlisted = {
        ...fictionalKey({
          id: "00000000-0000-7000-8000-0000000000a9",
          prefix: "stl_ak_fict9",
          name: "fictional.key",
        }),
        status: "fictional_status",
      };
      let revoked = false;
      stubKeys({
        mine: () => keysResponse(revoked ? [unlisted] : [PRODUCTION, unlisted]),
        revoke: () => {
          revoked = true;
          return revokedResponse(PRODUCTION);
        },
      });
      const { screen } = await renderTab(`${OWN_PATH}?status=active`);

      await revokeKey(screen, PRODUCTION);

      await expect.poll(() => rowOf(screen, PRODUCTION).query()).toBeNull();
      await expectFocusSettledOn(
        tableOf(screen).getByRole("row").filter({ hasText: "fictional.key" }),
      );
    });

    test("moves the focus to Create API key of the toolbar when no row follows", async () => {
      const { screen } = await revokeAmong([PRODUCTION]);

      await expect
        .element(
          panelOf(screen).getByText("No API keys match the filters.", {
            exact: true,
          }),
        )
        .toBeVisible();
      await expectFocusSettledOn(createButton(screen));
    });

    test.each([
      ["alone", [PRODUCTION]],
      ["after the other rows", [...manyKeys(2), PRODUCTION]],
    ])(
      "moves the focus to the screen's heading on the page of another user when no row follows, with the key %s",
      async (_, keys) => {
        const { screen } = await revokeAmong(
          keys,
          `${OTHER_PATH}?status=active`,
          ADMIN,
        );

        await expectFocusSettledOn(heading(screen, "Ana Garcia"));
      },
    );
  });

  test("moves the focus no more once the user moved it out of the table before the read after Revoke arrives", async () => {
    const reread = later();
    let revoked = false;
    stubKeys({
      mine: () => (revoked ? reread.promise : keysResponse(EVERY_KEY)),
      revoke: () => {
        revoked = true;
        return revokedResponse(PRODUCTION);
      },
    });
    const { screen } = await renderTab();
    const confirmation = await revokeKey(screen, PRODUCTION);
    await expect.element(confirmation).not.toBeInTheDocument();
    // Once the confirmation has returned the focus to Revoke, which it does
    // in a frame after it left.
    await expect.element(revokeOf(screen, PRODUCTION)).toHaveFocus();
    const filters = screen.getByRole("button", { name: "Filters" });
    filters.element().focus();

    reread.resolve(
      keysResponse([
        {
          ...PRODUCTION,
          status: "revoked",
          revoked_at: "2099-10-13T12:00:00Z",
        },
        STAGING,
        LAPTOP,
        SCANNER,
      ]),
    );

    await expect.poll(() => cellsOf(screen)[0]?.[1]).toBe("Revoked");
    await frames();
    expect(focused()).toBe(filters.element());
  });

  test.each([
    [
      "a key that no longer exists, as an error",
      () => errorResponse(404, "AUTH_API_KEY_NOT_FOUND"),
      MESSAGE_GONE,
      MESSAGE_TONES.danger,
    ],
    [
      "a change that Sentinel did not confirm, as a warning",
      () => errorResponse(500, "INTERNAL_ERROR"),
      MESSAGE_UNCONFIRMED,
      MESSAGE_TONES.warning,
    ],
    [
      "a network failure, as a warning",
      () => Promise.reject(new TypeError("Failed to fetch")),
      MESSAGE_UNCONFIRMED,
      MESSAGE_TONES.warning,
    ],
    [
      "a 409 with a code that the pinned contract does not list, as an error",
      () => errorResponse(409, "FICTIONAL_CODE"),
      MESSAGE_CONFLICT,
      MESSAGE_TONES.danger,
    ],
    [
      "a status and a code that the pinned contract does not list, as an error",
      () => errorResponse(418, "FICTIONAL_CODE"),
      MESSAGE_NOT_ACCEPTED,
      MESSAGE_TONES.danger,
    ],
  ])(
    "shows the failure of %s at the top of the confirmation, which stays open and takes the focus, and reads the keys again",
    async (_, response, message, tone) => {
      const { spy } = stubKeys({ revoke: response });
      const { screen } = await renderTab();
      const reads = keyReads(spy, MY_KEYS).length;

      const confirmation = await revokeKey(screen, PRODUCTION);

      const error = confirmation.getByText(message);
      await expect.element(error).toBeVisible();
      expect(backgroundBehind(error.element())).toBe(tone);
      await expectFocusOnError(error);
      expect(error.element().getBoundingClientRect().bottom).toBeLessThan(
        confirmation
          .getByText(
            "Scripts that use this key stop working at once. This can't be undone.",
          )
          .element()
          .getBoundingClientRect().top,
      );
      await expect.poll(() => keyReads(spy, MY_KEYS)).toHaveLength(reads + 1);
      await expect.element(confirmation).toBeVisible();
    },
  );

  test("shows the outcome in the message area, as a success, once the read of the keys after it fails, which the tab does not announce again", async () => {
    const reread = later();
    let revoked = false;
    stubKeys({
      mine: () => (revoked ? reread.promise : keysResponse(EVERY_KEY)),
      revoke: () => {
        revoked = true;
        return revokedResponse(PRODUCTION);
      },
    });
    const { screen } = await renderTab();
    const text = "API key ci.production revoked.";

    const confirmation = await revokeKey(screen, PRODUCTION);

    await expect.element(confirmation).not.toBeInTheDocument();
    expect(announcementsOf()).toEqual([]);
    reread.resolve(errorResponse(503, "DATABASE_UNAVAILABLE"));

    const message = areaMessage(screen, text);
    await expect.element(message).toBeVisible();
    expect(backgroundBehind(message.element())).toBe(MESSAGE_TONES.success);
    await frames();
    expect(timesAnnounced(text)).toBe(1);
  });

  test("shows Revoke that ends after the user left the tab in the message area, naming the API keys of the user with a link to them", async () => {
    const response = later();
    stubKeys({ revoke: () => response.promise });
    const { router, screen } = await renderTab();
    await revokeKey(screen, PRODUCTION);
    await leaveForOverview(router, screen);

    response.resolve(revokedResponse(PRODUCTION));

    const message = areaMessage(
      screen,
      "API keys of John Doe: API key ci.production revoked.",
    );
    await expect.element(message).toBeVisible();
    expect(backgroundBehind(message.element())).toBe(MESSAGE_TONES.success);
    const link = message.getByRole("link", { name: "API keys of John Doe" });
    await expect.element(link).toHaveAttribute("href", OWN_PATH);

    await link.click();

    await expect.poll(() => router.state.location.href).toBe(OWN_PATH);
    await expect.element(tableOf(screen)).toBeVisible();
  });
});

test("waits for the user of the page, with the tab selected, and reads the keys once the user has arrived", async () => {
  const person = later();
  const { spy } = stubKeys({ person: () => person.promise });

  const { screen } = await renderApp(OWN_PATH);

  await expect.element(heading(screen, "User")).toBeVisible();
  await expect
    .element(screen.getByRole("tab", { name: "API keys" }))
    .toHaveAttribute("aria-selected", "true");
  expect(tableOf(screen).query()).toBeNull();
  expect(keyReads(spy, MY_KEYS)).toEqual([]);

  person.resolve(jsonResponse(200, { data: JOHN }));

  await expect.poll(() => namesOf(screen)).toEqual(EVERY_KEY.map(nameOf));
  await expect.element(heading(screen, "John Doe")).toBeVisible();
  expect(keyReads(spy, MY_KEYS)).toEqual([readOf()]);
});
