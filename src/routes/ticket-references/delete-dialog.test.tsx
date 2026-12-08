import { describe, expect, test } from "vitest";
import { userEvent } from "vitest/browser";
import "../../styles.css";
import type { TicketReferenceResponse } from "../../api/generated/model";
import { errorResponse, requestsTo } from "../../test-api";
import { timesAnnounced } from "../../test-announcements";
import { focusSettledFrames } from "../../test-frames";
import {
  actionsCellOf,
  ADVISORY,
  announcementsOf,
  backgroundBehind,
  confirmationOf,
  deleted,
  deleteOf,
  deleteReference,
  editOf,
  EVERY_REFERENCE,
  expectAnnounced,
  expectFocusSettledOn,
  focused,
  heading,
  ISSUE,
  later,
  mainContent,
  MESSAGE_CONFLICT,
  MESSAGE_GONE,
  MESSAGE_NOT_ACCEPTED,
  MESSAGE_TONES,
  MESSAGE_UNCONFIRMED,
  nameOf,
  namesOf,
  NVD,
  panelOf,
  PATCH,
  PATH,
  POST,
  prepareEachTest,
  REFERENCE,
  REFERENCES,
  referencesResponse,
  renderTab,
  requestsWith,
  returnToForeground,
  rowOf,
  stubReferences,
  tableOf,
  TICKET,
} from "./test-support";

// Delete of the tab References
// (src/routes/ticket-references/delete-dialog.tsx; docs/screens/ticket.md,
// References), at the browser's default text size, in the light theme.

prepareEachTest();

// Deletes a reference among others, and waits until the read after it has
// taken the reference away from the table and its outcome is announced.
async function deleteAmong(
  before: TicketReferenceResponse[],
  reference: TicketReferenceResponse,
  path = PATH,
) {
  let references = before;
  stubReferences({
    references: () => referencesResponse(references),
    remove: () => {
      references = before.filter((item) => item.id !== reference.id);
      return deleted();
    },
  });
  const { screen } = await renderTab(path);

  await deleteReference(screen, reference);

  await expect.poll(() => rowOf(screen, reference).query()).toBeNull();
  await expect
    .poll(() => announcementsOf())
    .toEqual([`Reference ${nameOf(reference)} deleted.`]);
  return { screen };
}

