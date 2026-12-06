import { describe, expect, test } from "vitest";
import { COUNT, counted, pageResultText } from "./count";

// A count as the UI writes it (docs/behaviors.md, Wording, Style).

const TICKETS = { one: "Ticket", other: "Tickets" };

test.each([
  [0, "0"],
  [42, "42"],
  [1250, "1,250"],
  [2_147_483_647, "2,147,483,647"],
])("writes %i with its thousands grouped with commas, as %j", (value, text) => {
  expect(COUNT.format(value)).toBe(text);
});

test("names one value in the singular", () => {
  expect(counted(1, TICKETS)).toBe("1 Ticket");
});

test.each([
  [0, "0 Tickets"],
  [2, "2 Tickets"],
  [1250, "1,250 Tickets"],
])("names %i values in the plural, as %j", (count, text) => {
  expect(counted(count, TICKETS)).toBe(text);
});

describe("pageResultText", () => {
  const page = (
    count: number,
    {
      page,
      per_page,
      total,
    }: { page: number; per_page: number; total: number },
  ) => ({
    data: Array.from({ length: count }),
    meta: { page, per_page, total },
  });

  test("states the empty state of a page without records", () => {
    expect(
      pageResultText(
        page(0, { page: 3, per_page: 20, total: 25 }),
        TICKETS,
        "There are no Tickets on this page.",
      ),
    ).toBe("There are no Tickets on this page.");
  });

  test.each([
    [1, "1 Ticket"],
    [20, "20 Tickets"],
  ])(
    "counts the %i records of a list that takes one page, as %j",
    (total, text) => {
      expect(
        pageResultText(
          page(total, { page: 1, per_page: 20, total }),
          TICKETS,
          "",
        ),
      ).toBe(text);
    },
  );

  test.each([
    [1, 20, "1–20 of 1,250 Tickets"],
    [2, 20, "21–40 of 1,250 Tickets"],
    [63, 10, "1,241–1,250 of 1,250 Tickets"],
  ])(
    "states the range of page %i, with %i records, of a list that takes more than one, as %j",
    (current, count, text) => {
      expect(
        pageResultText(
          page(count, { page: current, per_page: 20, total: 1250 }),
          TICKETS,
          "",
        ),
      ).toBe(text);
    },
  );
});
