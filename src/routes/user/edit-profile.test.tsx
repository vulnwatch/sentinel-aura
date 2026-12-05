import { describe, expect, test } from "vitest";
import { userEvent, type Locator } from "vitest/browser";
import "../../styles.css";
import type { UserData } from "../../api/generated/model";
import { errorResponse, validationError } from "../../test-api";
import { bodyConstraints } from "../../test-contract";
import {
  backgroundBehind,
  expectFocusOnError,
  expectFocusSettledOn,
  later,
  mainContent,
  MESSAGE_CONFLICT,
  MESSAGE_FORBIDDEN,
  MESSAGE_GONE,
  MESSAGE_NOT_ACCEPTED,
  MESSAGE_TONES,
  MESSAGE_UNCONFIRMED,
  nextFrames,
  press,
  readText,
} from "../user-api-keys/test-support";
import { FULL_NAME_MAX_LENGTH } from "./edit-profile";
import {
  actionsButton,
  ANA,
  ANA_PROFILE,
  bodiesTo,
  botBox,
  buttonOf,
  changesOf,
  discardDialog,
  editProfileDialog,
  emailField,
  fullNameField,
  heading,
  JOHN_PROFILE,
  leavePage,
  ME,
  OTHER_PROFILE,
  OWN_PROFILE,
  openEditProfile,
  prepareEachTest,
  profileOf,
  profilePath,
  readsEnded,
  readsOf,
  renderPage,
  returnToForeground,
  seedWaitingReads,
  invalidatedReads,
  stubPage,
  toggle,
  userPath,
} from "./test-support";

// Edit profile…, the dialog that Actions opens in the heading row of the page
// of a user (src/routes/user/edit-profile.tsx; docs/screens/user.md,
// Actions; States), at the browser's default text size, in the light theme.
// What Actions does around it has the tests of
// src/routes/user/actions.test.tsx.

prepareEachTest();

const EMAIL_DESCRIPTION = "Sentinel keeps it in lower case.";
const FULL_NAME_DESCRIPTION = "Without one, the user shows by their username.";
const BOT_MEANING =
  "An automation operates the account, not a person. A bot account is never the assignee of a Ticket, so marking it unassigns its Tickets in New, Analysis, and Analyzed.";
const MESSAGE_NO_EMAIL = "Enter an email.";
const MESSAGE_TOO_LONG = "Enter at most 255 characters.";
const MESSAGE_INVALID = "This value isn't valid.";
const MESSAGE_EMAIL_TAKEN = "Another user has this email.";
const MESSAGE_EXTERNAL =
  "This user is external: their identity provider manages their email, full name, and bot marker.";
const REFERENCE = "Reference: 01890a5d-ac96-774b-bcce-b302099a8057";

// Update User (Admin) of Ana Garcia and of John Doe.
const ANA_PATH = profilePath(ANA.id);
const JOHN_PATH = profilePath(JOHN_PROFILE.id);

// The bodies of the requests of Update User (Admin) of Ana Garcia.
function updates(spy: ReturnType<typeof stubPage>["spy"]): unknown[] {
  return bodiesTo(spy, "PATCH", ANA_PATH);
}

// Answers for Ana Garcia with the profile that the fields give.
function showingAna(fields: Partial<UserData>) {
  return stubPage({ profiles: [JOHN_PROFILE, profileOf(ANA, fields)] });
}

// Submits the form with Save, with the pointer, for values that are valid.
async function save(dialog: Locator) {
  await buttonOf(dialog, "Save").click();
}

// Submits the form with Save from the keyboard, for values that are not
// valid: leaving a field shows its error, which moves the button away from a
// pointer before its press ends.
async function saveFromKeyboard(dialog: Locator) {
  await press(buttonOf(dialog, "Save"));
}

// The texts of the buttons of the dialog, in their order.
function buttonsOf(dialog: Locator): string[] {
  return dialog
    .getByRole("button")
    .elements()
    .map((button) => readText(button));
}

