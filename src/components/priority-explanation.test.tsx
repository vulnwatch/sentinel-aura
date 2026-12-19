import {
  afterEach,
  beforeEach,
  expect,
  onTestFinished,
  test,
  vi,
} from "vitest";
import { page, userEvent, type Locator } from "vitest/browser";
import { render } from "vitest-browser-react";
import "../styles.css";
import { Button } from "./button";
import { formatDateTime } from "./date-time";
import { ExplainedPriority, type PriorityFields } from "./priority-explanation";
import { focusSettledFrames } from "../test-frames";

// The explanation of the priority of a Ticket (docs/design-system.md,
// Priority, Explanation), at a wide window, in the light theme.

beforeEach(async () => {
  await page.viewport(1280, 800);
});

afterEach(async () => {
  await page.viewport(414, 896);
});

// The colors of docs/design-system.md (Color Tokens; Tones) in the light
// theme.
const FG = "rgb(31, 35, 40)";
const FG_MUTED = "rgb(89, 99, 110)";
const SURFACE = "rgb(255, 255, 255)";
const BORDER = "rgb(216, 222, 228)";
const NEUTRAL_SOFT = "rgb(239, 242, 245)";
const FOCUS = "rgb(9, 105, 218)";
const TRANSPARENT = "rgba(0, 0, 0, 0)";

// The user who set an override, and when, its provenance (Sentinel
// docs/features/tickets/ticket-priority.md, Persistence and Effective
// Priority).
const SETTER: NonNullable<PriorityFields["priority_override_by"]> = {
  id: "00000000-0000-0000-0000-000000000002",
  username: "jdoe",
  full_name: "Jane Doe",
  active: true,
  bot: false,
  avatar_url: null,
};
const SET_AT = "2099-10-09T15:05:09Z";

// A Ticket whose automatic priority P1 follows from its Critical severity
// and the CISA KEV entry of its CVE (Sentinel
// docs/features/tickets/ticket-priority.md, Decision Table; Automatic
// Priority Basis), with the fields that a test sets.
function fields(changes: Partial<PriorityFields> = {}): PriorityFields {
  return {
    priority: "p1",
    priority_automatic: "p1",
    priority_override: null,
    priority_override_by: null,
    priority_override_at: null,
    priority_automatic_basis: {
      severity: "critical",
      exploitation: "kev",
      evidence: [{ kind: "kev", value: "2026-10-09" }],
    },
    ...changes,
  };
}

// An override of P1 over the automatic P3 of a High severity without
// exploitation evidence, which SETTER set at SET_AT.
const OVERRIDE_ABOVE = fields({
  priority: "p1",
  priority_automatic: "p3",
  priority_override: "p1",
  priority_override_by: SETTER,
  priority_override_at: SET_AT,
  priority_automatic_basis: {
    severity: "high",
    exploitation: "unknown",
    evidence: [],
  },
});

// The priority of a Ticket in a positioned cell of a table, 36 px high with
// 10 px of side padding, as a cell of a table of the UI is
// (docs/design-system.md, Tables), after a control that the tests use first,
// and the screen's heading, which takes the focus when the priority leaves
// the page while its explanation holds it.
async function renderPriority(
  ticket: PriorityFields,
  onBefore: () => void = () => {},
  // Whether the priority lies lower, with room for the popover above it too.
  roomAbove = false,
) {
  // Away from the edges of the window, which the popover keeps 12 px from.
  const screen = await render(
    <div className={roomAbove ? "px-8 pt-96" : "p-8"}>
      <h1 tabIndex={-1}>Tickets</h1>
      <Button onPress={onBefore}>Before</Button>
      <table className="w-60">
        <tbody>
          <tr>
            <td className="relative h-9 px-2.5">
              <ExplainedPriority ticket={ticket} />
            </td>
          </tr>
        </tbody>
      </table>
    </div>,
  );
  return { screen, cell: screen.getByRole("cell") };
}

type Screen = Awaited<ReturnType<typeof renderPriority>>["screen"];

// Opens the explanation with a click on the priority, and returns it.
async function openExplanation(screen: Screen, name: string) {
  await screen.getByRole("cell").getByRole("button").click();
  const dialog = page.getByRole("dialog", { name, exact: true });
  await expect.element(dialog).toBeVisible();
  return dialog;
}

