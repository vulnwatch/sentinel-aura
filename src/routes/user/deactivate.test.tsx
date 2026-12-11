import { describe, expect, test } from "vitest";
import { userEvent, type Locator } from "vitest/browser";
import "../../styles.css";
import {
  announcementNode,
  announcements,
  answerClosing,
  timesAnnounced,
} from "../../test-announcements";
import { errorResponse, jsonResponse } from "../../test-api";
import { focusSettledFrames, nextFrames } from "../../test-frames";
import {
  areaMessage,
  backgroundBehind,
  expectAnnounced,
  expectFocusSettledOn,
  later,
  mainContent,
  MESSAGE_CONFLICT,
  MESSAGE_GONE,
  MESSAGE_NOT_ACCEPTED,
  MESSAGE_TONES,
  MESSAGE_UNCONFIRMED,
  readText,
} from "../user-api-keys/test-support";
import {
  DEACTIVATED,
  impactItems,
  impactSentences,
  NOTHING_AFFECTED,
} from "./deactivate";
import {
  actionsButton,
  ANA,
  ANA_PROFILE,
  bodiesTo,
  buttonOf,
  changesOf,
  deactivatePath,
  entryOf,
  impactOf,
  impactPath,
  impactResponse,
  INACTIVE_ANA_PROFILE,
  itemOf,
  JOHN_PROFILE,
  leavePage,
  openActions,
  openDeactivate,
  OTHER_PROFILE,
  prepareEachTest,
  profileResponse,
  profileTabReads,
  readsEnded,
  readsOf,
  renderPage,
  returnToForeground,
  stubPage,
  userPath,
  type Screen,
} from "./test-support";

// The confirmation of Deactivate…, which Actions opens in the heading row of
// the page of a user (src/routes/user/deactivate.tsx; docs/screens/user.md,
// Actions; States), at the browser's default text size, in the light theme.
// What Actions does around it has the tests of
// src/routes/user/actions.test.tsx.

prepareEachTest();

const DEACTIVATED_TEXT = "Account deactivated.";
const CANNOT_SIGN_IN = "Ana Garcia can no longer sign in.";
const AT_ONCE = "At once, Sentinel:";
const NOTHING_TO_DO =
  "Sentinel finds no session to end, API key to revoke, or Ticket in New, Analysis, or Analyzed to unassign.";
const RESTORES_NONE = "Reactivating Ana Garcia restores none of this.";
const ALREADY_INACTIVE = "Ana Garcia is already inactive.";
// What Sentinel does at once by the impact of impactOf, as the list says it.
const IMPACT_ITEMS = [
  "ends 2 sessions",
  "revokes 3 API keys",
  "unassigns Ana Garcia from 5 Tickets in New, Analysis, and Analyzed",
];
// The impact of impactOf as the confirmation announces it, and that of an
// impact whose counts are all zero.
const SPOKEN_IMPACT = `${CANNOT_SIGN_IN} At once, Sentinel ends 2 sessions, revokes 3 API keys, unassigns Ana Garcia from 5 Tickets in New, Analysis, and Analyzed. ${RESTORES_NONE}`;
const SPOKEN_NOTHING = `${CANNOT_SIGN_IN} ${NOTHING_TO_DO}`;
const MESSAGE_EXTERNAL_STATUS =
  "This user is external: their identity provider decides whether they're active.";
const MESSAGE_SELF_DEACTIVATION =
  "You can't deactivate your own account. Another administrator can.";
const MESSAGE_INTERNAL =
  "Something went wrong in Sentinel. Try again, and if it happens again, report it with the reference below.";
const REFERENCE = "Reference: 01890a5d-ac96-774b-bcce-b302099a8057";

// The danger fill of a danger button in the light theme.
const DANGER = "rgb(207, 34, 46)";

// Get Deactivation Impact and Deactivate User of Ana Garcia.
const ANA_IMPACT = impactPath(ANA.id);
const ANA_DEACTIVATE = deactivatePath(ANA.id);

