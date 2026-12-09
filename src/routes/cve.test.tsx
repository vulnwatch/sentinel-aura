import type { QueryClient } from "@tanstack/react-query";
import { createMemoryHistory } from "@tanstack/react-router";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { page } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import "../styles.css";
import { App } from "../app";
import type { CVEResourceDetailResponse } from "../api/generated/model";
import { createQueryClient } from "../query-client";
import { createAppRouter } from "../router";
import {
  actorsResponse,
  cvssResponse,
  errorResponse,
  FICTIONAL_USER,
  fictionalCve,
  fictionalTicketDetail,
  jsonResponse,
  sourcesResponse,
  stubApi,
  ticketPage,
  ticketResponse,
  urlOf,
} from "../test-api";
import { nextFrames } from "../test-frames";
import { cveIdOfAddress } from "./cve";

// The address of a CVE (docs/screen-map.md, Contract URLs), which leads to
// the Ticket screen of its Ticket (src/routes/ticket.test.tsx).

const ME = "/api/v1/users/me";
const CVE = "/api/v1/cves/CVE-2099-0012";
const TICKET = "/api/v1/tickets/SNTL-12";

let client: QueryClient;

beforeEach(async () => {
  client = createQueryClient();
  // The delay between attempts is TanStack Query's; the tests remove it.
  client.setDefaultOptions({
    queries: { ...client.getDefaultOptions().queries, retryDelay: 0 },
  });
  await page.viewport(1280, 800);
});

afterEach(async () => {
  // Before the responses go, so that the screen of the test reads nothing
  // more.
  await cleanup();
  client.clear();
  vi.restoreAllMocks();
  document.title = "Sentinel";
  await page.viewport(414, 896);
});

// Get CVE's response for CVE-2099-0012 with the Ticket, by default SNTL-12.
function cveResponse(
  ticket: CVEResourceDetailResponse["data"]["ticket"] = {
    ticket_id: "SNTL-12",
    is_confidential: false,
  },
): Response {
  const body: CVEResourceDetailResponse = {
    data: { ...fictionalCve(), ticket },
  };
  return jsonResponse(200, body);
}

// Answers the read of the signed-in user, Get CVE with the response, by
// default CVE-2099-0012 of SNTL-12, and the reads of the Ticket screen of
// SNTL-12, and returns the spy, whose calls name the requests.
function stubCve(
  respond: () => Response | Promise<Response> = () => cveResponse(),
) {
  return stubApi((request) => {
    if (request.path === ME) {
      return jsonResponse(200, FICTIONAL_USER);
    }
    if (request.path === CVE) {
      return respond();
    }
    if (request.path === TICKET) {
      return ticketResponse(fictionalTicketDetail());
    }
    if (request.path === `${TICKET}/actors`) {
      return actorsResponse([]);
    }
    if (request.path === "/api/v1/tickets") {
      return ticketPage([]);
    }
    if (request.path === `${CVE}/cvss`) {
      return cvssResponse();
    }
    if (request.path === `${CVE}/sources`) {
      return sourcesResponse();
    }
    return errorResponse(404, "RESOURCE_NOT_FOUND");
  });
}

