import { describe, expect, test } from "vitest";
import { z } from "zod";
import {
  FIRST_PERIOD_DAY,
  LAST_PAGE,
  parseSearch,
  periodDateParam,
  sameSearch,
  SEARCH_MAX_LENGTH,
  searchRedirect,
  searchTermParam,
  stringifySearch,
  userIdParam,
  valueListParam,
  wholeNumberParam,
  withoutFirstPageOrInvertedPeriod,
} from "./search-params";
import { queryConstraints } from "./test-contract";

// How the router reads and writes the search parameters of a URL, and the
// schemas of the parameters that a route accepts (docs/conventions.md,
// Routes; docs/behaviors.md, Invalid Search Parameters).

describe("parseSearch", () => {
  test("reads each value as its text", () => {
    expect(parseSearch("?page=2&search=42")).toEqual({
      page: "2",
      search: "42",
    });
  });

  test("never reads a value as JSON", () => {
    expect(parseSearch("?search=%2242%22&overdue=true")).toEqual({
      search: '"42"',
      overdue: "true",
    });
  });

  test("reads a parameter given more than once as its values, in their order", () => {
    expect(
      parseSearch("?status=new&view=all&status=analysis&status=analysis"),
    ).toEqual({ status: ["new", "analysis", "analysis"], view: "all" });
  });

  test("reads the parameters with or without the leading question mark", () => {
    expect(parseSearch("view=new&page=2")).toEqual({ view: "new", page: "2" });
  });

  test("decodes a plus as a space and percent-encoded characters", () => {
    expect(parseSearch("?search=fictional+curl%26openssl%2F%C3%A9")).toEqual({
      search: "fictional curl&openssl/é",
    });
  });

  test("reads an empty value as an empty text", () => {
    expect(parseSearch("?search=")).toEqual({ search: "" });
  });

  test.each(["", "?"])("reads no parameters from %j", (searchStr) => {
    expect(parseSearch(searchStr)).toEqual({});
  });

  test("reads a parameter named __proto__ as a parameter like any other, without changing the prototype", () => {
    const search = parseSearch("?__proto__=fictional&view=new");

    expect(Object.entries(search)).toEqual([
      ["__proto__", "fictional"],
      ["view", "new"],
    ]);
    expect(Object.hasOwn(search, "__proto__")).toBe(true);
    expect(Object.getPrototypeOf(search)).toBe(Object.prototype);
  });
});

describe("stringifySearch", () => {
  test("writes text as it is, and numbers and booleans as their text", () => {
    expect(
      stringifySearch({ view: "new", page: 2, ratio: 0.5, overdue: true }),
    ).toBe("?view=new&page=2&ratio=0.5&overdue=true");
    expect(stringifySearch({ archived: false })).toBe("?archived=false");
  });

  test("writes a parameter with several values once for each, in their order", () => {
    expect(
      stringifySearch({ status: ["new", "analysis"], page: 3, severity: [] }),
    ).toBe("?status=new&status=analysis&page=3");
  });

  test("writes no value that a URL does not give", () => {
    expect(
      stringifySearch({
        missing: undefined,
        empty: null,
        nan: Number.NaN,
        infinite: Number.POSITIVE_INFINITY,
        record: { view: "new" },
        status: [undefined, "new", null, { view: "new" }, "analysis"],
        view: "all",
      }),
    ).toBe("?status=new&status=analysis&view=all");
  });

  test.each([
    ["no parameters", {}],
    ["parameters without a value that a URL gives", { page: undefined }],
  ])("writes nothing for %s", (_, search) => {
    expect(stringifySearch(search)).toBe("");
  });

  test("encodes spaces and special characters as the browser's URLSearchParams do", () => {
    expect(stringifySearch({ search: "fictional curl&openssl=1/é?" })).toBe(
      "?search=fictional+curl%26openssl%3D1%2F%C3%A9%3F",
    );
    expect(stringifySearch({ "fictional key": "" })).toBe("?fictional+key=");
  });

  test("writes what parseSearch reads back", () => {
    const search = {
      view: "all",
      search: 'fictional "curl" & openssl',
      status: ["new", "analysis"],
      page: "2",
    };

    expect(parseSearch(stringifySearch(search))).toEqual(search);
    expect(
      stringifySearch(parseSearch("?status=new&status=analysis&page=2")),
    ).toBe("?status=new&status=analysis&page=2");
  });
});

