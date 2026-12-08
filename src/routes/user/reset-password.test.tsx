import { describe, expect, test } from "vitest";
import { page, userEvent, type Locator } from "vitest/browser";
import "../../styles.css";
import { MESSAGE_PASSWORD_LENGTH } from "../../api/errors";
import type { UserData } from "../../api/generated/model";
import { takeReturnUrl } from "../../session";
import {
  errorResponse,
  jsonResponse,
  unauthorized,
  validationError,
} from "../../test-api";
import { bodyConstraints } from "../../test-contract";
import { nextFrames } from "../../test-frames";
import { animationsIn } from "../ticket-overview/test-support";
import {
  areaMessage,
  backgroundBehind,
  expectAnnounced,
  expectFocusSettledOn,
  later,
  mainContent,
  MESSAGE_CONFLICT,
  MESSAGE_FORBIDDEN,
  MESSAGE_GONE,
  MESSAGE_NOT_ACCEPTED,
  MESSAGE_TONES,
  MESSAGE_UNCONFIRMED,
  press,
  readText,
} from "../user-api-keys/test-support";
import {
  checked,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  PASSWORD_RESET,
  PASSWORD_RESET_INACTIVE,
  resetConfirmation,
} from "./reset-password";
import {
  actionDetailResponse,
  actionsButton,
  ANA,
  ANA_PROFILE,
  bodiesTo,
  buttonOf,
  changesOf,
  confirmedPasswordField,
  discardDialog,
  entryOf,
  INACTIVE_ANA_PROFILE,
  JOHN_PROFILE,
  leavePage,
  newPasswordField,
  OTHER_PROFILE,
  OWN_PROFILE,
  openResetPassword,
  passwordPath,
  prepareEachTest,
  profileTabReads,
  readsEnded,
  readsOf,
  renderPage,
  resetPasswordDialog,
  returnToForeground,
  stubPage,
  userPath,
  type Screen,
} from "./test-support";

// Reset password…, the dialog that Actions opens in the heading row of the
// page of a user (src/routes/user/reset-password.tsx; docs/screens/user.md,
// Actions; States), at the browser's default text size, in the light theme.
// What Actions does around it has the tests of
// src/routes/user/actions.test.tsx.

prepareEachTest();

const DESCRIPTION =
  "16 to 128 characters. Sentinel doesn't send it to Ana Garcia: give it to them yourself.";
const OWN_DESCRIPTION = "16 to 128 characters.";
const CONSEQUENCE =
  "The sessions of Ana Garcia end at once, and their current password stops working. Their API keys keep working. This can't be undone.";
const INACTIVE_CONSEQUENCE =
  "The current password of Ana Garcia stops working. Ana Garcia is inactive, so the new one works once they're reactivated. This can't be undone.";
const OWN_CONSEQUENCE =
  "Your sessions end at once, this one included: Sentinel then asks you to sign in again, with the new password. Your API keys keep working. This can't be undone.";
const RESET = "Password reset. The account's sessions have ended.";
const RESET_INACTIVE =
  "Password reset. It works once the account is reactivated.";
const MESSAGE_NO_PASSWORD = "Enter a password.";
const MESSAGE_LENGTH = "Use 16 to 128 characters.";
const MESSAGE_NO_CONFIRMATION = "Enter the password again.";
const MESSAGE_MISMATCH = "The passwords don't match.";
const MESSAGE_INVALID = "This value isn't valid.";
const MESSAGE_EXTERNAL =
  "This user is external: they sign in through their identity provider, so they have no password in Sentinel.";
const REFERENCE = "Reference: 01890a5d-ac96-774b-bcce-b302099a8057";

// A fictional password that the policy takes.
const PASSWORD = "Fictional passphrase 2099";

// The danger fill of a danger button in the light theme.
const DANGER = "rgb(207, 34, 46)";

// Reset User Password of Ana Garcia and of John Doe.
const ANA_PASSWORD = passwordPath(ANA.id);
const JOHN_PASSWORD = passwordPath(JOHN_PROFILE.id);

// The confirmations of a reset on the page of Ana Garcia and on the
// signed-in user's own page.
const CONFIRMATION = "Reset the password of Ana Garcia?";
const OWN_CONFIRMATION = "Reset your password?";

// The bodies of the requests of Reset User Password of Ana Garcia.
function resets(spy: ReturnType<typeof stubPage>["spy"]): unknown[] {
  return bodiesTo(spy, "POST", ANA_PASSWORD);
}

function confirmationOf(screen: Screen, title = CONFIRMATION) {
  return screen.getByRole("dialog", { name: title, exact: true });
}

// The names of the buttons of the dialog, in their order: the text of a
// button, or the name of a button with an icon alone.
function buttonsOf(dialog: Locator): string[] {
  return dialog
    .getByRole("button")
    .elements()
    .map((button) => button.getAttribute("aria-label") ?? readText(button));
}

// The username that the form holds for the browser, so that a password
// manager keeps the new password under the account whose password it is. It
// is hidden: no user and no assistive technology reaches it, so no role,
// accessible name, or visible text finds it. The test finds it as a password
// manager does, among the controls of the form of the password, by its name.
function accountOf(dialog: Locator): HTMLInputElement {
  const field = newPasswordField(dialog).element();
  if (!(field instanceof HTMLInputElement) || field.form === null) {
    throw new Error("New password is in no form");
  }
  const account = field.form.elements.namedItem("username");
  if (!(account instanceof HTMLInputElement)) {
    throw new Error("The form holds no single control named username");
  }
  return account;
}

