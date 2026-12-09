import { CalendarDateTime } from "@internationalized/date";
import { describe, expect, test, vi } from "vitest";
import { page, userEvent, type Locator } from "vitest/browser";
import "../../styles.css";
import type { ApiKeyData } from "../../api/generated/model";
import { UNTYPED, type Typed } from "../../components/date-field";
import { formatUtcDateTime, timeZoneName } from "../../components/date-time";
import { errorResponse, validationError } from "../../test-api";
import { bodyConstraints } from "../../test-contract";
import { nextFrames } from "../../test-frames";
import {
  expirationOf,
  NAME_MAX_LENGTH,
  nameError,
  normalizedName,
} from "./create-dialog";
import {
  announcementsOf,
  areaMessage,
  backgroundBehind,
  bodiesTo,
  createButton,
  createDialog,
  createdResponse,
  expectAnnounced,
  heading,
  keyReads,
  keysResponse,
  LAPTOP,
  later,
  leaveForActivity,
  mainContent,
  MESSAGE_CONFLICT,
  MESSAGE_FORBIDDEN,
  MESSAGE_NOT_ACCEPTED,
  MESSAGE_TONES,
  MESSAGE_UNCONFIRMED,
  MY_IDENTITY_EVENTS,
  MY_KEYS,
  nameField,
  nameOf,
  namesOf,
  NEW_LISTED,
  openCreate,
  OWN_PATH,
  panelOf,
  pathsWith,
  prepareEachTest,
  press,
  readText,
  REFERENCE,
  renderTab,
  SECRET,
  stubKeys,
  type Screen,
} from "./test-support";

// Create API key of the tab API keys
// (src/routes/user-api-keys/create-dialog.tsx; docs/screens/user.md,
// Actions; States), at the browser's default text size, in the light theme.
// Its dates and times are local times of the browser, sent in UTC as the API
// takes them, so that the tests hold in every time zone.

prepareEachTest();

const MESSAGE_INVALID = "This value isn't valid.";
const MESSAGE_NO_NAME = "Enter a name.";
const MESSAGE_NAME_INVALID =
  "Use 1 to 128 letters, digits, dots, hyphens, and underscores.";
const MESSAGE_NAME_TAKEN =
  "Another API key of yours that isn't revoked has this name, also if it has expired. Choose another name, or revoke that key first.";
const MESSAGE_INCOMPLETE = "Enter the day, the month, the year, and the time.";
const MESSAGE_PAST = "Enter a date and time in the future.";
const MESSAGE_TOO_LATE = "Enter a date and time up to 30 Dec 9999, 23:59.";
const NAME_DESCRIPTION =
  "Letters, digits, dots, hyphens, and underscores, such as ci.production. Sentinel keeps it in lower case.";
const SHOWN_ONCE =
  "The key of ci.production. Copy it now and keep it safe: Sentinel shows it only this once.";
const COPY_FAILED =
  "The key couldn't be copied. Select it and copy it yourself.";
const CREATED_ELSEWHERE =
  "API key ci.production created. Its key can't be shown again: revoke it and create another if you need it.";

// The instant of a date and time in the time zone of the browser, in
// milliseconds since the epoch.
function local(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
): number {
  return new Date(year, month - 1, day, hour, minute).getTime();
}

// The expiration of the tests, 25 Nov 2099, 13:00 in the time zone of the
// browser.
const EXPIRES = local(2099, 11, 25, 13, 0);

// A number of two digits, such as 05.
function two(value: number): string {
  return String(value).padStart(2, "0");
}

// The digits that the user types for an instant, in the order of the parts
// of the field: the day, the month, the year, the hour, and the minute, in
// the time zone of the browser.
function digitsOf(instant: number): string {
  const date = new Date(instant);
  return [
    two(date.getDate()),
    two(date.getMonth() + 1),
    String(date.getFullYear()),
    two(date.getHours()),
    two(date.getMinutes()),
  ].join("");
}

function expirationField(dialog: Locator): Locator {
  return dialog.getByRole("group", {
    name: "Expiration (optional)",
    exact: true,
  });
}

// A part of the expiration: 0 the day, 1 the month, 2 the year, 3 the hour,
// 4 the minute.
function partOf(dialog: Locator, index: number): Locator {
  return expirationField(dialog).getByRole("spinbutton").nth(index);
}

// What the expiration shows, such as 25/11/2099, 13:00, without the marks
// that isolate the direction of the time.
function shownIn(dialog: Locator): string {
  return (expirationField(dialog).element().textContent ?? "").replace(
    /[\u2066-\u2069]/g,
    "",
  );
}

// Types digits into the expiration from its day, which takes the focus as
// from the keyboard, without opening the calendar.
async function typeExpiration(dialog: Locator, digits: string) {
  const day = partOf(dialog, 0).element();
  if (day instanceof HTMLElement) {
    day.focus();
  }
  await userEvent.keyboard(digits);
}

// The calendar that is open, over the dialog, in a popover of the page.
function calendar(): Locator {
  return page.getByRole("dialog").filter({ has: page.getByRole("grid") });
}