describe("sameSearch", () => {
  test("holds for the same parameters given in another order", () => {
    expect(
      sameSearch(
        { view: "new", status: ["new", "analysis"], page: "2" },
        { page: "2", status: ["new", "analysis"], view: "new" },
      ),
    ).toBe(true);
  });

  test("holds for a value as its text and as a number", () => {
    expect(sameSearch({ page: "2" }, { page: 2 })).toBe(true);
  });

  test("ignores parameters without a value", () => {
    expect(
      sameSearch({ page: "2", search: undefined }, { page: "2", view: null }),
    ).toBe(true);
  });

  test.each([
    [
      "the values of a parameter in another order",
      { status: ["new", "analysis"] },
      { status: ["analysis", "new"] },
    ],
    ["another value", { page: "2" }, { page: "3" }],
    ["another parameter", { page: "2" }, { view: "2" }],
    ["one more value", { status: "new" }, { status: ["new", "analysis"] }],
  ])("fails for %s", (_, first, second) => {
    expect(sameSearch(first, second)).toBe(false);
  });
});

describe("wholeNumberParam", () => {
  const schema = z.object({ page: wholeNumberParam(100) });

  test.each([
    ["1", 1],
    ["42", 42],
    ["100", 100],
    [7, 7],
  ])("accepts %j as %i", (value, page) => {
    expect(schema.parse({ page: value })).toEqual({ page });
  });

  test.each([
    ["zero", "0"],
    ["a leading zero", "01"],
    ["a negative number", "-1"],
    ["a sign", "+1"],
    ["a fraction", "1.5"],
    ["an exponent", "1e2"],
    ["surrounding whitespace", " 2"],
    ["a word", "two"],
    ["an empty text", ""],
    ["a value above the maximum", "101"],
    ["a number above the maximum", 101],
    ["a number that is not whole", 1.5],
    ["a number below one", 0],
    ["a value given more than once", ["2", "3"]],
    ["a value given once in a list", ["2"]],
    ["no value", undefined],
  ])("reads %s as absent", (_, value) => {
    expect(schema.parse({ page: value }).page).toBeUndefined();
  });

  test("reads a missing parameter as absent", () => {
    expect(schema.parse({}).page).toBeUndefined();
  });
});

describe("valueListParam", () => {
  const schema = z.object({
    status: valueListParam(["new", "analysis", "resolved"]),
  });

  test("reads a single value as a list of it", () => {
    expect(schema.parse({ status: "analysis" })).toEqual({
      status: ["analysis"],
    });
  });

  test("keeps the known values once each, in the order of the known ones", () => {
    expect(
      schema.parse({
        status: ["resolved", "fictional", "new", "resolved", "new"],
      }),
    ).toEqual({ status: ["new", "resolved"] });
  });

  test("ignores the values that are not text", () => {
    expect(
      schema.parse({ status: [1, null, { status: "new" }, "analysis"] }),
    ).toEqual({ status: ["analysis"] });
  });

  test.each([
    ["an unknown value", "fictional"],
    ["unknown values", ["fictional", "NEW"]],
    ["an empty list", []],
    ["no value", undefined],
  ])("reads %s as absent", (_, value) => {
    expect(schema.parse({ status: value }).status).toBeUndefined();
  });

  test("reads a missing parameter as absent", () => {
    expect(schema.parse({}).status).toBeUndefined();
  });
});

describe("userIdParam", () => {
  const schema = z.object({ assignee: userIdParam("none") });

  test.each([
    ["the keyword", "none", "none"],
    [
      "the id of a user",
      "0000000a-0000-0000-0000-00000000000b",
      "0000000a-0000-0000-0000-00000000000b",
    ],
    [
      "the id of a user in upper case, in lower case",
      "0000000A-0000-0000-0000-00000000000B",
      "0000000a-0000-0000-0000-00000000000b",
    ],
  ])("reads %s", (_, value, read) => {
    expect(schema.parse({ assignee: value }).assignee).toBe(read);
  });

  test.each([
    ["a username", "asmith"],
    ["the keyword in another letter case", "NONE"],
    ["another keyword", "system"],
    [
      "an id with a character that is not hexadecimal",
      "0000000g-0000-0000-0000-00000000000b",
    ],
    ["an id without its hyphens", "0000000a00000000000000000000000b"],
    ["a repeated value", ["none", "none"]],
    ["no value", undefined],
  ])("reads %s as absent", (_, value) => {
    expect(schema.parse({ assignee: value }).assignee).toBeUndefined();
  });
});

