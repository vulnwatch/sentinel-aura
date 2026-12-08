import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
  useRouter,
  useRouterState,
} from "@tanstack/react-router";
import { Ban } from "lucide-react";
import { Fragment, useEffect, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Menu, MenuTrigger, Tab, TabList, Tabs } from "react-aria-components";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { userEvent, type Locator } from "vitest/browser";
import { render } from "vitest-browser-react";
import "../styles.css";
import { focusSettledFrames } from "../test-frames";
import { Button } from "./button";
import { MenuAction, MenuPopover } from "./menu";
import { ConfirmationDialog, ModalDialog } from "./modal-dialog";
import {
  focusScreenHeading,
  FocusHandOff,
  ScreenHeading,
  FocusAfterNavigation,
  RECORDS_LIST,
  useFocusAfterRemoval,
} from "./screen-heading";

// An overlay that an earlier test left open leaves the page as the render
// of the next test cleans up, and two frames later can move the focus, while
// the page holds it, to the screen's heading: that move ends before a test
// starts, so that only what the test does moves the focus.
beforeEach(async () => {
  await focusSettledFrames();
});

afterEach(() => {
  vi.useRealTimers();
  document.title = "Sentinel";
});

test("names the screen with a level-one heading and titles the page after it", async () => {
  const screen = await render(<ScreenHeading>Fetcher run</ScreenHeading>);

  await expect
    .element(screen.getByRole("heading", { level: 1, name: "Fetcher run" }))
    .toBeVisible();
  expect(document.title).toBe("Fetcher run – Sentinel");
});

test("is in text-20, or in text-16 in the compact heading of a detail screen", async () => {
  const screen = await render(<ScreenHeading>SNTL-42</ScreenHeading>);
  const heading = screen.getByRole("heading", { level: 1, name: "SNTL-42" });
  await expect.element(heading).toBeVisible();
  expect(getComputedStyle(heading.element()).fontSize).toBe("20px");

  await screen.rerender(<ScreenHeading compact>SNTL-42</ScreenHeading>);

  expect(getComputedStyle(heading.element()).fontSize).toBe("16px");
  expect(getComputedStyle(heading.element()).fontWeight).toBe("600");
});

test("titles the page after a heading that changes", async () => {
  const screen = await render(<ScreenHeading>Fetcher run</ScreenHeading>);

  await screen.rerender(<ScreenHeading>Not found</ScreenHeading>);

  await expect
    .element(screen.getByRole("heading", { level: 1, name: "Not found" }))
    .toBeVisible();
  expect(document.title).toBe("Not found – Sentinel");
});

test("gives the page the product name as its title when the screen goes", async () => {
  const screen = await render(<ScreenHeading>Fetcher run</ScreenHeading>);

  await screen.unmount();

  expect(document.title).toBe("Sentinel");
});

test("takes the focus when asked to", async () => {
  const screen = await render(<ScreenHeading>Fetcher run</ScreenHeading>);

  focusScreenHeading();

  await expect
    .element(screen.getByRole("heading", { level: 1, name: "Fetcher run" }))
    .toHaveFocus();
});

test("passes the focus to the heading that replaces it", async () => {
  const screen = await render(
    <ScreenHeading key="record">Fictional record</ScreenHeading>,
  );
  focusScreenHeading();

  await screen.rerender(<ScreenHeading key="error">Not found</ScreenHeading>);

  await expect
    .element(screen.getByRole("heading", { level: 1, name: "Not found" }))
    .toHaveFocus();
});

test("asks for nothing when no heading is shown", () => {
  expect(() => {
    focusScreenHeading();
  }).not.toThrow();
  expect(document.activeElement).toBe(document.body);
});

// A screen whose heading appears a moment after the screen, as after a wait
// that shows nothing.
function LateScreen() {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => {
      setShown(true);
    }, 50);
    return () => {
      clearTimeout(timer);
    };
  }, []);
  return shown ? <ScreenHeading>Late screen</ScreenHeading> : null;
}