// Opens the calendar of the expiration with its button.
async function openCalendar(dialog: Locator) {
  await expirationField(dialog)
    .getByRole("button", {
      name: "Calendar Expiration (optional)",
      exact: true,
    })
    .click();
  await expect.element(calendar()).toBeVisible();
}

// The days of the month that the calendar shows, each with whether it
// enables it.
function daysOf(): [number, boolean][] {
  return calendar()
    .getByRole("grid")
    .getByRole("button")
    .elements()
    .filter((cell) => getComputedStyle(cell).visibility !== "hidden")
    .map((cell) => [
      Number(cell.textContent),
      cell.getAttribute("aria-disabled") !== "true",
    ]);
}

// Presses keys, and waits until the page has handled them: until the browser
// has dispatched the release of the last key, after every handler of the
// presses before it has run.
async function pressHandled(keys: string, last: string) {
  const released: string[] = [];
  const release = (event: KeyboardEvent) => {
    released.push(event.key);
  };
  window.addEventListener("keyup", release, true);
  try {
    await userEvent.keyboard(keys);
    await expect.poll(() => released).toContain(last);
  } finally {
    window.removeEventListener("keyup", release, true);
  }
}

function buttonOf(dialog: Locator, name: string): Locator {
  return dialog.getByRole("button", { name, exact: true });
}

// Submits the form with Create API key, with the pointer, for values that
// are valid.
async function submit(dialog: Locator) {
  await buttonOf(dialog, "Create API key").click();
}

// Submits the form with Create API key from the keyboard, for values that
// are not valid: leaving a field shows its error, which moves the button
// away from a pointer before its press ends.
async function submitFromKeyboard(dialog: Locator) {
  await press(buttonOf(dialog, "Create API key"));
}

// The texts of the status regions of a dialog.
function statusTexts(dialog: Locator): string[] {
  return dialog
    .getByRole("status")
    .elements()
    .map((status) => status.textContent ?? "");
}

function createdDialog(screen: Screen): Locator {
  return screen.getByRole("dialog", { name: "API key created", exact: true });
}

function discardDialog(screen: Screen): Locator {
  return screen.getByRole("dialog", { name: "Discard changes?" });
}

// Answers List My API Keys with the keys, and Create API Key with the new
// key, which the list then returns first, and returns the stub and the spy.
function stubCreation(before: readonly ApiKeyData[] = [LAPTOP]) {
  let keys = [...before];
  return stubKeys({
    mine: () => keysResponse(keys),
    create: () => {
      keys = [NEW_LISTED, ...keys];
      return createdResponse();
    },
  });
}

// Creates ci.production from a dialog that the test opened, and waits until
// it shows the key.
async function create(screen: Screen, dialog: Locator) {
  await nameField(dialog).fill("ci.production");
  await submit(dialog);
  const created = createdDialog(screen);
  await expect.element(created).toBeVisible();
  return created;
}