// The items of the list of what Sentinel does at once, in their order.
function itemsIn(confirmation: Locator): string[] {
  return confirmation
    .getByRole("listitem")
    .elements()
    .map((item) => readText(item));
}

// The items of Actions, in their order.
function itemsOf(menu: Locator): string[] {
  return menu
    .getByRole("menuitem")
    .elements()
    .map((item) => item.textContent ?? "");
}

// The message area.
function messageArea(screen: Screen) {
  return screen.getByRole("region", { name: "Messages", exact: true });
}

// Opens Deactivate… and waits until the impact shows.
async function openWithImpact(screen: Screen) {
  const confirmation = await openDeactivate(screen);
  await expect
    .element(confirmation.getByText(CANNOT_SIGN_IN, { exact: true }))
    .toBeVisible();
  return confirmation;
}

// Answers Deactivate User with the response that the test gives, by default
// as Sentinel does, and Get User of Ana Garcia, once Deactivate User has
// answered, with the response that the test gives.
function rereadAfterDeactivation(
  reread: () => Response | Promise<Response>,
  answer?: () => Response | Promise<Response>,
) {
  const stubbed = stubPage();
  const { stub } = stubbed;
  const { person, deactivate } = stub;
  let changed = false;
  stub.deactivate = (id) => {
    changed = true;
    return answer === undefined ? deactivate(id) : answer();
  };
  stub.person = (identifier) =>
    changed && identifier === ANA.username ? reread() : person(identifier);
  return stubbed;
}

