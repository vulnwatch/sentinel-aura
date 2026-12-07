import { Gauge } from "lucide-react";
import { afterEach, beforeEach, expect, test } from "vitest";
import { page, type Locator } from "vitest/browser";
import { render } from "vitest-browser-react";
import "../styles.css";
import { screenshot } from "../test-screenshot";
import {
  emptyEventsMessage,
  eventsResultText,
  Timeline,
  TimelineObject,
  type TimelineEvent,
  type TimelineRecord,
} from "./timeline";
import type { UserFields } from "./user";

// The audit log of one record as a timeline, and the signed-in user's own
// actions on many records (docs/design-system.md, Timelines), at the
// browser's default text size, in the light theme. Its dates and times are
// local times of the browser, sent in UTC as the API sends them, so that the
// tests hold in every time zone.

beforeEach(async () => {
  await page.viewport(1280, 800);
});

afterEach(async () => {
  await page.viewport(414, 896);
});

// The colors of docs/design-system.md (Color Tokens) in the light theme.
const FG = "rgb(31, 35, 40)";
const FG_MUTED = "rgb(89, 99, 110)";
const BORDER = "rgb(216, 222, 228)";
const BORDER_STRONG = "rgb(129, 139, 152)";

const ALICE: UserFields = {
  id: "00000000-0000-0000-0000-000000000002",
  username: "asmith",
  full_name: "Alice Smith",
  active: true,
  bot: false,
  avatar_url: null,
};

// A date and time of the API of a local time of the browser.
function at(year: number, month: number, day: number, hour = 0, minute = 0) {
  return new Date(year, month - 1, day, hour, minute).toISOString();
}

// An event of the timeline, with the fields that a test sets: Alice Smith
// set a track from Analysis to Affected, without a comment.
function event(fields: Partial<TimelineEvent> = {}): TimelineEvent {
  return {
    id: "e1",
    at: at(2099, 11, 8, 14, 10),
    actor: ALICE,
    icon: Gauge,
    sentence: (
      <>
        set <TimelineObject>fictional-zlib · fles-16.0</TimelineObject> from
        Analysis to Affected
      </>
    ),
    ...fields,
  };
}

// The marker of an event, hidden from assistive technologies, which holds
// its icon: the first icon of its row, before the avatar of the actor.
function markerOf(item: Locator): Element {
  const icon = item.element().querySelector("svg");
  if (icon?.parentElement == null) {
    throw new Error("The event has no marker");
  }
  return icon.parentElement;
}

test("groups the events by the day of their date in the time zone of the browser, in their order, each day a level-two heading and its events a list", async () => {
  const screen = await render(
    <Timeline
      events={[
        event({ id: "e1", at: at(2099, 11, 8, 14, 10) }),
        event({ id: "e2", at: at(2099, 11, 8, 0, 5) }),
        event({ id: "e3", at: at(2099, 11, 7, 23, 59) }),
      ]}
    />,
  );

  const headings = screen.getByRole("heading", { level: 2 });
  expect(headings.elements().map((day) => day.textContent)).toEqual([
    "Sunday, 8 Nov 2099",
    "Saturday, 7 Nov 2099",
  ]);
  const day = headings.first().element();
  expect(day.querySelector("time")?.getAttribute("datetime")).toBe(
    "2099-11-08",
  );
  const style = getComputedStyle(day);
  expect([style.fontSize, style.fontWeight, style.color]).toEqual([
    "13px",
    "600",
    FG_MUTED,
  ]);
  const lists = screen.getByRole("list");
  expect(
    lists
      .elements()
      .map(
        (list) =>
          page.elementLocator(list).getByRole("listitem").elements().length,
      ),
  ).toEqual([2, 1]);
  // Each list 4 px below its heading, and each day 16 px below the events of
  // the day before.
  const first = lists.first().element().getBoundingClientRect();
  expect(first.top - day.getBoundingClientRect().bottom).toBe(4);
  expect(
    headings.last().element().getBoundingClientRect().top - first.bottom,
  ).toBe(16);
  // Without records, a day holds no group under a heading of its own.
  expect(screen.getByRole("heading", { level: 3 }).elements()).toHaveLength(0);
});