describe("the form", () => {
  test("opens alone, 488 px wide, with Name, which takes the focus, and Expiration, optional, then Cancel and Create API key", async () => {
    stubKeys();
    const { screen } = await renderTab();

    const dialog = await openCreate(screen);

    expect(dialog.element().getBoundingClientRect().width).toBe(488);
    await expect.element(nameField(dialog)).toHaveValue("");
    await expect.element(nameField(dialog)).toBeRequired();
    await expect.element(expirationField(dialog)).toBeVisible();
    expect(shownIn(dialog)).toBe("dd/mm/yyyy, ––:––");
    expect(
      dialog
        .getByRole("button")
        .elements()
        .map((button) => readText(button))
        .slice(-2),
    ).toEqual(["Cancel", "Create API key"]);
  });

  test("describes Name, and Expiration by what a key without one does and by the time zone of the browser, and, once complete, by the same instant in UTC", async () => {
    stubKeys();
    const { screen } = await renderTab();
    const dialog = await openCreate(screen);

    await expect
      .element(nameField(dialog))
      .toHaveAccessibleDescription(NAME_DESCRIPTION);
    const zone = `Without one, the key never expires. In your time zone, ${timeZoneName(Date.now())}.`;
    await expect.element(dialog.getByText(zone, { exact: true })).toBeVisible();
    await expect.element(partOf(dialog, 0)).toHaveAccessibleDescription(zone);

    await typeExpiration(dialog, digitsOf(EXPIRES));

    const withUtc = `In your time zone, ${timeZoneName(EXPIRES)}: ${formatUtcDateTime(EXPIRES)} UTC.`;
    await expect
      .element(dialog.getByText(withUtc, { exact: true }))
      .toBeVisible();
    expect(dialog.getByText(zone).query()).toBeNull();
  });

  test("creates the key with Create API Key, the name as typed, which Sentinel normalizes, and no expiration, then shows the key once, in a dialog titled API key created that takes the focus itself", async () => {
    const { spy } = stubCreation();
    const { screen } = await renderTab();
    const dialog = await openCreate(screen);

    await nameField(dialog).fill("  CI.Production  ");
    await submit(dialog);

    const created = createdDialog(screen);
    await expect.element(created).toHaveFocus();
    expect(bodiesTo(spy, "POST", MY_KEYS)).toEqual([
      { name: "  CI.Production  ", expires_at: null },
    ]);
    expect(createDialog(screen).query()).toBeNull();
    await expect
      .element(created.getByText(SHOWN_ONCE, { exact: true }))
      .toBeVisible();
    const key = created.getByText(SECRET, { exact: true });
    await expect.element(key).toBeVisible();
    expect(key.element().tagName).toBe("CODE");
    expect(getComputedStyle(key.element()).fontFamily).toMatch(/mono/i);
    expect(
      created
        .getByRole("button")
        .elements()
        .map((button) => readText(button)),
    ).toEqual(["Copy", "Close"]);
  });

  test("sends the expiration typed as the instant in UTC", async () => {
    const { spy } = stubCreation();
    const { screen } = await renderTab();
    const dialog = await openCreate(screen);
    await nameField(dialog).fill("ci.production");
    await typeExpiration(dialog, digitsOf(EXPIRES));

    await submit(dialog);

    await expect.element(createdDialog(screen)).toBeVisible();
    expect(bodiesTo(spy, "POST", MY_KEYS)).toEqual([
      { name: "ci.production", expires_at: new Date(EXPIRES).toISOString() },
    ]);
  });

  test("submits with Enter in a part of the expiration", async () => {
    const { spy } = stubCreation();
    const { screen } = await renderTab();
    const dialog = await openCreate(screen);
    await nameField(dialog).fill("ci.production");
    await typeExpiration(dialog, digitsOf(EXPIRES));

    await userEvent.keyboard("{Enter}");

    await expect.element(createdDialog(screen)).toBeVisible();
    expect(bodiesTo(spy, "POST", MY_KEYS)).toHaveLength(1);
  });

  test.each([
    ["a name of 128 characters", "a".repeat(128)],
    [
      "a name of 128 characters once trimmed, in upper case",
      `  ${"A".repeat(127)}.  `,
    ],
    ["every character that the rule takes", "ab-C_9.z"],
  ])("accepts %s", async (_, name) => {
    const { spy } = stubCreation();
    const { screen } = await renderTab();
    const dialog = await openCreate(screen);

    await nameField(dialog).fill(name);
    await submit(dialog);

    await expect.element(createdDialog(screen)).toBeVisible();
    expect(bodiesTo(spy, "POST", MY_KEYS)).toEqual([
      { name, expires_at: null },
    ]);
  });

  test.each([
    ["an empty name", "", MESSAGE_NO_NAME],
    ["a name of whitespace alone", "   ", MESSAGE_NO_NAME],
    ["a name of 129 characters", "a".repeat(129), MESSAGE_NAME_INVALID],
    ["a name with a space", "ci production", MESSAGE_NAME_INVALID],
    ["a name with a slash", "ci/prod", MESSAGE_NAME_INVALID],
    ["a name with another letter", "ä", MESSAGE_NAME_INVALID],
  ])(
    "states the error of %s at Name, which the browser's check gives the focus, read with its error and not announced, without a request",
    async (_, name, message) => {
      const { spy } = stubKeys();
      const { screen } = await renderTab();
      const dialog = await openCreate(screen);
      if (name !== "") {
        await nameField(dialog).fill(name);
      }

      await submitFromKeyboard(dialog);

      const field = nameField(dialog);
      await expect
        .element(field)
        .toHaveAccessibleDescription(`${NAME_DESCRIPTION} ${message}`);
      await expect.element(field).toBeInvalid();
      await expect.element(field).toHaveFocus();
      await nextFrames();
      expect(announcementsOf().join(" ")).not.toContain(message);
      expect(pathsWith(spy, "POST")).toEqual([]);
    },
  );

  test.each([
    ["an empty name", "", MESSAGE_NO_NAME],
    ["a name with a space", "ci production", MESSAGE_NAME_INVALID],
  ])(
    "announces the error of %s after Enter in Name, which the browser's check leaves there, after its label, while Name keeps the focus, without a request",
    async (_, name, message) => {
      const { spy } = stubKeys();
      const { screen } = await renderTab();
      const dialog = await openCreate(screen);
      const field = nameField(dialog);
      await expect.element(field).toHaveFocus();
      if (name !== "") {
        await userEvent.keyboard(name);
      }

      await userEvent.keyboard("{Enter}");

      await expect
        .element(field)
        .toHaveAccessibleDescription(`${NAME_DESCRIPTION} ${message}`);
      await expectAnnounced(`Name: ${message}`, field);
      expect(pathsWith(spy, "POST")).toEqual([]);
    },
  );

  test.each([
    ["only some of its parts", "2511", MESSAGE_INCOMPLETE],
    ["an instant in the past", "010120201000", MESSAGE_PAST],
    ["a day after 30 Dec 9999", "311299990000", MESSAGE_TOO_LATE],
  ])(
    "states the error of an expiration of %s at Expiration, announced after its label, while the focus stays on Create API key, without a request",
    async (_, digits, message) => {
      const { spy } = stubKeys();
      const { screen } = await renderTab();
      const dialog = await openCreate(screen);
      await nameField(dialog).fill("ci.production");
      await typeExpiration(dialog, digits);

      await submit(dialog);

      await expect
        .element(dialog.getByText(message, { exact: true }))
        .toBeVisible();
      await expectAnnounced(
        `Expiration: ${message}`,
        buttonOf(dialog, "Create API key"),
      );
      await expect
        .element(partOf(dialog, 0))
        .toHaveAccessibleDescription(
          new RegExp(`${message.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`),
        );
      expect(
        expirationField(dialog)
          .getByRole("spinbutton")
          .elements()
          .every((part) => part.getAttribute("aria-invalid") === "true"),
      ).toBe(true);
      expect(pathsWith(spy, "POST")).toEqual([]);
    },
  );

  test("takes the expiration of 30 Dec 9999, 23:59", async () => {
    const { spy } = stubCreation();
    const { screen } = await renderTab();
    const dialog = await openCreate(screen);
    await nameField(dialog).fill("ci.production");
    await typeExpiration(dialog, "301299992359");

    await submit(dialog);

    await expect.element(createdDialog(screen)).toBeVisible();
    expect(bodiesTo(spy, "POST", MY_KEYS)).toEqual([
      {
        name: "ci.production",
        expires_at: new Date(local(9999, 12, 30, 23, 59)).toISOString(),
      },
    ]);
  });

  test("enables in the calendar of Expiration the days from today, on the month of today without an expiration, and none of the months before", async () => {
    stubKeys();
    const { screen } = await renderTab();
    const dialog = await openCreate(screen);

    await openCalendar(dialog);

    const now = new Date();
    const length = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    expect(daysOf()).toEqual(
      Array.from({ length }, (_day, index) => [
        index + 1,
        index + 1 >= now.getDate(),
      ]),
    );
    await expect
      .element(calendar().getByRole("button", { name: "Previous month" }))
      .toBeDisabled();
  });

  test("enables in the calendar of Expiration the days up to 30 Dec 9999, and none after it", async () => {
    stubKeys();
    const { screen } = await renderTab();
    const dialog = await openCreate(screen);
    await typeExpiration(dialog, "151299991200");

    await openCalendar(dialog);

    // December 9999, the month of the expiration, whose 31st is disabled.
    expect(daysOf()).toEqual(
      Array.from({ length: 31 }, (_day, index) => [index + 1, index + 1 <= 30]),
    );
    await expect
      .element(calendar().getByRole("button", { name: "Next month" }))
      .toBeDisabled();
  });

  test("removes the error of the expiration once the user changes it", async () => {
    stubKeys();
    const { screen } = await renderTab();
    const dialog = await openCreate(screen);
    await nameField(dialog).fill("ci.production");
    await typeExpiration(dialog, "2511");
    await submit(dialog);
    const error = dialog.getByText(MESSAGE_INCOMPLETE, { exact: true });
    await expect.element(error).toBeVisible();

    await typeExpiration(dialog, "2099");

    await expect.element(error).not.toBeInTheDocument();
  });
});