describe("the impact", () => {
  test("is read as the confirmation opens, with the loading indicator and Deactivate disabled until it arrives, then says what Sentinel does at once, in a list, and that reactivating restores none of it", async () => {
    const impact = later();
    const { spy, stub } = stubPage();
    stub.impact = () => impact.promise;
    const { screen } = await renderPage();
    expect(readsOf(spy, ANA_IMPACT)).toBe(0);

    const confirmation = await openDeactivate(screen);

    await expect
      .element(confirmation.getByRole("progressbar", { name: "Loading" }))
      .toBeVisible();
    await expect.element(buttonOf(confirmation, "Deactivate")).toBeDisabled();
    await expect.element(buttonOf(confirmation, "Cancel")).toHaveFocus();
    expect(readsOf(spy, ANA_IMPACT)).toBe(1);
    expect(confirmation.getByText(CANNOT_SIGN_IN).query()).toBeNull();

    impact.resolve(impactResponse(impactOf()));

    await expect
      .element(confirmation.getByText(CANNOT_SIGN_IN, { exact: true }))
      .toBeVisible();
    expect(readText(confirmation.element())).toBe(
      `Deactivate Ana Garcia? ${CANNOT_SIGN_IN} ${AT_ONCE} ${IMPACT_ITEMS.join(" ")} ${RESTORES_NONE} Cancel Deactivate`,
    );
    expect(itemsIn(confirmation)).toEqual(IMPACT_ITEMS);
    expect(confirmation.getByRole("progressbar").elements()).toHaveLength(0);
    const action = buttonOf(confirmation, "Deactivate");
    await expect.element(action).toBeEnabled();
    expect(getComputedStyle(action.element()).backgroundColor).toBe(DANGER);
    expect(confirmation.element().getBoundingClientRect().width).toBe(400);
    await expect.element(buttonOf(confirmation, "Cancel")).toHaveFocus();
    expect(changesOf(spy)).toEqual([]);
  });

  test("says, when every count is zero, that Sentinel finds nothing to end, revoke, or unassign, without a list and without saying that reactivating restores none of it", async () => {
    const { stub } = stubPage();
    stub.impact = () =>
      impactResponse(
        impactOf({ sessions_count: 0, api_keys_count: 0, tickets_count: 0 }),
      );
    const { screen } = await renderPage();

    const confirmation = await openWithImpact(screen);

    expect(readText(confirmation.element())).toBe(
      `Deactivate Ana Garcia? ${CANNOT_SIGN_IN} ${NOTHING_TO_DO} Cancel Deactivate`,
    );
    expect(confirmation.getByRole("list").elements()).toHaveLength(0);
    await expect.element(buttonOf(confirmation, "Deactivate")).toBeEnabled();
  });

  test("lists only the counts above zero, in the singular for one, and says that reactivating restores none of them", async () => {
    const { stub } = stubPage();
    stub.impact = () =>
      impactResponse(
        impactOf({ sessions_count: 0, api_keys_count: 1, tickets_count: 0 }),
      );
    const { screen } = await renderPage();

    const confirmation = await openWithImpact(screen);

    expect(itemsIn(confirmation)).toEqual(["revokes 1 API key"]);
    expect(readText(confirmation.element())).toBe(
      `Deactivate Ana Garcia? ${CANNOT_SIGN_IN} ${AT_ONCE} revokes 1 API key ${RESTORES_NONE} Cancel Deactivate`,
    );
    expect(confirmation.getByText(NOTHING_TO_DO).query()).toBeNull();
  });

  test("never says whether the user is the last active administrator, which through the API is always false", async () => {
    const { stub } = stubPage();
    stub.impact = () =>
      impactResponse(impactOf({ is_last_active_admin: true }));
    const { screen } = await renderPage();

    const confirmation = await openWithImpact(screen);

    expect(readText(confirmation.element())).toBe(
      `Deactivate Ana Garcia? ${CANNOT_SIGN_IN} ${AT_ONCE} ${IMPACT_ITEMS.join(" ")} ${RESTORES_NONE} Cancel Deactivate`,
    );
    await expect.poll(() => announcements()).toContain(SPOKEN_IMPACT);
    await expect.element(buttonOf(confirmation, "Deactivate")).toBeEnabled();
  });

  test.each<[string, Parameters<typeof impactOf>[0], string]>([
    [
      "what Sentinel does at once and that reactivating restores none of it",
      {},
      SPOKEN_IMPACT,
    ],
    [
      "that Sentinel finds nothing to end, revoke, or unassign, when every count is zero",
      { sessions_count: 0, api_keys_count: 0, tickets_count: 0 },
      SPOKEN_NOTHING,
    ],
  ])(
    "is announced as it arrives, while Cancel keeps the focus: %s",
    async (_, fields, spoken) => {
      const impact = later();
      const { stub } = stubPage();
      stub.impact = () => impact.promise;
      const { screen } = await renderPage();
      const confirmation = await openDeactivate(screen);
      await expect
        .element(confirmation.getByRole("progressbar", { name: "Loading" }))
        .toBeVisible();
      expect(announcementNode(spoken)).toBeNull();

      impact.resolve(impactResponse(impactOf(fields)));

      await expect.poll(() => announcements()).toContain(spoken);
      expect(timesAnnounced(spoken)).toBe(1);
      await expect.element(buttonOf(confirmation, "Cancel")).toHaveFocus();
    },
  );

  test("is announced once, and not again while the confirmation stays open, also when the page reads the user again", async () => {
    const { spy } = stubPage();
    const { screen } = await renderPage();
    const confirmation = await openWithImpact(screen);
    await expect.poll(() => announcements()).toContain(SPOKEN_IMPACT);
    const announced = announcementNode(SPOKEN_IMPACT);
    const reads = readsOf(spy, userPath(ANA.username));

    await returnToForeground();

    await expect
      .poll(() => readsOf(spy, userPath(ANA.username)))
      .toBe(reads + 1);
    await readsEnded();
    await nextFrames();
    expect(announcementNode(SPOKEN_IMPACT)).toBe(announced);
    expect(timesAnnounced(SPOKEN_IMPACT)).toBe(1);
    await expect.element(confirmation).toBeVisible();
  });

  test("says, and announces, that a user whom another administrator deactivated meanwhile is already inactive, keeps Deactivate disabled, and reads the user again, after which Actions offers Reactivate", async () => {
    const { spy, stub } = stubPage();
    const { screen } = await renderPage();
    await readsEnded();
    const reads = readsOf(spy, userPath(ANA.username));
    stub.profiles = [JOHN_PROFILE, INACTIVE_ANA_PROFILE];

    const confirmation = await openDeactivate(screen);

    await expect
      .element(confirmation.getByText(ALREADY_INACTIVE, { exact: true }))
      .toBeVisible();
    expect(readText(confirmation.element())).toBe(
      `Deactivate Ana Garcia? ${ALREADY_INACTIVE} Cancel Deactivate`,
    );
    await expect.poll(() => announcements()).toContain(ALREADY_INACTIVE);
    expect(timesAnnounced(ALREADY_INACTIVE)).toBe(1);
    await expect.element(buttonOf(confirmation, "Deactivate")).toBeDisabled();
    await expect
      .poll(() => readsOf(spy, userPath(ANA.username)))
      .toBe(reads + 1);
    await readsEnded();
    await buttonOf(confirmation, "Cancel").click();
    await expect.element(confirmation).not.toBeInTheDocument();
    const menu = await openActions(screen);
    expect(itemsOf(menu)).toEqual([
      "Edit profile…",
      "Edit roles…",
      "Reset password…",
      "Reactivate",
    ]);
    expect(changesOf(spy)).toEqual([]);
  });

  test.each([
    [
      "409 USER_EXTERNAL_STATUS_READONLY, which says that the identity provider decides whether the user is active",
      "USER_EXTERNAL_STATUS_READONLY",
      MESSAGE_EXTERNAL_STATUS,
    ],
    [
      "409 USER_SELF_DEACTIVATION, which says that the signed-in administrator can't deactivate their own account",
      "USER_SELF_DEACTIVATION",
      MESSAGE_SELF_DEACTIVATION,
    ],
  ])(
    "shows the refusal of its read %s in its place, announced, without Try again, Deactivate disabled",
    async (_, code, message) => {
      const { stub } = stubPage();
      stub.impact = () => errorResponse(409, code);
      const { screen } = await renderPage();

      const confirmation = await openDeactivate(screen);

      await expect
        .element(confirmation.getByText(message, { exact: true }))
        .toBeVisible();
      await expect.poll(() => announcements()).toContain(message);
      expect(readText(confirmation.element())).toBe(
        `Deactivate Ana Garcia? ${message} Cancel Deactivate`,
      );
      await expect.element(buttonOf(confirmation, "Deactivate")).toBeDisabled();
      expect(confirmation.getByText(MESSAGE_CONFLICT).query()).toBeNull();
    },
  );

  test.each<[string, () => Response, string, boolean]>([
    [
      "a 500, after its retries, with its reference and Try again",
      () => errorResponse(500, "INTERNAL_ERROR"),
      MESSAGE_INTERNAL,
      true,
    ],
    [
      "404 USER_NOT_FOUND",
      () => errorResponse(404, "USER_NOT_FOUND"),
      MESSAGE_GONE,
      false,
    ],
    [
      "USER_SELF_DEACTIVATION with another status, by its status",
      () => errorResponse(422, "USER_SELF_DEACTIVATION"),
      MESSAGE_NOT_ACCEPTED,
      false,
    ],
    [
      "a 409 with a code that the pinned contract does not list",
      () => errorResponse(409, "FICTIONAL_CODE"),
      MESSAGE_CONFLICT,
      false,
    ],
    [
      "a status and a code that the pinned contract does not list",
      () => errorResponse(418, "FICTIONAL_CODE"),
      MESSAGE_NOT_ACCEPTED,
      false,
    ],
  ])(
    "shows another failure of its read, %s, in its place as the failure of a part, announced, Deactivate disabled",
    async (_, failure, message, retried) => {
      const { stub } = stubPage();
      stub.impact = failure;
      const { screen } = await renderPage();

      const confirmation = await openDeactivate(screen);

      await expect
        .element(confirmation.getByText(message, { exact: true }))
        .toBeVisible();
      await expect.poll(() => announcements().join(" ")).toContain(message);
      await expect.element(buttonOf(confirmation, "Deactivate")).toBeDisabled();
      if (retried) {
        await expect
          .element(confirmation.getByText(REFERENCE, { exact: true }))
          .toBeVisible();
        await expect.element(buttonOf(confirmation, "Try again")).toBeVisible();
      } else {
        expect(buttonOf(confirmation, "Try again").query()).toBeNull();
      }
      expect(confirmation.getByText(CANNOT_SIGN_IN).query()).toBeNull();
    },
  );

  test("is read again on Try again after a failure, then shows and enables Deactivate", async () => {
    let failing = true;
    const { spy, stub } = stubPage();
    const { impact } = stub;
    stub.impact = (id) =>
      failing ? errorResponse(500, "INTERNAL_ERROR") : impact(id);
    const { screen } = await renderPage();
    const confirmation = await openDeactivate(screen);
    await expect.element(buttonOf(confirmation, "Try again")).toBeVisible();
    // The read and its two retries.
    expect(readsOf(spy, ANA_IMPACT)).toBe(3);
    failing = false;

    await buttonOf(confirmation, "Try again").click();

    await expect
      .element(confirmation.getByText(CANNOT_SIGN_IN, { exact: true }))
      .toBeVisible();
    await expect.element(buttonOf(confirmation, "Deactivate")).toBeEnabled();
    expect(readsOf(spy, ANA_IMPACT)).toBe(4);
  });

  test("is not read again while the confirmation stays open, when the tab returns to the foreground or after a deactivation that fails, and is read again when it opens again, with the loading indicator until it arrives", async () => {
    const { spy, stub } = stubPage();
    stub.deactivate = () => errorResponse(500, "INTERNAL_ERROR");
    const { screen } = await renderPage();
    const confirmation = await openWithImpact(screen);
    expect(readsOf(spy, ANA_IMPACT)).toBe(1);
    const reads = readsOf(spy, userPath(ANA.username));

    await returnToForeground();

    // The return reads the user again, as TanStack Query decides at once for
    // every read of the page whether it reads it again.
    await expect
      .poll(() => readsOf(spy, userPath(ANA.username)))
      .toBe(reads + 1);
    await readsEnded();
    expect(readsOf(spy, ANA_IMPACT)).toBe(1);
    await buttonOf(confirmation, "Deactivate").click();
    await expect
      .element(confirmation.getByText(MESSAGE_UNCONFIRMED, { exact: true }))
      .toBeVisible();
    // The deactivation reads the user again.
    await expect
      .poll(() => readsOf(spy, userPath(ANA.username)))
      .toBe(reads + 2);
    await readsEnded();
    expect(readsOf(spy, ANA_IMPACT)).toBe(1);
    await expect
      .element(confirmation.getByText(CANNOT_SIGN_IN, { exact: true }))
      .toBeVisible();
    await buttonOf(confirmation, "Cancel").click();
    await expect.element(confirmation).not.toBeInTheDocument();
    const impact = later();
    stub.impact = () => impact.promise;

    const again = await openDeactivate(screen);

    // Not the impact that it read as it opened before.
    await expect
      .element(again.getByRole("progressbar", { name: "Loading" }))
      .toBeVisible();
    expect(again.getByText(CANNOT_SIGN_IN).query()).toBeNull();
    await expect.element(buttonOf(again, "Deactivate")).toBeDisabled();
    expect(readsOf(spy, ANA_IMPACT)).toBe(2);
    impact.resolve(impactResponse(impactOf()));
    await expect
      .element(again.getByText(CANNOT_SIGN_IN, { exact: true }))
      .toBeVisible();
  });
});