function FocusRoot() {
  return (
    <FocusAfterNavigation>
      <Outlet />
    </FocusAfterNavigation>
  );
}

test("moves the focus after a navigation to a heading that appears after the screen", async () => {
  const root = createRootRoute({ component: FocusRoot });
  const start = createRoute({
    getParentRoute: () => root,
    path: "/",
    component: () => <ScreenHeading>Start</ScreenHeading>,
  });
  const late = createRoute({
    getParentRoute: () => root,
    path: "/late",
    component: LateScreen,
  });
  const router = createRouter({
    routeTree: root.addChildren([start, late]),
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  const screen = await render(<RouterProvider router={router} />);
  await expect
    .element(screen.getByRole("heading", { level: 1, name: "Start" }))
    .toBeVisible();
  expect(document.activeElement).toBe(document.body);

  router.history.push("/late");

  await expect
    .element(screen.getByRole("heading", { level: 1, name: "Late screen" }))
    .toHaveFocus();
});

// A detail screen with its tabs, each at a path under the path of the
// screen, the tab of the path selected; a button that opens another of its
// paths; and a button that opens another screen. The paths of these routes
// are not those of the UI's route tree, so the screen opens them through the
// history, as a test does for a tab, which holds the focus as it opens its
// path (the tabs of the Ticket screen, src/routes/ticket-audit-log.test.tsx,
// open their paths as links).
function RecordScreen() {
  const { history } = useRouter();
  const path = useRouterState({ select: (state) => state.location.pathname });
  return (
    <>
      <ScreenHeading>Fictional record</ScreenHeading>
      <Tabs
        selectedKey={path === "/record/history" ? "history" : "details"}
        keyboardActivation="manual"
      >
        <TabList aria-label="Fictional record">
          <Tab id="details">Details</Tab>
          <Tab id="history">History</Tab>
        </TabList>
      </Tabs>
      <Outlet />
      <Button
        onPress={() => {
          history.push("/record/history");
        }}
      >
        Open the history
      </Button>
      <Button
        onPress={() => {
          history.push("/other");
        }}
      >
        Open another screen
      </Button>
    </>
  );
}

// Renders the record screen at the path, with another screen beside it.
async function renderRecord(path: string) {
  const root = createRootRoute({ component: FocusRoot });
  const record = createRoute({
    getParentRoute: () => root,
    path: "/record",
    component: RecordScreen,
  });
  const details = createRoute({
    getParentRoute: () => record,
    path: "/",
    component: () => <p>The details of the record</p>,
  });
  const history = createRoute({
    getParentRoute: () => record,
    path: "history",
    component: () => <p>The history of the record</p>,
  });
  const other = createRoute({
    getParentRoute: () => root,
    path: "/other",
    component: () => <ScreenHeading>Other screen</ScreenHeading>,
  });
  const router = createRouter({
    routeTree: root.addChildren([
      record.addChildren([details, history]),
      other,
    ]),
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  const screen = await render(<RouterProvider router={router} />);
  await expect
    .element(
      screen.getByRole("heading", { level: 1, name: "Fictional record" }),
    )
    .toBeVisible();
  return { router, screen };
}

test("leaves the focus on a tab that opens another path of its screen", async () => {
  const { router, screen } = await renderRecord("/record");
  const details = screen.getByRole("tab", { name: "Details" });
  const history = screen.getByRole("tab", { name: "History" });
  history.element().focus();

  router.history.push("/record/history");

  await expect
    .element(screen.getByText("The history of the record"))
    .toBeVisible();
  await expect.element(history).toHaveAttribute("aria-selected", "true");
  await expect.element(history).toHaveFocus();

  // The arrow keys move the focus to the other tab, which opens its path.
  await userEvent.keyboard("{ArrowLeft}");
  await expect.element(details).toHaveFocus();
  router.history.push("/record");

  await expect
    .element(screen.getByText("The details of the record"))
    .toBeVisible();
  await expect.element(details).toHaveAttribute("aria-selected", "true");
  await expect.element(details).toHaveFocus();
});

test("moves the focus to the heading after another element of the screen opens another of its paths", async () => {
  const { router, screen } = await renderRecord("/record");

  await screen.getByRole("button", { name: "Open the history" }).click();

  await expect
    .element(screen.getByText("The history of the record"))
    .toBeVisible();
  expect(router.state.location.pathname).toBe("/record/history");
  await expect
    .element(
      screen.getByRole("heading", { level: 1, name: "Fictional record" }),
    )
    .toHaveFocus();
});

test("moves the focus to the heading of another screen, also from a tab", async () => {
  const { router, screen } = await renderRecord("/record");
  await screen.getByRole("button", { name: "Open another screen" }).click();
  const other = screen.getByRole("heading", { level: 1, name: "Other screen" });
  await expect.element(other).toHaveFocus();

  router.history.back();
  const history = screen.getByRole("tab", { name: "History" });
  await expect.element(history).toBeVisible();
  history.element().focus();
  router.history.push("/other");

  await expect.element(other).toHaveFocus();
});

// Waits until the element has the focus, and checks that it keeps it once
// the focus has settled.
async function expectFocusSettledOn(locator: Locator) {
  await expect.element(locator).toHaveFocus();
  await focusSettledFrames();
  expect(document.activeElement).toBe(locator.element());
}

interface RecordItemProps {
  name: string;
  // The revision of its controls, which another revision replaces.
  revision: number;
  onDelete: (name: string) => void;
}

// A record of a list of records, with Open and Delete, whose focus moves as
// it leaves the page as in such a list.
function RecordItem({ name, revision, onDelete }: RecordItemProps) {
  const ref = useRef<HTMLLIElement>(null);
  useFocusAfterRemoval(ref);
  return (
    <li ref={ref}>
      <Fragment key={revision}>
        <Button>{`Open ${name}`}</Button>
        <Button
          onPress={() => {
            onDelete(name);
          }}
        >
          {`Delete ${name}`}
        </Button>
      </Fragment>
    </li>
  );
}

interface RecordListProps {
  names: readonly string[];
  revision?: number;
  onDelete?: (name: string) => void;
}

// A list of records, which says in its place that it has none without them.
function RecordList({
  names,
  revision = 1,
  onDelete = () => undefined,
}: RecordListProps) {
  return names.length === 0 ? (
    <p>No records.</p>
  ) : (
    <ul {...RECORDS_LIST} aria-label="Records">
      {names.map((name) => (
        <RecordItem
          key={name}
          name={name}
          revision={revision}
          onDelete={onDelete}
        />
      ))}
    </ul>
  );
}

interface RecordsScreenProps {
  names: readonly string[];
  revision?: number;
  // Whether the list is in an open dialog.
  inDialog?: boolean;
}

// A screen with its heading and a list of records, in an open dialog if
// asked.
function RecordsScreen({
  names,
  revision,
  inDialog = false,
}: RecordsScreenProps) {
  const list = <RecordList names={names} revision={revision} />;
  return (
    <>
      <ScreenHeading>Records</ScreenHeading>
      {inDialog ? (
        <ModalDialog
          isOpen
          onClose={() => undefined}
          width="form"
          title="Access grants"
          buttons={<Button>Close</Button>}
        >
          {list}
        </ModalDialog>
      ) : (
        list
      )}
    </>
  );
}

// Renders the screen with the records and gives the control the focus.
async function renderWithFocus(
  names: readonly string[],
  control: string,
  inDialog = false,
) {
  const screen = await render(
    <RecordsScreen names={names} inDialog={inDialog} />,
  );
  const element = screen.getByRole("button", { name: control, exact: true });
  element.element().focus();
  await expect.element(element).toHaveFocus();
  return screen;
}

// A screen with its heading, Try again while it is shown, and another
// button, to which the screen moves the focus in the render in which Try
// again leaves.
function MovingFocus({ shown }: { shown: boolean }) {
  const other = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    if (!shown) {
      other.current?.focus();
    }
  }, [shown]);
  return (
    <>
      <ScreenHeading>Records</ScreenHeading>
      {shown && (
        <FocusHandOff>
          <Button>Try again</Button>
        </FocusHandOff>
      )}
      <Button ref={other}>Fictional other</Button>
    </>
  );
}

describe("the focus when the element that holds it leaves the page", () => {
  test("moves in a list of records to the first element of the list after the record that left", async () => {
    const screen = await renderWithFocus(["R-1", "R-2", "R-3"], "Delete R-1");

    await screen.rerender(<RecordsScreen names={["R-2", "R-3"]} />);

    await expectFocusSettledOn(
      screen.getByRole("button", { name: "Open R-2", exact: true }),
    );
  });

  test("moves in a list of records to the last element of the list before the record that left when none follows it", async () => {
    const screen = await renderWithFocus(["R-1", "R-2", "R-3"], "Open R-3");

    await screen.rerender(<RecordsScreen names={["R-1", "R-2"]} />);

    await expectFocusSettledOn(
      screen.getByRole("button", { name: "Delete R-2", exact: true }),
    );
  });

  test("moves in a list of records past the records that left with the one that held it, to the first element after them", async () => {
    const screen = await renderWithFocus(["R-1", "R-2", "R-3"], "Delete R-1");

    await screen.rerender(<RecordsScreen names={["R-3"]} />);

    await expectFocusSettledOn(
      screen.getByRole("button", { name: "Open R-3", exact: true }),
    );
  });

  test.each([
    [
      "last element, when the record that left followed another",
      "Open R-2",
      "R-1",
      "Delete R-1",
    ],
    [
      "first element, when the record that left came first",
      "Open R-1",
      "R-2",
      "Open R-2",
    ],
  ])(
    "moves in a list of records whose elements beside the record that left were all replaced as it left, as the pagination replaces its links, to its %s",
    async (_, control, staying, target) => {
      const screen = await renderWithFocus(["R-1", "R-2"], control);

      await screen.rerender(<RecordsScreen names={[staying]} revision={2} />);

      await expectFocusSettledOn(
        screen.getByRole("button", { name: target, exact: true }),
      );
    },
  );

  test("moves to the screen's heading when a list of records leaves with its last record", async () => {
    const screen = await renderWithFocus(["R-1"], "Delete R-1");

    await screen.rerender(<RecordsScreen names={[]} />);

    await expect.element(screen.getByText("No records.")).toBeVisible();
    await expectFocusSettledOn(
      screen.getByRole("heading", { level: 1, name: "Records" }),
    );
  });

  test("moves to the open dialog that holds a list of records when the list leaves with its last record", async () => {
    const screen = await renderWithFocus(["R-1"], "Delete R-1", true);

    await screen.rerender(<RecordsScreen names={[]} inDialog />);

    await expect.element(screen.getByText("No records.")).toBeVisible();
    await expectFocusSettledOn(
      screen.getByRole("dialog", { name: "Access grants" }),
    );
  });

  test("moves to the screen's heading from an element outside a list of records, a row, and a dialog", async () => {
    const screen = await render(
      <>
        <ScreenHeading>Records</ScreenHeading>
        <FocusHandOff>
          <Button>Try again</Button>
        </FocusHandOff>
      </>,
    );
    const again = screen.getByRole("button", { name: "Try again" });
    again.element().focus();
    await expect.element(again).toHaveFocus();

    await screen.rerender(<ScreenHeading>Records</ScreenHeading>);

    await expect.element(again).not.toBeInTheDocument();
    await expectFocusSettledOn(
      screen.getByRole("heading", { level: 1, name: "Records" }),
    );
  });

  test("stays where the screen moved it in the render in which the element that held it left", async () => {
    const screen = await render(<MovingFocus shown />);
    const again = screen.getByRole("button", { name: "Try again" });
    again.element().focus();
    await expect.element(again).toHaveFocus();

    await screen.rerender(<MovingFocus shown={false} />);

    await expect.element(again).not.toBeInTheDocument();
    await expectFocusSettledOn(
      screen.getByRole("button", { name: "Fictional other" }),
    );
  });
});

// A screen with its heading and a list of records, whose Delete opens a
// confirmation outside the list, whose action removes the record and leaves
// it open, as a read that removes the record while it is open does.
function DeletingScreen() {
  const [names, setNames] = useState(["R-1", "R-2", "R-3"]);
  const [deleting, setDeleting] = useState<string>();
  return (
    <>
      <ScreenHeading>Records</ScreenHeading>
      <RecordList names={names} onDelete={setDeleting} />
      {deleting !== undefined && (
        <ConfirmationDialog
          isOpen
          onCancel={() => {
            setDeleting(undefined);
          }}
          title={`Delete ${deleting}?`}
          action="Delete record"
          onConfirm={() => {
            setNames((current) => current.filter((name) => name !== deleting));
          }}
          isBusy={false}
          error={undefined}
        >
          The record is removed.
        </ConfirmationDialog>
      )}
    </>
  );
}

interface NestedDialogsProps {
  // Whether a dialog that stays is open under the others.
  withOuter: boolean;
}

// A screen with its heading and Grant access, in a dialog that stays if
// asked, which opens a dialog whose Choose a user opens a confirmation beside
// it, whose action removes that dialog, with Choose a user, and Grant access,
// as a read that the action starts can, and leaves the confirmation open.
function NestedDialogs({ withOuter }: NestedDialogsProps) {
  const [offered, setOffered] = useState(true);
  const [holder, setHolder] = useState(false);
  const [asking, setAsking] = useState(false);
  const grant = offered && (
    <Button
      onPress={() => {
        setHolder(true);
      }}
    >
      Grant access
    </Button>
  );
  return (
    <>
      <ScreenHeading>Records</ScreenHeading>
      {withOuter ? (
        <ModalDialog
          isOpen
          onClose={() => undefined}
          width="form"
          title="Access grants"
          buttons={grant}
        >
          Fictional grants
        </ModalDialog>
      ) : (
        grant
      )}
      {holder && (
        <ModalDialog
          isOpen
          onClose={() => undefined}
          width="form"
          title="Grant access"
          buttons={
            <Button
              onPress={() => {
                setAsking(true);
              }}
            >
              Choose a user
            </Button>
          }
        >
          Fictional form
        </ModalDialog>
      )}
      {asking && (
        <ConfirmationDialog
          isOpen
          onCancel={() => {
            setAsking(false);
          }}
          title="Discard changes?"
          action="Discard"
          onConfirm={() => {
            setHolder(false);
            setOffered(false);
          }}
          isBusy={false}
          error={undefined}
        >
          The user that you chose isn&apos;t granted access.
        </ConfirmationDialog>
      )}
    </>
  );
}

// The event by which React Aria returns the focus to the element that opened
// an overlay, which a collection of React Aria, such as a table, takes over
// to return the focus itself.
const RESTORE_FOCUS = "react-aria-focus-scope-restore";

// A screen with its heading and the menu of the actions of a record, in an
// element that takes over the return of the focus to the button of the menu
// without returning it, and tells each time it does.
function MenuInCollection({ onTakeOver }: { onTakeOver: () => void }) {
  const collection = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = collection.current;
    const takeOver = (event: Event) => {
      event.preventDefault();
      onTakeOver();
    };
    element?.addEventListener(RESTORE_FOCUS, takeOver);
    return () => {
      element?.removeEventListener(RESTORE_FOCUS, takeOver);
    };
  }, [onTakeOver]);
  return (
    <>
      <ScreenHeading>Records</ScreenHeading>
      <div ref={collection}>
        <MenuTrigger>
          <Button>Actions of R-1</Button>
          <MenuPopover placement="bottom end">
            <Menu aria-label="Actions of R-1">
              <MenuAction id="exclude" icon={Ban}>
                Exclude
              </MenuAction>
            </Menu>
          </MenuPopover>
        </MenuTrigger>
      </div>
    </>
  );
}