describe("the dialog", () => {
  test("opens titled by the user, 488 px wide, a form alone with Email, which takes the focus, Full name, optional, and Bot account, each with what the user has and with its description, then Cancel and Save", async () => {
    stubPage();
    const { screen } = await renderPage();

    const dialog = await openEditProfile(screen);

    expect(dialog.element().getBoundingClientRect().width).toBe(488);
    await expect
      .element(emailField(dialog))
      .toHaveValue("ana.garcia@example.com");
    await expect
      .element(emailField(dialog))
      .toHaveAccessibleDescription(EMAIL_DESCRIPTION);
    await expect.element(fullNameField(dialog)).toHaveValue("Ana Garcia");
    await expect
      .element(fullNameField(dialog))
      .toHaveAccessibleDescription(FULL_NAME_DESCRIPTION);
    await expect.element(botBox(dialog)).not.toBeChecked();
    await expect
      .element(botBox(dialog))
      .toHaveAccessibleDescription(BOT_MEANING);
    await expect
      .element(dialog.getByText(BOT_MEANING, { exact: true }))
      .toBeVisible();
    expect(buttonsOf(dialog)).toEqual(["Cancel", "Save"]);
  });

  test("shows a bot account checked, and an empty Full name for a user without one, titled by the username", async () => {
    showingAna({ bot: true, full_name: null });
    const { screen } = await renderPage(OTHER_PROFILE, "agarcia");

    const dialog = await openEditProfile(screen, "agarcia");

    await expect.element(botBox(dialog)).toBeChecked();
    await expect.element(fullNameField(dialog)).toHaveValue("");
  });

  test("shows the user as it opened until it closes, also after a read of the user changes them", async () => {
    const { stub } = stubPage();
    const { screen } = await renderPage();
    const dialog = await openEditProfile(screen);
    stub.profiles = [
      JOHN_PROFILE,
      { ...ANA_PROFILE, email: "ana@example.com", full_name: "Ana Lopez" },
    ];

    await returnToForeground();

    // The heading row behind the dialog, which keeps it from assistive
    // technologies, shows the user as the read gives them.
    await expect
      .element(
        screen.getByRole("heading", {
          level: 1,
          name: "Ana Lopez",
          exact: true,
          includeHidden: true,
        }),
      )
      .toBeInTheDocument();
    await expect.element(editProfileDialog(screen)).toBeVisible();
    await expect
      .element(emailField(dialog))
      .toHaveValue("ana.garcia@example.com");
    await expect.element(fullNameField(dialog)).toHaveValue("Ana Garcia");
  });
});

