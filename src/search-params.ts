import { z } from "zod";
import { LAST_DAY } from "./components/date-field";

// How the router reads and writes the search parameters of a URL
// (docs/conventions.md, Routes): as the browser's URLSearchParams do, each
// value as its text, and a parameter with several values given once for each,
// such as status=new&status=analysis, never as JSON. A URL then stays readable
// in a bookmark or a shared link, and a filter with several values reads as
// Sentinel's repeatable filters do (Sentinel docs/api-spec.md, Enum Filter
// Validation).

// The search parameters of a URL as the router reads them: the text of the
// value of each, or the texts of its values when the URL gives it more than
// once. A route's schema reads its parameters from them.
export type SearchParams = Record<string, string | string[]>;

function valueOf(values: string[]): string | string[] {
  const [only, ...others] = values;
  return only !== undefined && others.length === 0 ? only : values;
}

// Reads the search parameters of a URL, such as "?view=new&page=2". A
// parameter named after a member of an object's prototype, such as
// __proto__, is a parameter like any other.
export function parseSearch(searchStr: string): SearchParams {
  const values = new Map<string, string[]>();
  for (const [key, value] of new URLSearchParams(searchStr)) {
    const given = values.get(key);
    if (given === undefined) {
      values.set(key, [value]);
    } else {
      given.push(value);
    }
  }
  return Object.fromEntries(
    [...values].map(([key, given]) => [key, valueOf(given)]),
  );
}

// The text of a value of a search parameter, or undefined for a value that a
// URL does not write, such as undefined.
function textOf(value: unknown): string | undefined {
  if (typeof value === "string") {
    return value;
  }
  if (
    (typeof value === "number" && Number.isFinite(value)) ||
    typeof value === "boolean"
  ) {
    return String(value);
  }
  return undefined;
}

// Writes search parameters as a URL gives them, such as "?view=new&page=2",
// or "" without any: a parameter with several values once for each, in their
// order, and none that is undefined.
export function stringifySearch(search: Record<string, unknown>): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(search)) {
    const values: unknown[] = Array.isArray(value) ? value : [value];
    for (const item of values) {
      const text = textOf(item);
      if (text !== undefined) {
        params.append(key, text);
      }
    }
  }
  const text = params.toString();
  return text === "" ? "" : `?${text}`;
}

function canonicalSearch(search: Record<string, unknown>): string {
  const params = new URLSearchParams(stringifySearch(search));
  params.sort();
  return params.toString();
}

// Whether two searches give a URL the same parameters with the same values,
// in the same order for each parameter, whichever parameter comes first and
// whether a value is its text or a number, such as page "2" in a URL and 2
// in a route's schema.
export function sameSearch(
  first: Record<string, unknown>,
  second: Record<string, unknown>,
): boolean {
  return canonicalSearch(first) === canonicalSearch(second);
}

// The redirect options of a route's beforeLoad for a URL whose search
// parameters are not those that the route's schema gives them: a parameter
// or a value that the schema does not accept, a value in another form than
// the schema's, or a parameter that names the screen's default
// (docs/conventions.md, Routes; docs/behaviors.md, Invalid Search
// Parameters). They lead to the parameters that the schema gives, keeping
// the anchor, in place of the URL in the browser history
// (docs/screen-map.md, Browser History), or are undefined when the URL gives
// those parameters already. The router's search of the route also passes on
// every parameter of the URL that the schema does not declare, and gives
// every value as text, such as a page, which the schema reads as a number,
// so the schema reads the URL itself, and the two compare as the URLs that
// they give. The route names its own path and parameters in its redirect,
// which the route tree types.
export function searchRedirect<T extends Record<string, unknown>>(
  schema: { parse: (search: unknown) => T },
  location: { search: Record<string, unknown>; hash: string },
): { search: T; hash: string; replace: true } | undefined {
  const accepted = schema.parse(location.search);
  return sameSearch(location.search, accepted)
    ? undefined
    : { search: accepted, hash: location.hash, replace: true };
}

// The number of a whole-number parameter, as a URL writes it: digits without
// a sign or a leading zero. Any other text stays as it is, so that the
// schema does not accept it.
function wholeNumberOf(value: unknown): unknown {
  return typeof value === "string" && /^[1-9][0-9]*$/.test(value)
    ? Number(value)
    : value;
}

// A search parameter whose value is a whole number from 1 to max, such as the
// page of a list: any other value counts as absent (docs/behaviors.md,
// Invalid Search Parameters). A link gives it as a number.
export function wholeNumberParam(max: number) {
  return z
    .preprocess(
      (value: number | undefined) => wholeNumberOf(value),
      z.int().min(1).max(max).optional(),
    )
    .catch(undefined);
}

