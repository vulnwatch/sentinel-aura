import { linkOptions } from "@tanstack/react-router";
import {
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import {
  Link as AriaLink,
  Popover,
  PreviewTrigger,
} from "react-aria-components";
import { useGetUser } from "../api/generated/users";
import { Avatar, type AvatarSize } from "./avatar";
import { FOCUS_RING } from "./focus-ring";
import { PopoverLine } from "./info-popover";
import { Loading } from "./loading";
import { useFocusAfterRemoval } from "./screen-heading";
import {
  compactName,
  displayName,
  fullName,
  Roles,
  User,
  UserLabels,
  type UserFields,
} from "./user";

// A user whom a screen shows as a detail of another record, in the full or
// the compact form, is a link to the user's page, with the preview of the
// user (docs/behaviors.md, Representation of a User, Preview of a user;
// docs/design-system.md, Representation of a User).

// How long the pointer rests on the link, or the keyboard focus stays on it,
// before the preview shows, and how long the preview stays after the pointer
// and the focus have left the link and the preview (docs/design-system.md,
// Representation of a User, Preview of a user).
export const PREVIEW_DELAY_MS = 600;
export const PREVIEW_CLOSE_DELAY_MS = 200;

// The read of the user's directory entry, Get User, by the user's id, which
// never changes (Sentinel docs/features/identity/user-management.md, Get
// User; Sentinel docs/api-spec.md, User Identifier Resolution). The preview
// sends it each time it shows: the query goes when the preview closes, unless
// another read of the screen holds it, such as that of the user of the
// assignee filter of the Ticket list, and the preview does not read it again
// while it shows (docs/behaviors.md, Loading).
function useDirectoryEntry(id: string) {
  return useGetUser(id, {
    query: { gcTime: 0, refetchOnWindowFocus: false },
  });
}

interface UserRolesProps {
  id: string;
}

// The roles of the user, below the line of the preview, as a list of labels
// named Roles, once the read of the entry that this showing sent arrives,
// never those of an earlier read that the screen holds; the loading indicator
// meanwhile; and, when that read fails, "The roles aren't available." in
// fg-muted, which nothing announces (docs/behaviors.md, Accessibility,
// Announcements).
function UserRoles({ id }: UserRolesProps) {
  const read = useDirectoryEntry(id);
  if (read.isFetchedAfterMount && read.status === "error") {
    return <p className="text-fg-muted">The roles aren&apos;t available.</p>;
  }
  if (!read.isFetchedAfterMount || read.status !== "success") {
    return <Loading inValue />;
  }
  return <Roles roles={read.data.data.roles} label="Roles" />;
}

interface UserPreviewProps {
  user: UserFields;
  ref: RefObject<HTMLElement | null>;
}

// The preview of a user, a popover 320 px wide, with 16 px of padding, in
// text-14, below the link and aligned to its start, or above it where the
// window has no room below, named by the display name, which holds no
// control: the avatar at the large size and, 12 px after it, two or three
// lines centered on it, the display name in text-16, weight 600, in fg, or
// fg-muted for an inactive user; @ and the username in fg-muted; and the
// labels. The name and the username wrap, so that the preview shows them
// whole. Then a border line 12 px below, and the roles 12 px below the line.
function UserPreview({ user, ref }: UserPreviewProps) {
  const labelled = !user.active || user.bot;
  return (
    <Popover
      ref={ref}
      placement="bottom start"
      offset={4}
      aria-label={displayName(user)}
      className="w-80 max-w-[calc(100vw-1rem)] overflow-y-auto rounded-lg border border-border bg-surface p-4 text-14 text-fg shadow-lg outline-none"
    >
      <div className="flex items-center gap-3">
        <Avatar user={user} size="large" />
        <div className="flex min-w-0 flex-col gap-0.5">
          <span
            className={`text-16 font-semibold wrap-anywhere ${user.active ? "text-fg" : "text-fg-muted"}`}
          >
            {displayName(user)}
          </span>
          <span className="wrap-anywhere text-fg-muted">@{user.username}</span>
          {labelled && (
            <span className="flex flex-wrap gap-1.5 pt-0.5">
              <UserLabels user={user} />
            </span>
          )}
        </div>
      </div>
      <PopoverLine />
      <UserRoles id={user.id} />
    </Popover>
  );
}

interface PreviewProps {
  user: UserFields;
  // The ref of the link to the user's page.
  linkRef: RefObject<HTMLAnchorElement | null>;
  // The link to the user's page.
  children: ReactNode;
}

// A link to the user's page with the preview of the user, from React Aria's
// preview trigger: it shows after the pointer has rested on the link or the
// keyboard focus has stayed on it, at once right after another preview or a
// tooltip, and after a long press on a touch screen, and it stays while the
// pointer is over the link or the preview. Escape closes it wherever the
// focus is, and nothing else receives the key, so that it closes neither a
// popover or a dialog that holds the link nor acts in a field; a press of the
// pointer outside the link and the preview closes it too (WCAG 2.2, 1.4.13
// Content on Hover or Focus). When a read removes the link while it holds
// the focus, the focus moves as useFocusAfterRemoval states, such as to the
// element beside it in a list of records, or to the screen's heading,
// unless the screen has moved it already.
function Preview({ user, linkRef, children }: PreviewProps) {
  const [isOpen, setOpen] = useState(false);
  const previewRef = useRef<HTMLElement>(null);
  useFocusAfterRemoval(linkRef);
  useEffect(() => {
    if (!isOpen) {
      return undefined;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        setOpen(false);
      }
    };
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (
        target instanceof Node &&
        (linkRef.current?.contains(target) === true ||
          previewRef.current?.contains(target) === true)
      ) {
        return;
      }
      setOpen(false);
    };
    document.addEventListener("keydown", onKeyDown, true);
    document.addEventListener("pointerdown", onPointerDown, true);
    return () => {
      document.removeEventListener("keydown", onKeyDown, true);
      document.removeEventListener("pointerdown", onPointerDown, true);
    };
  }, [isOpen, linkRef]);
  return (
    <PreviewTrigger
      delay={PREVIEW_DELAY_MS}
      closeDelay={PREVIEW_CLOSE_DELAY_MS}
      isOpen={isOpen}
      onOpenChange={setOpen}
    >
      {children}
      <UserPreview user={user} ref={previewRef} />
    </PreviewTrigger>
  );
}