describe("the submission", () => {
  test.each<[string, (dialog: Locator) => Promise<void>, unknown, string]>([
    [
      "an email, as typed, which Sentinel trims and turns to lower case",
      async (dialog) => {
        await emailField(dialog).fill("  Ana@Example.com ");
      },
      { email: "  Ana@Example.com " },
      "Ana Garcia",
    ],
    [
      "a full name, as typed",
      async (dialog) => {
        await fullNameField(dialog).fill(" Ana María Garcia");
      },
      { full_name: " Ana María Garcia" },
      "Ana María Garcia",
    ],
    [
      "an empty full name, as null",
      async (dialog) => {
        await fullNameField(dialog).fill("");
      },
      { full_name: null },
      "agarcia",
    ],
    [
      "a full name of whitespace alone, as null",
      async (dialog) => {
        await fullNameField(dialog).fill("   ");
      },
      { full_name: null },
      "agarcia",
    ],
    [
      "the bot marker",
      async (dialog) => {
        await toggle(dialog, "Bot account");
      },
      { bot: true },
      "Ana Garcia",
    ],
    [
      "several members",
      async (dialog) => {
        await emailField(dialog).fill("ana@example.com");
        await toggle(dialog, "Bot account");
      },
      { email: "ana@example.com", bot: true },
      "Ana Garcia",
    ],
  ])(
    "sends %s with Update User (Admin), with nothing else in the body, and closes the dialog, returning the focus to Actions",
    async (_, change, body, name) => {
      const { spy } = stubPage();
      const { screen } = await renderPage();
      const dialog = await openEditProfile(screen);

      await change(dialog);
      await save(dialog);

      await expect.element(dialog).not.toBeInTheDocument();
      expect(updates(spy)).toEqual([body]);
      // Named, once the user is read again, by the name that the change gives
      // them.
      await expectFocusSettledOn(actionsButton(screen, name));
    },
  );

  test("sends the bot marker cleared for a bot account", async () => {
    const { spy } = showingAna({ bot: true });
    const { screen } = await renderPage();
    const dialog = await openEditProfile(screen);

    await toggle(dialog, "Bot account");
    await save(dialog);

    await expect.element(dialog).not.toBeInTheDocument();
    expect(updates(spy)).toEqual([{ bot: false }]);
  });

  test("sends the full name given to a user without one", async () => {
    const { spy } = showingAna({ full_name: null });
    const { screen } = await renderPage(OTHER_PROFILE, "agarcia");
    const dialog = await openEditProfile(screen, "agarcia");

    await fullNameField(dialog).fill("Ana Garcia");
    await save(dialog);

    await expect.element(dialog).not.toBeInTheDocument();
    expect(updates(spy)).toEqual([{ full_name: "Ana Garcia" }]);
  });

  test("submits with Enter in a field", async () => {
    const { spy } = stubPage();
    const { screen } = await renderPage();
    const dialog = await openEditProfile(screen);
    await fullNameField(dialog).fill("Ana Lopez");

    await userEvent.keyboard("{Enter}");

    await expect.element(dialog).not.toBeInTheDocument();
    expect(updates(spy)).toEqual([{ full_name: "Ana Lopez" }]);
  });

  test.each<
    [string, Partial<UserData>, string, (dialog: Locator) => Promise<void>]
  >([
    ["as they opened", {}, "Ana Garcia", async () => undefined],
    [
      "once changed and then restored",
      {},
      "Ana Garcia",
      async (dialog) => {
        await emailField(dialog).fill("ana@example.com");
        await toggle(dialog, "Bot account");
        await emailField(dialog).fill("ana.garcia@example.com");
        await toggle(dialog, "Bot account");
      },
    ],
    [
      "with an empty Full name, for a user without a full name",
      { full_name: null },
      "agarcia",
      async () => undefined,
    ],
    [
      "with the full name of whitespace alone that the user has",
      { full_name: "  " },
      "agarcia",
      async () => undefined,
    ],
  ])(
    "closes without a request when Save finds the fields %s, and returns the focus to Actions",
    async (_, fields, name, change) => {
      const { spy } = showingAna(fields);
      const { screen } = await renderPage(OTHER_PROFILE, name);
      const dialog = await openEditProfile(screen, name);
      await change(dialog);

      await save(dialog);

      await expect.element(dialog).not.toBeInTheDocument();
      expect(discardDialog(screen).query()).toBeNull();
      expect(changesOf(spy)).toEqual([]);
      await expectFocusSettledOn(actionsButton(screen, name));
    },
  );

  test("sends only the email that changed for a user with a full name of whitespace alone, which the field keeps", async () => {
    const { spy } = showingAna({ full_name: "  " });
    const { screen } = await renderPage(OTHER_PROFILE, "agarcia");
    const dialog = await openEditProfile(screen, "agarcia");

    await emailField(dialog).fill("ana@example.com");
    await save(dialog);

    await expect.element(dialog).not.toBeInTheDocument();
    expect(updates(spy)).toEqual([{ email: "ana@example.com" }]);
  });

  test("is busy while the change is in progress, its fields read-only, sends one request, and cannot be closed", async () => {
    const response = later();
    const { spy, stub } = stubPage();
    stub.update = () => response.promise;
    const { screen } = await renderPage();
    const dialog = await openEditProfile(screen);
    await emailField(dialog).fill("ana@example.com");

    await userEvent.keyboard("{Enter}");

    await expect
      .element(buttonOf(dialog, "Save"))
      .toHaveAttribute("aria-disabled", "true");
    await expect.element(buttonOf(dialog, "Cancel")).toBeDisabled();
    await expect.element(emailField(dialog)).toHaveAttribute("readonly");
    await expect.element(fullNameField(dialog)).toHaveAttribute("readonly");
    await expect
      .element(botBox(dialog))
      .toHaveAttribute("aria-readonly", "true");
    await toggle(dialog, "Bot account");
    // Enter and Escape again in Email, which keeps the focus, then the frames
    // in which React would render what they set and run its effects.
    emailField(dialog).element().focus();
    await userEvent.keyboard("{Enter}{Escape}");
    await nextFrames();
    await expect.element(dialog).toBeVisible();
    expect(discardDialog(screen).query()).toBeNull();
    await expect.element(botBox(dialog)).not.toBeChecked();
    expect(updates(spy)).toHaveLength(1);

    response.resolve(errorResponse(409, "USER_ALREADY_EXISTS"));

    await expect.element(emailField(dialog)).not.toHaveAttribute("readonly");
  });
});

