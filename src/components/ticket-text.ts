import type {
  CVEDetail,
  CVESummary,
  TicketDetail,
  TicketSummary,
} from "../api/generated/model";
import { COUNT } from "./count";
import { characters } from "./search-combobox";

// The text that represents a Ticket (docs/design-system.md, Ticket Title):
// the Ticket's own text when it has one, otherwise that of its CVE, if any
// (Sentinel docs/features/tickets/tickets.md, Title and Description,
// Precedence); and the checks of a text that a user writes as the Ticket's
// own, which the forms that write it share, Create Ticket
// (src/routes/tickets/create-ticket.tsx) and Edit title and description
// (src/routes/ticket-overview/edit-text.tsx).

// A Ticket of a list or of its own screen, with the members that name it.
type TitledTicket = Pick<TicketSummary, "title"> & {
  cve: Pick<CVESummary, "title"> | null;
};

// A Ticket of its own screen, with the members that describe it.
type DescribedTicket = Pick<TicketDetail, "description"> & {
  cve: Pick<CVEDetail, "description"> | null;
};

// The title of a Ticket: its own title, otherwise the title of its CVE, or
// null without either.
export function ticketTitle(ticket: TitledTicket): string | null {
  return ticket.title ?? ticket.cve?.title ?? null;
}

// The description of a Ticket: its own description, otherwise the
// description of its CVE, or null without either.
export function ticketDescription(ticket: DescribedTicket): string | null {
  return ticket.description ?? ticket.cve?.description ?? null;
}

// The longest title and description of a Ticket that Sentinel takes, in
// characters, as the pinned OpenAPI document publishes them (Sentinel
// docs/features/tickets/tickets.md, Title and Description, Values; Sentinel
// docs/api-spec.md, Published Input Constraints).
export const LONGEST_TEXT = { title: 256, description: 4096 } as const;

// The members of a Ticket that hold its own text.
export type TicketTextMember = keyof typeof LONGEST_TEXT;

// A text that a user writes as the Ticket's own: undefined when it is empty
// or holds whitespace alone, which Sentinel does not take and which counts as
// no text, and otherwise the text as the user typed it, which Sentinel stores
// without trimming it (Sentinel docs/features/tickets/tickets.md, Title and
// Description, Values).
export function writtenText(value: string): string | undefined {
  return value.trim() === "" ? undefined : value;
}

// The error of a text of the member that is longer than Sentinel takes, such
// as "Enter at most 4,096 characters.", its length counted by code point, as
// Sentinel counts it (docs/behaviors.md, Where Errors Appear), or undefined.
export function textLengthError(
  member: TicketTextMember,
  value: string,
): string | undefined {
  const longest = LONGEST_TEXT[member];
  return characters(value) > longest
    ? `Enter at most ${COUNT.format(longest)} characters.`
    : undefined;
}
