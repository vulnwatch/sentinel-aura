import { describe, expect, test } from "vitest";
import { userEvent } from "vitest/browser";
import "../../styles.css";
import { answerClosing } from "../../test-announcements";
import { errorResponse } from "../../test-api";
import { nextFrames } from "../../test-frames";
import { animationsIn, interactOutside } from "../ticket-overview/test-support";
import {
  areaMessage,
  backgroundBehind,
  expectAnnounced,
  expectFocusSettledOn,
  later,
  MESSAGE_CONFLICT,
  MESSAGE_GONE,
  MESSAGE_NOT_ACCEPTED,
  MESSAGE_TONES,
  MESSAGE_UNCONFIRMED,
  readText,
} from "../user-api-keys/test-support";
import { UNLOCKED, unlockConsequence } from "./unlock";
import {
  actionDetailResponse,
  actionsButton,
  ANA,
  bodiesTo,
  buttonOf,
  changesOf,
  everyRead,
  JOHN_PROFILE,
  leavePage,
  openUnlock,
  OTHER_PROFILE,
  OWN_PROFILE,
  prepareEachTest,
  readsEnded,
  renderPage,
  stubPage,
  unlockPath,
  type Screen,
} from "./test-support";

// The confirmation of Unlock…, which Actions opens in the heading row of the
// page of a user (src/routes/user/unlock.tsx; docs/screens/user.md, Actions;
// States), at the browser's default text size, in the light theme. What
// Actions does around it has the tests of src/routes/user/actions.test.tsx.

prepareEachTest();

const UNLOCKED_TEXT =
  "Account unlocked. If failed sign-ins had locked it, it can sign in again now.";
const CONSEQUENCE =
  "Sentinel clears the failed sign-ins of Ana Garcia, so that they can sign in again at once if those had locked the account. Sentinel doesn't tell whether it's locked. This can't be undone.";
const OWN_CONSEQUENCE =
  "Sentinel clears the failed sign-ins of John Doe, so that they can sign in again at once if those had locked the account. Sentinel doesn't tell whether it's locked. This can't be undone.";
const REFERENCE = "Reference: 01890a5d-ac96-774b-bcce-b302099a8057";

// The danger fill of a danger button in the light theme.
const DANGER = "rgb(207, 34, 46)";

// Unlock User of Ana Garcia.
const ANA_UNLOCK = unlockPath(ANA.id);

// The message area, also while the confirmation keeps it from assistive
// technologies, so that a check of its absence holds then too.
function messageArea(screen: Screen) {
  return screen.getByRole("region", {
    name: "Messages",
    exact: true,
    includeHidden: true,
  });
}

describe("the confirmation", () => {
  test("asks, titled by the user, with the consequence, Cancel, which takes the focus, and Unlock, a danger button, 400 px wide, without a request", async () => {
    const { spy } = stubPage();
    const { screen } = await renderPage();

    const confirmation = await openUnlock(screen);

    expect(readText(confirmation.element())).toBe(
      `Unlock Ana Garcia? ${CONSEQUENCE} Cancel Unlock`,
    );
    const action = buttonOf(confirmation, "Unlock");
    await expect.element(action).toBeEnabled();
    expect(getComputedStyle(action.element()).backgroundColor).toBe(DANGER);
    expect(confirmation.element().getBoundingClientRect().width).toBe(400);
    expect(changesOf(spy)).toEqual([]);
  });

  test.each(["Cancel", "Escape"])(
    "closes on %s without a request, and the focus returns to Actions",
    async (way) => {
      const { spy } = stubPage();
      const { screen } = await renderPage();
      const confirmation = await openUnlock(screen);

      if (way === "Escape") {
        await userEvent.keyboard("{Escape}");
      } else {
        await buttonOf(confirmation, "Cancel").click();
      }

      await expect.element(confirmation).not.toBeInTheDocument();
      await expectFocusSettledOn(actionsButton(screen));
      expect(changesOf(spy)).toEqual([]);
      expect(messageArea(screen).query()).toBeNull();
    },
  );
});

describe("unlockConsequence", () => {
  test("names the user whose failed sign-ins Sentinel clears, says that Sentinel doesn't tell whether the account is locked, and that it can't be undone", () => {
    expect(unlockConsequence("Ana Garcia")).toBe(CONSEQUENCE);
    expect(unlockConsequence("agarcia")).toBe(
      "Sentinel clears the failed sign-ins of agarcia, so that they can sign in again at once if those had locked the account. Sentinel doesn't tell whether it's locked. This can't be undone.",
    );
  });
});