describe("the checks", () => {
  test.each([
    ["an empty email", ""],
    ["an email of whitespace alone", "   "],
  ])(
    "say Enter an email. at Email for %s, which takes the focus, without a request",
    async (_, email) => {
      const { spy } = stubPage();
      const { screen } = await renderPage();
      const dialog = await openEditProfile(screen);
      await emailField(dialog).fill(email);
      await fullNameField(dialog).fill("Ana Lopez");

      await saveFromKeyboard(dialog);

      const field = emailField(dialog);
      await expect
        .element(field)
        .toHaveAccessibleDescription(
          `${EMAIL_DESCRIPTION} ${MESSAGE_NO_EMAIL}`,
        );
      await expect.element(field).toBeInvalid();
      await expect.element(field).toHaveFocus();
      expect(changesOf(spy)).toEqual([]);
    },
  );

  test("say Enter at most 255 characters. at Full name for a longer name, which takes the focus, without a request", async () => {
    const { spy } = stubPage();
    const { screen } = await renderPage();
    const dialog = await openEditProfile(screen);
    await fullNameField(dialog).fill("a".repeat(256));

    await saveFromKeyboard(dialog);

    const field = fullNameField(dialog);
    await expect
      .element(field)
      .toHaveAccessibleDescription(
        `${FULL_NAME_DESCRIPTION} ${MESSAGE_TOO_LONG}`,
      );
    await expect.element(field).toBeInvalid();
    await expect.element(field).toHaveFocus();
    await expect.element(emailField(dialog)).not.toBeInvalid();
    expect(changesOf(spy)).toEqual([]);
  });

  test.each([
    ["of 255 characters", "a".repeat(255)],
    [
      "of 255 characters outside the Basic Multilingual Plane, counted as Sentinel counts them",
      "😀".repeat(255),
    ],
  ])("take a full name %s", async (_, name) => {
    const { spy } = stubPage();
    const { screen } = await renderPage();
    const dialog = await openEditProfile(screen);

    await fullNameField(dialog).fill(name);
    await save(dialog);

    await expect.element(dialog).not.toBeInTheDocument();
    expect(updates(spy)).toEqual([{ full_name: name }]);
  });

  test("move the focus to the first field with an error", async () => {
    stubPage();
    const { screen } = await renderPage();
    const dialog = await openEditProfile(screen);
    await emailField(dialog).fill("");
    await fullNameField(dialog).fill("a".repeat(256));

    await saveFromKeyboard(dialog);

    await expect.element(fullNameField(dialog)).toBeInvalid();
    await expect.element(emailField(dialog)).toBeInvalid();
    await expect.element(emailField(dialog)).toHaveFocus();
  });

  test("take the error of a field away once the user types in it", async () => {
    stubPage();
    const { screen } = await renderPage();
    const dialog = await openEditProfile(screen);
    await emailField(dialog).fill("");
    await saveFromKeyboard(dialog);
    await expect.element(emailField(dialog)).toBeInvalid();

    await userEvent.keyboard("ana@example.com");

    await expect.element(emailField(dialog)).not.toBeInvalid();
    await expect
      .element(emailField(dialog))
      .toHaveAccessibleDescription(EMAIL_DESCRIPTION);
  });

  // Compared with what the pinned OpenAPI document publishes, so that a
  // change of it fails here (docs/conventions.md, Tests): the form checks
  // the length of the full name, and sends the email as typed, which
  // Sentinel checks once it has trimmed it and turned it to lower case.
  test("follow the constraints that Update User (Admin) publishes for the full name and the email", () => {
    expect(
      bodyConstraints("patch", "/api/v1/admin/users/{user}", "full_name"),
    ).toEqual({ maxLength: FULL_NAME_MAX_LENGTH });
    expect(FULL_NAME_MAX_LENGTH).toBe(255);
    expect(
      bodyConstraints("patch", "/api/v1/admin/users/{user}", "email"),
    ).toEqual({});
  });
});