// The box in which the priority shows in its cell, the nearest element
// around the text with a radius.
function boxOf(cell: Locator, text: string): Element {
  let element = cell.getByText(text, { exact: true }).element();
  while (getComputedStyle(element).borderTopLeftRadius !== "4px") {
    element = element.parentElement!;
  }
  return element;
}

// The popover around the explanation, the nearest element around it with a
// border line.
function popoverOf(dialog: Locator): Element {
  let element = dialog.element().parentElement;
  while (
    element !== null &&
    getComputedStyle(element).borderTopWidth !== "1px"
  ) {
    element = element.parentElement;
  }
  return element!;
}

// The text of the explanation, in the order in which it shows: its title, the
// headings of its sections, and their lines.
function textOf(dialog: Locator): string {
  return dialog.element().textContent;
}

// The line of who set an override, or of when, by its label.
function lineOf(
  dialog: Locator,
  label: "Override set by" | "Override set on",
): Element {
  return dialog.getByRole("paragraph").filter({ hasText: label }).element();
}

// The texts of the lines of the evidence, each an item of its list.
function evidenceOf(dialog: Locator): string[] {
  return dialog
    .getByRole("listitem")
    .elements()
    .map((item) => item.textContent);
}

test("makes the whole cell a button named by the priority, which shows in a box 24 px high", async () => {
  const { cell } = await renderPriority(fields());
  const button = cell.getByRole("button", { name: "P1", exact: true });

  await expect.element(button).toBeVisible();
  await expect.element(button).toHaveAttribute("aria-expanded", "false");
  const area = button.element().getBoundingClientRect();
  const bounds = cell.element().getBoundingClientRect();
  expect([
    area.left <= bounds.left,
    area.top <= bounds.top,
    area.right >= bounds.right,
    area.bottom >= bounds.bottom,
  ]).toEqual([true, true, true, true]);
  const box = boxOf(cell, "P1");
  expect(box.getBoundingClientRect().height).toBe(24);
  // Its 4 px of side padding reach into those of the cell, so that the level
  // stays where it shows without a button.
  expect(getComputedStyle(box).paddingLeft).toBe("4px");
  expect(box.getBoundingClientRect().left - bounds.left).toBe(6);
});

test("shows the focus ring around the box on keyboard focus", async () => {
  const { screen, cell } = await renderPriority(fields());
  screen.getByRole("button", { name: "Before" }).element().focus();

  await userEvent.keyboard("{Tab}");

  await expect.element(cell.getByRole("button", { name: "P1" })).toHaveFocus();
  const style = getComputedStyle(boxOf(cell, "P1"));
  expect([
    style.outlineStyle,
    style.outlineWidth,
    style.outlineOffset,
    style.outlineColor,
  ]).toEqual(["solid", "2px", "2px", FOCUS]);
});

test("explains an automatic priority from its basis and its evidence", async () => {
  const { screen } = await renderPriority(fields());

  const dialog = await openExplanation(screen, "P1, automatic");

  await expect
    .element(dialog.getByRole("heading", { level: 2 }))
    .toHaveTextContent("P1·automatic");
  expect(textOf(dialog)).toBe(
    [
      "P1·automatic",
      "Based on",
      "SeverityCritical",
      "ExploitationKEV",
      "Evidence",
      "Listed in CISA KEV on 9 Oct 2026",
    ].join(""),
  );
  expect(evidenceOf(dialog)).toEqual(["Listed in CISA KEV on 9 Oct 2026"]);
  // Only the border line below the title, without the lines of an override.
  expect(dialog.getByRole("separator").elements()).toHaveLength(1);
});

test("explains an override with the automatic priority that it replaces", async () => {
  const { screen, cell } = await renderPriority(OVERRIDE_ABOVE);

  await expect
    .element(cell.getByRole("button", { name: "P1, override", exact: true }))
    .toBeVisible();
  const dialog = await openExplanation(screen, "P1, override");

  expect(
    dialog
      .getByRole("heading", { level: 3 })
      .elements()
      .map((h) => h.textContent),
  ).toEqual(["Automatic priority", "Evidence"]);
  expect(textOf(dialog)).toBe(
    [
      "P1·override",
      "Automatic priority",
      "P3",
      "SeverityHigh",
      "ExploitationUnknown",
      "Evidence",
      "No evidence.",
      "Override set byJane Doe",
      `Override set on${formatDateTime(SET_AT)}`,
    ].join(""),
  );
  expect(evidenceOf(dialog)).toEqual([]);
  expect(
    getComputedStyle(dialog.getByText("No evidence.").element()).color,
  ).toBe(FG_MUTED);
});