// Types the password in New password, and the confirmation, by default the
// same, in Confirm new password.
async function typePasswords(
  dialog: Locator,
  password = PASSWORD,
  confirmation = password,
) {
  await newPasswordField(dialog).fill(password);
  await confirmedPasswordField(dialog).fill(confirmation);
}

// Submits the form with Reset password, with the pointer, and confirms the
// reset that the confirmation of the title asks for.
async function submitAndConfirm(
  screen: Screen,
  dialog: Locator,
  title = CONFIRMATION,
) {
  await buttonOf(dialog, "Reset password").click();
  const confirmation = confirmationOf(screen, title);
  await expect.element(buttonOf(confirmation, "Cancel")).toHaveFocus();
  await buttonOf(confirmation, "Reset password").click();
  return confirmation;
}

// Answers Get User of Ana Garcia, once Reset User Password has answered,
// with the response that the test gives, from the complete profiles, by
// default those of John Doe and of Ana Garcia, active.
function rereadAfterReset(
  reread: () => Response | Promise<Response>,
  profiles: UserData[] = [JOHN_PROFILE, ANA_PROFILE],
) {
  const stubbed = stubPage({ profiles });
  const { stub } = stubbed;
  const { person, resetPassword } = stub;
  let changed = false;
  stub.resetPassword = (id, body) => {
    changed = true;
    return resetPassword(id, body);
  };
  stub.person = (identifier) =>
    changed && identifier === ANA.username ? reread() : person(identifier);
  return stubbed;
}

describe("the dialog", () => {
  test("opens titled by the user, 488 px wide, a form alone with New password, which takes the focus, described, and Confirm new password, each hiding its characters, with its show button, then Cancel and Reset password", async () => {
    stubPage();
    const { screen } = await renderPage();

    const dialog = await openResetPassword(screen);

    expect(dialog.element().getBoundingClientRect().width).toBe(488);
    const password = newPasswordField(dialog);
    const confirmation = confirmedPasswordField(dialog);
    await expect.element(password).toHaveAccessibleDescription(DESCRIPTION);
    await expect
      .element(dialog.getByText(DESCRIPTION, { exact: true }))
      .toBeVisible();
    await expect.element(confirmation).not.toHaveAccessibleDescription();
    for (const field of [password, confirmation]) {
      await expect.element(field).toHaveValue("");
      await expect.element(field).toHaveAttribute("type", "password");
      await expect
        .element(field)
        .toHaveAttribute("autocomplete", "new-password");
    }
    expect(buttonsOf(dialog)).toEqual([
      "Show new password",
      "Show confirmed password",
      "Cancel",
      "Reset password",
    ]);
  });

  test("is titled Reset your password on the signed-in user's own page, its New password described by the length alone", async () => {
    stubPage();
    const { screen } = await renderPage(OWN_PROFILE, "John Doe");

    const dialog = await openResetPassword(screen, "John Doe", "your password");

    await expect
      .element(newPasswordField(dialog))
      .toHaveAccessibleDescription(OWN_DESCRIPTION);
    expect(screen.getByRole("dialog", { name: /John Doe/ }).query()).toBeNull();
  });

  test("opens on the page of an inactive user too", async () => {
    stubPage({ profiles: [JOHN_PROFILE, INACTIVE_ANA_PROFILE] });
    const { screen } = await renderPage();

    const dialog = await openResetPassword(screen);

    await expect
      .element(newPasswordField(dialog))
      .toHaveAccessibleDescription(DESCRIPTION);
  });

  test.each<[string, string, string, string, string]>([
    ["the user", OTHER_PROFILE, "Ana Garcia", "Ana Garcia", ANA.username],
    [
      "the signed-in user on their own page",
      OWN_PROFILE,
      "John Doe",
      "your password",
      JOHN_PROFILE.username,
    ],
  ])(
    "holds, hidden, the username of %s, as a username for the browser, which takes no input and which assistive technologies do not reach",
    async (_, path, name, titled, username) => {
      stubPage();
      const { screen } = await renderPage(path, name);

      const dialog = await openResetPassword(screen, name, titled);

      const account = page.elementLocator(accountOf(dialog));
      await expect.element(account).toHaveAttribute("type", "text");
      await expect.element(account).toHaveAttribute("autocomplete", "username");
      await expect.element(account).toHaveValue(username);
      await expect.element(account).toHaveAttribute("readonly");
      await expect.element(account).not.toBeVisible();
      // The fields that assistive technologies reach are those of the
      // passwords alone.
      expect(dialog.getByRole("textbox").elements()).toEqual([
        newPasswordField(dialog).element(),
        confirmedPasswordField(dialog).element(),
      ]);
    },
  );

  test("shows the characters of each field as typed with its own show button", async () => {
    stubPage();
    const { screen } = await renderPage();
    const dialog = await openResetPassword(screen);
    await typePasswords(dialog);

    await buttonOf(dialog, "Show confirmed password").click();

    await expect
      .element(confirmedPasswordField(dialog))
      .toHaveAttribute("type", "text");
    await expect
      .element(newPasswordField(dialog))
      .toHaveAttribute("type", "password");
    await buttonOf(dialog, "Show new password").click();
    await expect
      .element(newPasswordField(dialog))
      .toHaveAttribute("type", "text");
    await expect.element(newPasswordField(dialog)).toHaveValue(PASSWORD);
  });

  test("names the user as it opened until it closes, also after a read of the user renames them", async () => {
    const { stub } = stubPage();
    const { screen } = await renderPage();
    const dialog = await openResetPassword(screen);
    stub.profiles = [JOHN_PROFILE, { ...ANA_PROFILE, full_name: "Ana Lopez" }];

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
    await expect.element(resetPasswordDialog(screen)).toBeVisible();
    await expect
      .element(newPasswordField(dialog))
      .toHaveAccessibleDescription(DESCRIPTION);
    await typePasswords(dialog);
    await buttonOf(dialog, "Reset password").click();
    await expect
      .element(confirmationOf(screen).getByText(CONSEQUENCE, { exact: true }))
      .toBeVisible();
  });
});

