import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { pageResultText } from "./count";
import { dayOf, formatTime } from "./date-time";
import { Actor, type UserFields } from "./user";
import { UserLink } from "./user-preview";

// The audit log of one record as a timeline, or the signed-in user's own
// actions on many records (docs/design-system.md, Timelines).

// The empty state of a page of a timeline without events
// (docs/behaviors.md, Empty States): a page beyond the last of the events,
// or no events at all, or none that match what the user refined them with
// (refinedBy).
export function emptyEventsMessage(
  total: number,
  refined: "search" | "filters" | undefined,
): string {
  if (total > 0) {
    return "There are no events on this page.";
  }
  switch (refined) {
    case "search":
      return "No events match the search.";
    case "filters":
      return "No events match the filters.";
    default:
      return "No events.";
  }
}

// What a page of a timeline shows, in words, after another page, search, or
// filter, such as "3 events" or "51–75 of 75 events", or its empty state
// (pageResultText).
export function eventsResultText(
  list: Parameters<typeof pageResultText>[0],
  refined: "search" | "filters" | undefined,
): string {
  return pageResultText(
    list,
    { one: "event", other: "events" },
    emptyEventsMessage(list.meta.total, refined),
  );
}

// The record of an event of a timeline of the signed-in user's own actions,
// under whose heading the consecutive events of the record within a day
// stand.
export interface TimelineRecord {
  // The key of the record, which tells one record from another.
  key: string;
  // Its identifier, a link to its screen, followed by its marks.
  identifier: ReactNode;
  // A value that helps to recognize it, or undefined without one.
  value?: string | null | undefined;
}

export interface TimelineEvent {
  // The key of the event among the events of the timeline.
  id: string;
  // When it happened, a date and time of the API.
  at: string;
  // Its actor, or null for an event without one, which shows as System; in a
  // timeline of the signed-in user's own actions, which names no actor,
  // undefined.
  actor?: UserFields | null | undefined;
  // The icon of its kind.
  icon: LucideIcon;
  // What the actor did, after the actor.
  sentence: ReactNode;
  // A comment of the event that the sentence does not already say, or
  // undefined.
  comment?: string | undefined;
  // Its record, in a timeline of the signed-in user's own actions.
  record?: TimelineRecord | undefined;
}

interface TimelineObjectProps {
  children: ReactNode;
}

// An object of the sentence of an event, such as a package with its track, a
// Product, a reference, or a user, at weight 500, so that the eye finds what
// changed; its values, such as a status, stay at weight 400.
export function TimelineObject({ children }: TimelineObjectProps) {
  return <span className="font-medium">{children}</span>;
}

interface RowProps {
  event: TimelineEvent;
  first: boolean;
  last: boolean;
}

// The line that joins the markers of a day, behind them: the part of a row,
// from the middle of the marker of the first row of the day to the middle of
// the marker of its last row, across the rows between them.
function lineOf(system: boolean, first: boolean, last: boolean): string {
  if (first && last) {
    return "hidden";
  }
  if (first) {
    return `bottom-0 ${system ? "top-4" : "top-5"}`;
  }
  if (last) {
    return `top-0 ${system ? "h-4" : "h-5"}`;
  }
  return "inset-y-0";
}

// An event: its time at the end of a column of 48 px; 12 px later its marker, a
// round box of 24 px with the icon of its kind, hidden from assistive
// technologies, which read the sentence; 12 px later its sentence, which starts
// with its actor, a user who links to the user's page with the preview of the
// user (src/components/user-preview.tsx), or System, and wraps, also within a
// value without a place to break, such as an address, and ends with its comment
// after " · ", in fg-muted. An event without an actor is in text-13 and fg-muted,
// with its marker in border and fg-muted, and 4 px of space above and below it
// rather than 8 px, so that the actions of people stand out from their
// automatic consequences.
function Row({ event, first, last }: RowProps) {
  const system = event.actor === null;
  const Icon = event.icon;
  return (
    <li
      className={`relative flex items-start gap-3 ${system ? "py-1" : "py-2"}`}
    >
      <span
        aria-hidden
        className={`absolute start-[71px] w-0.5 bg-border ${lineOf(system, first, last)}`}
      />
      <span className="w-12 shrink-0 text-end text-13 leading-6 text-fg-muted tabular-nums">
        <time dateTime={formatTime(event.at)}>{formatTime(event.at)}</time>
      </span>
      <span
        aria-hidden
        className={`relative flex size-6 shrink-0 items-center justify-center rounded-full border bg-surface ${system ? "border-border text-fg-muted" : "border-border-strong text-fg"}`}
      >
        <Icon className="size-3.5" />
      </span>
      <p
        className={`min-w-0 leading-6 wrap-anywhere ${system ? "text-13 text-fg-muted" : "text-14 text-fg"}`}
      >
        {event.actor !== undefined && (
          <>
            <span className="font-medium">
              {event.actor === null ? (
                <Actor actor={null} />
              ) : (
                <UserLink user={event.actor} />
              )}
            </span>{" "}
          </>
        )}
        {event.sentence}
        {event.comment !== undefined && (
          <span className="text-fg-muted"> · {event.comment}</span>
        )}
      </p>
    </li>
  );
}