test("shows the automatic P1 that an override hides, with its deciding evidence", async () => {
  const { screen } = await renderPriority(
    fields({
      priority: "p3",
      priority_automatic: "p1",
      priority_override: "p3",
      priority_override_by: SETTER,
      priority_override_at: SET_AT,
      priority_automatic_basis: {
        severity: "high",
        exploitation: "active",
        evidence: [{ kind: "ssvc_exploitation", value: "active" }],
      },
    }),
  );

  const dialog = await openExplanation(screen, "P3, override");

  expect(textOf(dialog)).toBe(
    [
      "P3·override",
      "Automatic priority",
      "P1",
      "SeverityHigh",
      "ExploitationActive",
      "Evidence",
      "SSVC exploitation Active",
      "Override set byJane Doe",
      `Override set on${formatDateTime(SET_AT)}`,
    ].join(""),
  );
  const p1 = dialog.getByText("P1", { exact: true });
  expect(getComputedStyle(p1.element()).fontWeight).toBe("600");
  expect(evidenceOf(dialog)).toEqual(["SSVC exploitation Active"]);
});

test("lists each piece of deciding evidence on a line of its own, in the order of the basis", async () => {
  const { screen } = await renderPriority(
    fields({
      priority: "p3",
      priority_automatic: "p3",
      priority_automatic_basis: {
        severity: "medium",
        exploitation: "likely",
        evidence: [
          { kind: "ssvc_exploitation", value: "poc" },
          { kind: "epss_percentile", value: 0.9712 },
        ],
      },
    }),
  );

  const dialog = await openExplanation(screen, "P3, automatic");

  expect(textOf(dialog)).toContain(
    ["Based on", "SeverityMedium", "ExploitationLikely", "Evidence"].join(""),
  );
  expect(evidenceOf(dialog)).toEqual([
    "SSVC exploitation PoC",
    "EPSS percentile 0.97",
  ]);
});

// The cut itself is tested with its function (src/components/epss-percentile.ts).
test.each([
  [0.99999, "0.99"],
  [1, "1.00"],
])(
  "shows the EPSS percentile %s cut to two decimals, as %s",
  async (value, text) => {
    const { screen } = await renderPriority(
      fields({
        priority: "p2",
        priority_automatic: "p2",
        priority_automatic_basis: {
          severity: "critical",
          exploitation: "likely",
          evidence: [{ kind: "epss_percentile", value }],
        },
      }),
    );

    const dialog = await openExplanation(screen, "P2, automatic");

    expect(evidenceOf(dialog)).toEqual([`EPSS percentile ${text}`]);
  },
);

test("shows the date of a KEV entry as received when it is not a date", async () => {
  const { screen } = await renderPriority(
    fields({
      priority_automatic_basis: {
        severity: "critical",
        exploitation: "kev",
        evidence: [{ kind: "kev", value: "2026-02-30" }],
      },
    }),
  );

  const dialog = await openExplanation(screen, "P1, automatic");

  expect(evidenceOf(dialog)).toEqual(["Listed in CISA KEV on 2026-02-30"]);
});

test("explains a Ticket that is not yet prioritizable", async () => {
  const { screen, cell } = await renderPriority(
    fields({
      priority: null,
      priority_automatic: null,
      priority_automatic_basis: {
        severity: null,
        exploitation: "unknown",
        evidence: [],
      },
    }),
  );
  const button = cell.getByRole("button", { name: "Not set", exact: true });

  await expect.element(button).toBeVisible();
  const box = boxOf(cell, "–");
  expect(box.getBoundingClientRect().width).toBeGreaterThanOrEqual(24);
  // The dash starts where the level would, as the dashes of the other
  // columns do.
  expect(
    cell.getByText("–", { exact: true }).element().getBoundingClientRect()
      .left - box.getBoundingClientRect().left,
  ).toBe(4);
  const dialog = await openExplanation(screen, "Not yet prioritizable");

  expect(textOf(dialog)).toBe(
    [
      "Not yet prioritizable",
      "Based on",
      "Severity–Not set",
      "ExploitationUnknown",
      "Evidence",
      "No evidence.",
    ].join(""),
  );
});

