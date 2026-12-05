import {
  CircleQuestionMark,
  CircleUserRound,
  IdCard,
  KeyRound,
  ShieldUser,
  type LucideIcon,
} from "lucide-react";
import type { ReactNode } from "react";
import type {
  AdminIdentityAuditEventData,
  SelfIdentityAuditEventData,
  SelfIdentityAuditEventTypeValue,
} from "../../api/generated/model";
import type { FilterOption } from "../../components/filters";
import { TimelineObject, type TimelineEvent } from "../../components/timeline";
import { roleName } from "../../components/user";

// The events of the tab Identity audit log of the page of a user
// (src/routes/user-identity-audit-log.tsx; docs/screens/user.md, Identity
// audit log): the kinds that group their types, with their icons, and the
// sentence of each type (Sentinel docs/features/identity/identity-audit-log.md,
// IdentityAuditEventType Enum; detail JSONB Schema Contract).

// An identity event, as List My Identity Audit Events and List Identity Audit
// Events return it.
export type IdentityEvent =
  SelfIdentityAuditEventData | AdminIdentityAuditEventData;

// --------------------------------------------------------------------------
// The kinds.

// The values of the kind search parameter, in the order of the filter.
export const KIND_IDS = ["account", "roles", "profile", "api-keys"] as const;

type KindId = (typeof KIND_IDS)[number];

interface Kind {
  id: KindId;
  label: string;
  icon: LucideIcon;
  // The event types that the kind sends, those that the log of one user
  // holds (Sentinel docs/features/identity/identity-audit-log.md, List My
  // Identity Audit Events).
  types: readonly SelfIdentityAuditEventTypeValue[];
}

// The kinds of event, each a group of event types with its icon
// (docs/design-system.md, Icons by Need).
export const KINDS = [
  {
    id: "account",
    label: "Account",
    icon: CircleUserRound,
    types: [
      "user_created",
      "user_deactivated",
      "user_reactivated",
      "password_reset",
    ],
  },
  {
    id: "roles",
    label: "Roles",
    icon: ShieldUser,
    types: ["role_added", "role_removed"],
  },
  {
    id: "profile",
    label: "Profile",
    icon: IdCard,
    types: [
      "username_changed",
      "email_changed",
      "full_name_changed",
      "bot_changed",
      "manager_changed",
    ],
  },
  {
    id: "api-keys",
    label: "API keys",
    icon: KeyRound,
    types: ["api_key_created", "api_key_revoked"],
  },
] as const satisfies readonly Kind[];

// The event types that the kinds of the URL send.
export function typesOf(kinds: readonly KindId[] | undefined) {
  return kinds?.flatMap(
    (id) => KINDS.find((kind) => kind.id === id)?.types ?? [],
  );
}

// The kind of an event type, or undefined for an event type that the log of
// a user does not hold: one that the pinned contract does not list, or an
// event of a role mapping, which affects no single user (Sentinel
// docs/features/identity/identity-audit-log.md, List My Identity Audit
// Events), and which shows as one of a type that it does not list
// (docs/screens/user.md, Identity audit log).
function kindOf(type: string) {
  return KINDS.find((kind) => (kind.types as readonly string[]).includes(type));
}

export const KIND_OPTIONS: readonly FilterOption<KindId>[] = KINDS.map(
  (kind) => ({
    value: kind.id,
    label: (
      <span className="inline-flex items-center gap-1.5">
        <kind.icon aria-hidden className="size-3.5 text-fg-muted" />
        {kind.label}
      </span>
    ),
  }),
);

// --------------------------------------------------------------------------
// The sentences.

// A text field of detail, or undefined.
function textIn(detail: IdentityEvent["detail"], key: string) {
  const value = detail?.[key];
  return typeof value === "string" ? value : undefined;
}

// A username that the event recorded, at weight 500, without a link: it can
// now belong to another user or to none, as in the Audit log of a Ticket
// (docs/screens/ticket.md, Audit log).
function Username({ name }: { name: string }) {
  return <TimelineObject>@{name}</TimelineObject>;
}

function Role({ value }: { value: string }) {
  return <TimelineObject>{roleName(value)}</TimelineObject>;
}

function quoted(value: string): string {
  return `“${value}”`;
}

// The reason of a revocation of the API keys of a user who is deactivated
// (same Sentinel section, detail JSONB Schema Contract).
const DEACTIVATION = "user_deactivated";

// The reason that Sentinel records for every deactivation through the API,
// which says no more than the sentence of its actor (Sentinel
// docs/features/identity/user-management.md, Deactivate User), so that it
// does not follow it, as a comment that only repeats its sentence does not
// (docs/design-system.md, Timelines).
const API_DEACTIVATION = "deactivated by admin via API";

