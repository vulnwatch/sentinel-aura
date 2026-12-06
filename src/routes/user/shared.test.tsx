import {
  QueryClient,
  QueryClientProvider,
  QueryObserver,
} from "@tanstack/react-query";
import { afterEach, describe, expect, test } from "vitest";
import { cleanup, renderHook } from "vitest-browser-react";
import {
  eligibilityName,
  MANUAL_ORIGIN,
  originName,
  profileRecord,
  typeName,
  useReadAfterUserChange,
} from "./shared";

// What the tab Profile of the page of a user and the actions of the
// administration of a user share (src/routes/user/shared.ts;
// docs/screens/user.md, Profile; Actions): the names of the values of the
// complete profile, the record that the outcome of a change names, and the
// reads after a change.

describe("originName", () => {
  test("names the origin of a role that an administrator assigned Manual", () => {
    expect(MANUAL_ORIGIN).toBe("_manual");
    expect(originName("_manual")).toBe("Manual");
  });

  test.each(["SecurityTeam", "O SUSE Security", "Manual", "_manual_group"])(
    "names the external group %j that grants a role",
    (group) => {
      expect(originName(group)).toBe(`External group ${group}`);
    },
  );
});

describe("typeName", () => {
  test.each([
    ["local", "Local"],
    ["external", "External"],
    ["fictional_source", "fictional_source"],
  ])("names the type %s %j", (source, name) => {
    expect(typeName(source)).toBe(name);
  });
});

describe("eligibilityName", () => {
  test.each([
    ["all", "Every Ticket"],
    ["non_confidential", "Tickets that aren't confidential"],
    ["none", "No Ticket"],
    ["fictional_eligibility", "fictional_eligibility"],
  ])("says for %s %j", (eligibility, words) => {
    expect(eligibilityName(eligibility)).toBe(words);
  });

  test("looks a value up only among those that the pinned contract lists", () => {
    expect(eligibilityName("toString")).toBe("toString");
    expect(typeName("constructor")).toBe("constructor");
  });
});

describe("profileRecord", () => {
  test("names the user by the name that it is given, and leads to their Profile by their username", () => {
    expect(profileRecord("Ana Garcia", "agarcia")).toEqual({
      name: "Ana Garcia",
      href: {
        to: "/users/$username/profile",
        params: { username: "agarcia" },
      },
    });
  });
});

describe("useReadAfterUserChange", () => {
  afterEach(async () => {
    await cleanup();
  });

  // The reads that the cache holds, by name and key, of every kind: the
  // signed-in user and their own records, users and identity events,
  // Tickets, and other records, which show a user as a user reference, or
  // show none; and a read whose key does not start with the path of a
  // request.
  const READS = {
    me: ["/api/v1/users/me"],
    myTicketEvents: ["/api/v1/users/me/tickets/audit-log", { page: 1 }],
    myIdentityEvents: ["/api/v1/users/me/audit-log", { page: 1 }],
    user: ["/api/v1/users/agarcia"],
    users: ["/api/v1/users", { search: "ana" }],
    profile: ["/api/v1/admin/users/00000000-0000-0000-0000-000000000005"],
    adminUsers: ["/api/v1/admin/users", { page: 1 }],
    identityEvents: ["/api/v1/admin/identity/audit-log", { page: 1 }],
    tickets: ["/api/v1/tickets", { page: 1 }],
    ticket: ["/api/v1/tickets/SNTL-12"],
    ticketEvents: ["/api/v1/tickets/SNTL-12/audit-log", { page: 1 }],
    apiKeys: ["/api/v1/api-keys", { page: 1 }],
    adminApiKeys: ["/api/v1/admin/api-keys", { page: 1 }],
    cve: ["/api/v1/cves/CVE-2099-0001"],
    other: [{ scope: "fictional" }, "/api/v1/users"],
  } as const;

  test("leaves every read of the cache to be read again after a change, whatever its key", async () => {
    const client = new QueryClient();
    for (const key of Object.values(READS)) {
      client.setQueryData(key, {});
    }
    const { result } = await renderHook(() => useReadAfterUserChange(), {
      wrapper: ({ children }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    });

    result.current();

    await expect
      .poll(() =>
        Object.entries(READS)
          .filter(
            ([, key]) => client.getQueryState(key)?.isInvalidated === true,
          )
          .map(([name]) => name),
      )
      .toEqual(Object.keys(READS));
  });

  test.each([
    ["that a popover reads as it opens", { refetchOnWindowFocus: false }],
    ["whose result depends only on what it sends", { staleTime: Infinity }],
  ])(
    "leaves a read %s as it is, while a screen shows it, and every other read to be read again",
    async (_, options) => {
      const client = new QueryClient();
      const once = ["/api/v1/users/agarcia"] as const;
      const shown = ["/api/v1/tickets", { page: 1 }] as const;
      client.setQueryData(once, {});
      client.setQueryData(shown, {});
      const onceObserver = new QueryObserver(client, {
        queryKey: once,
        queryFn: () => ({}),
        enabled: false,
        ...options,
      });
      const shownObserver = new QueryObserver(client, {
        queryKey: shown,
        queryFn: () => ({}),
        enabled: false,
      });
      const unsubscribe = [
        onceObserver.subscribe(() => undefined),
        shownObserver.subscribe(() => undefined),
      ];
      const { result } = await renderHook(() => useReadAfterUserChange(), {
        wrapper: ({ children }) => (
          <QueryClientProvider client={client}>{children}</QueryClientProvider>
        ),
      });

      result.current();

      await expect
        .poll(() => client.getQueryState(shown)?.isInvalidated)
        .toBe(true);
      expect(client.getQueryState(once)?.isInvalidated).toBe(false);
      for (const each of unsubscribe) {
        each();
      }
    },
  );
});