test("explains an override over an automatic priority that is not yet prioritizable", async () => {
  const { screen } = await renderPriority(
    fields({
      priority: "p2",
      priority_automatic: null,
      priority_override: "p2",
      priority_override_by: SETTER,
      priority_override_at: SET_AT,
      priority_automatic_basis: {
        severity: null,
        exploitation: "unknown",
        evidence: [],
      },
    }),
  );

  const dialog = await openExplanation(screen, "P2, override");

  expect(textOf(dialog)).toContain(
    [
      "Automatic priority",
      "Not yet prioritizable",
      "Severity–Not set",
      "ExploitationUnknown",
      "Evidence",
    ].join(""),
  );
});

test("states who set an override, in the name form, and when, as a date and time, in text-13, the values in fg", async () => {
  const { screen } = await renderPriority(OVERRIDE_ABOVE);

  const dialog = await openExplanation(screen, "P1, override");

  const setBy = dialog.getByText("Override set by", { exact: true }).element();
  const setOn = dialog.getByText("Override set on", { exact: true }).element();
  const name = dialog.getByText("Jane Doe", { exact: true }).element();
  const time = dialog.getByText(formatDateTime(SET_AT), { exact: true });
  await expect.element(time).toHaveAttribute("datetime", SET_AT);
  // Without the avatar, the name follows its label 6 px later, and the line
  // is as high as text-13, 20 px, not as the avatar of the small size, 24 px.
  expect(
    name.getBoundingClientRect().left - setBy.getBoundingClientRect().right,
  ).toBe(6);
  expect(lineOf(dialog, "Override set by").getBoundingClientRect().height).toBe(
    20,
  );
  expect(
    [setBy, setOn, name, time.element()].map(
      (element) => getComputedStyle(element).fontSize,
    ),
  ).toEqual(["13px", "13px", "13px", "13px"]);
  expect(
    [setBy, setOn, name, time.element()].map(
      (element) => getComputedStyle(element).color,
    ),
  ).toEqual([FG_MUTED, FG_MUTED, FG, FG]);
  // The name form is no link and shows no preview of the user: the
  // explanation holds no control.
  expect(dialog.getByRole("button").elements()).toHaveLength(0);
  expect(dialog.getByRole("link").elements()).toHaveLength(0);
});

test.each([
  [
    "an inactive user with the label Inactive, in fg-muted",
    { ...SETTER, active: false },
    "Jane Doe Inactive",
    FG_MUTED,
  ],
  [
    "a bot account with the label Bot",
    { ...SETTER, bot: true },
    "Jane Doe Bot",
    FG,
  ],
  [
    "a user without a full name by the username",
    { ...SETTER, full_name: null },
    "jdoe",
    FG,
  ],
])("shows a setter who is %s", async (_, user, text, color) => {
  const { screen } = await renderPriority(
    fields({ ...OVERRIDE_ABOVE, priority_override_by: user }),
  );

  const dialog = await openExplanation(screen, "P1, override");

  expect(textOf(dialog)).toContain(`Override set by${text}Override set on`);
  const name = user.full_name ?? user.username;
  expect(
    getComputedStyle(dialog.getByText(name, { exact: true }).element()).color,
  ).toBe(color);
});

// Each value apart, so that each line shows its own value.
test.each([
  [
    "a setter",
    { priority_override_by: null },
    ["Override set by–Not set", `Override set on${formatDateTime(SET_AT)}`],
  ],
  [
    "a time",
    { priority_override_at: null },
    ["Override set byJane Doe", "Override set on–Not set"],
  ],
])(
  "shows %s that is absent under an override as an absent value, not as System",
  async (_, changes, lines) => {
    const { screen } = await renderPriority(
      fields({ ...OVERRIDE_ABOVE, ...changes }),
    );

    const dialog = await openExplanation(screen, "P1, override");

    expect(textOf(dialog)).toContain(["No evidence.", ...lines].join(""));
    expect(textOf(dialog)).not.toContain("System");
  },
);

test("shows who set an override and when last, 12 px below a border line 12 px below the evidence, 4 px apart, and the title followed by its own border line", async () => {
  const { screen } = await renderPriority(OVERRIDE_ABOVE);

  const dialog = await openExplanation(screen, "P1, override");

  const title = dialog.getByRole("heading", { level: 2 }).element();
  const lines = dialog.getByRole("separator").elements();
  expect(lines).toHaveLength(2);
  const [first, second] = lines.map((line) => line.getBoundingClientRect());
  const evidence = dialog
    .getByText("No evidence.", { exact: true })
    .element()
    .getBoundingClientRect();
  const setBy = lineOf(dialog, "Override set by").getBoundingClientRect();
  const setOn = lineOf(dialog, "Override set on").getBoundingClientRect();
  expect([
    first!.top - title.getBoundingClientRect().bottom,
    second!.top - evidence.bottom,
    setBy.top - second!.bottom,
    setOn.top - setBy.bottom,
  ]).toEqual([12, 12, 12, 4]);
  expect(getComputedStyle(lines[1]!).borderTopColor).toBe(BORDER);
});