interface Sentence {
  sentence: ReactNode;
  // A comment of the event that the sentence does not say, or undefined.
  comment?: string | undefined;
}

// The sentence of a change of a value from one form to another, such as a
// username, given how each form shows: "set" without an earlier value,
// "removed" without a new one, and "changed" otherwise.
function change(
  field: string,
  before: string | null,
  after: string | null,
  show: (value: string) => ReactNode,
): ReactNode {
  if (before === null && after === null) {
    return <>changed the {field}</>;
  }
  if (before === null) {
    return (
      <>
        set the {field} to {show(after ?? "")}
      </>
    );
  }
  if (after === null) {
    return (
      <>
        removed the {field} {show(before)}
      </>
    );
  }
  return (
    <>
      changed the {field} from {show(before)} to {show(after)}
    </>
  );
}

// The sentence of the bot marker, "true" or "false"; another value as
// received.
function botChange(before: string | null, after: string | null): ReactNode {
  if (after === "true") {
    return <>marked the account as a bot account</>;
  }
  if (after === "false") {
    return <>marked the account as not a bot account</>;
  }
  return change("bot marker", before, after, (value) => value);
}

// What the actor of an event did, by its type, without the source of an
// external sync; an event type that the pinned contract does not list shows
// its type as received, and none of its values (docs/behaviors.md, Unknown
// Values).
function sentenceOf(event: IdentityEvent): Sentence {
  const { old_value: before, new_value: after, detail } = event;
  // The event type as received, which can be one that the pinned contract
  // does not list.
  const type: string = event.event_type;
  switch (type) {
    case "user_created":
      return {
        sentence:
          after === null ? (
            <>created the account</>
          ) : (
            <>
              created the account <Username name={after} />
            </>
          ),
      };
    case "user_deactivated": {
      const reason = textIn(detail, "reason");
      return {
        sentence: <>deactivated the account</>,
        comment: reason === API_DEACTIVATION ? undefined : reason,
      };
    }
    case "user_reactivated":
      return { sentence: <>reactivated the account</> };
    case "password_reset":
      return { sentence: <>reset the password</> };
    case "role_added":
    case "role_removed": {
      const added = type === "role_added";
      const role = added ? after : before;
      const mapping = textIn(detail, "mapping");
      return {
        sentence: (
          <>
            {added ? "added" : "removed"}{" "}
            {role === null ? (
              "a role"
            ) : (
              <>
                the role <Role value={role} />
              </>
            )}
            {mapping !== undefined && (
              <>
                {" "}
                through the external group{" "}
                <TimelineObject>{mapping}</TimelineObject>
              </>
            )}
          </>
        ),
      };
    }
    case "username_changed":
      return {
        sentence: change("username", before, after, (value) => (
          <Username name={value} />
        )),
      };
    case "email_changed":
      return { sentence: change("email", before, after, (value) => value) };
    case "full_name_changed":
      return { sentence: change("full name", before, after, quoted) };
    case "bot_changed":
      return { sentence: botChange(before, after) };
    case "manager_changed":
      return {
        sentence: change("manager", before, after, (value) => (
          <Username name={value} />
        )),
      };
    case "api_key_created":
      return {
        sentence:
          after === null ? (
            <>created an API key</>
          ) : (
            <>
              created the API key <TimelineObject>{after}</TimelineObject>
            </>
          ),
      };
    case "api_key_revoked": {
      const reason = textIn(detail, "reason");
      return {
        sentence: (
          <>
            {before === null ? (
              "revoked an API key"
            ) : (
              <>
                revoked the API key <TimelineObject>{before}</TimelineObject>
              </>
            )}
            {reason === DEACTIVATION && ", as the account was deactivated"}
          </>
        ),
        comment: reason === DEACTIVATION ? undefined : reason,
      };
    }
    default:
      return { sentence: <>{type}</> };
  }
}

// An event as the timeline shows it: its actor, or System without one
// (docs/behaviors.md, Representation of a User), its sentence, and, for an
// event of an external sync without the group that explains it, where it
// came from (same Sentinel section, Actor Contract).
export function timelineEventOf(event: IdentityEvent): TimelineEvent {
  const { sentence, comment } = sentenceOf(event);
  const kind = kindOf(event.event_type);
  const external =
    kind !== undefined &&
    textIn(event.detail, "source") === "external_sync" &&
    textIn(event.detail, "mapping") === undefined;
  return {
    id: event.id,
    at: event.created_at,
    actor: event.actor,
    icon: kind?.icon ?? CircleQuestionMark,
    sentence: external ? <>{sentence}, in an external sync</> : sentence,
    comment: comment === "" ? undefined : comment,
  };
}