describe("Cancel", () => {
  test("closes the confirmation without a request, and the focus returns to Actions", async () => {
    const { spy } = stubPage();
    const { screen } = await renderPage();
    const confirmation = await openWithImpact(screen);

    await buttonOf(confirmation, "Cancel").click();

    await expect.element(confirmation).not.toBeInTheDocument();
    await expectFocusSettledOn(actionsButton(screen));
    expect(changesOf(spy)).toEqual([]);
  });

  test("closes the confirmation while the impact loads", async () => {
    const impact = later();
    const { stub } = stubPage();
    stub.impact = () => impact.promise;
    const { screen } = await renderPage();
    const confirmation = await openDeactivate(screen);

    await buttonOf(confirmation, "Cancel").click();

    await expect.element(confirmation).not.toBeInTheDocument();
    await expectFocusSettledOn(actionsButton(screen));
    impact.resolve(impactResponse(impactOf()));
  });
});

describe("Deactivate", () => {
  test("sends Deactivate User, busy and unable to close until Sentinel confirms it, then closes, returns the focus to Actions, and announces the outcome once the read of the user after it arrives, which shows them inactive", async () => {
    const response = later();
    const reread = later();
    const { spy } = rereadAfterDeactivation(
      () => reread.promise,
      () => response.promise,
    );
    const { screen } = await renderPage();
    const confirmation = await openWithImpact(screen);
    const action = buttonOf(confirmation, "Deactivate");

    await action.click();

    await expect.element(action).toHaveAttribute("aria-disabled", "true");
    await expect.element(buttonOf(confirmation, "Cancel")).toBeDisabled();
    await userEvent.keyboard("{Escape}");
    await action.click({ force: true });
    await nextFrames();
    await expect.element(confirmation).toBeVisible();
    expect(changesOf(spy)).toEqual([`POST ${ANA_DEACTIVATE}`]);
    expect(bodiesTo(spy, "POST", ANA_DEACTIVATE)).toEqual([undefined]);
    const reads = readsOf(spy, userPath(ANA.username));

    const closing = answerClosing(confirmation, actionsButton(screen), () => {
      response.resolve(profileResponse(INACTIVE_ANA_PROFILE));
    });

    await expect.element(confirmation).not.toBeInTheDocument();
    expect(closing.couldTakeFocus()).toBe(true);
    await expectFocusSettledOn(actionsButton(screen));
    await expect
      .poll(() => readsOf(spy, userPath(ANA.username)))
      .toBe(reads + 1);
    await focusSettledFrames();
    expect(announcements()).not.toContain(DEACTIVATED_TEXT);
    reread.resolve(jsonResponse(200, { data: entryOf(INACTIVE_ANA_PROFILE) }));

    await expect.poll(() => announcements()).toContain(DEACTIVATED_TEXT);
    expect(DEACTIVATED).toBe(DEACTIVATED_TEXT);
    // Announced, not shown as a message.
    expect(messageArea(screen).query()).toBeNull();
    await expect
      .element(mainContent(screen).getByText("Inactive", { exact: true }))
      .toBeVisible();
    expect(document.activeElement).toBe(actionsButton(screen).element());
    const menu = await openActions(screen);
    expect(itemsOf(menu)).toEqual([
      "Edit profile…",
      "Edit roles…",
      "Reset password…",
      "Reactivate",
    ]);
  });

  test("shows the outcome in the message area when the read of the user after it fails", async () => {
    rereadAfterDeactivation(() => errorResponse(503, "SERVICE_UNAVAILABLE"));
    const { screen } = await renderPage();
    const confirmation = await openWithImpact(screen);

    await buttonOf(confirmation, "Deactivate").click();

    const message = areaMessage(screen, DEACTIVATED_TEXT);
    await expect.element(message).toBeVisible();
    expect(backgroundBehind(message.element())).toBe(MESSAGE_TONES.success);
  });

  test.each<[string, (() => Response) | undefined]>([
    ["that Sentinel confirms", undefined],
    ["that fails", () => errorResponse(500, "INTERNAL_ERROR")],
  ])(
    "%s reads again what the page shows: the signed-in user, the user, and their complete profile",
    async (_, answer) => {
      const { spy, stub } = stubPage();
      if (answer !== undefined) {
        stub.deactivate = answer;
      }
      const { screen } = await renderPage();
      const confirmation = await openWithImpact(screen);
      await readsEnded();
      const before = profileTabReads(spy, ANA_PROFILE);

      await buttonOf(confirmation, "Deactivate").click();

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
      "409 USER_EXTERNAL_STATUS_READONLY, which says that the identity provider decides whether the user is active, as an error",
      () => errorResponse(409, "USER_EXTERNAL_STATUS_READONLY"),
      MESSAGE_EXTERNAL_STATUS,
      "danger",
      false,
    ],
    [
      "409 USER_SELF_DEACTIVATION, which says that the signed-in administrator can't deactivate their own account, as an error",
      () => errorResponse(409, "USER_SELF_DEACTIVATION"),
      MESSAGE_SELF_DEACTIVATION,
      "danger",
      false,
    ],
    [
      "USER_EXTERNAL_STATUS_READONLY with another status, by its status, as an error",
      () => errorResponse(422, "USER_EXTERNAL_STATUS_READONLY"),
      MESSAGE_NOT_ACCEPTED,
      "danger",
      false,
    ],
    [
      "404 USER_NOT_FOUND, as an error",
      () => errorResponse(404, "USER_NOT_FOUND"),
      MESSAGE_GONE,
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
      "a network failure, as a warning",
      () => Promise.reject(new TypeError("Failed to fetch")),
      MESSAGE_UNCONFIRMED,
      "warning",
      false,
    ],
  ])(
    "shows %s at the top of the confirmation, which stays open, announced with its reference, while the focus stays on Deactivate, and reads the user again",
    async (_, failure, message, tone, referenced) => {
      const { spy, stub } = stubPage();
      stub.deactivate = failure;
      const { screen } = await renderPage();
      const confirmation = await openWithImpact(screen);
      const reads = readsOf(spy, userPath(ANA.username));

      await buttonOf(confirmation, "Deactivate").click();

      const error = confirmation.getByText(message, { exact: true });
      await expect.element(error).toBeVisible();
      expect(backgroundBehind(error.element())).toBe(MESSAGE_TONES[tone]);
      await expectAnnounced(
        referenced ? `${message} ${REFERENCE}` : message,
        buttonOf(confirmation, "Deactivate"),
      );
      expect(error.element().getBoundingClientRect().bottom).toBeLessThan(
        confirmation
          .getByText(CANNOT_SIGN_IN, { exact: true })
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
        .element(buttonOf(confirmation, "Deactivate"))
        .not.toHaveAttribute("aria-disabled");
      await expect
        .poll(() => readsOf(spy, userPath(ANA.username)))
        .toBe(reads + 1);
    },
  );

  test.each<[string, () => Response, string, keyof typeof MESSAGE_TONES]>([
    [
      "the outcome",
      () => profileResponse(INACTIVE_ANA_PROFILE),
      DEACTIVATED_TEXT,
      "success",
    ],
    [
      "409 USER_EXTERNAL_STATUS_READONLY, as an error",
      () => errorResponse(409, "USER_EXTERNAL_STATUS_READONLY"),
      MESSAGE_EXTERNAL_STATUS,
      "danger",
    ],
    [
      "a 500, as a warning",
      () => errorResponse(500, "INTERNAL_ERROR"),
      MESSAGE_UNCONFIRMED,
      "warning",
    ],
  ])(
    "shows %s of a deactivation that ends after the user left the page in the message area, naming the user, with a link to their Profile",
    async (_, answer, message, tone) => {
      const response = later();
      const { stub } = stubPage();
      stub.deactivate = () => response.promise;
      const { router, screen } = await renderPage();
      const confirmation = await openWithImpact(screen);
      await buttonOf(confirmation, "Deactivate").click();
      await expect
        .element(buttonOf(confirmation, "Deactivate"))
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
    },
  );

  test("is not offered on the signed-in user's own page", async () => {
    stubPage();
    const { screen } = await renderPage("/users/jdoe/profile", "John Doe");

    const menu = await openActions(screen, "John Doe");

    await expect.element(itemOf(menu, "Unlock…")).toBeVisible();
    expect(itemOf(menu, "Deactivate…").query()).toBeNull();
  });
});