test("wraps a long name of the setter within the explanation, which shows it whole, beside its label aligned with its first line", async () => {
  const { screen } = await renderPriority(
    fields({
      ...OVERRIDE_ABOVE,
      priority_override_by: {
        ...SETTER,
        full_name: "Jane Fictional Doe-Longname of the Fictional Example",
        active: false,
      },
    }),
  );

  const dialog = await openExplanation(screen, "P1, override");

  const name = dialog
    .getByText("Jane Fictional Doe-Longname of the Fictional Example", {
      exact: true,
    })
    .element();
  expect(name.scrollWidth).toBeLessThanOrEqual(name.clientWidth);
  expect(name.getBoundingClientRect().height).toBeGreaterThan(20);
  // "Override set by" stays whole, on a line of its own text, beside the
  // first line of the name, and the label shows within the explanation.
  const setBy = dialog
    .getByText("Override set by", { exact: true })
    .element()
    .getBoundingClientRect();
  const label = dialog.getByText("Inactive", { exact: true }).element();
  const bounds = dialog.element().getBoundingClientRect();
  expect(setBy.height).toBe(20);
  expect(Math.abs(name.getBoundingClientRect().top - setBy.top)).toBeLessThan(
    1,
  );
  expect([
    name.getBoundingClientRect().right <= bounds.right,
    label.getBoundingClientRect().right <= bounds.right,
  ]).toEqual([true, true]);
});

test("shows values that the pinned contract does not list as received, and an evidence of an unlisted kind without its value", async () => {
  const { screen, cell } = await renderPriority({
    priority: "p0",
    priority_automatic: "p0",
    priority_override: null,
    priority_override_by: null,
    priority_override_at: null,
    priority_automatic_basis: {
      // Values that a later Sentinel release can return (Sentinel
      // docs/api-spec.md, Response Enums).
      severity: "fictional_severity",
      exploitation: "fictional_level",
      evidence: [
        { kind: "ssvc_exploitation", value: "fictional_value" },
        { kind: "fictional_kind", value: "fictional value" },
      ],
    },
  });

  await expect
    .element(cell.getByRole("button", { name: "p0", exact: true }))
    .toBeVisible();
  const dialog = await openExplanation(screen, "p0, automatic");

  expect(textOf(dialog)).toContain(
    [
      "Based on",
      "Severityfictional_severity",
      "Exploitationfictional_level",
      "Evidence",
    ].join(""),
  );
  expect(evidenceOf(dialog)).toEqual([
    "SSVC exploitation fictional_value",
    "fictional_kind",
  ]);
});

test("looks up the names of the values only among those of the pinned contract", async () => {
  const { screen } = await renderPriority(
    fields({
      priority_automatic_basis: {
        severity: "critical",
        exploitation: "constructor",
        evidence: [
          { kind: "ssvc_exploitation", value: "toString" },
          { kind: "hasOwnProperty" },
        ],
      },
    }),
  );

  const dialog = await openExplanation(screen, "P1, automatic");

  expect(textOf(dialog)).toContain(
    ["SeverityCritical", "Exploitationconstructor", "Evidence"].join(""),
  );
  expect(evidenceOf(dialog)).toEqual([
    "SSVC exploitation toString",
    "hasOwnProperty",
  ]);
});