async function renderApp(path: string) {
  const router = createAppRouter({
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  // Every address that the history shows, in their order.
  const shown: string[] = [];
  router.history.subscribe(() => {
    shown.push(router.history.location.href);
  });
  const screen = await render(<App router={router} queryClient={client} />);
  return { router, screen, shown };
}

type Screen = Awaited<ReturnType<typeof renderApp>>["screen"];

function heading(screen: Screen, name: string) {
  return screen.getByRole("heading", { level: 1, name, exact: true });
}

// The paths of the requests to the API, other than the read of the signed-in
// user.
function requestsOf(spy: ReturnType<typeof stubApi>): string[] {
  return spy.mock.calls
    .map(([input]) => urlOf(input).pathname)
    .filter((path) => path !== ME);
}

// A response that the test gives when it chooses.
function later() {
  let resolve!: (response: Response) => void;
  const promise = new Promise<Response>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

function sidebarOf(screen: Screen) {
  return screen.getByRole("navigation", { name: "Main" });
}

// The entries of the sidebar marked as current.
function currentEntries(screen: Screen): (string | null)[] {
  return [
    ...sidebarOf(screen).element().querySelectorAll('[aria-current="page"]'),
  ].map((entry) => entry.textContent);
}

describe("the CVE ID of the address", () => {
  test.each([
    ["a CVE ID", "CVE-2099-0012", "CVE-2099-0012"],
    [
      "a CVE ID with its prefix in lower case",
      "cve-2099-0012",
      "CVE-2099-0012",
    ],
    [
      "a CVE ID with its prefix in mixed case",
      "Cve-2099-0012",
      "CVE-2099-0012",
    ],
    [
      "a CVE ID of 20 characters",
      "CVE-2099-12345678901",
      "CVE-2099-12345678901",
    ],
  ])("is the CVE ID of %s, in capitals", (_, address, cveId) => {
    expect(cveIdOfAddress(address)).toBe(cveId);
  });

  test.each([
    ["a CVE ID of 21 characters", "CVE-2099-123456789012"],
    ["a year of two digits", "CVE-99-0012"],
    ["a number of three digits", "CVE-2099-012"],
    ["a suffix", "CVE-2099-0012a"],
    ["surrounding whitespace", " CVE-2099-0012"],
    ["another separator", "CVE_2099_0012"],
    ["the identifier of a Ticket", "SNTL-12"],
  ])("is undefined for %s", (_, address) => {
    expect(cveIdOfAddress(address)).toBeUndefined();
  });
});

describe("the address of a CVE", () => {
  test.each([
    ["a year of two digits", "CVE-99-0012"],
    ["an encoded slash", "CVE-2099-0012%2Fx"],
    ["a path under the address", "CVE-2099-0012/fictional"],
    ["the identifier of a Ticket", "SNTL-12"],
  ])("shows Not found for %s, without a request", async (_, address) => {
    const spy = stubCve();

    const { screen } = await renderApp(`/cves/${address}`);

    await expect.element(heading(screen, "Not found")).toBeVisible();
    expect(document.title).toBe("Not found – Sentinel");
    expect(requestsOf(spy)).toEqual([]);
  });

  test("names the screen Ticket while it reads the CVE, without tabs and with no entry of the sidebar current, then shows the Ticket in place of the address, with Tickets current", async () => {
    const response = later();
    const spy = stubCve(() => response.promise);

    const { router, screen } = await renderApp("/cves/CVE-2099-0012");

    await expect.element(heading(screen, "Ticket")).toBeVisible();
    expect(document.title).toBe("Ticket – Sentinel");
    await expect
      .element(
        screen.getByRole("main").getByRole("progressbar", { name: "Loading" }),
      )
      .toBeVisible();
    await expect.element(screen.getByRole("tab")).not.toBeInTheDocument();
    expect(currentEntries(screen)).toEqual([]);

    response.resolve(cveResponse());

    await expect.element(heading(screen, "SNTL-12")).toBeVisible();
    expect(router.state.location.href).toBe("/tickets/SNTL-12");
    expect(router.history.length).toBe(1);
    expect(requestsOf(spy)[0]).toBe(CVE);
    expect(currentEntries(screen)).toEqual(["Tickets"]);
  });

  test("reads the CVE of an address with its prefix in lower case in capitals", async () => {
    const spy = stubCve();

    const { router, screen } = await renderApp("/cves/cve-2099-0012");

    await expect.element(heading(screen, "SNTL-12")).toBeVisible();
    expect(requestsOf(spy)[0]).toBe(CVE);
    expect(router.state.location.href).toBe("/tickets/SNTL-12");
  });

  test("leads to the Ticket with the search parameters and the anchor of the address, which the Ticket screen then removes where it does not accept them", async () => {
    stubCve();

    const { router, screen, shown } = await renderApp(
      "/cves/CVE-2099-0012?view=new#details",
    );

    await expect.element(heading(screen, "SNTL-12")).toBeVisible();
    expect(shown).toContain("/tickets/SNTL-12?view=new#details");
    expect(router.state.location.href).toBe("/tickets/SNTL-12#details");
    expect(router.history.length).toBe(1);
  });

  test.each([
    [
      "a CVE that does not exist or that the user cannot see",
      () => errorResponse(404, "CVE_NOT_FOUND"),
    ],
    ["a CVE without a Ticket", () => cveResponse(null)],
    [
      "a CVE whose Ticket has no identifier of the form that the contract declares",
      () => cveResponse({ ticket_id: "sntl-12", is_confidential: false }),
    ],
  ])("shows Not found for %s, and stays at the address", async (_, respond) => {
    const spy = stubCve(respond);

    const { router, screen } = await renderApp("/cves/CVE-2099-0012");

    await expect.element(heading(screen, "Not found")).toBeVisible();
    await expect
      .element(
        screen.getByText(
          "This page doesn't exist, or you don't have access to it.",
        ),
      )
      .toBeVisible();
    await expect
      .element(screen.getByRole("link", { name: "Go to the start page" }))
      .toBeVisible();
    expect(document.title).toBe("Not found – Sentinel");
    await nextFrames();
    expect(router.state.location.href).toBe("/cves/CVE-2099-0012");
    expect(requestsOf(spy)).toEqual([CVE]);
  });

  test("shows the failure of the read in place of the screen, with Try again after a 5xx, which reads the CVE again", async () => {
    let failing = true;
    stubCve(() =>
      failing ? errorResponse(503, "SERVICE_UNAVAILABLE") : cveResponse(),
    );

    const { router, screen } = await renderApp("/cves/CVE-2099-0012");

    await expect
      .element(heading(screen, "This page couldn't be loaded"))
      .toBeVisible();
    await expect
      .element(
        screen.getByText(
          "Sentinel isn't available right now. Try again later.",
        ),
      )
      .toBeVisible();
    failing = false;
    await screen.getByRole("button", { name: "Try again" }).click();

    await expect.element(heading(screen, "SNTL-12")).toBeVisible();
    expect(router.state.location.href).toBe("/tickets/SNTL-12");
  });

  test.each([
    ["a 403", 403, "No access", "You don't have permission to view this page."],
    [
      "a status that the contract does not list for Get CVE",
      418,
      "This page couldn't be loaded",
      "Sentinel didn't accept this request.",
    ],
  ])(
    "shows %s in place of the screen, with the link to the landing",
    async (_, status, name, message) => {
      stubCve(() => errorResponse(status, "FICTIONAL_CODE"));

      const { screen } = await renderApp("/cves/CVE-2099-0012");

      await expect.element(heading(screen, name)).toBeVisible();
      await expect.element(screen.getByText(message)).toBeVisible();
      await expect
        .element(screen.getByRole("link", { name: "Go to the start page" }))
        .toBeVisible();
    },
  );

  test("leaves the focus where the browser starts it as the page loads at the address and leads to the Ticket", async () => {
    stubCve();

    const { router, screen } = await renderApp("/cves/CVE-2099-0012");

    await expect.element(heading(screen, "SNTL-12")).toBeVisible();
    await expect
      .poll(() => router.state.resolvedLocation?.href)
      .toBe("/tickets/SNTL-12");
    await nextFrames();
    expect(document.activeElement).toBe(document.body);
  });

  test("moves the focus to the heading Ticket when another screen opens the address, and keeps it on the heading of the Ticket screen, without moving it again", async () => {
    const cve = later();
    const ticket = later();
    stubApi((request) => {
      if (request.path === ME) {
        return jsonResponse(200, FICTIONAL_USER);
      }
      if (request.path === CVE) {
        return cve.promise;
      }
      if (request.path === TICKET) {
        return ticket.promise;
      }
      return errorResponse(404, "RESOURCE_NOT_FOUND");
    });
    const { router, screen } = await renderApp("/fictional/path");
    await expect.element(heading(screen, "Not found")).toBeVisible();

    router.history.push("/cves/CVE-2099-0012");

    await expect.element(heading(screen, "Ticket")).toHaveFocus();
    cve.resolve(cveResponse());
    await expect
      .poll(() => router.state.resolvedLocation?.href)
      .toBe("/tickets/SNTL-12");
    await expect
      .element(screen.getByRole("tab", { name: "Overview" }))
      .toBeVisible();
    await expect.element(heading(screen, "Ticket")).toHaveFocus();
    ticket.resolve(ticketResponse(fictionalTicketDetail()));
    await expect.element(heading(screen, "SNTL-12")).toHaveFocus();
    expect(router.history.length).toBe(2);
  });

  test("moves the focus to the heading of the Ticket screen when another screen opens the address of a CVE that the UI has read, which leads to the Ticket at once", async () => {
    stubCve();
    const { router, screen } = await renderApp("/cves/CVE-2099-0012");
    await expect.element(heading(screen, "SNTL-12")).toBeVisible();
    await expect
      .poll(() => router.state.resolvedLocation?.href)
      .toBe("/tickets/SNTL-12");
    router.history.push("/fictional/path");
    await expect.element(heading(screen, "Not found")).toHaveFocus();
    // The user clicks the text of the screen, which takes the focus from the
    // heading, which no longer holds it as the screen changes.
    await screen
      .getByText("This page doesn't exist, or you don't have access to it.")
      .click();
    await expect.element(heading(screen, "Not found")).not.toHaveFocus();

    router.history.push("/cves/CVE-2099-0012");

    await expect.element(heading(screen, "SNTL-12")).toHaveFocus();
    expect(router.state.location.href).toBe("/tickets/SNTL-12");
    expect(router.history.length).toBe(3);
  });
});