describe("the checks", () => {
  test.each<[string, string, string]>([
    ["without one", "", MESSAGE_NO_PASSWORD],
    ["of 15 characters", "a".repeat(15), MESSAGE_LENGTH],
    ["of 129 characters", "a".repeat(129), MESSAGE_LENGTH],
    [
      "of 8 characters outside the Basic Multilingual Plane, counted as Sentinel counts them",
      "😀".repeat(8),
      MESSAGE_LENGTH,
    ],
    [
      "of 129 characters outside the Basic Multilingual Plane",
      "😀".repeat(129),
      MESSAGE_LENGTH,
    ],
  ])(
    "say at New password, for a password %s, what it needs, announced after its label, while the focus stays on Reset password, without a confirmation or a request",
    async (_, password, message) => {
      const { spy } = stubPage();
      const { screen } = await renderPage();
      const dialog = await openResetPassword(screen);
      await typePasswords(
        dialog,
        password,
        password === "" ? PASSWORD : password,
      );

      await press(buttonOf(dialog, "Reset password"));

      const field = newPasswordField(dialog);
      await expect
        .element(field)
        .toHaveAccessibleDescription(`${DESCRIPTION} ${message}`);
      await expect.element(field).toBeInvalid();
      // Without a password, the confirmation, which holds one, does not
      // match it either.
      await expectAnnounced(
        password === ""
          ? `New password: ${message} Confirm new password: ${MESSAGE_MISMATCH}`
          : `New password: ${message}`,
        buttonOf(dialog, "Reset password"),
      );
      expect(confirmationOf(screen).query()).toBeNull();
      expect(changesOf(spy)).toEqual([]);
    },
  );

  test.each<[string, string, string]>([
    ["Enter the password again. without one", "", MESSAGE_NO_CONFIRMATION],
    [
      "The passwords don't match. for another one",
      `${PASSWORD}!`,
      MESSAGE_MISMATCH,
    ],
  ])(
    "say %s at Confirm new password, announced after its label, while the focus stays on Reset password, without a confirmation or a request",
    async (_, confirmation, message) => {
      const { spy } = stubPage();
      const { screen } = await renderPage();
      const dialog = await openResetPassword(screen);
      await typePasswords(dialog, PASSWORD, confirmation);

      await press(buttonOf(dialog, "Reset password"));

      const field = confirmedPasswordField(dialog);
      await expect.element(field).toHaveAccessibleDescription(message);
      await expect.element(field).toBeInvalid();
      await expectAnnounced(
        `Confirm new password: ${message}`,
        buttonOf(dialog, "Reset password"),
      );
      await expect.element(newPasswordField(dialog)).not.toBeInvalid();
      expect(confirmationOf(screen).query()).toBeNull();
      expect(changesOf(spy)).toEqual([]);
    },
  );

  test("announce the errors of the fields each after its label, in the order of the form, while the focus stays on Reset password", async () => {
    stubPage();
    const { screen } = await renderPage();
    const dialog = await openResetPassword(screen);

    await press(buttonOf(dialog, "Reset password"));

    await expect
      .element(newPasswordField(dialog))
      .toHaveAccessibleDescription(`${DESCRIPTION} ${MESSAGE_NO_PASSWORD}`);
    await expect
      .element(confirmedPasswordField(dialog))
      .toHaveAccessibleDescription(MESSAGE_NO_CONFIRMATION);
    await expectAnnounced(
      `New password: ${MESSAGE_NO_PASSWORD} Confirm new password: ${MESSAGE_NO_CONFIRMATION}`,
      buttonOf(dialog, "Reset password"),
    );
  });

  test.each<[string, string]>([
    ["of 16 characters", "a".repeat(16)],
    ["of 128 characters", "a".repeat(128)],
    [
      "of 128 characters outside the Basic Multilingual Plane, counted as Sentinel counts them",
      "😀".repeat(128),
    ],
    ["of whitespace alone, as typed", " ".repeat(16)],
    ["with whitespace around it, as typed", `  ${PASSWORD}  `],
  ])(
    "take a password %s and send it as typed once confirmed",
    async (_, password) => {
      const { spy } = stubPage();
      const { screen } = await renderPage();
      const dialog = await openResetPassword(screen);
      await typePasswords(dialog, password);

      await submitAndConfirm(screen, dialog);

      await expect.element(dialog).not.toBeInTheDocument();
      expect(resets(spy)).toEqual([{ password }]);
    },
  );

  test("take the error of a field away once the user types in it", async () => {
    stubPage();
    const { screen } = await renderPage();
    const dialog = await openResetPassword(screen);
    await typePasswords(dialog, "a".repeat(15), "b");
    await press(buttonOf(dialog, "Reset password"));
    await expect.element(newPasswordField(dialog)).toBeInvalid();
    await expect.element(confirmedPasswordField(dialog)).toBeInvalid();

    newPasswordField(dialog).element().focus();
    await userEvent.keyboard("a");

    await expect.element(newPasswordField(dialog)).not.toBeInvalid();
    await expect
      .element(newPasswordField(dialog))
      .toHaveAccessibleDescription(DESCRIPTION);
    await expect.element(confirmedPasswordField(dialog)).toBeInvalid();
  });
});