test("opens with Enter, takes the focus itself, and returns it to the priority on Escape", async () => {
  const { screen, cell } = await renderPriority(fields());
  const button = cell.getByRole("button", { name: "P1" });
  // With the keyboard alone, from the control before it.
  screen.getByRole("button", { name: "Before" }).element().focus();
  await userEvent.keyboard("{Tab}");
  await expect.element(button).toHaveFocus();

  await userEvent.keyboard("{Enter}");

  const dialog = page.getByRole("dialog", { name: "P1, automatic" });
  await expect.element(dialog).toHaveFocus();
  await expect.element(button).toHaveAttribute("aria-expanded", "true");
  // With the focus ring around its content.
  const ring = getComputedStyle(dialog.element());
  expect([
    ring.outlineStyle,
    ring.outlineWidth,
    ring.outlineOffset,
    ring.outlineColor,
  ]).toEqual(["solid", "2px", "2px", FOCUS]);
  // It holds no control, and the rest of the page is out of reach of the
  // keyboard.
  await userEvent.keyboard("{Tab}");
  await expect.element(dialog).toHaveFocus();

  await userEvent.keyboard("{Escape}");

  await expect.element(dialog).not.toBeInTheDocument();
  await expect.element(button).toHaveFocus();
  expect(screen.getByRole("heading", { level: 1 }).element()).not.toBe(
    document.activeElement,
  );
});

test("opens with Space", async () => {
  const { cell } = await renderPriority(fields());
  cell.getByRole("button", { name: "P1" }).element().focus();

  await userEvent.keyboard(" ");

  await expect
    .element(page.getByRole("dialog", { name: "P1, automatic" }))
    .toHaveFocus();
});

test("closes on a click outside without acting on what it hits, and returns the focus to the priority", async () => {
  const onBefore = vi.fn<() => void>();
  const { screen, cell } = await renderPriority(fields(), onBefore);
  const dialog = await openExplanation(screen, "P1, automatic");

  await userEvent.click(screen.getByRole("button", { name: "Before" }), {
    force: true,
  });

  await expect.element(dialog).not.toBeInTheDocument();
  expect(onBefore).not.toHaveBeenCalled();
  await expect.element(cell.getByRole("button", { name: "P1" })).toHaveFocus();
});

test("moves the focus to the screen's heading when the priority leaves the page while its explanation holds it", async () => {
  const { screen } = await renderPriority(fields());
  const dialog = await openExplanation(screen, "P1, automatic");
  await expect.element(dialog).toHaveFocus();

  await screen.rerender(
    <div className="p-8">
      <h1 tabIndex={-1}>Tickets</h1>
      <Button>Before</Button>
    </div>,
  );

  await expect.element(dialog).not.toBeInTheDocument();
  await expect.element(screen.getByRole("heading", { level: 1 })).toHaveFocus();
});

// The screen's heading, a control, and a priority P1, if shown, before a
// priority P3, each in a positioned box of the height of a cell.
function TwoPriorities({ first }: { first: boolean }) {
  return (
    <div className="p-8">
      <h1 tabIndex={-1}>Tickets</h1>
      <Button>Before</Button>
      {first && (
        <div className="relative h-9 w-60">
          <ExplainedPriority ticket={fields()} />
        </div>
      )}
      <div className="relative h-9 w-60">
        <ExplainedPriority
          ticket={fields({
            priority: "p3",
            priority_automatic: "p3",
            priority_automatic_basis: {
              severity: "high",
              exploitation: "unknown",
              evidence: [],
            },
          })}
        />
      </div>
    </div>
  );
}

// P1 leaves the page with its explanation, which holds the focus: two frames
// later the focus moves to the heading, and the explanation waits two frames
// more before its last resort. The user acts before the first move, while
// the focus is still on the body, or between the two.
test.each([
  ["before its first move", 1, "body"],
  ["before its last resort", 3, "heading"],
] as const)(
  "returns the focus to the priority whose explanation closes on a click outside while the explanation of a priority that left the page with the focus has yet to finish moving it, %s",
  async (_, frames, focused) => {
    // The frames of the page, held while the test chooses and then run one at
    // a time in their order, so that a frame comes only after the actions of
    // the user, as on a slow page.
    const held = new Map<number, FrameRequestCallback>();
    let holding = false;
    let nextId = 1_000_000;
    const requestFrame = window.requestAnimationFrame.bind(window);
    const cancelFrame = window.cancelAnimationFrame.bind(window);
    const request = vi
      .spyOn(window, "requestAnimationFrame")
      .mockImplementation((callback) => {
        if (!holding) {
          return requestFrame(callback);
        }
        nextId += 1;
        held.set(nextId, callback);
        return nextId;
      });
    const cancel = vi
      .spyOn(window, "cancelAnimationFrame")
      .mockImplementation((id) => {
        if (!held.delete(id)) {
          cancelFrame(id);
        }
      });
    onTestFinished(() => {
      request.mockRestore();
      cancel.mockRestore();
    });
    const runFrame = () => {
      const due = [...held];
      held.clear();
      for (const [, callback] of due) {
        callback(performance.now());
      }
    };
    const screen = await render(<TwoPriorities first />);
    await screen.getByRole("button", { name: "P1" }).click();
    const first = page.getByRole("dialog", { name: "P1, automatic" });
    await expect.element(first).toHaveFocus();
    holding = true;
    await screen.rerender(<TwoPriorities first={false} />);
    expect(first.query()).toBeNull();
    for (let frame = 0; frame < frames; frame += 1) {
      runFrame();
    }
    const heading = screen.getByRole("heading", { level: 1 });
    expect(document.activeElement).toBe(
      focused === "heading" ? heading.element() : document.body,
    );
    holding = false;
    const priority = screen.getByRole("button", { name: "P3" });
    await priority.click();
    const second = page.getByRole("dialog", { name: "P3, automatic" });
    await expect.element(second).toHaveFocus();

    holding = true;
    await userEvent.click(screen.getByRole("button", { name: "Before" }), {
      force: true,
    });
    expect(second.query()).toBeNull();
    holding = false;
    // The frame of the pending move of P1's explanation comes first, then the
    // one in which React Aria returns the focus to P3.
    runFrame();

    await expect.element(priority).toHaveFocus();
    await focusSettledFrames();
    expect(document.activeElement).toBe(priority.element());
  },
);