// The values that the parameter gives among the known ones, once each, in the
// order of the known ones, or undefined when it gives none of them.
function knownValuesOf(
  known: readonly string[],
  value: unknown,
): string[] | undefined {
  const given: unknown[] = Array.isArray(value) ? value : [value];
  const kept = known.filter((item) => given.includes(item));
  return kept.length === 0 ? undefined : kept;
}

// A search parameter with one or more of the known values, such as the
// statuses of a filter of a list, given once for each value. It keeps the
// values that it knows, once each and in their order, which makes one URL of
// each set of values, and drops the others (docs/behaviors.md, Invalid Search
// Parameters). A link gives its values as an array.
export function valueListParam<const T extends readonly [string, ...string[]]>(
  known: T,
) {
  return z
    .preprocess(
      (value: T[number][] | undefined) => knownValuesOf(known, value),
      z.array(z.enum(known)).optional(),
    )
    .catch(undefined);
}

// The year, the month, and the day of a date such as 2026-11-08, or
// undefined for another value.
function dateParts(value: string) {
  const groups = /^(?<year>\d{4})-(?<month>\d{2})-(?<day>\d{2})$/.exec(
    value,
  )?.groups;
  if (groups === undefined) {
    return undefined;
  }
  return {
    year: Number(groups.year),
    month: Number(groups.month),
    day: Number(groups.day),
  };
}

// Whether a value is a date of the calendar, such as 2026-11-08, from first
// to last, two such dates.
function isDateWithin(value: string, first: string, last: string): boolean {
  const parts = dateParts(value);
  if (parts === undefined) {
    return false;
  }
  const { year, month, day } = parts;
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  return (
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day &&
    value >= first &&
    value <= last
  );
}

// A search parameter whose value is a date, such as 2026-11-08, from first to
// last, such as an end of a period: any other value counts as absent
// (docs/behaviors.md, Invalid Search Parameters), and so does the parameter
// given more than once.
export function dateParam(first: string, last: string) {
  return z
    .string()
    .refine((value) => isDateWithin(value, first, last))
    .optional()
    .catch(undefined);
}

// The first day of a period in a URL, such as that of a timeline, and the
// first day that its fields take where the screen knows no later one.
export const FIRST_PERIOD_DAY = "1970-01-01";

// A search parameter that is a date of a period, from its first day to the
// last day that a date field takes (docs/behaviors.md, Dates and Times,
// Input).
export const periodDateParam = dateParam(FIRST_PERIOD_DAY, LAST_DAY.toString());

// The search parameters of a list with a period and pages, as a schema's
// transform gives them: without the first page, which is the list's default,
// and without a period whose start follows its end (docs/behaviors.md,
// Invalid Search Parameters).
export function withoutFirstPageOrInvertedPeriod<
  T extends {
    from?: string | undefined;
    to?: string | undefined;
    page?: number | undefined;
  },
>(search: T): T {
  const inverted =
    search.from !== undefined &&
    search.to !== undefined &&
    search.from > search.to;
  return {
    ...search,
    from: inverted ? undefined : search.from,
    to: inverted ? undefined : search.to,
    page: search.page === 1 ? undefined : search.page,
  };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// A search parameter that names a user by their id, a UUID, in lower case,
// never by the username, which can change (Sentinel docs/api-spec.md, User
// Identifier Resolution), or a keyword that names no user, such as system
// for the actor of an event or none for a Ticket without an assignee. Any
// other value counts as absent (docs/behaviors.md, Invalid Search
// Parameters), and so does the parameter given more than once.
export function userIdParam(keyword: string) {
  return z
    .string()
    .refine((value) => value === keyword || UUID.test(value))
    .transform((value) => value.toLowerCase())
    .optional()
    .catch(undefined);
}

// The last page of a list that Sentinel accepts (Sentinel docs/api-spec.md,
// Pagination), as the pinned OpenAPI document publishes it.
export const LAST_PAGE = 2_147_483_647;

// The longest value of a string query parameter that Sentinel accepts, such
// as a search term, as the pinned OpenAPI document publishes it (Sentinel
// docs/api-spec.md, Query Parameter Length Limit).
export const SEARCH_MAX_LENGTH = 500;

// The search term of a list, without its surrounding whitespace: at most the
// length that Sentinel accepts and without U+0000, which Sentinel rejects
// (Sentinel docs/api-spec.md, Query Parameter Length Limit; Inadmissible
// Characters in Request Input). An empty term counts as absent.
export const searchTermParam = z
  .string()
  .trim()
  .max(SEARCH_MAX_LENGTH)
  .refine((term) => !term.includes("\u0000"))
  .transform((term) => (term === "" ? undefined : term))
  .optional()
  .catch(undefined);