// A screen with its heading and Edit roles, which opens a dialog whose Save
// asks for confirmation; Remove role disables Save when asked, so that React
// Aria cannot return the focus to it, closes the confirmation, and closes
// the dialog two frames later, as Sentinel's answer can, while the
// confirmation still waits for the focus to settle.
function ConfirmedDialog({
  disablesSave = true,
  onTakeOver,
}: {
  // Whether Remove role disables Save.
  disablesSave?: boolean;
  // When given, Edit roles is in an element that takes over the return of
  // the focus to it without returning it, as a collection can, and tells
  // each time it does.
  onTakeOver?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const place = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = place.current;
    if (onTakeOver === undefined) {
      return undefined;
    }
    const takeOver = (event: Event) => {
      event.preventDefault();
      onTakeOver();
    };
    element?.addEventListener(RESTORE_FOCUS, takeOver);
    return () => {
      element?.removeEventListener(RESTORE_FOCUS, takeOver);
    };
  }, [onTakeOver]);
  return (
    <>
      <ScreenHeading>Records</ScreenHeading>
      <div ref={place}>
        <Button
          onPress={() => {
            setOpen(true);
          }}
        >
          Edit roles
        </Button>
      </div>
      {open && (
        <ModalDialog
          isOpen
          onClose={() => {
            setOpen(false);
          }}
          width="form"
          title="Edit roles"
          buttons={
            <Button
              isDisabled={busy}
              onPress={() => {
                setConfirming(true);
              }}
            >
              Save
            </Button>
          }
        >
          Fictional roles
          <ConfirmationDialog
            isOpen={confirming}
            onCancel={() => {
              setConfirming(false);
            }}
            title="Remove role?"
            action="Remove role"
            onConfirm={() => {
              setBusy(disablesSave);
              setConfirming(false);
              requestAnimationFrame(() => {
                requestAnimationFrame(() => {
                  flushSync(() => {
                    setOpen(false);
                  });
                });
              });
            }}
            isBusy={false}
            error={undefined}
          >
            The user loses the role.
          </ConfirmationDialog>
        </ModalDialog>
      )}
    </>
  );
}