describe("the failures", () => {
  test("shows 409 USER_ALREADY_EXISTS at Email, which takes the focus, keeping the input, and reads the user again", async () => {
    const { spy, stub } = stubPage();
    stub.update = () => errorResponse(409, "USER_ALREADY_EXISTS");
    const { screen } = await renderPage();
    const dialog = await openEditProfile(screen);
    await emailField(dialog).fill("ana@example.com");
    await toggle(dialog, "Bot account");
    const reads = readsOf(spy, userPath(ANA.username));

    await save(dialog);

    const field = emailField(dialog);
    await expect
      .element(field)
      .toHaveAccessibleDescription(
        `${EMAIL_DESCRIPTION} ${MESSAGE_EMAIL_TAKEN}`,
      );
    await expect.element(field).toBeInvalid();
    await expect.element(field).toHaveFocus();
    await expect.element(field).toHaveValue("ana@example.com");
    await expect.element(botBox(dialog)).toBeChecked();
    expect(dialog.getByText(MESSAGE_NOT_ACCEPTED).query()).toBeNull();
    await expect
      .poll(() => readsOf(spy, userPath(ANA.username)))
      .toBe(reads + 1);
  });

  test.each<[string, string, string]>([
    ["Email", "email", EMAIL_DESCRIPTION],
    ["Full name", "full_name", FULL_NAME_DESCRIPTION],
  ])(
    "shows a field error of a VALIDATION_ERROR at %s, by its loc, which takes the focus",
    async (_, member, description) => {
      const { stub } = stubPage();
      stub.update = () => validationError([["body", member]]);
      const { screen } = await renderPage();
      const dialog = await openEditProfile(screen);
      await emailField(dialog).fill("ana@example.com");
      await fullNameField(dialog).fill("Ana Lopez");

      await save(dialog);

      const field =
        member === "email" ? emailField(dialog) : fullNameField(dialog);
      await expect
        .element(field)
        .toHaveAccessibleDescription(`${description} ${MESSAGE_INVALID}`);
      await expect.element(field).toHaveFocus();
      expect(dialog.getByText(MESSAGE_NOT_ACCEPTED).query()).toBeNull();
    },
  );

  test.each<
    [
      string,
      () => Response | Promise<Response>,
      string,
      keyof typeof MESSAGE_TONES,
      boolean,
    ]
  >([
    [
      "409 USER_EXTERNAL_FIELD_READONLY, which says that the identity provider manages the profile, as an error",
      () => errorResponse(409, "USER_EXTERNAL_FIELD_READONLY"),
      MESSAGE_EXTERNAL,
      "danger",
      false,
    ],
    [
      "USER_ALREADY_EXISTS with another status, by its status, as an error",
      () => errorResponse(422, "USER_ALREADY_EXISTS"),
      MESSAGE_NOT_ACCEPTED,
      "danger",
      false,
    ],
    [
      "404 USER_NOT_FOUND, which the dialog does not handle specifically, as an error",
      () => errorResponse(404, "USER_NOT_FOUND"),
      MESSAGE_GONE,
      "danger",
      false,
    ],
    [
      "403, as an error",
      () => errorResponse(403, "AUTH_INSUFFICIENT_PERMISSION"),
      MESSAGE_FORBIDDEN,
      "danger",
      false,
    ],
    [
      "a 409 with a code that the pinned contract does not list, as an error",
      () => errorResponse(409, "FICTIONAL_CODE"),
      MESSAGE_CONFLICT,
      "danger",
      false,
    ],
    [
      "a status and a code that the pinned contract does not list, as an error",
      () => errorResponse(418, "FICTIONAL_CODE"),
      MESSAGE_NOT_ACCEPTED,
      "danger",
      false,
    ],
    [
      "a VALIDATION_ERROR of the bot marker, as an error",
      () => validationError([["body", "bot"]]),
      MESSAGE_NOT_ACCEPTED,
      "danger",
      false,
    ],
    [
      "a VALIDATION_ERROR of no field, as an error",
      () => validationError([["body"]]),
      MESSAGE_NOT_ACCEPTED,
      "danger",
      false,
    ],
    [
      "a 503, as a warning with its reference",
      () => errorResponse(503, "SERVICE_UNAVAILABLE"),
      MESSAGE_UNCONFIRMED,
      "warning",
      true,
    ],
    [
      "a network failure, as a warning",
      () => Promise.reject(new TypeError("Failed to fetch")),
      MESSAGE_UNCONFIRMED,
      "warning",
      false,
    ],
  ])(
    "shows %s at the top of the form, which takes the focus and keeps the input, and reads the user again",
    async (_, failure, message, tone, referenced) => {
      const { spy, stub } = stubPage();
      stub.update = failure;
      const { screen } = await renderPage();
      const dialog = await openEditProfile(screen);
      await emailField(dialog).fill("ana@example.com");
      await toggle(dialog, "Bot account");
      const reads = readsOf(spy, userPath(ANA.username));

      await save(dialog);

      const error = dialog.getByText(message, { exact: true });
      await expect.element(error).toBeVisible();
      expect(backgroundBehind(error.element())).toBe(MESSAGE_TONES[tone]);
      await expectFocusOnError(error);
      expect(error.element().getBoundingClientRect().bottom).toBeLessThan(
        emailField(dialog).element().getBoundingClientRect().top,
      );
      if (referenced) {
        await expect
          .element(dialog.getByText(REFERENCE, { exact: true }))
          .toBeVisible();
      } else {
        expect(dialog.getByText(/^Reference:/).query()).toBeNull();
      }
      await expect.element(emailField(dialog)).toHaveValue("ana@example.com");
      await expect.element(emailField(dialog)).not.toBeInvalid();
      await expect.element(botBox(dialog)).toBeChecked();
      await expect
        .poll(() => readsOf(spy, userPath(ANA.username)))
        .toBe(reads + 1);
    },
  );

  test("shows the error of a field and of the form for a VALIDATION_ERROR with an error of another member, the form taking the focus", async () => {
    const { stub } = stubPage();
    stub.update = () =>
      validationError([
        ["body", "email"],
        ["body", "fictional_member"],
      ]);
    const { screen } = await renderPage();
    const dialog = await openEditProfile(screen);
    await emailField(dialog).fill("ana@example.com");

    await save(dialog);

    const error = dialog.getByText(MESSAGE_NOT_ACCEPTED, { exact: true });
    await expect.element(error).toBeVisible();
    await expect
      .element(emailField(dialog))
      .toHaveAccessibleDescription(`${EMAIL_DESCRIPTION} ${MESSAGE_INVALID}`);
    await expectFocusOnError(error);
  });

  test.each<[string, () => Response, string, keyof typeof MESSAGE_TONES]>([
    [
      "409 USER_ALREADY_EXISTS, in the words of its field",
      () => errorResponse(409, "USER_ALREADY_EXISTS"),
      MESSAGE_EMAIL_TAKEN,
      "danger",
    ],
    [
      "409 USER_EXTERNAL_FIELD_READONLY",
      () => errorResponse(409, "USER_EXTERNAL_FIELD_READONLY"),
      MESSAGE_EXTERNAL,
      "danger",
    ],
    [
      "a 503, as a warning",
      () => errorResponse(503, "SERVICE_UNAVAILABLE"),
      MESSAGE_UNCONFIRMED,
      "warning",
    ],
  ])(
    "shows %s that ends after the user left the page in the message area, naming the user, with a link to their Profile",
    async (_, failure, message, tone) => {
      const response = later();
      const { stub } = stubPage();
      stub.update = () => response.promise;
      const { router, screen } = await renderPage();
      const dialog = await openEditProfile(screen);
      await emailField(dialog).fill("ana@example.com");
      await save(dialog);
      await expect
        .element(buttonOf(dialog, "Save"))
        .toHaveAttribute("aria-disabled", "true");

      await leavePage(router, screen);
      expect(discardDialog(screen).query()).toBeNull();
      response.resolve(failure());

      const shown = mainContent(screen).getByText(`Ana Garcia: ${message}`, {
        exact: true,
      });
      await expect.element(shown).toBeVisible();
      expect(backgroundBehind(shown.element())).toBe(MESSAGE_TONES[tone]);
      await expect
        .element(
          mainContent(screen).getByRole("link", {
            name: "Ana Garcia",
            exact: true,
          }),
        )
        .toHaveAttribute("href", OTHER_PROFILE);
    },
  );
});

