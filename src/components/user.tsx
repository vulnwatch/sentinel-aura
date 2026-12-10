import { Fragment } from "react";
import type { RoleValue, UserReference } from "../api/generated/model";
import { Avatar, NoActorPicture, type AvatarSize } from "./avatar";
import { Label, LabelList } from "./label";

// The representation of a user (docs/behaviors.md, Representation of a User;
// docs/design-system.md, Representation of a User).

// The fields of a user that its representation shows, which every user
// representation of the API carries: a user reference, a directory entry,
// the complete profile and its manager, and the signed-in user.
export type UserFields = Pick<
  UserReference,
  "id" | "username" | "full_name" | "active" | "bot" | "avatar_url"
>;

// The display name: full_name, or the username when full_name is null or
// blank, a fallback that Sentinel leaves to the presentation (Sentinel
// docs/features/identity/user-management.md, Get User).
export function displayName(user: UserFields): string {
  return user.full_name === null || user.full_name.trim() === ""
    ? user.username
    : user.full_name;
}

// The name of a user in the compact form, where the avatar stands alone in
// its control: the accessible name of the control and the text of its
// tooltip, which end with "(bot)", then "(inactive)", as the labels do.
export function compactName(user: UserFields): string {
  const bot = user.bot ? " (bot)" : "";
  const inactive = user.active ? "" : " (inactive)";
  return `${displayName(user)}${bot}${inactive}`;
}

// The name of a user in the full form, where the representation as a whole
// is a control, such as its link to the user's page: the display name,
// followed by @ and the username where it shows, and by the labels, Bot,
// then Inactive (docs/behaviors.md, Representation of a User, Preview of a
// user).
export function fullName(user: UserFields, withUsername: boolean): string {
  const username = withUsername ? ` @${user.username}` : "";
  const bot = user.bot ? " Bot" : "";
  const inactive = user.active ? "" : " Inactive";
  return `${displayName(user)}${username}${bot}${inactive}`;
}

interface LabelsProps {
  user: UserFields;
  // The labels that the place adds after the user's own, such as You.
  labels?: readonly string[] | undefined;
}

// The labels of a user after the name: Bot, then Inactive, then those that
// the place adds, such as You. A space precedes each, which the flex
// container around them does not show, so that the text of the
// representation reads the label as a word of its own, as the accessible
// name of a control that holds it does (fullName; WCAG 2.2, 2.5.3 Label in
// Name).
export function UserLabels({ user, labels = [] }: LabelsProps) {
  return (
    <>
      {user.bot && (
        <>
          {" "}
          <Label>Bot</Label>
        </>
      )}
      {!user.active && (
        <>
          {" "}
          <Label>Inactive</Label>
        </>
      )}
      {labels.map((label) => (
        <Fragment key={label}>
          {" "}
          <Label>{label}</Label>
        </Fragment>
      ))}
    </>
  );
}

interface UserProps {
  user: UserFields;
  // Small in text, table rows, and the value of a select; medium in the
  // options of a field and other lists of users; large in the heading of a
  // user's screen.
  size?: AvatarSize;
  // Whether the avatar shows, as in the full form, or not, as in the name
  // form, which has no size, where the user is a detail of another value,
  // such as who set a priority override.
  withAvatar?: boolean;
  // Whether the username follows the display name, as @ and the username in
  // fg-muted, also when it is the display name, where users must be told
  // apart exactly, such as in the value of a select of a user.
  withUsername?: boolean;
  // Whether the name, with its username, wraps where the place is too
  // narrow, instead of ending with an ellipsis, where nothing else shows it
  // whole, such as the explanation of a priority.
  wrap?: boolean;
  // Whether the user is the link to the user's page
  // (src/components/user-preview.tsx), which then holds the class group: the
  // name alone, not the username and the labels, is underlined under the
  // pointer and on keyboard focus of the link (docs/design-system.md,
  // Representation of a User).
  isLink?: boolean;
  // The labels that the place adds after Bot and Inactive, such as You.
  labels?: readonly string[] | undefined;
}

// The underline of the name of a user that links to the user's page, under
// the pointer and on keyboard focus of its link.
const LINK_NAME =
  "group-data-focus-visible:underline group-data-hovered:underline";

// The height of the line of the name beside an avatar of each size, the
// height of the avatar, so that the name keeps the middle of the avatar's
// line, as the labels do, while it gives the full form its baseline.
const NAME_LINES = {
  small: "leading-6",
  medium: "leading-8",
  large: "leading-16",
} as const satisfies Record<AvatarSize, string>;