describe("Unlock", () => {
  test("sends Unlock User, busy and unable to close until Sentinel confirms it, then closes, returns the focus to Actions, and shows the outcome in the message area at once, as a message that goes on its own, reading nothing again", async () => {
    const response = later();
    const { spy, stub } = stubPage();
    stub.unlock = () => response.promise;
    const { screen } = await renderPage();
    const confirmation = await openUnlock(screen);
    await readsEnded();
    const reads = everyRead(spy);
    const action = buttonOf(confirmation, "Unlock");

    await action.click();

    await expect.element(action).toHaveAttribute("aria-disabled", "true");
    await expect.element(buttonOf(confirmation, "Cancel")).toBeDisabled();
    await userEvent.keyboard("{Escape}");
    interactOutside();
    await action.click({ force: true });
    await nextFrames();
    await expect.element(confirmation).toBeVisible();
    expect(changesOf(spy)).toEqual([`POST ${ANA_UNLOCK}`]);
    expect(bodiesTo(spy, "POST", ANA_UNLOCK)).toEqual([undefined]);

    response.resolve(actionDetailResponse());

    await expect.element(confirmation).not.toBeInTheDocument();
    await expectFocusSettledOn(actionsButton(screen));
    const message = areaMessage(screen, UNLOCKED_TEXT);
    await expect.element(message).toBeVisible();
    expect(backgroundBehind(message.element())).toBe(MESSAGE_TONES.success);
    // The line of the time left of a message that goes on its own
    // (docs/behaviors.md, Outcome of a Change; docs/design-system.md,
    // Messages).
    await expect
      .poll(() => animationsIn(message.element()))
      .toContain("countdown");
    expect(UNLOCKED).toBe(UNLOCKED_TEXT);
    // Once the frames in which a read that the change sent would have been
    // sent.
    await nextFrames();
    expect(everyRead(spy)).toBe(reads);
  });

  test("closes once Sentinel confirms it while the message area shows the outcome of an earlier Unlock, the focus returning to Actions", async () => {
    const response = later();
    let earlier = true;
    const { stub } = stubPage();
    const { unlock } = stub;
    stub.unlock = (id) => {
      if (earlier) {
        earlier = false;
        return unlock(id);
      }
      return response.promise;
    };
    const { screen } = await renderPage();
    await buttonOf(await openUnlock(screen), "Unlock").click();
    await expect.element(areaMessage(screen, UNLOCKED_TEXT)).toBeVisible();
    const confirmation = await openUnlock(screen);
    const action = buttonOf(confirmation, "Unlock");
    await action.click();
    await expect.element(action).toHaveAttribute("aria-disabled", "true");

    const closing = answerClosing(confirmation, actionsButton(screen), () => {
      response.resolve(actionDetailResponse());
    });

    await expect.element(confirmation).not.toBeInTheDocument();
    expect(closing.couldTakeFocus()).toBe(true);
    await expectFocusSettledOn(actionsButton(screen));
  });

  test("unlocks the signed-in user's own account on their own page, naming them", async () => {
    const { spy } = stubPage();
    const { screen } = await renderPage(OWN_PROFILE, "John Doe");
    const confirmation = await openUnlock(screen, "John Doe");
    expect(readText(confirmation.element())).toBe(
      `Unlock John Doe? ${OWN_CONSEQUENCE} Cancel Unlock`,
    );

    await buttonOf(confirmation, "Unlock").click();

    await expect.element(confirmation).not.toBeInTheDocument();
    await expect.element(areaMessage(screen, UNLOCKED_TEXT)).toBeVisible();
    expect(changesOf(spy)).toEqual([`POST ${unlockPath(JOHN_PROFILE.id)}`]);
  });

  // Unlock handles no code specifically: Unlock User lists 404
  // USER_NOT_FOUND and 503 REDIS_UNAVAILABLE, after which the account may or
  // may not be unlocked (Sentinel docs/features/identity/user-management.md,
  // Unlock User), and every failure has the presentation of its status.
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
      "404 USER_NOT_FOUND, as an error",
      () => errorResponse(404, "USER_NOT_FOUND"),
      MESSAGE_GONE,
      "danger",
      false,
    ],
    [
      "409 USER_EXTERNAL_STATUS_READONLY, which Unlock does not handle specifically, by its status, as an error",
      () => errorResponse(409, "USER_EXTERNAL_STATUS_READONLY"),
      MESSAGE_CONFLICT,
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
      "a 500, as a warning with its reference",
      () => errorResponse(500, "INTERNAL_ERROR"),
      MESSAGE_UNCONFIRMED,
      "warning",
      true,
    ],
    [
      "503 REDIS_UNAVAILABLE, by its status, as a warning with its reference",
      () => errorResponse(503, "REDIS_UNAVAILABLE"),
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
    "shows %s at the top of the confirmation, which stays open, announced with its reference, while the focus stays on Unlock, and reads nothing again",
    async (_, failure, message, tone, referenced) => {
      const { spy, stub } = stubPage();
      stub.unlock = failure;
      const { screen } = await renderPage();
      const confirmation = await openUnlock(screen);
      await readsEnded();
      const reads = everyRead(spy);

      await buttonOf(confirmation, "Unlock").click();

      const error = confirmation.getByText(message, { exact: true });
      await expect.element(error).toBeVisible();
      expect(backgroundBehind(error.element())).toBe(MESSAGE_TONES[tone]);
      await expectAnnounced(
        referenced ? `${message} ${REFERENCE}` : message,
        buttonOf(confirmation, "Unlock"),
      );
      expect(error.element().getBoundingClientRect().bottom).toBeLessThan(
        confirmation
          .getByText(CONSEQUENCE, { exact: true })
          .element()
          .getBoundingClientRect().top,
      );
      if (referenced) {
        await expect
          .element(confirmation.getByText(REFERENCE, { exact: true }))
          .toBeVisible();
      } else {
        expect(confirmation.getByText(/^Reference:/).query()).toBeNull();
      }
      await expect.element(confirmation).toBeVisible();
      await expect
        .element(buttonOf(confirmation, "Unlock"))
        .not.toHaveAttribute("aria-disabled");
      // Once the frames in which a read that the change sent would have been
      // sent.
      await nextFrames();
      expect(everyRead(spy)).toBe(reads);
      expect(messageArea(screen).query()).toBeNull();
    },
  );

  test("sends Unlock User again after a failure, without the failure while it is in progress, and closes once Sentinel confirms it", async () => {
    const response = later();
    let failed = false;
    const { spy, stub } = stubPage();
    stub.unlock = () => {
      if (!failed) {
        failed = true;
        return errorResponse(503, "REDIS_UNAVAILABLE");
      }
      return response.promise;
    };
    const { screen } = await renderPage();
    const confirmation = await openUnlock(screen);
    const action = buttonOf(confirmation, "Unlock");
    await action.click();
    const error = confirmation.getByText(MESSAGE_UNCONFIRMED, { exact: true });
    await expect.element(error).toBeVisible();

    await action.click();

    await expect.element(action).toHaveAttribute("aria-disabled", "true");
    await expect.element(error).not.toBeInTheDocument();
    response.resolve(actionDetailResponse());
    await expect.element(confirmation).not.toBeInTheDocument();
    await expect.element(areaMessage(screen, UNLOCKED_TEXT)).toBeVisible();
    expect(changesOf(spy)).toEqual([
      `POST ${ANA_UNLOCK}`,
      `POST ${ANA_UNLOCK}`,
    ]);
  });

  test.each<[string, () => Response, string, keyof typeof MESSAGE_TONES]>([
    ["the outcome", actionDetailResponse, UNLOCKED_TEXT, "success"],
    [
      "404 USER_NOT_FOUND, as an error",
      () => errorResponse(404, "USER_NOT_FOUND"),
      MESSAGE_GONE,
      "danger",
    ],
    [
      "a 409 with a code that the pinned contract does not list, as an error",
      () => errorResponse(409, "FICTIONAL_CODE"),
      MESSAGE_CONFLICT,
      "danger",
    ],
    [
      "503 REDIS_UNAVAILABLE, as a warning",
      () => errorResponse(503, "REDIS_UNAVAILABLE"),
      MESSAGE_UNCONFIRMED,
      "warning",
    ],
  ])(
    "shows %s of an Unlock that ends after the user left the page in the message area, once, naming the user, with a link to their Profile",
    async (_, answer, message, tone) => {
      const response = later();
      const { stub } = stubPage();
      stub.unlock = () => response.promise;
      const { router, screen } = await renderPage();
      const confirmation = await openUnlock(screen);
      await buttonOf(confirmation, "Unlock").click();
      await expect
        .element(buttonOf(confirmation, "Unlock"))
        .toHaveAttribute("aria-disabled", "true");

      await leavePage(router, screen);
      response.resolve(answer());

      const shown = messageArea(screen).getByText(`Ana Garcia: ${message}`, {
        exact: true,
      });
      await expect.element(shown).toBeVisible();
      expect(backgroundBehind(shown.element())).toBe(MESSAGE_TONES[tone]);
      await expect
        .element(
          messageArea(screen).getByRole("link", {
            name: "Ana Garcia",
            exact: true,
          }),
        )
        .toHaveAttribute("href", OTHER_PROFILE);
      // Once: the page that the user left shows no message of its own.
      await nextFrames();
      expect(messageArea(screen).getByRole("group").elements()).toHaveLength(1);
    },
  );
});