test("shows the time of each event in a time element with its local time, in text-13, fg-muted, with tabular figures, at the end of a column of 48 px", async () => {
  const instant = at(2099, 11, 8, 9, 5);
  const screen = await render(<Timeline events={[event({ at: instant })]} />);

  const time = screen.getByText("09:05", { exact: true }).element();
  expect(time.tagName).toBe("TIME");
  // The time alone, which the heading of its day completes with the date.
  expect(time.getAttribute("datetime")).toBe("09:05");
  const column = time.parentElement;
  if (column === null) {
    throw new Error("The time has no column");
  }
  const style = getComputedStyle(column);
  expect([
    style.fontSize,
    style.color,
    style.fontVariantNumeric,
    style.textAlign,
    column.getBoundingClientRect().width,
  ]).toEqual(["13px", FG_MUTED, "tabular-nums", "end", 48]);
  expect(time.getBoundingClientRect().right).toBe(
    column.getBoundingClientRect().right,
  );
});

test("starts the sentence with the actor in the full form at weight 500, then says what the actor did in text-14 and fg, with its objects at weight 500", async () => {
  const screen = await render(<Timeline events={[event()]} />);

  const sentence = screen.getByRole("paragraph");
  await expect
    .element(sentence)
    .toHaveTextContent(
      "Alice Smith set fictional-zlib · fles-16.0 from Analysis to Affected",
    );
  expect(sentence.element().textContent).not.toContain(" · Fictional");
  const style = getComputedStyle(sentence.element());
  expect([style.fontSize, style.color, style.fontWeight]).toEqual([
    "14px",
    FG,
    "400",
  ]);
  const name = sentence.getByText("Alice Smith", { exact: true }).element();
  expect(getComputedStyle(name).fontWeight).toBe("500");
  // The avatar of the full form, before the name.
  expect(sentence.element().querySelector("svg")).not.toBeNull();
  expect(
    getComputedStyle(
      sentence
        .getByText("fictional-zlib · fles-16.0", { exact: true })
        .element(),
    ).fontWeight,
  ).toBe("500");
  // 8 px of space above and below the row of a person's action.
  const row = getComputedStyle(screen.getByRole("listitem").element());
  expect([row.paddingTop, row.paddingBottom]).toEqual(["8px", "8px"]);
});

test("makes the actor of an event, in the full form, the link to the user's page, and System no control", async () => {
  const screen = await render(
    <Timeline
      events={[
        event({ id: "e1", actor: { ...ALICE, bot: true } }),
        event({ id: "e2", actor: null }),
      ]}
    />,
  );
  const [person, system] = screen.getByRole("listitem").elements();
  if (person === undefined || system === undefined) {
    throw new Error("The timeline has no two events");
  }

  const actor = page
    .elementLocator(person)
    .getByRole("paragraph")
    .getByRole("link", { name: "Alice Smith Bot", exact: true });
  // Its address and its preview are those of the user who links to their
  // page (src/components/user-preview.test.tsx), which the audit log of a
  // Ticket shows with the router (src/routes/ticket-audit-log.test.tsx).
  await expect.element(actor).toBeVisible();
  // The actor alone, not the rest of the sentence.
  expect(actor.element().textContent).toBe("Alice Smith Bot");
  expect(
    page.elementLocator(system).getByRole("button").elements(),
  ).toHaveLength(0);
  expect(page.elementLocator(system).getByRole("link").elements()).toHaveLength(
    0,
  );
});

test("ends the sentence with its comment after a middle dot, in fg-muted, as received", async () => {
  const screen = await render(
    <Timeline
      events={[event({ comment: "Fictional comment, as received" })]}
    />,
  );

  const sentence = screen.getByRole("paragraph");
  await expect
    .element(sentence)
    .toHaveTextContent(
      "Alice Smith set fictional-zlib · fles-16.0 from Analysis to Affected · Fictional comment, as received",
    );
  const comment = sentence.getByText("· Fictional comment, as received");
  expect(getComputedStyle(comment.element()).color).toBe(FG_MUTED);
});