describe("Delete", () => {
  test("asks for confirmation, naming the reference, with the consequence, Cancel, which takes the focus, and Delete reference as a danger button", async () => {
    stubReferences();
    const { screen } = await renderTab();

    await deleteOf(screen, ADVISORY).click();

    const confirmation = confirmationOf(screen, ADVISORY);
    await expect
      .element(confirmation.getByRole("button", { name: "Cancel" }))
      .toHaveFocus();
    await expect
      .element(
        confirmation.getByText(
          "The reference is removed from this Ticket. This can't be undone.",
        ),
      )
      .toBeVisible();
    const action = confirmation.getByRole("button", {
      name: "Delete reference",
      exact: true,
    });
    expect(getComputedStyle(action.element()).backgroundColor).toBe(
      "rgb(207, 34, 46)",
    );
    expect(confirmation.element().getBoundingClientRect().width).toBe(400);
  });

  test("names a reference without a title by its address in the question", async () => {
    stubReferences();
    const { screen } = await renderTab();

    await deleteOf(screen, PATCH).click();

    await expect
      .element(
        screen.getByRole("dialog", {
          name: `Delete reference ${PATCH.url}?`,
        }),
      )
      .toBeVisible();
  });

  test("deletes the reference with Delete Reference, then announces it once the references are read again, and reads again what it affects", async () => {
    let references: TicketReferenceResponse[] = [...EVERY_REFERENCE];
    const removed: string[] = [];
    const { spy } = stubReferences({
      references: () => referencesResponse(references),
      remove: (path) => {
        removed.push(path);
        references = [NVD, PATCH, ISSUE, POST];
        return deleted();
      },
    });
    const { screen } = await renderTab();
    const reads = requestsTo(spy, TICKET);

    const confirmation = await deleteReference(screen, ADVISORY);

    await expect.element(confirmation).not.toBeInTheDocument();
    await expect
      .poll(() => namesOf(screen))
      .toEqual([NVD.title, PATCH.url, ISSUE.title, POST.title]);
    expect(removed).toEqual([`${REFERENCES}/${ADVISORY.id}`]);
    await expect
      .poll(() => announcementsOf())
      .toEqual(["Reference “Fictional advisory” deleted."]);
    await expect.poll(() => requestsTo(spy, TICKET)).toBe(reads + 1);
  });

  test("moves the focus to the screen's heading after Delete of the last reference, which leaves No references. in place of the table", async () => {
    let references: TicketReferenceResponse[] = [ADVISORY];
    stubReferences({
      references: () => referencesResponse(references),
      remove: () => {
        references = [];
        return deleted();
      },
    });
    const { screen } = await renderTab();

    await deleteReference(screen, ADVISORY);

    await expect
      .element(panelOf(screen).getByText("No references.", { exact: true }))
      .toBeVisible();
    await expectFocusSettledOn(heading(screen, "SNTL-12"));
  });

  test("keeps the reference after Cancel, without a request", async () => {
    const { spy } = stubReferences();
    const { screen } = await renderTab();

    await deleteOf(screen, ADVISORY).click();
    await confirmationOf(screen, ADVISORY)
      .getByRole("button", { name: "Cancel" })
      .click();

    await expect
      .element(confirmationOf(screen, ADVISORY))
      .not.toBeInTheDocument();
    expect(requestsWith(spy, "DELETE")).toHaveLength(0);
    expect(namesOf(screen)).toHaveLength(5);
  });

  describe("the focus after Delete", () => {
    test("moves where the table moves it: to the first control of the cell of the actions of the row that takes its place, its Edit", async () => {
      const { screen } = await deleteAmong([...EVERY_REFERENCE], ADVISORY);

      await expectFocusSettledOn(editOf(screen, PATCH));
    });

    test("moves to the cell of the actions of the row that takes the place of the reference when that cell holds no control", async () => {
      const { screen } = await deleteAmong([ADVISORY, ISSUE], ADVISORY);

      await expectFocusSettledOn(actionsCellOf(screen, ISSUE));
    });

    test("moves to the cell of the actions of the row before after Delete of the last row", async () => {
      const { screen } = await deleteAmong([NVD, POST], POST);

      await expectFocusSettledOn(actionsCellOf(screen, NVD));
    });

    test("moves to the first control of the cell of the actions of the row that takes its place among the rows that match the filters", async () => {
      const { screen } = await deleteAmong(
        [...EVERY_REFERENCE],
        ADVISORY,
        `${PATH}?source=manual`,
      );

      await expectFocusSettledOn(editOf(screen, PATCH));
    });

    test("moves to the table itself after Delete of the last row that matches the filters, as the table stays with No references match the filters.", async () => {
      const { screen } = await deleteAmong(
        [NVD, ADVISORY],
        ADVISORY,
        `${PATH}?source=manual`,
      );

      await expect
        .element(
          panelOf(screen).getByText("No references match the filters.", {
            exact: true,
          }),
        )
        .toBeVisible();
      await expectFocusSettledOn(tableOf(screen));
    });

    test("moves no more once the read after Delete fails, and where the table moves it when a later read removes the row of the focus", async () => {
      let phase: "before" | "failing" | "gone" = "before";
      stubReferences({
        references: () => {
          if (phase === "failing") {
            return errorResponse(503, "DATABASE_UNAVAILABLE");
          }
          return referencesResponse(
            phase === "gone" ? [NVD, PATCH, ISSUE, POST] : EVERY_REFERENCE,
          );
        },
        remove: () => {
          phase = "failing";
          return deleted();
        },
      });
      const { screen } = await renderTab();

      await deleteReference(screen, ADVISORY);

      await expect
        .element(panelOf(screen).getByText(/^This couldn't be updated\./))
        .toBeVisible();
      await expect
        .poll(() =>
          rowOf(screen, ADVISORY).element().contains(document.activeElement),
        )
        .toBe(true);
      await focusSettledFrames();
      expect(
        rowOf(screen, ADVISORY).element().contains(document.activeElement),
      ).toBe(true);
      // Meanwhile another analyst deleted it, or Sentinel had.
      phase = "gone";

      await returnToForeground();

      await expect.poll(() => rowOf(screen, ADVISORY).query()).toBeNull();
      await expectFocusSettledOn(editOf(screen, PATCH));
    });

    test("stays where the user moved it out of the table before the reference left it", async () => {
      const reread = later();
      let removed = false;
      stubReferences({
        references: () => (removed ? reread.promise : referencesResponse()),
        remove: () => {
          removed = true;
          return deleted();
        },
      });
      const { screen } = await renderTab();
      const confirmation = await deleteReference(screen, ADVISORY);
      await expect.element(confirmation).not.toBeInTheDocument();
      const filters = screen.getByRole("button", { name: "Filters" });
      filters.element().focus();

      reread.resolve(referencesResponse([NVD, PATCH, ISSUE, POST]));

      await expect.poll(() => rowOf(screen, ADVISORY).query()).toBeNull();
      await focusSettledFrames();
      expect(focused()).toBe(filters.element());
    });
  });

  test("keeps the confirmation open while Delete is in progress", async () => {
    const response = later();
    stubReferences({ remove: () => response.promise });
    const { screen } = await renderTab();

    const confirmation = await deleteReference(screen, ADVISORY);

    await expect
      .element(
        confirmation.getByRole("button", {
          name: "Delete reference",
          exact: true,
        }),
      )
      .toHaveAttribute("aria-disabled", "true");
    await userEvent.keyboard("{Escape}");
    await expect.element(confirmation).toBeVisible();
    response.resolve(deleted());
    await expect.element(confirmation).not.toBeInTheDocument();
  });

  test.each([
    [
      "an automatic reference, as an error",
      () => errorResponse(409, "RESOURCE_NOT_EDITABLE"),
      MESSAGE_CONFLICT,
      MESSAGE_TONES.danger,
      MESSAGE_CONFLICT,
    ],
    [
      "a reference that no longer exists, as an error",
      () => errorResponse(404, "RESOURCE_NOT_FOUND"),
      MESSAGE_GONE,
      MESSAGE_TONES.danger,
      MESSAGE_GONE,
    ],
    [
      "a change that Sentinel did not confirm, as a warning",
      () => errorResponse(503, "SERVICE_UNAVAILABLE"),
      MESSAGE_UNCONFIRMED,
      MESSAGE_TONES.warning,
      `${MESSAGE_UNCONFIRMED} ${REFERENCE}`,
    ],
    [
      "a status and a code that the pinned contract does not list, as an error",
      () => errorResponse(418, "FICTIONAL_CODE"),
      MESSAGE_NOT_ACCEPTED,
      MESSAGE_TONES.danger,
      MESSAGE_NOT_ACCEPTED,
    ],
  ])(
    "shows the failure of %s at the top of the confirmation, which stays open, announced with its reference, while the focus stays on Delete reference, and reads again what it affects",
    async (_, response, message, tone, words) => {
      const { spy } = stubReferences({ remove: response });
      const { screen } = await renderTab();
      const reads = requestsTo(spy, TICKET);

      const confirmation = await deleteReference(screen, ADVISORY);

      const error = confirmation.getByText(message);
      await expect.element(error).toBeVisible();
      expect(backgroundBehind(error.element())).toBe(tone);
      await expectAnnounced(
        words,
        confirmation.getByRole("button", {
          name: "Delete reference",
          exact: true,
        }),
      );
      await expect.poll(() => requestsTo(spy, TICKET)).toBe(reads + 1);
      await expect.element(confirmation).toBeVisible();
    },
  );

  test("shows Delete in the message area, as a success, once the read of the references after it fails, which the tab does not announce again", async () => {
    const reread = later();
    let removed = false;
    stubReferences({
      references: () => (removed ? reread.promise : referencesResponse()),
      remove: () => {
        removed = true;
        return deleted();
      },
    });
    const { screen } = await renderTab();
    const text = "Reference “Fictional advisory” deleted.";
    const message = mainContent(screen).getByText(text, { exact: true });

    const confirmation = await deleteReference(screen, ADVISORY);

    await expect.element(confirmation).not.toBeInTheDocument();
    expect(announcementsOf()).toEqual([]);
    expect(screen.getByText(text, { exact: true }).query()).toBeNull();
    reread.resolve(errorResponse(503, "DATABASE_UNAVAILABLE"));

    await expect.element(message).toBeVisible();
    expect(backgroundBehind(message.element())).toBe(MESSAGE_TONES.success);
    await focusSettledFrames();
    // The message alone announces it.
    expect(timesAnnounced(text)).toBe(1);
  });
});
