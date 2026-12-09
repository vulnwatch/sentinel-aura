import { describe, expect, test } from "vitest";
import { userEvent } from "vitest/browser";
import "../../styles.css";
import type { ApiKeyData } from "../../api/generated/model";
import { errorResponse } from "../../test-api";
import { nextFrames } from "../../test-frames";
import {
  backgroundBehind,
  confirmationOf,
  expectAnnounced,
  keyReads,
  later,
  MESSAGE_CONFLICT,
  MESSAGE_GONE,
  MESSAGE_NOT_ACCEPTED,
  MESSAGE_TONES,
  MESSAGE_UNCONFIRMED,
  MY_KEYS,
  pathsWith,
  prepareEachTest,
  PRODUCTION,
  REFERENCE,
  renderTab,
  revokedResponse,
  revokeKey,
  revokeOf,
  STAGING,
  stubKeys,
} from "./test-support";

// The confirmation of Revoke of the tab API keys
// (src/routes/user-api-keys/revoke-dialog.tsx; docs/screens/user.md,
// Actions; States), at the browser's default text size, in the light theme.
// What the tab does once Sentinel confirms Revoke has the tests of
// src/routes/user-api-keys.test.tsx.

prepareEachTest();

// The consequence of Revoke of a key that scripts can use, and of an expired
// key, which no script can use any more.
const STOPS_SCRIPTS =
  "Scripts that use this key stop working at once. This can't be undone.";
const FREES_NAME =
  "No script can use this key any more, since it has expired. Once revoked, its name is free for a new key. This can't be undone.";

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
      .element(confirmation.getByText(STOPS_SCRIPTS, { exact: true }))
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

  test.each<[string, ApiKeyData, string, string]>([
    [
      "an active key that scripts that use it stop working",
      PRODUCTION,
      STOPS_SCRIPTS,
      FREES_NAME,
    ],
    [
      "an expired key, which no script can use any more, that its name becomes free",
      STAGING,
      FREES_NAME,
      STOPS_SCRIPTS,
    ],
  ])(
    "says as the consequence of Revoke of %s",
    async (_, key, consequence, other) => {
      stubKeys();
      const { screen } = await renderTab();

      await revokeOf(screen, key).click();

      const confirmation = confirmationOf(screen, key);
      await expect
        .element(confirmation.getByText(consequence, { exact: true }))
        .toBeVisible();
      expect(confirmation.getByText(other).query()).toBeNull();
    },
  );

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
    // Once React has rendered what Escape set and run its effects.
    await nextFrames();
    await expect.element(confirmation).toBeVisible();
    response.resolve(revokedResponse(PRODUCTION));
    await expect.element(confirmation).not.toBeInTheDocument();
  });

  test.each([
    [
      "a key that no longer exists, as an error",
      () => errorResponse(404, "AUTH_API_KEY_NOT_FOUND"),
      MESSAGE_GONE,
      MESSAGE_TONES.danger,
      MESSAGE_GONE,
    ],
    [
      "a change that Sentinel did not confirm, as a warning",
      () => errorResponse(500, "INTERNAL_ERROR"),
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
      "a 409 with a code that the pinned contract does not list, as an error",
      () => errorResponse(409, "FICTIONAL_CODE"),
      MESSAGE_CONFLICT,
      MESSAGE_TONES.danger,
      MESSAGE_CONFLICT,
    ],
    [
      "a status and a code that the pinned contract does not list, as an error",
      () => errorResponse(418, "FICTIONAL_CODE"),
      MESSAGE_NOT_ACCEPTED,
      MESSAGE_TONES.danger,
      MESSAGE_NOT_ACCEPTED,
    ],
  ])(
    "shows the failure of %s at the top of the confirmation, which stays open, announced with its reference, while the focus stays on Revoke API key, and reads the keys again",
    async (_, response, message, tone, words) => {
      const { spy } = stubKeys({ revoke: response });
      const { screen } = await renderTab();
      const reads = keyReads(spy, MY_KEYS).length;

      const confirmation = await revokeKey(screen, PRODUCTION);

      const error = confirmation.getByText(message);
      await expect.element(error).toBeVisible();
      expect(backgroundBehind(error.element())).toBe(tone);
      await expectAnnounced(
        words,
        confirmation.getByRole("button", {
          name: "Revoke API key",
          exact: true,
        }),
      );
      expect(error.element().getBoundingClientRect().bottom).toBeLessThan(
        confirmation.getByText(STOPS_SCRIPTS).element().getBoundingClientRect()
          .top,
      );
      await expect.poll(() => keyReads(spy, MY_KEYS)).toHaveLength(reads + 1);
      await expect.element(confirmation).toBeVisible();
    },
  );
});
