import { linkOptions } from "@tanstack/react-router";
import { useRef } from "react";
import { Button as AriaButton, DialogTrigger } from "react-aria-components";
import { useGetUser } from "../api/generated/users";
import { Avatar, type AvatarSize } from "./avatar";
import { FOCUS_RING } from "./focus-ring";
import { InfoPopover, PopoverLine } from "./info-popover";
import { Link } from "./link";
import { Loading } from "./loading";
import { useFocusHeadingOnRemoval } from "./screen-heading";
import { Tooltip } from "./tooltip";
import {
  compactName,
  displayName,
  fullName,
  Roles,
  User,
  UserLabels,
  type UserFields,
} from "./user";

// The popover of a user (docs/behaviors.md, Representation of a User,
// Popover of a user; docs/design-system.md, Representation of a User): a
// user whom a screen shows as a detail of another record, in the full or the
// compact form, is a button that opens it with a click, a tap, Enter, or
// Space, so that a reader learns who the user is without leaving the screen.

// The read of the user's directory entry, Get User, by the user's id, which
// never changes (Sentinel docs/features/identity/user-management.md, Get
// User; Sentinel docs/api-spec.md, User Identifier Resolution). The popover
// sends it each time it opens: the query goes when the popover closes, unless
// another read of the screen holds it, such as that of the user of the
// assignee filter of the Ticket list, and the popover does not read it again
// while it is open (docs/behaviors.md, Loading).
function useDirectoryEntry(id: string) {
  return useGetUser(id, {
    query: { gcTime: 0, refetchOnWindowFocus: false },
  });
}

interface UserRolesProps {
  id: string;
}

// The roles of the user, below the line of the popover, as a list of labels
// named Roles, once the read of the entry that this opening sent arrives, never those of an earlier read that
// the screen holds; the loading indicator meanwhile; and, when that read
// fails, "The roles aren't available." in fg-muted, which a status region
// announces, since the popover holds the focus (docs/behaviors.md,
// Accessibility, Announcements).
function UserRoles({ id }: UserRolesProps) {
  const read = useDirectoryEntry(id);
  const arrived = read.isFetchedAfterMount;
  const failed = arrived && read.status === "error";
  const entry =
    arrived && read.status === "success" ? read.data.data : undefined;
  return (
    <>
      <output className="block">
        {failed && (
          <span className="text-fg-muted">
            The roles aren&apos;t available.
          </span>
        )}
      </output>
      {entry === undefined ? (
        !failed && <Loading inValue />
      ) : (
        <div>
          <Roles roles={entry.roles} label="Roles" />
        </div>
      )}
    </>
  );
}

interface UserPopoverProps {
  user: UserFields;
}

// The popover of a user, the popover of a name, 320 px wide (InfoPopover),
// named by the display name, which takes the focus itself as it opens: the link
// to the user's page, User, its only control, from the username that the screen
// shows, and whose name is the display name, the username, and the labels
// (docs/screen-map.md, Areas and Screens); a border line 12 px below it; and
// the roles. The link holds the avatar at the large size and, 12 px after it,
// two or three lines centered on it: the display name in text-16, weight 600,
// in fg, or fg-muted for an inactive user, underlined under the pointer and on
// focus; @ and the username in text-14, fg-muted; and the labels. The name and
// the username wrap, so that the popover shows them whole. It holds no email,
// no other link, and no action.
function UserPopover({ user }: UserPopoverProps) {
  const name = displayName(user);
  const labelled = !user.active || user.bot;
  return (
    <InfoPopover width="wide" label={name}>
      <Link
        placement="block"
        aria-label={fullName(user, true)}
        href={linkOptions({
          to: "/users/$username",
          params: { username: user.username },
        })}
      >
        <span className="flex items-center gap-3">
          <Avatar user={user} size="large" />
          <span className="flex min-w-0 flex-col gap-0.5">
            <span
              className={`text-16 font-semibold wrap-anywhere group-data-focus-visible:underline group-data-hovered:underline ${user.active ? "text-fg" : "text-fg-muted"}`}
            >
              {name}
            </span>
            <span className="wrap-anywhere text-fg-muted">
              @{user.username}
            </span>
            {labelled && (
              <span className="flex flex-wrap gap-1.5 pt-0.5">
                <UserLabels user={user} />
              </span>
            )}
          </span>
        </span>
      </Link>
      <PopoverLine />
      <UserRoles id={user.id} />
    </InfoPopover>
  );
}

interface UserButtonProps {
  user: UserFields;
  // The size of the avatar, as in the full form (src/components/user.tsx).
  size?: AvatarSize;
  // Whether the username follows the display name, as in the full form.
  withUsername?: boolean;
  // Called when the button takes the focus, for a screen that moves the
  // focus to the same control of the next item when a read removes the item
  // that holds it, such as the access grants of a Ticket.
  onFocus?: (() => void) | undefined;
}

// A user in the full form that opens the popover of the user: the whole
// representation is the button, in the style of the text around it, whose
// avatar, 24 px at the smallest size, makes its target at least 24 px high
// without changing the height of its line, and its name alone has the dotted
// underline of a name that opens a popover (src/components/user.tsx). Its
// accessible name is the display name, followed by the username where it
// shows and by the labels. The popover opens below it and aligned to its
// start. When a read removes it while it holds the focus, the focus moves to
// the screen's heading, or within a dialog to the dialog itself, unless the
// screen has moved it already (useFocusHeadingOnRemoval).
export function UserButton({
  user,
  size = "small",
  withUsername = false,
  onFocus,
}: UserButtonProps) {
  const ref = useRef<HTMLButtonElement>(null);
  useFocusHeadingOnRemoval(ref);
  return (
    <DialogTrigger>
      <AriaButton
        ref={ref}
        onFocus={onFocus}
        aria-label={fullName(user, withUsername)}
        className={`group inline-flex max-w-full min-w-0 cursor-default rounded text-start align-baseline ${FOCUS_RING}`}
      >
        <User
          user={user}
          size={size}
          withUsername={withUsername}
          opensPopover
        />
      </AriaButton>
      <UserPopover user={user} />
    </DialogTrigger>
  );
}

interface UserAvatarButtonProps {
  user: UserFields;
  size: AvatarSize;
}

// A user in the compact form that opens the popover of the user: the avatar
// alone is the button, with the focus ring following its shape, named in the
// compact form, which its tooltip shows on hover and on keyboard focus
// (docs/behaviors.md, Representation of a User, Compact form). When a read
// removes it while it holds the focus, the focus moves as from UserButton.
export function UserAvatarButton({ user, size }: UserAvatarButtonProps) {
  const name = compactName(user);
  const ref = useRef<HTMLButtonElement>(null);
  useFocusHeadingOnRemoval(ref);
  return (
    <DialogTrigger>
      <Tooltip text={name} placement="top">
        <AriaButton
          ref={ref}
          aria-label={name}
          className={`flex cursor-default ${user.bot ? "rounded-[20%]" : "rounded-full"} ${FOCUS_RING}`}
        >
          <Avatar user={user} size={size} />
        </AriaButton>
      </Tooltip>
      <UserPopover user={user} />
    </DialogTrigger>
  );
}
