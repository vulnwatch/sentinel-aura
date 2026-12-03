import {
  BookOpen,
  ChevronsUpDown,
  Info,
  KeyRound,
  LogOut,
  Monitor,
  Moon,
  Sun,
  User as UserIcon,
  type LucideIcon,
} from "lucide-react";
import { linkOptions, useRouterState } from "@tanstack/react-router";
import { useRef, useState, type ReactNode, type RefObject } from "react";
import { flushSync } from "react-dom";
import {
  Button as AriaButton,
  Header,
  Menu,
  MenuSection,
  MenuTrigger,
  Popover,
  Separator,
  type Selection,
} from "react-aria-components";
import { isRequestFailure, presentFailure } from "../api/errors";
import type { CurrentUserData } from "../api/generated/model";
import { usePreference } from "../preferences";
import { useSignOut } from "../session-gate";
import { themePreference, type ThemePreference } from "../theme";
import { AboutDialog } from "./about-dialog";
import { Avatar } from "./avatar";
import { FOCUS_RING } from "./focus-ring";
import { MENU_SEPARATOR, MenuAction as Item } from "./menu";
import { useShowMessage } from "./message-area";
import { Tooltip } from "./tooltip";
import { compactName, StackedUser, User } from "./user";
import { WebAddress } from "./web-link";

// The account button of the sidebar and the account menu that it opens
// (docs/screen-map.md, Sidebar; docs/design-system.md, Sidebar; Account
// Menu): the signed-in user, the user's own page, the theme, and Sign out.

// The choices of the theme, in the order of the menu (docs/behaviors.md,
// Preferences).
const THEMES: readonly {
  id: ThemePreference;
  name: string;
  icon: LucideIcon;
}[] = [
  { id: "system", name: "System", icon: Monitor },
  { id: "light", name: "Light", icon: Sun },
  { id: "dark", name: "Dark", icon: Moon },
];

// The tutorials of Sentinel, which Guides leads to (docs/screen-map.md,
// Sidebar).
const GUIDES = WebAddress.fixed("https://howto.sentinel.suse.de/");

function isThemePreference(key: unknown): key is ThemePreference {
  return THEMES.some(({ id }) => id === key);
}

// The line that separates the groups of the menu (docs/design-system.md,
// Menus, Popovers, and Tooltips).
const SEPARATOR = MENU_SEPARATOR;

// Applies the theme that the user selects, in every open tab.
function selectTheme(keys: Selection) {
  if (keys === "all") {
    return;
  }
  const [key] = keys;
  if (isThemePreference(key)) {
    themePreference.set(key);
  }
}

interface AccountTriggerProps {
  user: CurrentUserData;
  compact: boolean;
  // The element of the button, to which About Sentinel returns the focus.
  buttonRef: RefObject<HTMLButtonElement | null>;
}

// The account button, 44 px high: the avatar at the medium size, 12 px from
// the left edge of the sidebar in both of its states, the display name, cut
// with an ellipsis when it is longer than its place, with its labels, and
// chevrons-up-down; in the collapsed sidebar, the avatar alone, the compact
// form of the user, named by the compact name, which its tooltip shows
// (docs/behaviors.md, Representation of a User; docs/design-system.md,
// Sidebar). The button keeps its element across the states.
function AccountTrigger({
  user,
  compact,
  buttonRef,
}: AccountTriggerProps): ReactNode {
  const name = compactName(user);
  return (
    <Tooltip text={name} placement="end" isDisabled={!compact}>
      <AriaButton
        ref={buttonRef}
        aria-label={compact ? name : undefined}
        className={`flex h-11 items-center gap-2 rounded-md px-1 text-start ${compact ? "w-10" : "w-full"} font-medium data-hovered:bg-sidebar-active ${FOCUS_RING}`}
      >
        <span className="flex min-w-0 flex-1">
          {compact ? (
            <Avatar user={user} size="medium" />
          ) : (
            <User user={user} size="medium" />
          )}
        </span>
        {!compact && (
          <ChevronsUpDown
            aria-hidden
            className="size-4 shrink-0 text-fg-muted"
          />
        )}
      </AriaButton>
    </Tooltip>
  );
}

interface AccountMenuProps {
  user: CurrentUserData;
  // Whether the sidebar is collapsed, so that the button shows the avatar
  // alone.
  compact: boolean;
}

