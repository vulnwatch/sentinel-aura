import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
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

  // The reads that the cache holds, by name and key: the signed-in user; the
  // directory entry of a user, and a list of users, such as that of a picker;
  // the complete profile of a user and the list of the administration of
  // users; the identity events of the signed-in user and of a user, and the
  // signed-in user's actions on Tickets; the
  // Ticket list, a Ticket, and its audit log; and reads of other records,
  // which no change of a user affects, one of them with a key that does not
  // start with the path of its request.
  const READS = {
    me: ["/api/v1/users/me"],
    user: ["/api/v1/users/agarcia"],
    // A user whose username starts with me, which is not the signed-in user.
    userMe: ["/api/v1/users/melissa"],
    users: ["/api/v1/users", { search: "ana" }],
    profile: ["/api/v1/admin/users/00000000-0000-0000-0000-000000000005"],
    adminUsers: ["/api/v1/admin/users", { page: 1 }],
    myIdentityEvents: ["/api/v1/users/me/audit-log", { page: 1 }],
    // The signed-in user's own actions on Tickets, which no change of a user
    // affects.
    myTicketEvents: ["/api/v1/users/me/tickets/audit-log", { page: 1 }],
    identityEvents: ["/api/v1/admin/identity/audit-log", { page: 1 }],
    tickets: ["/api/v1/tickets", { page: 1 }],
    ticket: ["/api/v1/tickets/SNTL-12"],
    ticketEvents: ["/api/v1/tickets/SNTL-12/audit-log", { page: 1 }],
    apiKeys: ["/api/v1/api-keys", { page: 1 }],
    adminApiKeys: ["/api/v1/admin/api-keys", { page: 1 }],
    cve: ["/api/v1/cves/CVE-2099-0001"],
    // A read whose key does not start with the path of a request.
    other: [{ scope: "fictional" }, "/api/v1/users"],
  } as const;

  // The reads of users and of identity events, which every change reads
  // again.
  const OF_USERS = [
    "user",
    "userMe",
    "users",
    "profile",
    "adminUsers",
    "myIdentityEvents",
    "identityEvents",
  ];
  const OF_TICKETS = ["tickets", "ticket", "ticketEvents"];

  test.each<[string, boolean, boolean, string[]]>([
    [
      "of another user that can unassign no Ticket, the reads of users and of identity events",
      false,
      false,
      OF_USERS,
    ],
    [
      "of the signed-in user, the signed-in user too",
      true,
      false,
      ["me", ...OF_USERS],
    ],
    [
      "that can unassign the user from Tickets, the Tickets too",
      false,
      true,
      [...OF_USERS, ...OF_TICKETS],
    ],
    [
      "of the signed-in user that can unassign them from Tickets, all of them",
      true,
      true,
      ["me", ...OF_USERS, ...OF_TICKETS],
    ],
  ])(
    "leaves to be read again after a change %s",
    async (_, own, unassigns, invalidated) => {
      const client = new QueryClient();
      for (const key of Object.values(READS)) {
        client.setQueryData(key, {});
      }
      const { result } = await renderHook(() => useReadAfterUserChange(own), {
        wrapper: ({ children }) => (
          <QueryClientProvider client={client}>{children}</QueryClientProvider>
        ),
      });

      result.current(unassigns);

      await expect
        .poll(() =>
          Object.entries(READS)
            .filter(
              ([, key]) => client.getQueryState(key)?.isInvalidated === true,
            )
            .map(([name]) => name),
        )
        .toEqual(
          Object.keys(READS).filter((name) => invalidated.includes(name)),
        );
    },
  );
});