test("shows the box on neutral-soft while the pointer is over the cell and while the explanation is open, and transparent otherwise", async () => {
  const { screen, cell } = await renderPriority(fields());
  const box = boxOf(cell, "P1");
  // React Aria marks the pointer over a button only once the user works with
  // a pointer, as a click shows.
  await screen.getByRole("button", { name: "Before" }).click();

  expect(getComputedStyle(box).backgroundColor).toBe(TRANSPARENT);
  // At the end of the cell, away from the box.
  await cell.getByRole("button").hover({ position: { x: 230, y: 18 } });
  await expect
    .poll(() => getComputedStyle(box).backgroundColor)
    .toBe(NEUTRAL_SOFT);
  await openExplanation(screen, "P1, automatic");
  await page.elementLocator(document.body).hover({ position: { x: 2, y: 2 } });
  expect(getComputedStyle(box).backgroundColor).toBe(NEUTRAL_SOFT);
});

test("opens below the priority, aligned to its start, on surface with a border line, an 8 px radius, a shadow, and 16 px of padding, 288 px wide", async () => {
  const { screen, cell } = await renderPriority(fields(), undefined, true);

  const dialog = await openExplanation(screen, "P1, automatic");

  const popover = popoverOf(dialog);
  const style = getComputedStyle(popover);
  expect([
    style.backgroundColor,
    style.borderTopColor,
    style.borderTopLeftRadius,
    style.paddingTop,
    style.paddingLeft,
    style.fontSize,
    style.color,
  ]).toEqual([SURFACE, BORDER, "8px", "16px", "16px", "14px", FG]);
  expect(style.boxShadow).not.toBe("none");
  const box = popover.getBoundingClientRect();
  const priority = boxOf(cell, "P1").getBoundingClientRect();
  expect(box.width).toBe(288);
  // React Aria places the popover on whole pixels, and the priority, centered
  // in its cell, can lie between two.
  expect(Math.abs(box.top - priority.bottom - 4)).toBeLessThan(1);
  expect(Math.abs(box.left - priority.left)).toBeLessThan(1);
});

test("opens above the priority where the window has no room below it", async () => {
  await page.viewport(1280, 480);
  const { screen, cell } = await renderPriority(fields(), undefined, true);

  const dialog = await openExplanation(screen, "P1, automatic");

  const box = popoverOf(dialog).getBoundingClientRect();
  const priority = boxOf(cell, "P1").getBoundingClientRect();
  expect(Math.abs(priority.top - box.bottom - 4)).toBeLessThan(1);
  expect(Math.abs(box.left - priority.left)).toBeLessThan(1);
});