// The address of the user's page, from the username that the screen shows,
// so that the text of the link and its address agree.
function pageOf(user: UserFields) {
  return linkOptions({
    to: "/users/$username",
    params: { username: user.username },
  });
}

interface UserLinkProps {
  user: UserFields;
  // The size of the avatar, as in the full form (src/components/user.tsx).
  size?: AvatarSize;
  // Whether the username follows the display name, as in the full form.
  withUsername?: boolean;
  // Called when the link takes the focus, for a screen that moves the focus
  // to the same control of the next item when a read removes the item that
  // holds it, such as the access grants of a Ticket.
  onFocus?: (() => void) | undefined;
}

// A user in the full form that links to the user's page, with the preview of
// the user: the whole representation is the link, in the style and the
// colors of the full form, whose avatar, 24 px at the smallest size, makes
// its target at least 24 px high without changing the height of its line,
// and its name alone is underlined under the pointer and on keyboard focus
// (src/components/user.tsx). Its accessible name is the display name,
// followed by the username where it shows and by the labels.
export function UserLink({
  user,
  size = "small",
  withUsername = false,
  onFocus,
}: UserLinkProps) {
  const ref = useRef<HTMLAnchorElement>(null);
  return (
    <Preview user={user} linkRef={ref}>
      <AriaLink
        ref={ref}
        href={pageOf(user)}
        onFocus={onFocus}
        aria-label={fullName(user, withUsername)}
        className={`group inline-flex max-w-full min-w-0 rounded text-start align-baseline ${FOCUS_RING}`}
      >
        <User user={user} size={size} withUsername={withUsername} isLink />
      </AriaLink>
    </Preview>
  );
}

interface UserAvatarLinkProps {
  user: UserFields;
  size: AvatarSize;
}

// A user in the compact form that links to the user's page, with the preview
// of the user, which shows the name in place of a tooltip: the avatar alone
// is the link, with the focus ring following its shape, named in the compact
// form (docs/behaviors.md, Representation of a User, Compact form).
export function UserAvatarLink({ user, size }: UserAvatarLinkProps) {
  const ref = useRef<HTMLAnchorElement>(null);
  return (
    <Preview user={user} linkRef={ref}>
      <AriaLink
        ref={ref}
        href={pageOf(user)}
        aria-label={compactName(user)}
        className={`flex ${user.bot ? "rounded-[20%]" : "rounded-full"} ${FOCUS_RING}`}
      >
        <Avatar user={user} size={size} />
      </AriaLink>
    </Preview>
  );
}