describe("checked", () => {
  test("takes a password of 16 to 128 characters, counted by code point, that both fields hold", () => {
    for (const password of [
      "a".repeat(16),
      "a".repeat(128),
      "😀".repeat(16),
      "😀".repeat(128),
    ]) {
      expect(checked({ password, confirmation: password })).toEqual({
        password: undefined,
        confirmation: undefined,
      });
    }
  });

  test("says what each field needs", () => {
    expect(checked({ password: "", confirmation: "" })).toEqual({
      password: "Enter a password.",
      confirmation: "Enter the password again.",
    });
    expect(
      checked({ password: "a".repeat(15), confirmation: "a".repeat(15) }),
    ).toEqual({ password: MESSAGE_LENGTH, confirmation: undefined });
    expect(
      checked({ password: "😀".repeat(129), confirmation: "😀".repeat(129) }),
    ).toEqual({ password: MESSAGE_LENGTH, confirmation: undefined });
    expect(
      checked({ password: "😀".repeat(8), confirmation: "😀".repeat(8) }),
    ).toEqual({ password: MESSAGE_LENGTH, confirmation: undefined });
    expect(checked({ password: PASSWORD, confirmation: "" })).toEqual({
      password: undefined,
      confirmation: "Enter the password again.",
    });
    expect(
      checked({ password: PASSWORD, confirmation: PASSWORD.toLowerCase() }),
    ).toEqual({
      password: undefined,
      confirmation: "The passwords don't match.",
    });
    expect(checked({ password: "", confirmation: PASSWORD })).toEqual({
      password: "Enter a password.",
      confirmation: "The passwords don't match.",
    });
  });

  // Compared with what the pinned OpenAPI document publishes, so that a
  // change of it fails here (docs/conventions.md, Tests), with the message
  // that states the length.
  test("follows the constraints that Reset User Password publishes for the password", () => {
    expect(
      bodyConstraints(
        "post",
        "/api/v1/admin/users/{user}/password",
        "password",
      ),
    ).toEqual({
      minLength: PASSWORD_MIN_LENGTH,
      maxLength: PASSWORD_MAX_LENGTH,
    });
    expect([PASSWORD_MIN_LENGTH, PASSWORD_MAX_LENGTH]).toEqual([16, 128]);
    expect(MESSAGE_PASSWORD_LENGTH).toBe(
      `Use ${PASSWORD_MIN_LENGTH} to ${PASSWORD_MAX_LENGTH} characters.`,
    );
  });
});

describe("resetConfirmation", () => {
  test("names an active user, and says that their sessions end and their current password stops working, but not their API keys, and that it can't be undone", () => {
    expect(resetConfirmation("Ana Garcia", false, true)).toEqual({
      title: CONFIRMATION,
      consequence: CONSEQUENCE,
    });
    expect(resetConfirmation("agarcia", false, true)).toEqual({
      title: "Reset the password of agarcia?",
      consequence:
        "The sessions of agarcia end at once, and their current password stops working. Their API keys keep working. This can't be undone.",
    });
  });

  test("names an inactive user, and says that their current password stops working and that the new one works once they're reactivated, without sessions or API keys, and that it can't be undone", () => {
    expect(resetConfirmation("Ana Garcia", false, false)).toEqual({
      title: CONFIRMATION,
      consequence: INACTIVE_CONSEQUENCE,
    });
    expect(resetConfirmation("agarcia", false, false)).toEqual({
      title: "Reset the password of agarcia?",
      consequence:
        "The current password of agarcia stops working. agarcia is inactive, so the new one works once they're reactivated. This can't be undone.",
    });
  });

  test("says on the signed-in user's own page that this session ends too, that Sentinel then asks to sign in again, and that it can't be undone", () => {
    expect(resetConfirmation("John Doe", true, true)).toEqual({
      title: OWN_CONFIRMATION,
      consequence: OWN_CONSEQUENCE,
    });
  });
});

