import { expect, test } from "vitest";
import { ticketDescription, ticketTitle } from "./ticket-text";

// The text that represents a Ticket (docs/design-system.md, Ticket Title;
// Sentinel docs/features/tickets/tickets.md, Title and Description,
// Precedence): its own text when it has one, otherwise that of its CVE.

const OWN_TITLE = "Fictional heap overflow in fictional-lz4";
const CVE_TITLE = "Fictional flaw CVE-2099-0012";
const OWN_DESCRIPTION =
  "Reported on a fictional upstream issue tracker before any CVE was requested.";
const CVE_DESCRIPTION = "A fictional description of CVE-2099-0012.";

test.each([
  [
    "its own title over that of its CVE",
    OWN_TITLE,
    { title: CVE_TITLE },
    OWN_TITLE,
  ],
  ["its own title without a CVE", OWN_TITLE, null, OWN_TITLE],
  [
    "the title of its CVE without its own",
    null,
    { title: CVE_TITLE },
    CVE_TITLE,
  ],
  [
    "no title without its own and with a CVE without one",
    null,
    { title: null },
    null,
  ],
  ["no title without its own and without a CVE", null, null, null],
])("names a Ticket by %s", (_, title, cve, expected) => {
  expect(ticketTitle({ title, cve })).toBe(expected);
});

test.each([
  [
    "its own description over that of its CVE",
    OWN_DESCRIPTION,
    { description: CVE_DESCRIPTION },
    OWN_DESCRIPTION,
  ],
  ["its own description without a CVE", OWN_DESCRIPTION, null, OWN_DESCRIPTION],
  [
    "the description of its CVE without its own",
    null,
    { description: CVE_DESCRIPTION },
    CVE_DESCRIPTION,
  ],
  [
    "no description without its own and with a CVE without one",
    null,
    { description: null },
    null,
  ],
  ["no description without its own and without a CVE", null, null, null],
])("describes a Ticket by %s", (_, description, cve, expected) => {
  expect(ticketDescription({ description, cve })).toBe(expected);
});