// The consecutive events of a day of one record, or every event of the day
// in a timeline without records.
interface Group {
  // The id of its first event, which tells the group from the others.
  key: string;
  record: TimelineRecord | undefined;
  events: TimelineEvent[];
}

interface Day {
  date: string;
  text: string;
  groups: Group[];
}

// The events grouped by the day of their date in the time zone of the
// browser, in their order, and within a day by each run of consecutive
// events of one record.
function daysOf(events: readonly TimelineEvent[]): Day[] {
  const days: Day[] = [];
  for (const event of events) {
    const { date, text } = dayOf(event.at);
    let day = days.at(-1);
    if (day?.date !== date) {
      day = { date, text, groups: [] };
      days.push(day);
    }
    const group = day.groups.at(-1);
    if (group !== undefined && group.record?.key === event.record?.key) {
      group.events.push(event);
    } else {
      day.groups.push({ key: event.id, record: event.record, events: [event] });
    }
  }
  return days;
}

interface EventListProps {
  events: readonly TimelineEvent[];
}

// The events of a group, a list joined by a vertical line of 2 px in border
// behind their markers.
function EventList({ events }: EventListProps) {
  return (
    <ol className="mt-1">
      {events.map((event, index) => (
        <Row
          key={event.id}
          event={event}
          first={index === 0}
          last={index === events.length - 1}
        />
      ))}
    </ol>
  );
}

interface RecordGroupProps {
  record: TimelineRecord;
  events: readonly TimelineEvent[];
  first: boolean;
}

// The events of a run of one record, under a level-three heading at the
// start of the timeline that names the record: its identifier, a link at
// weight 500 in text-14 followed by its marks, and 8 px later the value that
// helps to recognize it, in text-13, fg-muted; 4 px below the heading of the
// day, or 12 px below the events of the group before.
function RecordGroup({ record, events, first }: RecordGroupProps) {
  return (
    <div className={first ? "mt-1" : "mt-3"}>
      <h3 className="flex flex-wrap items-baseline gap-x-2 text-14 font-medium wrap-anywhere">
        <span>{record.identifier}</span>
        {record.value !== undefined && record.value !== null && (
          <span className="text-13 font-normal text-fg-muted">
            {record.value}
          </span>
        )}
      </h3>
      <EventList events={events} />
    </div>
  );
}

interface TimelineProps {
  // The events, newest first.
  events: readonly TimelineEvent[];
}

// The events grouped by day: each day a level-two heading in text-13, weight
// 600, fg-muted, with the day of the week, 16 px below the events of the day
// before, and its events a list 4 px below it, or, in a timeline of the
// signed-in user's own actions, the groups of its records.
export function Timeline({ events }: TimelineProps) {
  return (
    <div className="flex flex-col gap-4">
      {daysOf(events).map((day) => (
        <div key={day.date}>
          <h2 className="text-13 font-semibold text-fg-muted">
            <time dateTime={day.date}>{day.text}</time>
          </h2>
          {day.groups.map((group, index) =>
            group.record === undefined ? (
              <EventList key={group.key} events={group.events} />
            ) : (
              <RecordGroup
                key={group.key}
                record={group.record}
                events={group.events}
                first={index === 0}
              />
            ),
          )}
        </div>
      ))}
    </div>
  );
}