describe("the confirmation", () => {
  test("asks once the checks pass, naming the user, with the consequence, Cancel, which takes the focus, and Reset password, a danger button, 400 px wide, without a request", async () => {
    const { spy } = stubPage();
    const { screen } = await renderPage();
    const dialog = await openResetPassword(screen);
    await typePasswords(dialog);

    await buttonOf(dialog, "Reset password").click();

    const confirmation = confirmationOf(screen);
    await expect.element(buttonOf(confirmation, "Cancel")).toHaveFocus();
    await expect
      .element(confirmation.getByText(CONSEQUENCE, { exact: true }))
      .toBeVisible();
    const action = buttonOf(confirmation, "Reset password");
    expect(getComputedStyle(action.element()).backgroundColor).toBe(DANGER);
    expect(confirmation.element().getBoundingClientRect().width).toBe(400);
    expect(changesOf(spy)).toEqual([]);
  });

  test("says on the signed-in user's own page that this session ends too", async () => {
    stubPage();
    const { screen } = await renderPage(OWN_PROFILE, "John Doe");
    const dialog = await openResetPassword(screen, "John Doe", "your password");
    await typePasswords(dialog);

    await buttonOf(dialog, "Reset password").click();

    const confirmation = confirmationOf(screen, OWN_CONFIRMATION);
    await expect.element(buttonOf(confirmation, "Cancel")).toHaveFocus();
    await expect
      .element(confirmation.getByText(OWN_CONSEQUENCE, { exact: true }))
      .toBeVisible();
  });

  test("says of an inactive user that their current password stops working and that the new one works once they're reactivated", async () => {
    stubPage({ profiles: [JOHN_PROFILE, INACTIVE_ANA_PROFILE] });
    const { screen } = await renderPage();
    const dialog = await openResetPassword(screen);
    await typePasswords(dialog);

    await buttonOf(dialog, "Reset password").click();

    const confirmation = confirmationOf(screen);
    await expect.element(buttonOf(confirmation, "Cancel")).toHaveFocus();
    expect(readText(confirmation.element())).toBe(
      `${CONFIRMATION} ${INACTIVE_CONSEQUENCE} Cancel Reset password`,
    );
  });

  test("is asked after Enter in a field, which submits the form", async () => {
    stubPage();
    const { screen } = await renderPage();
    const dialog = await openResetPassword(screen);
    await typePasswords(dialog);

    await userEvent.keyboard("{Enter}");

    await expect
      .element(buttonOf(confirmationOf(screen), "Cancel"))
      .toHaveFocus();
  });

  test.each(["Cancel", "Escape"])(
    "returns to the form on %s, with the focus on Reset password and the input kept, without a request",
    async (way) => {
      const { spy } = stubPage();
      const { screen } = await renderPage();
      const dialog = await openResetPassword(screen);
      await typePasswords(dialog);
      await buttonOf(dialog, "Reset password").click();
      const confirmation = confirmationOf(screen);
      await expect.element(buttonOf(confirmation, "Cancel")).toHaveFocus();

      if (way === "Escape") {
        await userEvent.keyboard("{Escape}");
      } else {
        await buttonOf(confirmation, "Cancel").click();
      }

      await expect.element(confirmation).not.toBeInTheDocument();
      await expectFocusSettledOn(buttonOf(dialog, "Reset password"));
      await expect.element(newPasswordField(dialog)).toHaveValue(PASSWORD);
      await expect
        .element(confirmedPasswordField(dialog))
        .toHaveValue(PASSWORD);
      expect(discardDialog(screen).query()).toBeNull();
      expect(changesOf(spy)).toEqual([]);
    },
  );
});

describe("the submission", () => {
  test("sends the new password, with nothing else in the body, once confirmed, closes the dialog, returns the focus to Actions, and shows the outcome in the message area once the read of the user after it arrives, as a message that goes on its own", async () => {
    const reread = later();
    const { spy } = rereadAfterReset(() => reread.promise);
    const { screen } = await renderPage();
    const dialog = await openResetPassword(screen);
    await readsEnded();
    const reads = readsOf(spy, userPath(ANA.username));
    await typePasswords(dialog);

    const confirmation = await submitAndConfirm(screen, dialog);

    await expect.element(confirmation).not.toBeInTheDocument();
    await expect.element(dialog).not.toBeInTheDocument();
    // Without the username that the form holds for the browser.
    expect(resets(spy)).toEqual([{ password: PASSWORD }]);
    await expectFocusSettledOn(actionsButton(screen));
    await expect
      .poll(() => readsOf(spy, userPath(ANA.username)))
      .toBe(reads + 1);
    await nextFrames();
    expect(areaMessage(screen, RESET).query()).toBeNull();
    reread.resolve(jsonResponse(200, { data: entryOf(ANA_PROFILE) }));

    const message = areaMessage(screen, RESET);
    await expect.element(message).toBeVisible();
    expect(backgroundBehind(message.element())).toBe(MESSAGE_TONES.success);
    // The line of the time left of a message that goes on its own
    // (docs/behaviors.md, Outcome of a Change; docs/design-system.md,
    // Messages).
    await expect
      .poll(() => animationsIn(message.element()))
      .toContain("countdown");
    expect(PASSWORD_RESET).toBe(RESET);
    expect(document.activeElement).toBe(actionsButton(screen).element());
  });

  test("shows the outcome in the message area when the read of the user after it fails", async () => {
    rereadAfterReset(() => errorResponse(503, "SERVICE_UNAVAILABLE"));
    const { screen } = await renderPage();
    const dialog = await openResetPassword(screen);
    await typePasswords(dialog);

    await submitAndConfirm(screen, dialog);

    const message = areaMessage(screen, RESET);
    await expect.element(message).toBeVisible();
    expect(backgroundBehind(message.element())).toBe(MESSAGE_TONES.success);
  });

  test("resets the password of an inactive user, and shows in the message area once the read of the user after it arrives, as a message that goes on its own, that the new password works once the account is reactivated", async () => {
    const reread = later();
    const { spy } = rereadAfterReset(
      () => reread.promise,
      [JOHN_PROFILE, INACTIVE_ANA_PROFILE],
    );
    const { screen } = await renderPage();
    const dialog = await openResetPassword(screen);
    await readsEnded();
    const reads = readsOf(spy, userPath(ANA.username));
    await typePasswords(dialog);

    await submitAndConfirm(screen, dialog);

    await expect.element(dialog).not.toBeInTheDocument();
    expect(resets(spy)).toEqual([{ password: PASSWORD }]);
    await expect
      .poll(() => readsOf(spy, userPath(ANA.username)))
      .toBe(reads + 1);
    await nextFrames();
    expect(areaMessage(screen, RESET_INACTIVE).query()).toBeNull();
    reread.resolve(jsonResponse(200, { data: entryOf(INACTIVE_ANA_PROFILE) }));

    const message = areaMessage(screen, RESET_INACTIVE);
    await expect.element(message).toBeVisible();
    expect(backgroundBehind(message.element())).toBe(MESSAGE_TONES.success);
    await expect
      .poll(() => animationsIn(message.element()))
      .toContain("countdown");
    expect(areaMessage(screen, RESET).query()).toBeNull();
    expect(PASSWORD_RESET_INACTIVE).toBe(RESET_INACTIVE);
  });

  test("shows the outcome of an inactive user in the message area when the read of the user after it fails", async () => {
    rereadAfterReset(
      () => errorResponse(503, "SERVICE_UNAVAILABLE"),
      [JOHN_PROFILE, INACTIVE_ANA_PROFILE],
    );
    const { screen } = await renderPage();
    const dialog = await openResetPassword(screen);
    await typePasswords(dialog);

    await submitAndConfirm(screen, dialog);

    const message = areaMessage(screen, RESET_INACTIVE);
    await expect.element(message).toBeVisible();
    expect(backgroundBehind(message.element())).toBe(MESSAGE_TONES.success);
    expect(areaMessage(screen, RESET).query()).toBeNull();
  });

  test("is busy while the change is in progress, its fields read-only, sends one request, and cannot be closed", async () => {
    const response = later();
    const { spy, stub } = stubPage();
    stub.resetPassword = () => response.promise;
    const { screen } = await renderPage();
    const dialog = await openResetPassword(screen);
    await typePasswords(dialog);

    await submitAndConfirm(screen, dialog);

    await expect
      .element(buttonOf(dialog, "Reset password"))
      .toHaveAttribute("aria-disabled", "true");
    await expect.element(buttonOf(dialog, "Cancel")).toBeDisabled();
    await expect.element(newPasswordField(dialog)).toHaveAttribute("readonly");
    await expect
      .element(confirmedPasswordField(dialog))
      .toHaveAttribute("readonly");
    // Enter and Escape in New password, which keeps the focus, then the
    // frames in which React would render what they set and run its effects.
    newPasswordField(dialog).element().focus();
    await userEvent.keyboard("{Enter}{Escape}");
    await buttonOf(dialog, "Reset password").click({ force: true });
    await nextFrames();
    await expect.element(dialog).toBeVisible();
    expect(discardDialog(screen).query()).toBeNull();
    expect(confirmationOf(screen).query()).toBeNull();
    expect(resets(spy)).toHaveLength(1);

    response.resolve(errorResponse(422, "USER_PASSWORD_POLICY_VIOLATION"));

    await expect
      .element(newPasswordField(dialog))
      .not.toHaveAttribute("readonly");
    await expect
      .element(confirmedPasswordField(dialog))
      .not.toHaveAttribute("readonly");
  });

  test("sends the password again after a failure, and closes once Sentinel confirms it", async () => {
    let failed = false;
    const { spy, stub } = stubPage();
    const { resetPassword } = stub;
    stub.resetPassword = (id, body) => {
      if (!failed) {
        failed = true;
        return errorResponse(503, "SERVICE_UNAVAILABLE");
      }
      return resetPassword(id, body);
    };
    const { screen } = await renderPage();
    const dialog = await openResetPassword(screen);
    await typePasswords(dialog);
    await submitAndConfirm(screen, dialog);
    await expect
      .element(dialog.getByText(MESSAGE_UNCONFIRMED, { exact: true }))
      .toBeVisible();

    await submitAndConfirm(screen, dialog);

    await expect.element(dialog).not.toBeInTheDocument();
    expect(resets(spy)).toEqual([
      { password: PASSWORD },
      { password: PASSWORD },
    ]);
  });
});

