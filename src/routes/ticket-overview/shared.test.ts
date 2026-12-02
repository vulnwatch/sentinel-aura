import { expect, test } from "vitest";
import { queryConstraints } from "../../test-contract";
import { duplicatesOf } from "./shared";

// What the parts of Overview share, compared with what the pinned OpenAPI
// document publishes, so that a change of it fails here
// (docs/conventions.md, Tests). The rest of the module is tested through the
// parts that use it.

test("reads the duplicates of a Ticket in the largest page that List Tickets publishes", () => {
  expect(queryConstraints("get", "/api/v1/tickets", "per_page")).toEqual({
    minimum: 1,
    maximum: duplicatesOf("SNTL-42").per_page,
  });
});
