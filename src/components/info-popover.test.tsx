import { DialogTrigger } from "react-aria-components";
import { afterEach, beforeEach, expect, test } from "vitest";
import { page } from "vitest/browser";
import { render } from "vitest-browser-react";
import "../styles.css";
import { Button } from "./button";
import { InfoPopover, PopoverTitle } from "./info-popover";
import { ScreenHeading } from "./screen-heading";

// Where the focus goes when the trigger of a popover leaves the page while
// the popover holds it (src/components/info-popover.tsx; docs/behaviors.md,
// Accessibility, Focus after an action), at a wide window, in the light
// theme. A popover whose trigger is not within a dialog hands it to the
// screen's heading, as the tests of a name that opens a popover
// (src/components/details-popover.test.tsx) and of the explanation of the
// priority of a row of the Ticket list (src/routes/tickets/table.test.tsx)
// check.

beforeEach(async () => {
  await page.viewport(1280, 800);
});

afterEach(async () => {
  await page.viewport(414, 896);
});

// React Aria focuses a dialog, such as the one of a popover, again 500 ms
// after it opens when the focus is then on the dialog or on the page
// (useDialog), which would hide where the focus goes after an event that
// follows the opening at once, unlike a read later in the life of the
// popover. A test lets that time pass on a reference that waits as long,
// started once the popover has opened, and shows once it has passed
// (docs/conventions.md, Tests).
const DIALOG_REFOCUS_MS = 500;

function dialogRefocusPassed(): Promise<void> {
  return new Promise((done) => {
    setTimeout(done, DIALOG_REFOCUS_MS);
  });
}

interface FictionalScreenProps {
  // Whether the popover of the holders shows on the screen, with its button.
  holders?: boolean;
  // Whether the record, a name that opens a popover of its own, shows in the
  // popover of the holders.
  record: boolean;
}

// A fictional screen with its heading and a popover of holders, as
// Maintainers is, that holds a record which opens a popover of its own, as a
// maintainer opens the popover of the user.
function FictionalScreen({ holders = true, record }: FictionalScreenProps) {
  return (
    <main className="p-8">
      <ScreenHeading>Fictional screen</ScreenHeading>
      {holders && (
        <DialogTrigger>
          <Button>Holders</Button>
          <InfoPopover width="narrow">
            <PopoverTitle>Holders</PopoverTitle>
            {record && (
              <DialogTrigger>
                <Button>Fictional record</Button>
                <InfoPopover width="wide" label="Fictional record">
                  <p>Fictional details of the record.</p>
                </InfoPopover>
              </DialogTrigger>
            )}
          </InfoPopover>
        </DialogTrigger>
      )}
    </main>
  );
}

// Renders the screen, opens the popover of the holders, shows the record in
// it, once it holds the focus or as it opens, then opens the popover of the
// record over it, which holds the focus once React Aria no longer focuses a
// popover that opened again.
async function openRecord(recordAsItOpens: boolean) {
  const screen = await render(<FictionalScreen record={recordAsItOpens} />);
  await screen.getByRole("button", { name: "Holders", exact: true }).click();
  const holders = screen.getByRole("dialog", { name: "Holders", exact: true });
  await expect.element(holders).toHaveFocus();
  const refocusPassed = dialogRefocusPassed();
  if (!recordAsItOpens) {
    // The record arrives while the popover of the holders holds the focus.
    await screen.rerender(<FictionalScreen record />);
  }
  await holders
    .getByRole("button", { name: "Fictional record", exact: true })
    .click();
  const record = screen.getByRole("dialog", {
    name: "Fictional record",
    exact: true,
  });
  await expect.element(record).toHaveFocus();
  await refocusPassed;
  await expect.element(record).toHaveFocus();
  return { screen, holders, record };
}

test.each([
  ["once that popover holds the focus", false],
  ["as that popover opens, as a maintainer in Maintainers", true],
])(
  "moves the focus to the popover that holds its trigger when the trigger, shown %s, leaves the page while it holds the focus",
  async (_, recordAsItOpens) => {
    const { screen, holders, record } = await openRecord(recordAsItOpens);

    // The record leaves the page, as when a read removes it.
    await screen.rerender(<FictionalScreen record={false} />);

    await expect.element(record).not.toBeInTheDocument();
    await expect.element(holders).toHaveFocus();
    await expect
      .element(holders.getByRole("heading", { name: "Holders" }))
      .toBeVisible();
  },
);

test("moves the focus to the screen's heading when the popover that holds its trigger leaves the page with it", async () => {
  const { screen, holders, record } = await openRecord(false);

  // The holders leave the page with the record, as when a read removes them.
  await screen.rerender(<FictionalScreen holders={false} record={false} />);

  await expect.element(record).not.toBeInTheDocument();
  await expect.element(holders).not.toBeInTheDocument();
  await expect
    .element(
      screen.getByRole("heading", { level: 1, name: "Fictional screen" }),
    )
    .toHaveFocus();
});