describe("the question before discarding the input", () => {
  test.each(["Cancel", "Escape"])(
    "is not asked on %s without a change, which closes the dialog and returns the focus to Actions",
    async (way) => {
      stubPage();
      const { screen } = await renderPage();
      const dialog = await openEditProfile(screen);

      if (way === "Escape") {
        await userEvent.keyboard("{Escape}");
      } else {
        await buttonOf(dialog, "Cancel").click();
      }

      await expect.element(dialog).not.toBeInTheDocument();
      expect(discardDialog(screen).query()).toBeNull();
      await expectFocusSettledOn(actionsButton(screen));
    },
  );

  test.each<[string, (dialog: Locator) => Promise<void>]>([
    [
      "an email",
      async (dialog) => {
        await emailField(dialog).fill("ana@example.com");
      },
    ],
    [
      "a full name",
      async (dialog) => {
        await fullNameField(dialog).fill("");
      },
    ],
    [
      "the bot marker",
      async (dialog) => {
        await toggle(dialog, "Bot account");
      },
    ],
  ])(
    "is asked before Cancel or Escape discard %s, saying that the profile isn't changed, which Keep editing keeps and Discard drops, closing the dialog",
    async (_, change) => {
      const { spy } = stubPage();
      const { screen } = await renderPage();
      const dialog = await openEditProfile(screen);
      await change(dialog);

      await buttonOf(dialog, "Cancel").click();

      const discard = discardDialog(screen);
      await expect
        .element(discard.getByRole("button", { name: "Keep editing" }))
        .toHaveFocus();
      await expect
        .element(
          discard.getByText("The profile of Ana Garcia isn't changed.", {
            exact: true,
          }),
        )
        .toBeVisible();
      await discard.getByRole("button", { name: "Keep editing" }).click();
      await expect.element(discard).not.toBeInTheDocument();
      await expect.element(dialog).toBeVisible();

      emailField(dialog).element().focus();
      await userEvent.keyboard("{Escape}");
      await expect.element(discard).toBeVisible();
      await discard
        .getByRole("button", { name: "Discard", exact: true })
        .click();

      await expect.element(dialog).not.toBeInTheDocument();
      await expectFocusSettledOn(actionsButton(screen));
      expect(changesOf(spy)).toEqual([]);
      // The dialog opens again with the user as the page shows them.
      const again = await openEditProfile(screen);
      await expect
        .element(emailField(again))
        .toHaveValue("ana.garcia@example.com");
      await expect.element(botBox(again)).not.toBeChecked();
    },
  );

  test("is asked before a navigation discards the input, which goes on with Discard", async () => {
    stubPage();
    const { router, screen } = await renderPage();
    const dialog = await openEditProfile(screen);
    await emailField(dialog).fill("ana@example.com");

    router.history.push("/users/agarcia/api-keys");

    const discard = discardDialog(screen);
    await expect.element(discard).toBeVisible();
    expect(router.state.location.pathname).toBe(OTHER_PROFILE);
    await discard.getByRole("button", { name: "Discard", exact: true }).click();

    await expect
      .element(screen.getByRole("tabpanel", { name: "API keys" }))
      .toBeVisible();
    expect(router.state.location.pathname).toBe("/users/agarcia/api-keys");
    await expect.element(dialog).not.toBeInTheDocument();
  });

  test("is not asked when a navigation opens another tab of the page without input, which keeps the dialog open, and the focus returns to Actions as it closes", async () => {
    stubPage();
    const { router, screen } = await renderPage();
    const dialog = await openEditProfile(screen);

    router.history.push("/users/agarcia/api-keys");

    await expect
      .element(
        screen.getByRole("tab", {
          name: "API keys",
          exact: true,
          includeHidden: true,
        }),
      )
      .toHaveAttribute("aria-selected", "true");
    await nextFrames();
    await expect.element(dialog).toBeVisible();
    expect(discardDialog(screen).query()).toBeNull();
    await buttonOf(dialog, "Cancel").click();

    await expect.element(dialog).not.toBeInTheDocument();
    await expectFocusSettledOn(actionsButton(screen));
  });
});