test("shows its title in text-16 at weight 600, a border line 12 px around, and the headings of its sections in text-12, weight 500, fg-muted, 12 px apart", async () => {
  const { screen } = await renderPriority(fields());

  const dialog = await openExplanation(screen, "P1, automatic");

  const title = dialog.getByRole("heading", { level: 2 }).element();
  expect([
    getComputedStyle(title).fontSize,
    getComputedStyle(title).fontWeight,
  ]).toEqual(["16px", "600"]);
  const line = dialog.getByRole("separator").element();
  expect(getComputedStyle(line).borderTopColor).toBe(BORDER);
  expect(
    line.getBoundingClientRect().top - title.getBoundingClientRect().bottom,
  ).toBe(12);
  const basis = dialog.getByRole("heading", { level: 3, name: "Based on" });
  const evidence = dialog.getByRole("heading", { level: 3, name: "Evidence" });
  expect(
    basis.element().getBoundingClientRect().top -
      line.getBoundingClientRect().bottom,
  ).toBe(12);
  const heading = getComputedStyle(basis.element());
  expect([heading.fontSize, heading.fontWeight, heading.color]).toEqual([
    "12px",
    "500",
    FG_MUTED,
  ]);
  // The last line of the basis, then the section of the evidence.
  expect(
    evidence.element().getBoundingClientRect().top -
      dialog.getByText("KEV", { exact: true }).element().getBoundingClientRect()
        .bottom,
  ).toBe(12);
  expect(
    getComputedStyle(dialog.getByText("Severity", { exact: true }).element())
      .color,
  ).toBe(FG_MUTED);
});

test("stays within a narrow window", async () => {
  await page.viewport(320, 640);
  const { screen } = await renderPriority(fields());

  const dialog = await openExplanation(screen, "P1, automatic");

  const box = popoverOf(dialog).getBoundingClientRect();
  expect(box.left).toBeGreaterThanOrEqual(0);
  expect(box.right).toBeLessThanOrEqual(320);
});

test("scrolls its content within it in a window shorter than it is", async () => {
  await page.viewport(1280, 160);
  const { screen } = await renderPriority(OVERRIDE_ABOVE);

  const dialog = await openExplanation(screen, "P1, override");

  const popover = popoverOf(dialog);
  expect(getComputedStyle(popover).overflowY).toBe("auto");
  expect(popover.scrollHeight).toBeGreaterThan(popover.clientHeight);
  expect(popover.getBoundingClientRect().bottom).toBeLessThanOrEqual(160);
});

// The priority in the text around it, such as the heading row of a detail
// screen, whose box is the button.
async function renderInline(ticket: PriorityFields) {
  const screen = await render(
    <div className="p-8">
      <h1 tabIndex={-1}>SNTL-42</h1>
      <Button onPress={() => {}}>Before</Button>
      <p className="flex items-center gap-4">
        <span>High</span>
        <ExplainedPriority ticket={ticket} placement="inline" />
      </p>
    </div>,
  );
  return screen;
}

test("makes the box the button in the text around it, 24 px high, named by the priority, with the focus ring around it", async () => {
  const screen = await renderInline(OVERRIDE_ABOVE);
  const button = screen.getByRole("button", { name: "P1, override" });
  screen.getByRole("button", { name: "Before" }).element().focus();

  await userEvent.keyboard("{Tab}");

  await expect.element(button).toHaveFocus();
  const box = button.element().getBoundingClientRect();
  expect(box.height).toBe(24);
  expect(box.width).toBeGreaterThanOrEqual(24);
  const style = getComputedStyle(button.element());
  expect([style.outlineStyle, style.outlineWidth, style.outlineColor]).toEqual([
    "solid",
    "2px",
    FOCUS,
  ]);
  // The level stays where it shows without a button, 16 px after the text
  // before it, the side padding of the box outside it.
  const level = screen.getByText("P1", { exact: true }).element();
  const before = screen.getByText("High").element();
  expect(
    level.getBoundingClientRect().left - before.getBoundingClientRect().right,
  ).toBeCloseTo(16 + 6 + 14);
});

test("opens the explanation from the box in the text, which returns the focus to it on Escape", async () => {
  const screen = await renderInline(OVERRIDE_ABOVE);
  const button = screen.getByRole("button", { name: "P1, override" });

  await button.click();

  const dialog = page.getByRole("dialog", { name: "P1, override" });
  await expect.element(dialog).toHaveFocus();
  expect(getComputedStyle(button.element()).backgroundColor).toBe(NEUTRAL_SOFT);
  // Below the box, aligned to its start.
  const popover = popoverOf(dialog).getBoundingClientRect();
  const box = button.element().getBoundingClientRect();
  expect(popover.top).toBeGreaterThanOrEqual(box.bottom);
  expect(popover.left).toBeCloseTo(box.left, 0);
  await userEvent.keyboard("{Escape}");
  await expect.element(button).toHaveFocus();
});