test("starts an event without an actor with System and the Sentinel mark, in text-13 and fg-muted, with 4 px of space above and below, and its marker in border and fg-muted", async () => {
  const screen = await render(
    <Timeline
      events={[event({ id: "e1" }), event({ id: "e2", actor: null })]}
    />,
  );
  const [person, system] = screen.getByRole("listitem").elements();
  if (person === undefined || system === undefined) {
    throw new Error("The timeline has no two events");
  }

  const sentence = page.elementLocator(system).getByRole("paragraph");
  await expect
    .element(sentence)
    .toHaveTextContent(
      "System set fictional-zlib · fles-16.0 from Analysis to Affected",
    );
  // The Sentinel mark, in place of an avatar.
  expect(sentence.element().querySelector("svg")).not.toBeNull();
  const style = getComputedStyle(sentence.element());
  expect([style.fontSize, style.color]).toEqual(["13px", FG_MUTED]);
  const row = getComputedStyle(system);
  expect([row.paddingTop, row.paddingBottom]).toEqual(["4px", "4px"]);
  const marker = getComputedStyle(markerOf(page.elementLocator(system)));
  expect([marker.borderTopColor, marker.color]).toEqual([BORDER, FG_MUTED]);
  const personMarker = getComputedStyle(markerOf(page.elementLocator(person)));
  expect([personMarker.borderTopColor, personMarker.color]).toEqual([
    BORDER_STRONG,
    FG,
  ]);
});

test("marks each event with the icon of its kind at 14 px, in a round marker of 24 px hidden from assistive technologies, 12 px after the time and 12 px before the sentence", async () => {
  const screen = await render(<Timeline events={[event()]} />);
  const icon = await render(<Gauge />);
  const item = screen.getByRole("listitem");

  const marker = markerOf(item);

  expect(marker.querySelector("svg")?.innerHTML).toBe(
    icon.container.querySelector("svg")?.innerHTML,
  );
  expect(marker.getAttribute("aria-hidden")).toBe("true");
  const box = marker.getBoundingClientRect();
  expect([box.width, box.height]).toEqual([24, 24]);
  expect(getComputedStyle(marker).borderTopLeftRadius).not.toBe("0px");
  expect(marker.querySelector("svg")?.getBoundingClientRect().width).toBe(14);
  const time = item.getByText("14:10", { exact: true }).element();
  const sentence = item.getByRole("paragraph").element();
  expect(box.left - time.getBoundingClientRect().right).toBe(12);
  expect(sentence.getBoundingClientRect().left - box.right).toBe(12);
});

test("joins the markers of a day with a vertical line in border, behind them, and leaves a day of one event without it", async () => {
  const screen = await render(
    <Timeline
      events={[
        event({ id: "e1", at: at(2099, 11, 8, 14, 10) }),
        event({ id: "e2", at: at(2099, 11, 8, 9, 5) }),
        event({ id: "e3", at: at(2099, 11, 7, 9, 5) }),
      ]}
    />,
  );
  const [first, second, alone] = screen.getByRole("listitem").elements();
  if (first === undefined || second === undefined || alone === undefined) {
    throw new Error("The timeline has no three events");
  }
  const day = screen.getByRole("list").first();
  const picture = await screenshot(day);
  const origin = day.element().getBoundingClientRect();
  const top = markerOf(page.elementLocator(first)).getBoundingClientRect();
  const bottom = markerOf(page.elementLocator(second)).getBoundingClientRect();
  const middle = (top.left + top.right) / 2 - origin.left;

  // Between the two markers of the day, and not above the first.
  expect(picture.at(middle, (top.bottom + bottom.top) / 2 - origin.top)).toBe(
    "#d8dee4",
  );
  expect(picture.at(middle, top.top - origin.top - 4)).not.toBe("#d8dee4");

  const single = screen.getByRole("list").last();
  const lonely = await screenshot(single);
  const box = markerOf(page.elementLocator(alone)).getBoundingClientRect();
  const singleOrigin = single.element().getBoundingClientRect();
  expect(
    lonely.at(
      (box.left + box.right) / 2 - singleOrigin.left,
      box.bottom - singleOrigin.top + 4,
    ),
  ).not.toBe("#d8dee4");
});

test("names a value that is not a date and time as received, as a day of its own", async () => {
  const screen = await render(
    <Timeline
      events={[
        event({ id: "e1", at: at(2099, 11, 8, 14, 10) }),
        event({ id: "e2", at: "not a date" }),
      ]}
    />,
  );

  expect(
    screen
      .getByRole("heading", { level: 2 })
      .elements()
      .map((day) => day.textContent),
  ).toEqual(["Sunday, 8 Nov 2099", "not a date"]);
  const time = screen.getByRole("listitem").last().getByText("not a date");
  expect(time.element().tagName).toBe("TIME");
});