describe("the focus as an overlay closes", () => {
  test("leaves to React Aria the return of the focus to the element that opened a dialog that closes once its confirmation has", async () => {
    const screen = await render(<ConfirmedDialog />);
    const opener = screen.getByRole("button", { name: "Edit roles" });
    await opener.click();
    const dialog = screen.getByRole("dialog", { name: "Edit roles" });
    await dialog.getByRole("button", { name: "Save" }).click();
    const confirmation = screen.getByRole("dialog", { name: "Remove role?" });
    await expect
      .element(confirmation.getByRole("button", { name: "Cancel" }))
      .toHaveFocus();

    await confirmation.getByRole("button", { name: "Remove role" }).click();

    await expect.element(dialog).not.toBeInTheDocument();
    await expectFocusSettledOn(opener);
  });

  test("returns the focus to the element that opened a dialog that closes once its confirmation has, where React Aria does not, before the confirmation falls back to the heading", async () => {
    let tookOver = false;
    const screen = await render(
      <ConfirmedDialog
        disablesSave={false}
        onTakeOver={() => {
          tookOver = true;
        }}
      />,
    );
    const opener = screen.getByRole("button", { name: "Edit roles" });
    await opener.click();
    const dialog = screen.getByRole("dialog", { name: "Edit roles" });
    await dialog.getByRole("button", { name: "Save" }).click();
    const confirmation = screen.getByRole("dialog", { name: "Remove role?" });
    await expect
      .element(confirmation.getByRole("button", { name: "Cancel" }))
      .toHaveFocus();

    await confirmation.getByRole("button", { name: "Remove role" }).click();

    await expect.element(dialog).not.toBeInTheDocument();
    await expectFocusSettledOn(opener);
    // React Aria did not return the focus itself.
    expect(tookOver).toBe(true);
  });

  test.each(["Cancel", "Escape"])(
    "moves on %s, when the record of the element that opened it left a list of records while it was open, to the first element of the list after that element",
    async (way) => {
      const screen = await render(<DeletingScreen />);
      const opener = screen.getByRole("button", { name: "Delete R-2" });
      const element = opener.element();
      await opener.click();
      const dialog = screen.getByRole("dialog", { name: "Delete R-2?" });
      await expect
        .element(dialog.getByRole("button", { name: "Cancel" }))
        .toHaveFocus();
      await dialog.getByRole("button", { name: "Delete record" }).click();
      expect(element.isConnected).toBe(false);

      if (way === "Escape") {
        await userEvent.keyboard("{Escape}");
      } else {
        await dialog.getByRole("button", { name: "Cancel" }).click();
      }

      await expect.element(dialog).not.toBeInTheDocument();
      await expectFocusSettledOn(
        screen.getByRole("button", { name: "Open R-3", exact: true }),
      );
    },
  );

  test.each([
    ["to the dialog that opened last", true],
    ["to the screen's heading without an open dialog", false],
  ])(
    "moves, when the element that opened it has left the page with the dialog that held it and with what opened that dialog, %s",
    async (_, withOuter) => {
      // A dialog of React Aria that takes the focus itself as it opens takes
      // it again 500 ms later, for VoiceOver on iOS, if the page or the dialog
      // then holds it. Those delays pass on a fake clock while the question
      // holds the focus, so that none of them moves the focus that the test
      // checks.
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
      const screen = await render(<NestedDialogs withOuter={withOuter} />);
      await screen.getByRole("button", { name: "Grant access" }).click();
      const holder = screen.getByRole("dialog", { name: "Grant access" });
      await holder.getByRole("button", { name: "Choose a user" }).click();
      const question = screen.getByRole("dialog", { name: "Discard changes?" });
      await expect
        .element(question.getByRole("button", { name: "Cancel" }))
        .toHaveFocus();
      await question.getByRole("button", { name: "Discard" }).click();
      await expect.element(holder).not.toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Grant access" }).query()).toBe(
        null,
      );
      vi.runAllTimers();
      vi.useRealTimers();

      await question.getByRole("button", { name: "Cancel" }).click();

      await expect.element(question).not.toBeInTheDocument();
      await expectFocusSettledOn(
        withOuter
          ? screen.getByRole("dialog", { name: "Access grants" })
          : screen.getByRole("heading", { level: 1, name: "Records" }),
      );
    },
  );

  test("returns the focus to the button of a menu when React Aria has not two frames after the menu closed, as in a table", async () => {
    let tookOver = false;
    const screen = await render(
      <MenuInCollection
        onTakeOver={() => {
          tookOver = true;
        }}
      />,
    );
    const button = screen.getByRole("button", { name: "Actions of R-1" });
    button.element().focus();
    await userEvent.keyboard("{Enter}");
    const menu = screen.getByRole("menu", { name: "Actions of R-1" });
    await expect
      .element(menu.getByRole("menuitem", { name: "Exclude" }))
      .toHaveFocus();

    await userEvent.keyboard("{Escape}");

    await expect.element(menu).not.toBeInTheDocument();
    await expectFocusSettledOn(button);
    // React Aria did not return the focus itself.
    expect(tookOver).toBe(true);
  });
});