describe("the failures", () => {
  test.each([
    [
      "422 AUTH_API_KEY_NAME_INVALID",
      () => errorResponse(422, "AUTH_API_KEY_NAME_INVALID"),
      MESSAGE_NAME_INVALID,
    ],
    [
      "409 AUTH_API_KEY_NAME_CONFLICT",
      () => errorResponse(409, "AUTH_API_KEY_NAME_CONFLICT"),
      MESSAGE_NAME_TAKEN,
    ],
    [
      "a field error of the name",
      () => validationError([["body", "name"]]),
      MESSAGE_INVALID,
    ],
  ])(
    "shows %s at Name, announced after its label, while the focus stays on Create API key, and keeps the input",
    async (_, response, message) => {
      const { spy } = stubKeys({ create: response });
      const { screen } = await renderTab();
      const dialog = await openCreate(screen);
      await nameField(dialog).fill("ci.production");
      await typeExpiration(dialog, digitsOf(EXPIRES));
      const reads = keyReads(spy, MY_KEYS).length;

      await submit(dialog);

      const field = nameField(dialog);
      await expect
        .element(field)
        .toHaveAccessibleDescription(`${NAME_DESCRIPTION} ${message}`);
      await expect.element(field).toBeInvalid();
      await expectAnnounced(
        `Name: ${message}`,
        buttonOf(dialog, "Create API key"),
      );
      await expect.element(field).toHaveValue("ci.production");
      expect(shownIn(dialog)).toBe("25/11/2099, 13:00");
      // Whatever its outcome, the tab reads the keys again.
      await expect.poll(() => keyReads(spy, MY_KEYS)).toHaveLength(reads + 1);
      // The error goes once the user changes the name and leaves the field.
      await field.fill("ci.other");
      await userEvent.keyboard("{Tab}");
      await expect.element(field).not.toBeInvalid();
    },
  );

  test.each([
    [
      "400 AUTH_API_KEY_INVALID_EXPIRY",
      () => errorResponse(400, "AUTH_API_KEY_INVALID_EXPIRY"),
      MESSAGE_PAST,
    ],
    [
      "a field error of the expiration",
      () => validationError([["body", "expires_at"]]),
      MESSAGE_INVALID,
    ],
  ])(
    "shows %s at Expiration, announced after its label, while the focus stays on Create API key",
    async (_, response, message) => {
      stubKeys({ create: response });
      const { screen } = await renderTab();
      const dialog = await openCreate(screen);
      await nameField(dialog).fill("ci.production");
      await typeExpiration(dialog, digitsOf(EXPIRES));

      await submit(dialog);

      await expect
        .element(dialog.getByText(message, { exact: true }))
        .toBeVisible();
      await expectAnnounced(
        `Expiration: ${message}`,
        buttonOf(dialog, "Create API key"),
      );
      await expect.element(nameField(dialog)).not.toBeInvalid();
    },
  );

  test("announces 409 AUTH_API_KEY_NAME_CONFLICT after Enter in Name, after its label, while Name keeps the focus", async () => {
    stubKeys({
      create: () => errorResponse(409, "AUTH_API_KEY_NAME_CONFLICT"),
    });
    const { screen } = await renderTab();
    const dialog = await openCreate(screen);
    const field = nameField(dialog);
    await field.fill("ci.production");

    await userEvent.keyboard("{Enter}");

    await expect
      .element(field)
      .toHaveAccessibleDescription(`${NAME_DESCRIPTION} ${MESSAGE_NAME_TAKEN}`);
    await expectAnnounced(`Name: ${MESSAGE_NAME_TAKEN}`, field);
  });

  test.each([
    [
      "a change that Sentinel did not confirm, as a warning",
      () => errorResponse(503, "SERVICE_UNAVAILABLE"),
      MESSAGE_UNCONFIRMED,
      MESSAGE_TONES.warning,
      `${MESSAGE_UNCONFIRMED} ${REFERENCE}`,
    ],
    [
      "a network failure, as a warning",
      () => Promise.reject(new TypeError("Failed to fetch")),
      MESSAGE_UNCONFIRMED,
      MESSAGE_TONES.warning,
      MESSAGE_UNCONFIRMED,
    ],
    [
      "409 USER_INACTIVE, which the screen does not handle specifically, as an error",
      () => errorResponse(409, "USER_INACTIVE"),
      MESSAGE_CONFLICT,
      MESSAGE_TONES.danger,
      MESSAGE_CONFLICT,
    ],
    [
      "403 AUTH_SESSION_REQUIRED, which the screen does not handle specifically, as an error",
      () => errorResponse(403, "AUTH_SESSION_REQUIRED"),
      MESSAGE_FORBIDDEN,
      MESSAGE_TONES.danger,
      MESSAGE_FORBIDDEN,
    ],
    [
      "a VALIDATION_ERROR of no field, as an error",
      () => validationError([["body"]]),
      MESSAGE_NOT_ACCEPTED,
      MESSAGE_TONES.danger,
      MESSAGE_NOT_ACCEPTED,
    ],
    [
      "a VALIDATION_ERROR of another member, as an error",
      () => validationError([["query", "fictional"]]),
      MESSAGE_NOT_ACCEPTED,
      MESSAGE_TONES.danger,
      MESSAGE_NOT_ACCEPTED,
    ],
    [
      "a 422 with a code that the pinned contract does not list, as an error",
      () => errorResponse(422, "FICTIONAL_CODE"),
      MESSAGE_NOT_ACCEPTED,
      MESSAGE_TONES.danger,
      MESSAGE_NOT_ACCEPTED,
    ],
    [
      "a status and a code that the pinned contract does not list, as an error",
      () => errorResponse(418, "FICTIONAL_CODE"),
      MESSAGE_NOT_ACCEPTED,
      MESSAGE_TONES.danger,
      MESSAGE_NOT_ACCEPTED,
    ],
  ])(
    "shows %s at the top of the form, announced with its reference, while the focus stays on Create API key, and keeps the input, and reads the keys again",
    async (_, response, message, tone, words) => {
      const { spy } = stubKeys({ create: response });
      const { screen } = await renderTab();
      const dialog = await openCreate(screen);
      await nameField(dialog).fill("ci.production");
      const reads = keyReads(spy, MY_KEYS).length;

      await submit(dialog);

      const error = dialog.getByText(message);
      await expect.element(error).toBeVisible();
      expect(backgroundBehind(error.element())).toBe(tone);
      await expectAnnounced(words, buttonOf(dialog, "Create API key"));
      expect(error.element().getBoundingClientRect().bottom).toBeLessThan(
        nameField(dialog).element().getBoundingClientRect().top,
      );
      await expect.element(nameField(dialog)).toHaveValue("ci.production");
      await expect.element(nameField(dialog)).not.toBeInvalid();
      await expect.poll(() => keyReads(spy, MY_KEYS)).toHaveLength(reads + 1);
    },
  );

  test("shows the error of a field and of the form for a VALIDATION_ERROR with an error of another member, and announces both, while the focus stays on Create API key", async () => {
    stubKeys({
      create: () =>
        validationError([
          ["body", "name"],
          ["body", "fictional_member"],
        ]),
    });
    const { screen } = await renderTab();
    const dialog = await openCreate(screen);
    await nameField(dialog).fill("ci.production");

    await submit(dialog);

    const error = dialog.getByText(MESSAGE_NOT_ACCEPTED);
    await expect.element(error).toBeVisible();
    await expect
      .element(nameField(dialog))
      .toHaveAccessibleDescription(`${NAME_DESCRIPTION} ${MESSAGE_INVALID}`);
    await expectAnnounced(
      MESSAGE_NOT_ACCEPTED,
      buttonOf(dialog, "Create API key"),
    );
    await expectAnnounced(
      `Name: ${MESSAGE_INVALID}`,
      buttonOf(dialog, "Create API key"),
    );
  });

  test("is busy while the change is in progress, sends one request, and cannot be closed", async () => {
    const response = later();
    const { spy } = stubKeys({ create: () => response.promise });
    const { screen } = await renderTab();
    const dialog = await openCreate(screen);
    await nameField(dialog).fill("ci.production");

    await userEvent.keyboard("{Enter}");
    const button = buttonOf(dialog, "Create API key");
    await expect.element(button).toHaveAttribute("aria-disabled", "true");
    await expect.element(buttonOf(dialog, "Cancel")).toBeDisabled();
    // Enter and Escape again in Name, which keeps the focus, while the
    // change is in progress, then the frames in which React would render
    // what they set and run the effects of that render.
    await pressHandled("{Enter}{Escape}", "Escape");
    await nextFrames();
    expect(pathsWith(spy, "POST")).toEqual([MY_KEYS]);
    await expect.element(dialog).toBeVisible();
    expect(discardDialog(screen).query()).toBeNull();

    response.resolve(createdResponse());

    await expect.element(createdDialog(screen)).toBeVisible();
  });
});