// The account button, which opens the account menu upward, 256 px wide,
// named by the button. The menu starts with the signed-in user, with the
// username always on a line of its own, and the name and the username wrap
// rather than end with an ellipsis, so that the menu shows whole the name
// that the button cuts. Its items follow in four groups: Account, the
// user's own page, and API keys, its tab of the user's API keys, at the
// address that the user's current username gives; the theme, which applies at
// once in every open tab; Guides, which leads to the tutorials on another
// site, and About Sentinel, which opens its dialog once the menu has closed
// (src/components/about-dialog.tsx); and Sign out, which asks
// for no confirmation and stays in the open menu, busy, until it ends, the
// other items unavailable meanwhile. When it fails, the menu closes and the
// message area shows the message of its status, which also closes the
// sidebar opened over the content (docs/behaviors.md, Sign-out; Default
// Presentation by Status).
export function AccountMenu({ user, compact }: AccountMenuProps) {
  const showMessage = useShowMessage();
  const theme = usePreference(themePreference);
  const [isOpen, setOpen] = useState(false);
  // The account button, which takes the focus as About Sentinel closes.
  const button = useRef<HTMLButtonElement>(null);
  // The URL at which About Sentinel opened: a navigation closes it, as it
  // closes the sidebar opened over the content (docs/screen-map.md,
  // Sidebar), and the focus follows the navigation.
  const href = useRouterState({ select: (state) => state.location.href });
  const [aboutOpenedAt, setAboutOpenedAt] = useState<string>();
  const aboutOpen = aboutOpenedAt === href;
  if (aboutOpenedAt !== undefined && !aboutOpen) {
    setAboutOpenedAt(undefined);
  }
  // A failure of the UI itself, which the root route shows
  // (src/routes/root.tsx).
  const [uiFailure, setUiFailure] = useState<{ error: unknown }>();
  const signOut = useSignOut((failure) => {
    setOpen(false);
    if (!isRequestFailure(failure)) {
      setUiFailure({ error: failure });
      return;
    }
    const presentation = presentFailure(failure, "session");
    if (presentation !== undefined) {
      showMessage({
        tone: "danger",
        text: presentation.message,
        reference: presentation.reference,
      });
    }
  });
  if (uiFailure !== undefined) {
    throw uiFailure.error;
  }

  // The dialog returns the focus, as it closes, to the element that has it
  // as it opens, so it opens once the menu has closed and React Aria has
  // returned the focus to the account button, in a later frame in some
  // browsers, rather than on the item, which leaves the page with the menu.
  const openAbout = () => {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        setAboutOpenedAt(href);
      });
    });
  };
  // As it closes, the dialog leaves the page at once, and the account button
  // takes the focus itself in the same task. React Aria returns the focus
  // only in the next frame, and only while nothing else took it, to the
  // element that had it as the dialog opened, which is not the button when
  // something took the focus as the menu closed. The sidebar over the content
  // can take it in either case: it takes the focus itself when it finds it
  // on the body half a second after it opens (React Aria's useDialog).
  const closeAbout = () => {
    flushSync(() => {
      setAboutOpenedAt(undefined);
    });
    button.current?.focus();
  };

  return (
    <>
      <MenuTrigger
        isOpen={isOpen}
        onOpenChange={(open) => {
          // The menu cannot be closed while Sign out is in progress
          // (docs/behaviors.md, Loading).
          if (!signOut.busy) {
            setOpen(open);
          }
        }}
      >
        <AccountTrigger user={user} compact={compact} buttonRef={button} />
        <Popover
          placement="top start"
          offset={4}
          className="w-64 max-w-[calc(100vw-1rem)] overflow-y-auto rounded-lg border border-border bg-surface p-1 shadow-lg outline-none"
        >
          <div className="px-2.5 py-2 font-semibold">
            <StackedUser user={user} size="medium" />
          </div>
          <div className={SEPARATOR} />
          <Menu className="outline-none">
            <MenuSection>
              <Item
                id="account"
                icon={UserIcon}
                href={linkOptions({
                  to: "/users/$username",
                  params: { username: user.username },
                })}
                unavailable={signOut.busy}
              >
                Account
              </Item>
              <Item
                id="api-keys"
                icon={KeyRound}
                href={linkOptions({
                  to: "/users/$username/api-keys",
                  params: { username: user.username },
                })}
                unavailable={signOut.busy}
              >
                API keys
              </Item>
            </MenuSection>
            <Separator className={SEPARATOR} />
            <MenuSection
              selectionMode="single"
              disallowEmptySelection
              selectedKeys={[theme]}
              onSelectionChange={selectTheme}
            >
              <Header className="px-2.5 pt-1 pb-0.5 text-12 font-medium text-fg-muted">
                Theme
              </Header>
              {THEMES.map(({ id, name, icon }) => (
                <Item key={id} id={id} icon={icon} unavailable={signOut.busy}>
                  {name}
                </Item>
              ))}
            </MenuSection>
            <Separator className={SEPARATOR} />
            <MenuSection>
              <Item
                id="guides"
                icon={BookOpen}
                href={GUIDES}
                unavailable={signOut.busy}
              >
                Guides
              </Item>
              <Item
                id="about"
                icon={Info}
                unavailable={signOut.busy}
                onAction={openAbout}
              >
                About Sentinel
              </Item>
            </MenuSection>
            <Separator className={SEPARATOR} />
            <MenuSection>
              <Item
                id="sign-out"
                icon={LogOut}
                busy={signOut.busy ? "Signing out" : undefined}
                shouldCloseOnSelect={false}
                onAction={signOut.start}
              >
                Sign out
              </Item>
            </MenuSection>
          </Menu>
        </Popover>
      </MenuTrigger>
      {aboutOpen && <AboutDialog onClose={closeAbout} />}
    </>
  );
}