test("wraps a sentence, also within a value without a place to break, such as an address, where its line is too narrow", async () => {
  const address = `https://bugzilla.example.com/${"fictional_path_".repeat(10)}`;
  const screen = await render(
    <div className="w-80">
      <Timeline
        events={[
          event({
            sentence: (
              <>
                added the reference <TimelineObject>{address}</TimelineObject>
              </>
            ),
          }),
        ]}
      />
    </div>,
  );

  const sentence = screen.getByRole("paragraph").element();
  expect(sentence.scrollWidth).toBe(sentence.clientWidth);
  expect(sentence.getBoundingClientRect().height).toBeGreaterThan(24);
  expect(sentence.getBoundingClientRect().right).toBeLessThanOrEqual(
    screen.container.getBoundingClientRect().left + 320,
  );
});

// The record of an event of a timeline of the signed-in user's own actions,
// with the fields that a test sets: SNTL-12, recognized by its CVE ID.
function record(fields: Partial<TimelineRecord> = {}): TimelineRecord {
  return {
    key: "SNTL-12",
    identifier: "SNTL-12",
    value: "CVE-2099-0012",
    ...fields,
  };
}

// An event of a timeline of the signed-in user's own actions, with the
// fields that a test sets: without an actor, its sentence starting with its
// verb, of the record of record().
function own(fields: Partial<TimelineEvent> = {}): TimelineEvent {
  return event({
    actor: undefined,
    sentence: (
      <>
        Set <TimelineObject>fictional-zlib · fles-16.0</TimelineObject> from
        Analysis to Affected
      </>
    ),
    record: record(),
    ...fields,
  });
}

// The box of an element in the viewport.
function rectOf(element: Element): DOMRect {
  return element.getBoundingClientRect();
}

// The texts of the parts of a heading of a group, its identifier and the
// value after it, each a box of its own on the line, as a space between them
// shows.
function headingText(heading: Element): string {
  return [...heading.children].map((part) => part.textContent).join(" ");
}

test("names no actor in a timeline of the signed-in user's own actions: the sentence alone, in text-14 and fg, its comment after it, and its row and its marker as those of a person's action", async () => {
  const screen = await render(
    <Timeline events={[own({ comment: "Fictional comment, as received" })]} />,
  );

  const sentence = screen.getByRole("paragraph");
  await expect
    .element(sentence)
    .toHaveTextContent(
      "Set fictional-zlib · fles-16.0 from Analysis to Affected · Fictional comment, as received",
    );
  expect(sentence.element().textContent).toMatch(/^Set /);
  // Neither the avatar of an actor nor the Sentinel mark of System.
  expect(sentence.element().querySelector("svg")).toBeNull();
  expect(sentence.getByRole("link").elements()).toHaveLength(0);
  const style = getComputedStyle(sentence.element());
  expect([style.fontSize, style.color]).toEqual(["14px", FG]);
  const item = screen.getByRole("listitem");
  const row = getComputedStyle(item.element());
  expect([row.paddingTop, row.paddingBottom]).toEqual(["8px", "8px"]);
  const marker = getComputedStyle(markerOf(item));
  expect([marker.borderTopColor, marker.color]).toEqual([BORDER_STRONG, FG]);
});

test("groups each run of consecutive events of one record within a day under a level-three heading that names the record, so that the events keep their order, and starts a group again on a new day", async () => {
  const lock = record({
    key: "SNTL-18",
    identifier: "SNTL-18",
    value: "CVE-2099-0018",
  });
  const screen = await render(
    <Timeline
      events={[
        own({ id: "e1", at: at(2099, 11, 8, 14, 10) }),
        own({ id: "e2", at: at(2099, 11, 8, 13, 0) }),
        own({ id: "e3", at: at(2099, 11, 8, 12, 0), record: lock }),
        own({ id: "e4", at: at(2099, 11, 8, 11, 0) }),
        own({ id: "e5", at: at(2099, 11, 7, 23, 59) }),
      ]}
    />,
  );

  // The headings in the order of the page, each of a group after a dash.
  const days = screen.getByRole("heading", { level: 2 }).elements();
  const groups = screen.getByRole("heading", { level: 3 }).elements();
  const outline = [...days, ...groups]
    .toSorted((first, second) =>
      first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING
        ? -1
        : 1,
    )
    .map((heading) =>
      days.includes(heading)
        ? heading.textContent
        : `– ${headingText(heading)}`,
    );
  expect(outline).toEqual([
    "Sunday, 8 Nov 2099",
    "– SNTL-12 CVE-2099-0012",
    "– SNTL-18 CVE-2099-0018",
    "– SNTL-12 CVE-2099-0012",
    "Saturday, 7 Nov 2099",
    "– SNTL-12 CVE-2099-0012",
  ]);
  // The events of each group, a list of their own, in their order, by their
  // times.
  expect(
    screen
      .getByRole("list")
      .elements()
      .map((list) =>
        page
          .elementLocator(list)
          .getByText(/^\d{2}:\d{2}$/)
          .elements()
          .map((time) => time.textContent),
      ),
  ).toEqual([["14:10", "13:00"], ["12:00"], ["11:00"], ["23:59"]]);
});