describe("the question before discarding the input", () => {
  test.each(["Cancel", "Escape"])(
    "is not asked on %s while nothing was entered, which closes the dialog and returns the focus to Create API key",
    async (way) => {
      stubKeys();
      const { screen } = await renderTab();
      const dialog = await openCreate(screen);

      if (way === "Escape") {
        await userEvent.keyboard("{Escape}");
      } else {
        await buttonOf(dialog, "Cancel").click();
      }

      await expect.element(dialog).not.toBeInTheDocument();
      expect(discardDialog(screen).query()).toBeNull();
      await expect.element(createButton(screen)).toHaveFocus();
    },
  );

  test.each([
    [
      "a name",
      async (dialog: Locator) => {
        await nameField(dialog).fill("ci.production");
      },
    ],
    [
      "an expiration",
      async (dialog: Locator) => {
        await typeExpiration(dialog, "25");
      },
    ],
  ])(
    "is asked before Cancel or Escape discard %s, which Keep editing keeps and Discard drops, closing the dialog",
    async (_, enter) => {
      const { spy } = stubKeys();
      const { screen } = await renderTab();
      const dialog = await openCreate(screen);
      await enter(dialog);

      await buttonOf(dialog, "Cancel").click();

      const discard = discardDialog(screen);
      await expect
        .element(discard.getByRole("button", { name: "Keep editing" }))
        .toHaveFocus();
      await expect
        .element(
          discard.getByText("The API key that you entered isn't created.", {
            exact: true,
          }),
        )
        .toBeVisible();
      await discard.getByRole("button", { name: "Keep editing" }).click();
      await expect.element(discard).not.toBeInTheDocument();
      await expect.element(dialog).toBeVisible();

      nameField(dialog).element().focus();
      await userEvent.keyboard("{Escape}");
      await expect.element(discard).toBeVisible();
      await discard
        .getByRole("button", { name: "Discard", exact: true })
        .click();

      await expect.element(dialog).not.toBeInTheDocument();
      await expect.element(createButton(screen)).toHaveFocus();
      expect(pathsWith(spy, "POST")).toEqual([]);
      // The dialog opens again empty.
      const again = await openCreate(screen);
      await expect.element(nameField(again)).toHaveValue("");
    },
  );

  test("is asked before a navigation discards the input, which goes on with Discard", async () => {
    stubKeys();
    const { router, screen } = await renderTab();
    const dialog = await openCreate(screen);
    await nameField(dialog).fill("ci.production");

    router.history.push("/users/jdoe/activity");

    const discard = discardDialog(screen);
    await expect.element(discard).toBeVisible();
    expect(router.state.location.pathname).toBe(OWN_PATH);
    await discard.getByRole("button", { name: "Discard", exact: true }).click();

    await expect
      .element(screen.getByRole("tabpanel", { name: "Activity" }))
      .toBeVisible();
    expect(router.state.location.pathname).toBe("/users/jdoe/activity");
  });
});