describe("the failures", () => {
  test("shows 422 USER_PASSWORD_POLICY_VIOLATION at New password, announced after its label, the focus returning from the confirmation to Reset password of the form, keeping the input, and reads the user again", async () => {
    const { spy, stub } = stubPage();
    stub.resetPassword = () =>
      errorResponse(422, "USER_PASSWORD_POLICY_VIOLATION");
    const { screen } = await renderPage();
    const dialog = await openResetPassword(screen);
    await typePasswords(dialog);
    const reads = readsOf(spy, userPath(ANA.username));

    await submitAndConfirm(screen, dialog);

    const field = newPasswordField(dialog);
    await expect
      .element(field)
      .toHaveAccessibleDescription(`${DESCRIPTION} ${MESSAGE_LENGTH}`);
    await expect.element(field).toBeInvalid();
    await expectAnnounced(
      `New password: ${MESSAGE_LENGTH}`,
      buttonOf(dialog, "Reset password"),
    );
    await expect.element(field).toHaveValue(PASSWORD);
    await expect.element(confirmedPasswordField(dialog)).toHaveValue(PASSWORD);
    expect(dialog.getByText(MESSAGE_NOT_ACCEPTED).query()).toBeNull();
    await expect
      .poll(() => readsOf(spy, userPath(ANA.username)))
      .toBe(reads + 1);
  });

  test("shows a field error of a VALIDATION_ERROR of the password at New password, by its loc, announced after its label, the focus returning from the confirmation to Reset password of the form", async () => {
    const { stub } = stubPage();
    stub.resetPassword = () => validationError([["body", "password"]]);
    const { screen } = await renderPage();
    const dialog = await openResetPassword(screen);
    await typePasswords(dialog);

    await submitAndConfirm(screen, dialog);

    const field = newPasswordField(dialog);
    await expect
      .element(field)
      .toHaveAccessibleDescription(`${DESCRIPTION} ${MESSAGE_INVALID}`);
    await expectAnnounced(
      `New password: ${MESSAGE_INVALID}`,
      buttonOf(dialog, "Reset password"),
    );
    await expect.element(confirmedPasswordField(dialog)).not.toBeInvalid();
    expect(dialog.getByText(MESSAGE_NOT_ACCEPTED).query()).toBeNull();
  });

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
      "409 USER_EXTERNAL_PASSWORD_FORBIDDEN, which says that an external user has no password in Sentinel, as an error",
      () => errorResponse(409, "USER_EXTERNAL_PASSWORD_FORBIDDEN"),
      MESSAGE_EXTERNAL,
      "danger",
      false,
    ],
    [
      "USER_EXTERNAL_PASSWORD_FORBIDDEN with another status, by its status, as an error",
      () => errorResponse(422, "USER_EXTERNAL_PASSWORD_FORBIDDEN"),
      MESSAGE_NOT_ACCEPTED,
      "danger",
      false,
    ],
    [
      "USER_PASSWORD_POLICY_VIOLATION with another status, by its status, as an error",
      () => errorResponse(400, "USER_PASSWORD_POLICY_VIOLATION"),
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
      "a VALIDATION_ERROR of another member, as an error",
      () => validationError([["body", "fictional_member"]]),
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
    "shows %s at the top of the form, announced with its reference, the focus returning from the confirmation to Reset password of the form, and keeps the input, and reads the user again",
    async (_, failure, message, tone, referenced) => {
      const { spy, stub } = stubPage();
      stub.resetPassword = failure;
      const { screen } = await renderPage();
      const dialog = await openResetPassword(screen);
      await typePasswords(dialog);
      const reads = readsOf(spy, userPath(ANA.username));

      await submitAndConfirm(screen, dialog);

      const error = dialog.getByText(message, { exact: true });
      await expect.element(error).toBeVisible();
      expect(backgroundBehind(error.element())).toBe(MESSAGE_TONES[tone]);
      await expectAnnounced(
        referenced ? `${message} ${REFERENCE}` : message,
        buttonOf(dialog, "Reset password"),
      );
      expect(error.element().getBoundingClientRect().bottom).toBeLessThan(
        newPasswordField(dialog).element().getBoundingClientRect().top,
      );
      if (referenced) {
        await expect
          .element(dialog.getByText(REFERENCE, { exact: true }))
          .toBeVisible();
      } else {
        expect(dialog.getByText(/^Reference:/).query()).toBeNull();
      }
      await expect.element(newPasswordField(dialog)).toHaveValue(PASSWORD);
      await expect.element(newPasswordField(dialog)).not.toBeInvalid();
      await expect
        .element(confirmedPasswordField(dialog))
        .toHaveValue(PASSWORD);
      await expect
        .poll(() => readsOf(spy, userPath(ANA.username)))
        .toBe(reads + 1);
    },
  );

  test("shows the error of the field and of the form for a VALIDATION_ERROR with an error of another member, and announces both, the focus returning from the confirmation to Reset password of the form", async () => {
    const { stub } = stubPage();
    stub.resetPassword = () =>
      validationError([
        ["body", "password"],
        ["body", "fictional_member"],
      ]);
    const { screen } = await renderPage();
    const dialog = await openResetPassword(screen);
    await typePasswords(dialog);

    await submitAndConfirm(screen, dialog);

    const error = dialog.getByText(MESSAGE_NOT_ACCEPTED, { exact: true });
    await expect.element(error).toBeVisible();
    await expect
      .element(newPasswordField(dialog))
      .toHaveAccessibleDescription(`${DESCRIPTION} ${MESSAGE_INVALID}`);
    await expectAnnounced(
      MESSAGE_NOT_ACCEPTED,
      buttonOf(dialog, "Reset password"),
    );
    await expectAnnounced(
      `New password: ${MESSAGE_INVALID}`,
      buttonOf(dialog, "Reset password"),
    );
  });

  test.each<
    [string, () => Response, string, keyof typeof MESSAGE_TONES, UserData]
  >([
    ["the outcome", actionDetailResponse, RESET, "success", ANA_PROFILE],
    [
      "the outcome for an inactive user, that the new password works once the account is reactivated,",
      actionDetailResponse,
      RESET_INACTIVE,
      "success",
      INACTIVE_ANA_PROFILE,
    ],
    [
      "422 USER_PASSWORD_POLICY_VIOLATION, in the words of its field",
      () => errorResponse(422, "USER_PASSWORD_POLICY_VIOLATION"),
      MESSAGE_LENGTH,
      "danger",
      ANA_PROFILE,
    ],
    [
      "409 USER_EXTERNAL_PASSWORD_FORBIDDEN",
      () => errorResponse(409, "USER_EXTERNAL_PASSWORD_FORBIDDEN"),
      MESSAGE_EXTERNAL,
      "danger",
      ANA_PROFILE,
    ],
    [
      "a 503, as a warning",
      () => errorResponse(503, "SERVICE_UNAVAILABLE"),
      MESSAGE_UNCONFIRMED,
      "warning",
      ANA_PROFILE,
    ],
  ])(
    "shows %s of a reset that ends after the user left the page in the message area, naming the user, with a link to their Profile",
    async (_, answer, message, tone, profile) => {
      const response = later();
      const { stub } = stubPage({ profiles: [JOHN_PROFILE, profile] });
      stub.resetPassword = () => response.promise;
      const { router, screen } = await renderPage();
      const dialog = await openResetPassword(screen);
      await typePasswords(dialog);
      await submitAndConfirm(screen, dialog);
      await expect
        .element(buttonOf(dialog, "Reset password"))
        .toHaveAttribute("aria-disabled", "true");

      await leavePage(router, screen);
      expect(discardDialog(screen).query()).toBeNull();
      response.resolve(answer());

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
    "is not asked on %s without text in a field, which closes the dialog and returns the focus to Actions",
    async (way) => {
      stubPage();
      const { screen } = await renderPage();
      const dialog = await openResetPassword(screen);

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

  test.each<[string, (dialog: Locator) => Locator]>([
    ["New password", newPasswordField],
    ["Confirm new password", confirmedPasswordField],
  ])(
    "is asked before Cancel or Escape discard text in %s, saying that the password isn't reset, which Keep editing keeps and Discard drops, closing the dialog",
    async (_, field) => {
      const { spy } = stubPage();
      const { screen } = await renderPage();
      const dialog = await openResetPassword(screen);
      await field(dialog).fill(PASSWORD);

      await buttonOf(dialog, "Cancel").click();

      const discard = discardDialog(screen);
      await expect
        .element(discard.getByRole("button", { name: "Keep editing" }))
        .toHaveFocus();
      await expect
        .element(
          discard.getByText("The password of Ana Garcia isn't reset.", {
            exact: true,
          }),
        )
        .toBeVisible();
      await discard.getByRole("button", { name: "Keep editing" }).click();
      await expect.element(discard).not.toBeInTheDocument();
      await expect.element(field(dialog)).toHaveValue(PASSWORD);

      field(dialog).element().focus();
      await userEvent.keyboard("{Escape}");
      await expect.element(discard).toBeVisible();
      await discard
        .getByRole("button", { name: "Discard", exact: true })
        .click();

      await expect.element(dialog).not.toBeInTheDocument();
      await expectFocusSettledOn(actionsButton(screen));
      expect(changesOf(spy)).toEqual([]);
      // The dialog opens again empty.
      const again = await openResetPassword(screen);
      await expect.element(newPasswordField(again)).toHaveValue("");
      await expect.element(confirmedPasswordField(again)).toHaveValue("");
    },
  );

  test("says on the signed-in user's own page that their password isn't reset", async () => {
    stubPage();
    const { screen } = await renderPage(OWN_PROFILE, "John Doe");
    const dialog = await openResetPassword(screen, "John Doe", "your password");
    await newPasswordField(dialog).fill(PASSWORD);

    await buttonOf(dialog, "Cancel").click();

    await expect
      .element(
        discardDialog(screen).getByText("Your password isn't reset.", {
          exact: true,
        }),
      )
      .toBeVisible();
  });

  test("is asked before a navigation discards the input, which goes on with Discard", async () => {
    stubPage();
    const { router, screen } = await renderPage();
    const dialog = await openResetPassword(screen);
    await newPasswordField(dialog).fill(PASSWORD);

    router.history.push("/users/agarcia/api-keys");

    const discard = discardDialog(screen);
    await expect.element(discard).toBeVisible();
    expect(router.state.location.pathname).toBe(OTHER_PROFILE);
    await discard.getByRole("button", { name: "Discard", exact: true }).click();

    await expect
      .element(screen.getByRole("tabpanel", { name: "API keys" }))
      .toBeVisible();
    await expect.element(dialog).not.toBeInTheDocument();
  });
});

describe("the reads after a change", () => {
  test.each<
    [string, (() => Response) | undefined, (screen: Screen) => Locator]
  >([
    [
      "that Sentinel confirms",
      undefined,
      (screen) => areaMessage(screen, RESET),
    ],
    [
      "that fails",
      () => errorResponse(503, "SERVICE_UNAVAILABLE"),
      (screen) =>
        resetPasswordDialog(screen).getByText(MESSAGE_UNCONFIRMED, {
          exact: true,
        }),
    ],
  ])(
    "%s reads again what the page shows: the signed-in user, the user, and their complete profile",
    async (_, answer, outcome) => {
      const { spy, stub } = stubPage();
      if (answer !== undefined) {
        stub.resetPassword = answer;
      }
      const { screen } = await renderPage();
      const dialog = await openResetPassword(screen);
      await readsEnded();
      const before = profileTabReads(spy, ANA_PROFILE);
      await typePasswords(dialog);

      await submitAndConfirm(screen, dialog);

      await expect.element(outcome(screen)).toBeVisible();
      const after = {
        me: before.me + 1,
        user: before.user + 1,
        profile: before.profile + 1,
      };
      await expect.poll(() => profileTabReads(spy, ANA_PROFILE)).toEqual(after);
      await readsEnded();
      expect(profileTabReads(spy, ANA_PROFILE)).toEqual(after);
    },
  );

  test("of the signed-in user's own password leads to Sign in, which says that the session has expired, once the read after it receives a 401, and returns to the page after the sign-in", async () => {
    const { spy, stub } = stubPage();
    stub.resetPassword = () => {
      // Sentinel ends every session of the user, this one included.
      spy.mockImplementation(() => Promise.resolve(unauthorized()));
      return actionDetailResponse();
    };
    const { screen } = await renderPage(OWN_PROFILE, "John Doe");
    const dialog = await openResetPassword(screen, "John Doe", "your password");
    await typePasswords(dialog);

    await submitAndConfirm(screen, dialog, OWN_CONFIRMATION);

    await expect
      .element(screen.getByRole("heading", { level: 1, name: "Sign in" }))
      .toBeVisible();
    await expect
      .element(screen.getByText("Your session has expired. Sign in again."))
      .toBeVisible();
    expect(bodiesTo(spy, "POST", JOHN_PASSWORD)).toEqual([
      { password: PASSWORD },
    ]);
    expect(takeReturnUrl()).toBe(OWN_PROFILE);
  });
});