describe("impactItems", () => {
  test("lists what Sentinel ends, revokes, and unassigns at once, each count in the plural for more than one, naming the user and the Tickets in New, Analysis, and Analyzed", () => {
    expect(impactItems("Ana Garcia", impactOf())).toEqual(IMPACT_ITEMS);
  });

  test("puts a count of one in the singular", () => {
    expect(
      impactItems(
        "agarcia",
        impactOf({ sessions_count: 1, api_keys_count: 1, tickets_count: 1 }),
      ),
    ).toEqual([
      "ends 1 session",
      "revokes 1 API key",
      "unassigns agarcia from 1 Ticket in New, Analysis, and Analyzed",
    ]);
  });

  test("leaves out each count of zero, and lists nothing when all are", () => {
    expect(impactItems("Ana Garcia", impactOf({ api_keys_count: 0 }))).toEqual([
      "ends 2 sessions",
      "unassigns Ana Garcia from 5 Tickets in New, Analysis, and Analyzed",
    ]);
    expect(
      impactItems(
        "Ana Garcia",
        impactOf({ sessions_count: 0, tickets_count: 0 }),
      ),
    ).toEqual(["revokes 3 API keys"]);
    expect(
      impactItems(
        "Ana Garcia",
        impactOf({ sessions_count: 0, api_keys_count: 0, tickets_count: 0 }),
      ),
    ).toEqual([]);
  });

  test("groups the thousands of a count with commas", () => {
    expect(
      impactItems("Ana Garcia", impactOf({ tickets_count: 1250 })),
    ).toContain(
      "unassigns Ana Garcia from 1,250 Tickets in New, Analysis, and Analyzed",
    );
  });
});