describe("the new key", () => {
  test("shows in a dialog at most 400 px wide, as a dialog that only shows values, with Copy 40 px high", async () => {
    stubCreation();
    const { screen } = await renderTab();

    const created = await create(screen, await openCreate(screen));

    // At the viewport of the tests, 1280 px wide.
    expect(created.element().getBoundingClientRect().width).toBe(400);
    expect(
      buttonOf(created, "Copy").element().getBoundingClientRect().height,
    ).toBe(40);
  });

  test("is copied to the clipboard with Copy, which says Copied. beside it, in a status region of the dialog, again in a new node after each press", async () => {
    stubCreation();
    const writeText = vi
      .spyOn(navigator.clipboard, "writeText")
      .mockResolvedValue(undefined);
    const { screen } = await renderTab();
    const created = await create(screen, await openCreate(screen));
    const copy = buttonOf(created, "Copy");

    await copy.click();

    expect(writeText).toHaveBeenCalledExactlyOnceWith(SECRET);
    const copied = created.getByText("Copied.", { exact: true });
    await expect.element(copied).toBeVisible();
    await expect.poll(() => statusTexts(created)).toContain("Copied.");
    const before = copied.element();

    await copy.click();

    await expect
      .poll(() => created.getByText("Copied.", { exact: true }).element())
      .not.toBe(before);
    expect(writeText).toHaveBeenCalledTimes(2);
  });

  test("says that the key couldn't be copied when the browser does not let Copy put it on the clipboard", async () => {
    stubCreation();
    vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(
      new DOMException("Fictional refusal", "NotAllowedError"),
    );
    const { screen } = await renderTab();
    const created = await create(screen, await openCreate(screen));

    await buttonOf(created, "Copy").click();

    await expect
      .element(created.getByText(COPY_FAILED, { exact: true }))
      .toBeVisible();
    await expect.poll(() => statusTexts(created)).toContain(COPY_FAILED);
    expect(created.getByText("Copied.").query()).toBeNull();
  });

  test.each(["Close", "Escape"])(
    "goes with the dialog on %s, without a question, and the table shows the new key once the keys are read again",
    async (way) => {
      const { spy } = stubCreation();
      const { screen } = await renderTab();
      const reads = keyReads(spy, MY_KEYS).length;
      const created = await create(screen, await openCreate(screen));

      if (way === "Escape") {
        await userEvent.keyboard("{Escape}");
      } else {
        await buttonOf(created, "Close").click();
      }

      await expect.element(created).not.toBeInTheDocument();
      expect(discardDialog(screen).query()).toBeNull();
      expect(screen.getByText(SECRET).query()).toBeNull();
      await expect
        .poll(() => namesOf(screen))
        .toEqual([nameOf(NEW_LISTED), nameOf(LAPTOP)]);
      expect(keyReads(spy, MY_KEYS)).toHaveLength(reads + 1);
      await expect.element(createButton(screen)).toHaveFocus();
    },
  );

  test("is shown after a creation from the empty state, whose Create API key leaves with it, and the focus then moves to the screen's heading", async () => {
    stubCreation([]);
    const { screen } = await renderTab();
    const creates = panelOf(screen).getByRole("button", {
      name: "Create API key",
    });
    await creates.nth(1).click();
    const dialog = createDialog(screen);
    await expect.element(nameField(dialog)).toHaveFocus();
    const created = await create(screen, dialog);

    await buttonOf(created, "Close").click();

    await expect.poll(() => namesOf(screen)).toEqual([nameOf(NEW_LISTED)]);
    await expect.element(heading(screen, "John Doe")).toHaveFocus();
  });
});

