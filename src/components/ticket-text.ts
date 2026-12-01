import type {
  CVEDetail,
  CVESummary,
  TicketDetail,
  TicketSummary,
} from "../api/generated/model";

// The text that represents a Ticket (docs/design-system.md, Ticket Title):
// the Ticket's own text when it has one, otherwise that of its CVE, if any
// (Sentinel docs/features/tickets/tickets.md, Title and Description,
// Precedence).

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