test("places the heading of a group 4 px below the heading of its day, or 12 px below the events of the group before, and its events 4 px below it, with the identifier in text-14 at weight 500 and the value 8 px later in text-13, fg-muted", async () => {
  const screen = await render(
    <Timeline
      events={[
        own({ id: "e1", at: at(2099, 11, 8, 14, 10) }),
        own({
          id: "e2",
          at: at(2099, 11, 8, 13, 0),
          record: record({ key: "SNTL-21", identifier: "SNTL-21" }),
        }),
      ]}
    />,
  );
  const day = screen.getByRole("heading", { level: 2 }).element();
  const [first, second] = screen.getByRole("heading", { level: 3 }).elements();
  const [events, others] = screen.getByRole("list").elements();
  if (
    first === undefined ||
    second === undefined ||
    events === undefined ||
    others === undefined
  ) {
    throw new Error("The timeline has no two groups");
  }
  expect(rectOf(first).top - rectOf(day).bottom).toBe(4);
  expect(rectOf(events).top - rectOf(first).bottom).toBe(4);
  expect(rectOf(second).top - rectOf(events).bottom).toBe(12);
  expect(rectOf(others).top - rectOf(second).bottom).toBe(4);
  const heading = page.elementLocator(first);
  const identifier = heading.getByText("SNTL-12", { exact: true }).element();
  const value = heading.getByText("CVE-2099-0012", { exact: true }).element();
  const identifierStyle = getComputedStyle(identifier);
  expect([identifierStyle.fontSize, identifierStyle.fontWeight]).toEqual([
    "14px",
    "500",
  ]);
  const valueStyle = getComputedStyle(value);
  expect([
    valueStyle.fontSize,
    valueStyle.fontWeight,
    valueStyle.color,
  ]).toEqual(["13px", "400", FG_MUTED]);
  expect(rectOf(value).left - rectOf(identifier).right).toBe(8);
});

test.each([
  ["without a value", undefined],
  ["whose value is absent", null],
])("names a record %s by its identifier alone", async (_, value) => {
  const screen = await render(
    <Timeline
      events={[
        own({
          record: record({ key: "SNTL-21", identifier: "SNTL-21", value }),
        }),
      ]}
    />,
  );

  const heading = screen.getByRole("heading", { level: 3 });
  await expect.element(heading).toBeVisible();
  expect(heading.element().textContent).toBe("SNTL-21");
});

test.each([
  [
    "a page beyond the last",
    75,
    undefined,
    "There are no events on this page.",
  ],
  [
    "a page beyond the last, refined",
    75,
    "filters",
    "There are no events on this page.",
  ],
  ["no events", 0, undefined, "No events."],
  [
    "no events that match the search",
    0,
    "search",
    "No events match the search.",
  ],
  [
    "no events that match the filters",
    0,
    "filters",
    "No events match the filters.",
  ],
] as const)("states the empty state of %s", (_, total, refined, text) => {
  expect(emptyEventsMessage(total, refined)).toBe(text);
});

test("states what a page of events shows, or its empty state", () => {
  const meta = { page: 2, per_page: 50, total: 75 };
  expect(
    eventsResultText({ data: Array.from({ length: 25 }), meta }, undefined),
  ).toBe("51–75 of 75 events");
  expect(
    eventsResultText(
      { data: [{}], meta: { page: 1, per_page: 50, total: 1 } },
      undefined,
    ),
  ).toBe("1 event");
  expect(
    eventsResultText(
      { data: [], meta: { page: 1, per_page: 50, total: 0 } },
      "search",
    ),
  ).toBe("No events match the search.");
  expect(
    eventsResultText(
      { data: [], meta: { page: 3, per_page: 50, total: 75 } },
      "search",
    ),
  ).toBe("There are no events on this page.");
});