describe("periodDateParam", () => {
  const schema = z.object({ from: periodDateParam });

  test.each([
    ["its first day, 1 Jan 1970", "1970-01-01"],
    ["a day", "2026-11-08"],
    ["the last day that a date field takes, 30 Dec 9999", "9999-12-30"],
  ])("reads %s", (_, value) => {
    expect(schema.parse({ from: value }).from).toBe(value);
  });

  test.each([
    ["the day before its first day", "1969-12-31"],
    ["the day after the last day that a date field takes", "9999-12-31"],
    ["a day that does not exist", "2026-02-30"],
  ])("reads %s as absent", (_, value) => {
    expect(schema.parse({ from: value }).from).toBeUndefined();
  });

  test("starts on 1 Jan 1970", () => {
    expect(FIRST_PERIOD_DAY).toBe("1970-01-01");
  });
});

describe("withoutFirstPageOrInvertedPeriod", () => {
  test("removes the first page, which is the default of a list", () => {
    expect(
      withoutFirstPageOrInvertedPeriod({ kind: ["status"], page: 1 }),
    ).toStrictEqual({
      kind: ["status"],
      from: undefined,
      to: undefined,
      page: undefined,
    });
  });

  test("keeps another page, and a period whose start comes before its end or on it", () => {
    expect(
      withoutFirstPageOrInvertedPeriod({
        from: "2026-11-08",
        to: "2026-11-08",
        page: 2,
      }),
    ).toStrictEqual({ from: "2026-11-08", to: "2026-11-08", page: 2 });
    expect(
      withoutFirstPageOrInvertedPeriod({
        from: "2026-11-01",
        to: "2026-11-08",
      }),
    ).toStrictEqual({ from: "2026-11-01", to: "2026-11-08", page: undefined });
  });

  test("removes both ends of a period whose start follows its end, and keeps the other parameters", () => {
    expect(
      withoutFirstPageOrInvertedPeriod({
        search: "openssl",
        from: "2026-11-09",
        to: "2026-11-08",
        page: 3,
      }),
    ).toStrictEqual({
      search: "openssl",
      from: undefined,
      to: undefined,
      page: 3,
    });
  });
});

describe("searchRedirect", () => {
  // A schema of a list with a page and a search term, which leaves out the
  // first page, as a route's schema leaves out a default.
  const schema = z
    .object({ page: wholeNumberParam(100), search: searchTermParam })
    .transform((search) => ({
      ...search,
      page: search.page === 1 ? undefined : search.page,
    }));

  test.each([
    ["no parameters", {}],
    ["the parameters that the schema gives", { page: "2", search: "curl" }],
    ["the same parameters in another order", { search: "curl", page: "2" }],
  ])("leads nowhere from a URL with %s", (_, search) => {
    expect(searchRedirect(schema, { search, hash: "" })).toBeUndefined();
  });

  test.each([
    ["a parameter that the schema does not declare", { page: "2", view: "x" }],
    ["a value that the schema does not accept", { page: "0", search: "curl" }],
    [
      "a value in another form than the schema's",
      { page: "2", search: " curl " },
    ],
    ["a parameter that names the default", { page: "1", search: "curl" }],
  ])(
    "leads from a URL with %s to the parameters that the schema gives, in place of the URL, keeping the anchor",
    (_, search) => {
      expect(searchRedirect(schema, { search, hash: "packages" })).toEqual({
        search: schema.parse(search),
        hash: "packages",
        replace: true,
      });
    },
  );

  test("leads to the parameters that the schema gives", () => {
    expect(
      searchRedirect(schema, {
        search: { page: "1", search: " curl ", view: "x" },
        hash: "",
      })?.search,
    ).toEqual({ page: undefined, search: "curl" });
  });
});

// The limits of the parameters that the lists send, compared with those that
// the pinned OpenAPI document publishes, so that a change of them fails here
// (docs/conventions.md, Tests). The pages of a list start at 1.
describe("the published limits of the parameters of a list", () => {
  test.each([
    ["the Ticket list", "/api/v1/tickets"],
    ["the audit log of a Ticket", "/api/v1/tickets/{ticket_id}/audit-log"],
  ])("are those of %s", (_, path) => {
    expect(queryConstraints("get", path, "search")).toEqual({
      maxLength: SEARCH_MAX_LENGTH,
    });
    expect(queryConstraints("get", path, "page")).toEqual({
      minimum: 1,
      maximum: LAST_PAGE,
    });
  });
});