describe("a creation that ends after the user left the tab", () => {
  test("shows in the message area that the key was created and that it can't be shown again, naming the API keys of the user with a link to them, without the key", async () => {
    const response = later();
    stubKeys({ create: () => response.promise });
    const { router, screen } = await renderTab();
    const dialog = await openCreate(screen);
    await nameField(dialog).fill("ci.production");
    await submit(dialog);
    await expect
      .element(buttonOf(dialog, "Create API key"))
      .toHaveAttribute("aria-disabled", "true");

    await leaveForActivity(router, screen);
    response.resolve(createdResponse());

    const message = areaMessage(
      screen,
      `API keys of John Doe: ${CREATED_ELSEWHERE}`,
    );
    await expect.element(message).toBeVisible();
    expect(backgroundBehind(message.element())).toBe(MESSAGE_TONES.success);
    await expect
      .element(message.getByRole("link", { name: "API keys of John Doe" }))
      .toHaveAttribute("href", OWN_PATH);
    expect(screen.getByText(SECRET).query()).toBeNull();
    expect(createdDialog(screen).query()).toBeNull();
  });

  test("reads the identity events of the user again, which Sentinel records the creation in, when the user waits for it in the tab Identity audit log", async () => {
    const response = later();
    const { spy } = stubKeys({ create: () => response.promise });
    const { router, screen } = await renderTab();
    const dialog = await openCreate(screen);
    await nameField(dialog).fill("ci.production");
    await submit(dialog);
    await expect
      .element(buttonOf(dialog, "Create API key"))
      .toHaveAttribute("aria-disabled", "true");

    await router.navigate({
      to: "/users/$username/identity-audit-log",
      params: { username: "jdoe" },
    });
    await expect
      .element(screen.getByText("No events.", { exact: true }))
      .toBeVisible();
    const reads = keyReads(spy, MY_IDENTITY_EVENTS).length;
    response.resolve(createdResponse());

    await expect
      .poll(() => keyReads(spy, MY_IDENTITY_EVENTS))
      .toHaveLength(reads + 1);
  });

  test("shows a change that Sentinel did not confirm in the message area, as a warning, naming the API keys of the user", async () => {
    const response = later();
    stubKeys({ create: () => response.promise });
    const { router, screen } = await renderTab();
    const dialog = await openCreate(screen);
    await nameField(dialog).fill("ci.production");
    await submit(dialog);
    await expect
      .element(buttonOf(dialog, "Create API key"))
      .toHaveAttribute("aria-disabled", "true");

    await leaveForActivity(router, screen);
    response.resolve(errorResponse(503, "SERVICE_UNAVAILABLE"));

    const shown = mainContent(screen).getByText(
      `API keys of John Doe: ${MESSAGE_UNCONFIRMED}`,
    );
    await expect.element(shown).toBeVisible();
    expect(backgroundBehind(shown.element())).toBe(MESSAGE_TONES.warning);
  });
});