// A user in the full form: the avatar, then the display name in the style of
// the surrounding text, the username when asked, at weight 400, and the labels
// Bot, then Inactive, then those that the place adds; or in the name form,
// the same without the avatar. An inactive user's name is in fg-muted, and
// the @ sets its username apart from it. Where the place is too narrow, only
// the name, with its username, ends with an ellipsis, and assistive
// technologies read it whole, or wraps when asked: the labels always show
// whole. In either form, the name stands on the baseline of the text around
// it, and the full form centers the avatar on the line.
export function User({
  user,
  size = "small",
  withAvatar = true,
  withUsername = false,
  wrap = false,
  isLink = false,
  labels,
}: UserProps) {
  const name = displayName(user);
  return (
    <span className="inline-flex max-w-full items-center gap-1.5 align-baseline">
      {withAvatar && <Avatar user={user} size={size} />}
      <span
        className={`min-w-0 self-baseline ${withAvatar ? NAME_LINES[size] : ""} ${wrap ? "wrap-anywhere" : "truncate"} ${user.active ? "" : "text-fg-muted"}`}
      >
        {isLink ? <span className={LINK_NAME}>{name}</span> : name}
        {withUsername && (
          <span className="font-normal text-fg-muted"> @{user.username}</span>
        )}
      </span>
      <UserLabels user={user} labels={labels} />
    </span>
  );
}

interface StackedUserProps {
  user: UserFields;
  size: AvatarSize;
  // The labels that the place adds after Bot and Inactive, such as You.
  labels?: readonly string[] | undefined;
}

// A user with the username on a line of its own, as the account menu shows
// the signed-in user (docs/design-system.md, Account Menu) and an option of a
// field (Forms): the avatar, then the display name in the style of the
// surrounding text with its labels, and below them @ and the username in
// text-13, fg-muted, at weight 400. The name and the username wrap where the
// place is too narrow, instead of ending with an ellipsis, and the labels
// show whole. A space, which the start of its line does not show, sets the
// username apart from the labels in the text of the user.
export function StackedUser({ user, size, labels }: StackedUserProps) {
  return (
    <span className="flex max-w-full items-center gap-1.5">
      <Avatar user={user} size={size} />
      <span className="flex min-w-0 flex-col">
        <span className="flex min-w-0 items-center gap-1.5">
          <span
            className={`min-w-0 wrap-anywhere ${user.active ? "" : "text-fg-muted"}`}
          >
            {displayName(user)}
          </span>
          <UserLabels user={user} labels={labels} />
        </span>
        <span className="text-13 font-normal wrap-anywhere text-fg-muted">
          {" "}
          @{user.username}
        </span>
      </span>
    </span>
  );
}

interface ActorProps {
  // The user that the recorded action names as its actor, or null when it
  // names none.
  actor: UserFields | null;
  size?: AvatarSize;
}

// The actor of a recorded action: the user in the full form, or "System"
// with the Sentinel mark in place of an avatar when no user is recorded
// (Sentinel docs/features/identity/rbac.md, Actor Identities). Only the actor
// of a recorded action is System: another field without a user is an absent
// value (docs/behaviors.md, Absent Values).
export function Actor({ actor, size = "small" }: ActorProps) {
  if (actor === null) {
    return (
      <span className="inline-flex max-w-full items-center gap-1.5 align-baseline">
        <NoActorPicture size={size} />
        <span className={`min-w-0 self-baseline truncate ${NAME_LINES[size]}`}>
          System
        </span>
      </span>
    );
  }
  return <User user={actor} size={size} />;
}

// The names of the roles, as Sentinel's specifications name them, in
// sentence case (docs/behaviors.md, Domain Terms; Sentinel
// docs/features/identity/rbac.md, Predefined Roles). A map, so that a role
// that a later Sentinel release returns is looked up only among them
// (docs/conventions.md, Data Read from the API).
const ROLE_NAMES: ReadonlyMap<string, string> = new Map<RoleValue, string>([
  ["admin", "Admin"],
  ["vulnerability_analyst", "Vulnerability analyst"],
  ["restricted_analyst", "Restricted analyst"],
]);

// The name of a role, or the role as received when the pinned contract does
// not list it (docs/behaviors.md, Unknown Values).
export function roleName(role: string): string {
  return ROLE_NAMES.get(role) ?? role;
}

interface RolesProps {
  roles: readonly string[];
  // The accessible name of the list of the roles, where no term names it,
  // such as in the preview of a user.
  label?: string | undefined;
}

// The roles of a user (docs/behaviors.md, Representation of a User, Roles):
// in the order of Sentinel (Sentinel docs/features/identity/rbac.md, Role
// Wire Format), as a list of labels, as the types of a CNA show
// (docs/design-system.md, Labels), or "No roles" in fg-muted, which names the
// absence precisely (docs/behaviors.md, Absent Values; docs/design-system.md,
// Representation of a User).
export function Roles({ roles, label }: RolesProps) {
  if (roles.length === 0) {
    return <span className="text-fg-muted">No roles</span>;
  }
  return <LabelList labels={roles.map(roleName)} label={label} />;
}
