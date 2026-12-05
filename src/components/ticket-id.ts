// The canonical identity of a Ticket, SNTL-{n} with n at most the largest
// positive INTEGER of PostgreSQL (Sentinel docs/api-spec.md, Ticket
// Identifier Resolution).
const TICKET_ID = /^SNTL-[1-9][0-9]*$/;
const LARGEST_TICKET_NUMBER = 2_147_483_647;

// Whether an identifier has the form that the contract declares, such as
// that of a path, or of a Ticket that a response names, which a link to its
// screen takes: any other, such as SNTL-0042, sntl-42, or a UUID, is
// malformed, and the Ticket screen shows Not found without a request
// (docs/behaviors.md, Missing and Inaccessible Records).
export function isTicketId(value: string): boolean {
  return (
    TICKET_ID.test(value) &&
    Number(value.slice("SNTL-".length)) <= LARGEST_TICKET_NUMBER
  );
}