describe("impactSentences", () => {
  test("says that the user can no longer sign in, what Sentinel does at once, and that reactivating them restores none of it", () => {
    expect(impactSentences("Ana Garcia", impactOf())).toEqual({
      intro: CANNOT_SIGN_IN,
      items: IMPACT_ITEMS,
      closing: RESTORES_NONE,
    });
    expect(impactSentences("agarcia", impactOf({ sessions_count: 0 }))).toEqual(
      {
        intro: "agarcia can no longer sign in.",
        items: [
          "revokes 3 API keys",
          "unassigns agarcia from 5 Tickets in New, Analysis, and Analyzed",
        ],
        closing: "Reactivating agarcia restores none of this.",
      },
    );
  });

  test("says, when every count is zero, that Sentinel finds nothing to end, revoke, or unassign, rather than that reactivating restores none of it", () => {
    expect(
      impactSentences(
        "Ana Garcia",
        impactOf({ sessions_count: 0, api_keys_count: 0, tickets_count: 0 }),
      ),
    ).toEqual({ intro: CANNOT_SIGN_IN, items: [], closing: NOTHING_TO_DO });
    expect(NOTHING_AFFECTED).toBe(NOTHING_TO_DO);
  });

  test("says only that a user already inactive is, whatever the counts", () => {
    for (const impact of [
      impactOf({ already_inactive: true }),
      impactOf({
        already_inactive: true,
        sessions_count: 0,
        api_keys_count: 0,
        tickets_count: 0,
      }),
    ]) {
      expect(impactSentences("Ana Garcia", impact)).toEqual({
        intro: ALREADY_INACTIVE,
        items: [],
        closing: undefined,
      });
    }
  });
});
