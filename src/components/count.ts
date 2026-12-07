import type { PaginationMeta } from "../api/generated/model";

// A count as the UI writes it (docs/behaviors.md, Wording, Style): its
// thousands grouped with commas, such as "1,250", and the noun that follows
// it in the singular or the plural, such as "1 Ticket" and "2 Tickets".

// The format of a count.
export const COUNT = new Intl.NumberFormat("en-US");

// What a value is, in the singular and the plural, such as "package" and
// "packages".
export interface Noun {
  one: string;
  other: string;
}

// A number of values with their noun, such as "1 package" or "1,250
// packages".
export function counted(count: number, { one, other }: Noun): string {
  return `${COUNT.format(count)} ${count === 1 ? one : other}`;
}

// A page of a list as Sentinel returns it: its records and its pagination
// (Sentinel docs/api-spec.md, Response Format; Pagination).
interface ListPage {
  data: readonly unknown[];
  meta: PaginationMeta;
}

// What a page of a list shows, in words, which assistive technologies
// announce after another page, view, search, filter, or sorting
// (docs/behaviors.md, Accessibility, Focus after a navigation): the number
// of its records with their noun, such as "3 events", with the range of the
// page when they take more than one, such as "51–75 of 75 events", or, for a
// page without records, its empty state.
export function pageResultText(
  { data, meta }: ListPage,
  noun: Noun,
  empty: string,
): string {
  if (data.length === 0) {
    return empty;
  }
  if (meta.total <= meta.per_page) {
    return counted(meta.total, noun);
  }
  const first = (meta.page - 1) * meta.per_page + 1;
  const last = first + data.length - 1;
  return `${COUNT.format(first)}–${COUNT.format(last)} of ${COUNT.format(meta.total)} ${noun.other}`;
}