// What the expiration field holds once the user typed a complete date and
// time.
function complete(value: CalendarDateTime): Typed {
  return { kind: "complete", value, edited: true };
}

describe("the checks of the form", () => {
  test("normalize a name as Sentinel does: trimmed, in lower case", () => {
    expect(normalizedName("  CI.Production  ")).toBe("ci.production");
    expect(normalizedName("\tScanner-01\n")).toBe("scanner-01");
  });

  test.each([
    ["", MESSAGE_NO_NAME],
    [" \t ", MESSAGE_NO_NAME],
    ["a".repeat(129), MESSAGE_NAME_INVALID],
    [` ${"a".repeat(129)} `, MESSAGE_NAME_INVALID],
    ["ci production", MESSAGE_NAME_INVALID],
    ["ci/prod", MESSAGE_NAME_INVALID],
    ["ci+prod", MESSAGE_NAME_INVALID],
    ["ä", MESSAGE_NAME_INVALID],
    ["😀", MESSAGE_NAME_INVALID],
  ])("refuse the name %j", (name, message) => {
    expect(nameError(name)).toBe(message);
  });

  test.each([
    "a",
    "a".repeat(128),
    ` ${"A".repeat(128)} `,
    "ci.production",
    "  CI.Production  ",
    "scanner_01-b",
    "0",
    ".-_",
  ])("accept the name %j", (name) => {
    expect(nameError(name)).toBeNull();
  });

  // The API Key Name Rule, which Sentinel states in the description of the
  // name alone, since it applies to the name once normalized (Sentinel
  // docs/features/identity/api-key-management.md, API Key Name Rule): the
  // pinned OpenAPI document publishes no keyword for the name, so a later
  // pinned version that adds one fails here, and the check of the form is
  // compared with it then (docs/conventions.md, Tests).
  test("follow the rule of the name that Create API Key states in its description, without a published keyword, and send an expiration in the format that it publishes", () => {
    expect(bodyConstraints("post", "/api/v1/api-keys", "name")).toEqual({});
    expect(NAME_MAX_LENGTH).toBe(128);
    expect(bodyConstraints("post", "/api/v1/api-keys", "expires_at")).toEqual({
      format: "date-time",
    });
  });

  test.each<[string, Typed]>([
    ["an empty field", UNTYPED],
    ["a field that the user emptied", { kind: "empty", edited: true }],
  ])("send no expiration for %s", (_, typed) => {
    expect(expirationOf(typed, Date.now())).toEqual({ value: null });
  });

  test("refuse an expiration with only some of its parts", () => {
    expect(
      expirationOf({ kind: "incomplete", edited: true }, Date.now()),
    ).toEqual({ error: MESSAGE_INCOMPLETE });
  });

  test("send an expiration in the future as the instant in UTC", () => {
    const value = new CalendarDateTime(2099, 11, 25, 13, 0);

    const expiration = expirationOf(complete(value), EXPIRES - 60_000);

    // In UTC, as toISOString gives it, such as 2099-11-25T12:00:00.000Z.
    expect(expiration).toEqual({ value: new Date(EXPIRES).toISOString() });
  });

  test.each([
    ["at the instant of the check", 0],
    ["before the instant of the check", 1],
  ])("refuse an expiration %s", (_, after) => {
    const value = new CalendarDateTime(2099, 11, 25, 13, 0);

    expect(expirationOf(complete(value), EXPIRES + after)).toEqual({
      error: MESSAGE_PAST,
    });
  });

  test("take an expiration up to the last minute of 30 Dec 9999, and refuse one on a later day", () => {
    const now = Date.now();

    expect(
      expirationOf(complete(new CalendarDateTime(9999, 12, 30, 23, 59)), now),
    ).toEqual({
      value: new Date(local(9999, 12, 30, 23, 59)).toISOString(),
    });
    expect(
      expirationOf(complete(new CalendarDateTime(9999, 12, 31, 0, 0)), now),
    ).toEqual({ error: MESSAGE_TOO_LATE });
  });
});
