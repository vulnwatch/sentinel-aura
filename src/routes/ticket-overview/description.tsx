import type { TicketDetail } from "../../api/generated/model";
import { AbsentValue } from "../../components/absent-value";
import { ClampedText } from "../../components/clamped-text";
import { Part } from "../../components/detail-screen";
import { ticketDescription, ticketTitle } from "../../components/ticket-text";
import { DESCRIPTION_ANCHOR } from "./shared";

// The title and the description of the Ticket, the first part of the main
// column of Overview (src/routes/ticket-overview.tsx).

interface DescriptionPartProps {
  ticket: TicketDetail;
}

// The text that represents the Ticket: its own title and description,
// otherwise those of its CVE (docs/design-system.md, Ticket Title; Sentinel
// docs/features/tickets/tickets.md, Title and Description, Precedence). The
// title is the level-two heading of the part, which breaks a word longer than
// its place anywhere, since the heading shares a row with what follows it,
// or "No title" in fg-muted without one; below it the description, as plain
// text cut to its first four lines with Show more (docs/design-system.md,
// Main Content), or "No description." in fg-muted without one.
export function DescriptionPart({ ticket }: DescriptionPartProps) {
  const title = ticketTitle(ticket);
  const description = ticketDescription(ticket);
  return (
    <Part
      id={DESCRIPTION_ANCHOR}
      heading={
        title === null ? (
          <AbsentValue name="No title" />
        ) : (
          <span className="block max-w-180 wrap-anywhere">{title}</span>
        )
      }
    >
      {description === null ? (
        <p className="text-fg-muted">No description.</p>
      ) : (
        <ClampedText>{description}</ClampedText>
      )}
    </Part>
  );
}
