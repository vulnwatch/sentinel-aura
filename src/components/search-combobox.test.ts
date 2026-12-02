import { expect, test } from "vitest";
import { SEARCH_MAX_LENGTH } from "../search-params";
import { queryConstraints } from "../test-contract";
import { characters, SEARCH_MIN_LENGTH } from "./search-combobox";

// The limits of the terms that the combobox searches, compared with those
// that the pinned OpenAPI document publishes for each search that it sends,
// so that a change of them fails here (docs/conventions.md, Tests); and the
// length of a text as Sentinel counts it. The combobox itself is tested
// through the fields that use it.

test("searches the user directory with a term as long as it takes", () => {
  expect(queryConstraints("get", "/api/v1/users", "search")).toEqual({
    minLength: SEARCH_MIN_LENGTH,
    maxLength: SEARCH_MAX_LENGTH,
  });
});

test.each([
  ["the names of maintained packages", "/api/v1/maintained-packages"],
  ["the Tickets", "/api/v1/tickets"],
])("searches %s with a term of at most the length of the field", (_, path) => {
  expect(queryConstraints("get", path, "search")).toEqual({
    maxLength: SEARCH_MAX_LENGTH,
  });
});

test.each([
  ["a text of the Basic Multilingual Plane", "café", 4],
  ["a character outside it, two units of a string", "𝔽ictional", 9],
  ["an empty text", "", 0],
])("counts %s by code point", (_, text, count) => {
  expect(characters(text)).toBe(count);
});