describe("the reads after a change", () => {
  test.each<
    [
      string,
      string,
      string,
      (dialog: Locator) => Promise<void>,
      boolean,
      string[],
    ]
  >([
    [
      "of the email of another user reads again the reads of users and of identity events, but not the signed-in user or the Tickets",
      OTHER_PROFILE,
      "Ana Garcia",
      async (dialog) => {
        await emailField(dialog).fill("ana@example.com");
      },
      false,
      ["users", "adminUsers", "myIdentityEvents", "identityEvents"],
    ],
    [
      "that marks a bot account also reads the Tickets again, from which Sentinel unassigns it",
      OTHER_PROFILE,
      "Ana Garcia",
      async (dialog) => {
        await toggle(dialog, "Bot account");
      },
      false,
      [
        "users",
        "adminUsers",
        "myIdentityEvents",
        "identityEvents",
        "tickets",
        "ticket",
      ],
    ],
    [
      "of the signed-in user's own profile also reads the signed-in user again",
      OWN_PROFILE,
      "John Doe",
      async (dialog) => {
        await fullNameField(dialog).fill("John Q. Doe");
      },
      true,
      ["users", "adminUsers", "myIdentityEvents", "identityEvents"],
    ],
  ])("%s", async (_, path, name, change, own, invalidated) => {
    const { spy } = stubPage();
    const { screen } = await renderPage(path, name);
    const dialog = await openEditProfile(screen, name);
    await readsEnded();
    const id = own ? JOHN_PROFILE.id : ANA.id;
    const username = own ? "jdoe" : "agarcia";
    const reads = {
      me: readsOf(spy, ME),
      user: readsOf(spy, userPath(username)),
      profile: readsOf(spy, profilePath(id)),
    };
    seedWaitingReads();

    await change(dialog);
    await save(dialog);

    await expect.element(dialog).not.toBeInTheDocument();
    await expect
      .poll(() => readsOf(spy, userPath(username)))
      .toBe(reads.user + 1);
    await expect
      .poll(() => readsOf(spy, profilePath(id)))
      .toBe(reads.profile + 1);
    await readsEnded();
    expect(readsOf(spy, ME)).toBe(reads.me + (own ? 1 : 0));
    expect(invalidatedReads()).toEqual(invalidated);
    expect(bodiesTo(spy, "PATCH", own ? JOHN_PATH : ANA_PATH)).toHaveLength(1);
  });

  test("of a bot account that clears its bot marker does not read the Tickets again", async () => {
    showingAna({ bot: true });
    const { screen } = await renderPage();
    const dialog = await openEditProfile(screen);
    await readsEnded();
    seedWaitingReads();

    await toggle(dialog, "Bot account");
    await save(dialog);

    await expect.element(dialog).not.toBeInTheDocument();
    await expect.poll(() => invalidatedReads()).toContain("users");
    expect(invalidatedReads()).not.toContain("tickets");
  });

  test("that fails reads the users again too, and the Tickets for a bot marker that Sentinel may have set", async () => {
    const { stub } = stubPage();
    stub.update = () => errorResponse(503, "SERVICE_UNAVAILABLE");
    const { screen } = await renderPage();
    const dialog = await openEditProfile(screen);
    await readsEnded();
    seedWaitingReads();

    await toggle(dialog, "Bot account");
    await save(dialog);

    await expect
      .element(dialog.getByText(MESSAGE_UNCONFIRMED, { exact: true }))
      .toBeVisible();
    await expect
      .poll(() => invalidatedReads())
      .toEqual([
        "users",
        "adminUsers",
        "myIdentityEvents",
        "identityEvents",
        "tickets",
        "ticket",
      ]);
  });

  test("shows the user as the read after the change gives them, in the heading row", async () => {
    stubPage();
    const { screen } = await renderPage();
    const dialog = await openEditProfile(screen);

    await fullNameField(dialog).fill("Ana Lopez");
    await save(dialog);

    await expect.element(heading(screen, "Ana Lopez")).toBeVisible();
    await expect.element(actionsButton(screen, "Ana Lopez")).toBeVisible();
  });
});
