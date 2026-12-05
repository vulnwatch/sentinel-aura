// A date and time of the API (docs/behaviors.md, Dates and Times, Display).

// The parts of a date and time in the time zone of the browser: the English
// abbreviations of the months, such as Sep, which the British English format
// writes Sept, and the 24-hour clock with two digits, 00 to 23.
const PARTS = new Intl.DateTimeFormat("en-US", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

// A date and time of the API, which Sentinel sends in UTC, in the time zone
// of the browser, as 9 Oct 2026, 14:05: the day without a leading zero, the
// abbreviation of the month, the year, and the time on the 24-hour clock,
// without the time zone. A value that is not a date and time shows as
// received.
export function formatDateTime(value: string): string {
  const instant = Date.parse(value);
  if (Number.isNaN(instant)) {
    return value;
  }
  return formatParts(PARTS, instant);
}

// The same parts in UTC.
const UTC_PARTS = new Intl.DateTimeFormat("en-US", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  timeZone: "UTC",
});

// An instant, in milliseconds since the epoch, as a date and time in UTC,
// such as 9 Oct 2026, 12:05, which a date and time field shows beside the
// value that the user enters in the time zone of the browser
// (docs/behaviors.md, Dates and Times, Input).
export function formatUtcDateTime(instant: number): string {
  return formatParts(UTC_PARTS, instant);
}

function formatParts(format: Intl.DateTimeFormat, instant: number): string {
  const parts = new Map(
    format.formatToParts(instant).map((part) => [part.type, part.value]),
  );
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.get(type) ?? "";
  return `${part("day")} ${part("month")} ${part("year")}, ${part("hour")}:${part("minute")}`;
}

const ZONE_NAME = new Intl.DateTimeFormat("en-US", { timeZoneName: "long" });

// The name of the time zone of the browser at an instant, in milliseconds
// since the epoch, such as Central European Standard Time, or Central
// European Summer Time at an instant of the summer, as a date and time field
// names it (docs/behaviors.md, Dates and Times, Input).
export function timeZoneName(instant: number): string {
  return (
    ZONE_NAME.formatToParts(instant).find(
      (part) => part.type === "timeZoneName",
    )?.value ?? Intl.DateTimeFormat().resolvedOptions().timeZone
  );
}

// The time alone of a date and time of the API, in the time zone of the
// browser, as 14:05, for records grouped by the day of their date
// (docs/behaviors.md, Dates and Times, Display). A value that is not a date
// and time shows as received.
export function formatTime(value: string): string {
  const instant = Date.parse(value);
  if (Number.isNaN(instant)) {
    return value;
  }
  const parts = new Map(
    PARTS.formatToParts(instant).map((part) => [part.type, part.value]),
  );
  return `${parts.get("hour") ?? ""}:${parts.get("minute") ?? ""}`;
}

// The name of the day of the week of a date and time, in the time zone of the
// browser, such as Friday.
const WEEKDAY = new Intl.DateTimeFormat("en-US", { weekday: "long" });

// The day of a date and time of the API in the time zone of the browser: its
// date, such as 2026-10-09, which names the day as a time element does, and
// its text, with the day of the week, as Friday, 9 Oct 2026, which the
// heading of a group of records of the day shows (docs/behaviors.md, Dates
// and Times, Display). A value that is not a date and time is a day of its
// own, named as received.
export function dayOf(value: string): { date: string; text: string } {
  const instant = Date.parse(value);
  if (Number.isNaN(instant)) {
    return { date: value, text: value };
  }
  const local = new Date(instant);
  const date = [
    String(local.getFullYear()).padStart(4, "0"),
    String(local.getMonth() + 1).padStart(2, "0"),
    String(local.getDate()).padStart(2, "0"),
  ].join("-");
  const day = formatDateTime(value).split(",")[0] ?? value;
  return { date, text: `${WEEKDAY.format(local)}, ${day}` };
}

// The parts of a date without a time, read in UTC, so that the date shows as
// the API returns it, whatever the time zone of the browser.
const DATE_PARTS = new Intl.DateTimeFormat("en-US", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

// A date without a time of the API, such as 2026-10-09, as 9 Oct 2026: the
// day without a leading zero, the abbreviation of the month, and the year, as
// the API returns it, without a conversion between time zones
// (docs/behaviors.md, Dates and Times, Display). A value that is not such a
// date shows as received.
export function formatDate(value: string): string {
  const match = /^(?<year>\d{4})-(?<month>\d{2})-(?<day>\d{2})$/.exec(value);
  if (match?.groups === undefined) {
    return value;
  }
  const year = Number(match.groups.year);
  const month = Number(match.groups.month);
  const day = Number(match.groups.day);
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  // A day or a month out of range, such as 2026-02-30, which the date would
  // carry over into the next month.
  if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    return value;
  }
  const parts = new Map(
    DATE_PARTS.formatToParts(date).map((part) => [part.type, part.value]),
  );
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.get(type) ?? "";
  return `${part("day")} ${part("month")} ${part("year")}`;
}

interface DateTimeProps {
  // A date and time of the API, in UTC.
  value: string;
}

// A date and time of the API, in the time zone of the browser
// (formatDateTime), with tabular figures, so that dates align in a column
// (docs/design-system.md, Type Scale).
export function DateTime({ value }: DateTimeProps) {
  return (
    <time dateTime={value} className="tabular-nums">
      {formatDateTime(value)}
    </time>
  );
}

interface CalendarDateProps {
  // A date without a time of the API, such as 2026-10-09.
  value: string;
}

// A date without a time of the API, as the API returns it (formatDate), with
// tabular figures.
export function CalendarDate({ value }: CalendarDateProps) {
  return (
    <time dateTime={value} className="tabular-nums">
      {formatDate(value)}
    </time>
  );
}
