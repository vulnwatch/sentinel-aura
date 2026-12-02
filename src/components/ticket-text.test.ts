import { expect, test } from "vitest";
import { bodyConstraints } from "../test-contract";
import {
  LONGEST_TEXT,
  textLengthError,
  ticketDescription,
  ticketTitle,
  writtenText,
} from "./ticket-text";

// The text that represents a Ticket (docs/design-system.md, Ticket Title;
// Sentinel docs/features/tickets/tickets.md, Title and Description,
// Precedence): its own text when it has one, otherwise that of its CVE; and
// the checks of a text that a user writes as the Ticket's own.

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

test.each([
  ["an empty text", ""],
  ["spaces", "   "],
  ["tabs and line breaks", "\t\n\r\n"],
  ["a no-break space and an ideographic space", "\u00a0\u3000"],
])("takes %s as no text", (_, value) => {
  expect(writtenText(value)).toBeUndefined();
});

test("keeps a text as typed, with its surrounding whitespace, which Sentinel stores without trimming it", () => {
  expect(writtenText(" A fictional title\n")).toBe(" A fictional title\n");
});

test.each([
  ["a title of 256 characters", "title", "a".repeat(256), undefined],
  [
    "a title of 257 characters",
    "title",
    "a".repeat(257),
    "Enter at most 256 characters.",
  ],
  [
    "a title of 256 emoji, of two UTF-16 code units each",
    "title",
    "😀".repeat(256),
    undefined,
  ],
  [
    "a title of 257 emoji",
    "title",
    "😀".repeat(257),
    "Enter at most 256 characters.",
  ],
  [
    "a description of 4,096 characters",
    "description",
    "a".repeat(4096),
    undefined,
  ],
  [
    "a description of 4,097 characters",
    "description",
    "a".repeat(4097),
    "Enter at most 4,096 characters.",
  ],
  ["a description of 4,096 emoji", "description", "😀".repeat(4096), undefined],
] as const)(
  "checks the length of %s by code point, as Sentinel counts it",
  (_, member, value, error) => {
    expect(textLengthError(member, value)).toBe(error);
  },
);

// Compared with what the pinned OpenAPI document publishes, so that a change
// of it fails here (docs/conventions.md, Tests). A form sends no empty text,
// which writtenText takes as no text, so a text that it sends has at least 1
// character.
test.each([
  ["Create Ticket", "post", "/api/v1/tickets"],
  ["Update Ticket", "patch", "/api/v1/tickets/{ticket_id}"],
] as const)(
  "checks what %s publishes for the title and the description",
  (_, method, path) => {
    for (const member of ["title", "description"] as const) {
      expect(bodyConstraints(method, path, member)).toEqual({
        minLength: 1,
        maxLength: LONGEST_TEXT[member],
      });
    }
  },
);
