import { expect, test } from "vitest";
import { SEARCH_MAX_LENGTH } from "../search-params";
import { queryConstraints } from "../test-contract";
import { characters, SEARCH_MIN_LENGTH } from "./search-combobox";

// The limits of the terms that the combobox searches, compared with those
// that the pinned OpenAPI document publishes for the searches whose limits
// it holds, the user directory and the assignees of the Tickets included, so that a change of them fails here (docs/conventions.md,
// Tests): src/search-params.test.ts compares the search of the Tickets with
// SEARCH_MAX_LENGTH; and the length of a text as Sentinel counts it. The
// combobox itself is tested through the fields that use it.

test("searches the user directory with a term as long as it takes", () => {
  expect(queryConstraints("get", "/api/v1/users", "search")).toEqual({
    minLength: SEARCH_MIN_LENGTH,
    maxLength: SEARCH_MAX_LENGTH,
  });
});

test("searches the assignees of the Tickets with a term as long as it takes", () => {
  expect(
    queryConstraints("get", "/api/v1/tickets/assignees", "search"),
  ).toEqual({
    minLength: SEARCH_MIN_LENGTH,
    maxLength: SEARCH_MAX_LENGTH,
  });
});

test("searches the names of maintained packages with a term of at most the length of the field", () => {
  expect(
    queryConstraints("get", "/api/v1/maintained-packages", "search"),
  ).toEqual({
    maxLength: SEARCH_MAX_LENGTH,
  });
});

// A character outside the Basic Multilingual Plane takes two UTF-16 code
// units of a string of JavaScript, and Sentinel counts it as one.
test("counts a text by code point, as Sentinel counts it", () => {
  expect(characters("𝔽ictional")).toBe(9);
});
