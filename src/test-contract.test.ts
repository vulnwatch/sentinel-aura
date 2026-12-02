import { describe, expect, test } from "vitest";
import { bodyConstraints, queryConstraints } from "./test-contract";

// The input constraints that the pinned OpenAPI document publishes, as the
// unit tests read them to compare them with those that a module copies
// (docs/conventions.md, Tests). The cases name inputs of the pinned document
// whose constraints show each form that the document gives them.

describe("bodyConstraints", () => {
  test("gives the constraints of a member", () => {
    expect(
      bodyConstraints(
        "post",
        "/api/v1/tickets/{ticket_id}/associate-cve",
        "cve_id",
      ),
    ).toEqual({ pattern: "^CVE-[0-9]{4}-[0-9]{4,}$", maxLength: 20 });
  });

  test("gives those of the alternative other than null of a nullable member", () => {
    expect(bodyConstraints("post", "/api/v1/tickets", "title")).toEqual({
      minLength: 1,
      maxLength: 256,
    });
  });

  test("gives those of the schema that a member names", () => {
    expect(
      bodyConstraints("post", "/api/v1/tickets/{ticket_id}/ignore", "reason"),
    ).toEqual({ enum: ["not_shipped", "cve_rejected", "other"] });
  });

  test("gives the format of a member", () => {
    expect(
      bodyConstraints("post", "/api/v1/tickets", "coordinated_release_at"),
    ).toEqual({ format: "date-time" });
  });

  test("gives none for a member without constraints", () => {
    expect(
      bodyConstraints("post", "/api/v1/tickets/{ticket_id}/access", "user"),
    ).toEqual({});
  });

  test.each([
    ["a path", "post", "/api/v1/fictional", "title", "path /api/v1/fictional"],
    [
      "an operation",
      "put",
      "/api/v1/tickets",
      "title",
      "operation PUT /api/v1/tickets",
    ],
    [
      "a body",
      "get",
      "/api/v1/tickets",
      "title",
      "member title of the body of GET /api/v1/tickets",
    ],
    [
      "a member",
      "post",
      "/api/v1/tickets",
      "fictional",
      "member fictional of the body of POST /api/v1/tickets",
    ],
  ])(
    "fails for %s that the document lacks",
    (_, method, path, member, what) => {
      expect(() => bodyConstraints(method, path, member)).toThrow(
        `The pinned OpenAPI document has no ${what}`,
      );
    },
  );
});

describe("queryConstraints", () => {
  test("gives the constraints of a parameter", () => {
    expect(queryConstraints("get", "/api/v1/users", "search")).toEqual({
      minLength: 2,
      maxLength: 500,
    });
  });

  test("gives those of each value of a repeatable parameter", () => {
    expect(queryConstraints("get", "/api/v1/tickets", "priority")).toEqual({
      enum: ["p1", "p2", "p3", "p4", "unresolved"],
      maxLength: 500,
    });
  });

  test("gives those of the schema that a parameter names with those beside it", () => {
    expect(queryConstraints("get", "/api/v1/tickets", "sort_order")).toEqual({
      enum: ["asc", "desc"],
      maxLength: 500,
    });
  });

  test("gives the bounds of a number", () => {
    expect(queryConstraints("get", "/api/v1/tickets", "page")).toEqual({
      minimum: 1,
      maximum: 2_147_483_647,
    });
  });

  test("fails for a parameter that the document lacks", () => {
    expect(() =>
      queryConstraints("get", "/api/v1/tickets", "fictional"),
    ).toThrow(
      "The pinned OpenAPI document has no query parameter fictional of GET /api/v1/tickets",
    );
  });

  test("fails for an operation without parameters", () => {
    expect(() => queryConstraints("get", "/api/v1/users/me", "search")).toThrow(
      "The pinned OpenAPI document has no query parameter search of GET /api/v1/users/me",
    );
  });

  test("fails for a path parameter, which is not a query parameter", () => {
    expect(() =>
      queryConstraints("get", "/api/v1/tickets/{ticket_id}", "ticket_id"),
    ).toThrow(
      "The pinned OpenAPI document has no query parameter ticket_id of GET /api/v1/tickets/{ticket_id}",
    );
  });
});
