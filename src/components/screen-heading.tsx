import { useRouter, useRouterState } from "@tanstack/react-router";
import {
  createContext,
  use,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { FOCUS_RING } from "./focus-ring";

// The title of the entry document, which names the product, and the end of
// the title of every screen (docs/behaviors.md, Accessibility, Page title).
const PRODUCT_NAME = "Sentinel";

// Moves the focus to the screen's heading, every screen's only level-one
// heading (docs/behaviors.md, Accessibility, Structure; Focus after an
// action).
export function focusScreenHeading() {
  document.querySelector<HTMLElement>("h1")?.focus();
}

// What a screen's heading tells the root of the screens and asks it
// (FocusAfterNavigation).
interface NavigationFocus {
  // Tells that a screen shows, at the path to which the router leads.
  screenShown: () => void;
  // Whether the heading that appears takes the focus, because the screen
  // changed while it showed no heading yet. Only the first heading that asks
  // takes it.
  takesFocus: () => boolean;
  // Tells that the next navigation, to the path, keeps the screen that
  // shows, as one that replaces the address of a record with its own form.
  keepScreen: (path: string) => void;
}

const NavigationFocusContext = createContext<NavigationFocus | null>(null);

interface FocusAfterNavigationProps {
  children: ReactNode;
}

// When the screen changes, the focus moves to its heading (docs/behaviors.md,
// Accessibility, Focus after a navigation). The screen is the path of the
// URL that the router has shown: another search of the same screen, such as
// another page of a list, leaves the focus where it was. So does a screen
// that follows a path at which no screen showed, as the page loads, where the
// browser starts the focus at the top of the page, also when the UI leads at
// once from the URL that the page loaded to Sign in. A tab of a detail
// screen that opens its path keeps the focus, as the screen keeps its
// heading (docs/design-system.md, Detail Screens), and so does a navigation
// that keeps the screen while it replaces its address with the record's own
// form, such as the address of a user with their username
// (docs/screen-map.md, Contract URLs), which the screen tells just before it
// navigates (useKeepScreen). That tells only this navigation, not the entry
// of the browser history, so that back or forward to the entry later moves
// the focus as any change of screen does.
export function FocusAfterNavigation({ children }: FocusAfterNavigationProps) {
  const router = useRouter();
  // The paths at which a screen has shown its heading since the router last
  // showed a path, the one that it shows included.
  const shownPaths = useRef(new Set<string>());
  const awaitsHeading = useRef(false);
  // The path of the navigation that keeps the screen, until the router shows
  // a path.
  const keptPath = useRef<string | undefined>(undefined);
  const path = useRouterState({
    select: (state) => state.resolvedLocation?.pathname,
  });
  const previousPath = useRef(path);
  useLayoutEffect(() => {
    const previous = previousPath.current;
    if (path === undefined || path === previous) {
      return;
    }
    previousPath.current = path;
    const keepsScreen = keptPath.current === path;
    keptPath.current = undefined;
    const screenShown =
      previous !== undefined && shownPaths.current.has(previous);
    const active = document.activeElement;
    if (
      screenShown &&
      (keepsScreen ||
        (active instanceof HTMLElement &&
          active.getAttribute("role") === "tab"))
    ) {
      shownPaths.current = new Set([path]);
      return;
    }
    shownPaths.current = new Set(shownPaths.current.has(path) ? [path] : []);
    if (!screenShown) {
      return;
    }
    const heading = document.querySelector<HTMLElement>("h1");
    awaitsHeading.current = heading === null;
    heading?.focus();
  }, [path]);
  const focus = useMemo<NavigationFocus>(
    () => ({
      // The router shows the screen of a path before it records that it has
      // shown the path, so the screen counts for the path to which it leads.
      screenShown: () => {
        shownPaths.current.add(router.state.location.pathname);
      },
      takesFocus: () => {
        const takes = awaitsHeading.current;
        awaitsHeading.current = false;
        return takes;
      },
      keepScreen: (kept) => {
        keptPath.current = kept;
      },
    }),
    [router],
  );
  return (
    <NavigationFocusContext value={focus}>{children}</NavigationFocusContext>
  );
}

// Tells, just before a navigation to the path, that it keeps the screen that
// shows, so that the focus stays where it is (FocusAfterNavigation).
export function useKeepScreen(): (path: string) => void {
  const focus = use(NavigationFocusContext);
  return focus?.keepScreen ?? ignorePath;
}

function ignorePath() {
  // Outside the root of the screens, no navigation moves the focus.
}

// The attribute that marks a list of records whose items a change or a read
// removes, such as the access grants of a Ticket or its package tree, in
// which the focus of an element that leaves moves to the element beside it
// (docs/behaviors.md, Accessibility, Focus after an action): spread on the
// element of the list.
export const RECORDS_LIST = { "data-records-list": "" } as const;
const IN_RECORDS_LIST = "[data-records-list]";

// The elements that can take the focus, of which those that take it now are
// found by takesFocus.
const FOCUSABLE = "a[href], button, input, select, textarea, [tabindex]";

// Whether the element is on the page and takes the focus from the keyboard.
function takesFocus(element: Element): element is HTMLElement {
  return (
    element instanceof HTMLElement &&
    element.isConnected &&
    element.tabIndex >= 0 &&
    !element.matches(':disabled, [aria-disabled="true"]') &&
    element.closest("[inert]") === null &&
    element.checkVisibility()
  );
}

// Whether no element holds the focus, which the browser then gives the body.
function focusOnBody(): boolean {
  return (
    document.activeElement === null || document.activeElement === document.body
  );
}

// Where the focus moves when the element leaves the page while it holds the
// focus (docs/behaviors.md, Accessibility, Focus after an action), planned
// while the element is still on the page; the move runs once it has left.
// In a row of a table, the row takes it when it stays, and otherwise React
// Aria's table moves it to the row that follows, or to the row before it
// when none follows, in a later render. In a
// list of records (RECORDS_LIST), the first element of the list after the
// element that took it there and that is still on the page takes it, or
// otherwise the last one before it, or, when the list has replaced all of
// them, as the pagination replaces its links, its last element, or its
// first one when the element came first. Otherwise the dialog that holds the
// element takes it, inside an open dialog, and elsewhere the screen's
// heading.
export function planFocusAfterRemoval(element: HTMLElement): () => void {
  const row = element.closest<HTMLElement>('[role="row"]');
  if (row !== null) {
    return () => {
      if (row.isConnected) {
        row.focus();
      }
    };
  }
  const list = element.closest(IN_RECORDS_LIST);
  const dialog = element.closest<HTMLElement>('[role="dialog"]');
  const after: Element[] = [];
  const before: Element[] = [];
  for (const candidate of list?.querySelectorAll(FOCUSABLE) ?? []) {
    if (!element.contains(candidate)) {
      const follows =
        element.compareDocumentPosition(candidate) &
        Node.DOCUMENT_POSITION_FOLLOWING;
      (follows === 0 ? before : after).push(candidate);
    }
  }
  return () => {
    let target = [...after, ...before.toReversed()].find(takesFocus);
    if (target === undefined && list?.isConnected === true) {
      const shown = [...list.querySelectorAll(FOCUSABLE)].filter(takesFocus);
      target = before.length === 0 ? shown[0] : shown.at(-1);
    }
    focusOrFallBack(target, dialog);
  };
}

// The last dialog of the page, the one that opened last, which keeps the
// rest of the page out of reach, or null when no dialog is open.
function openDialog(): HTMLElement | null {
  return (
    [...document.querySelectorAll<HTMLElement>('[role="dialog"]')].at(-1) ??
    null
  );
}

// Focuses the target, or without one the dialog, while it stays, or
// otherwise the screen's heading.
function focusOrFallBack(
  target: HTMLElement | undefined,
  dialog: HTMLElement | null,
) {
  if (target !== undefined) {
    target.focus();
  } else if (dialog === null) {
    focusScreenHeading();
  } else if (dialog.isConnected) {
    dialog.focus({ preventScroll: true });
  }
}

// Watches, from now until stop, whether an element takes the focus other
// than through move, which runs a move of the watcher itself.
function watchFocus() {
  let moving = false;
  let taken = false;
  const onFocusIn = () => {
    if (!moving) {
      taken = true;
    }
  };
  document.addEventListener("focusin", onFocusIn, true);
  return {
    taken: () => taken,
    move: (run: () => void) => {
      moving = true;
      try {
        run();
      } finally {
        moving = false;
      }
    },
    stop: () => {
      document.removeEventListener("focusin", onFocusIn, true);
    },
  };
}

// When the element leaves the page while it holds the focus, such as Try
// again after it was pressed, a grant that a read removes, or the screen's
// heading when an error replaces the screen, the focus moves once the screen
// shows what replaces the element (planFocusAfterRemoval), with or without
// an action of the user. When the dialog that holds the element leaves the
// page with it, as it closes, the dialog decides where the focus returns
// (useFocusAfterClose). When the screen has already moved the focus elsewhere,
// in the same render, the focus stays there.
export function useFocusAfterRemoval(ref: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const element = ref.current;
    return () => {
      if (element?.contains(document.activeElement)) {
        const move = planFocusAfterRemoval(element);
        queueMicrotask(() => {
          if (focusOnBody()) {
            move();
          }
        });
      }
    };
  }, [ref]);
}

// The focus as an overlay, such as a dialog, a popover, or a menu, closes
// (docs/behaviors.md, Accessibility, Dialogs). React Aria returns it to the
// element that opened the overlay, or to an element that it finds up the
// overlays that are open, in the next frame, and a table of React Aria takes
// it back to its row as it renders again. When the content of the overlay,
// the element, leaves the page with the focus and the focus is still on the
// body two frames later, as when the element that opened the overlay has
// left the page, the focus returns to that element if it is on the page, or
// otherwise moves as it would have, had that element left the page with the
// focus, from where it stood as the overlay opened (planFocusAfterRemoval);
// when that leaves it on the body too, it moves two frames later, while it
// is still there, to the dialog that holds that element, or to the dialog that
// opened last when that one has left too, or otherwise to the screen's
// heading. Once another element takes the focus meanwhile, as the user or
// React Aria moves it, the close moves it no more, so that it stays where
// they moved it, also when it goes to the body later, as when the user
// presses outside another overlay that opened since (docs/behaviors.md,
// Accessibility, Focus after an action). Called by the content of the
// overlay, which renders only while the overlay is open.
export function useFocusAfterClose(ref: RefObject<HTMLElement | null>) {
  // The element that has the focus as the content renders first, before an
  // element of the overlay takes it: the one that opened it.
  const [opener] = useState(() => {
    const element = document.activeElement;
    return element instanceof HTMLElement && element !== document.body
      ? { element, move: planFocusAfterRemoval(element) }
      : undefined;
  });
  useLayoutEffect(() => {
    const content = ref.current;
    return () => {
      if (!content?.contains(document.activeElement)) {
        return;
      }
      const watch = watchFocus();
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          if (watch.taken() || !focusOnBody()) {
            watch.stop();
            return;
          }
          const dialog =
            opener?.element.closest<HTMLElement>('[role="dialog"]') ?? null;
          if (opener !== undefined) {
            if (takesFocus(opener.element)) {
              watch.stop();
              opener.element.focus();
              return;
            }
            watch.move(opener.move);
          }
          // The last resort waits two frames more: an overlay that held the
          // element that opened this one, and that has closed since, as a
          // dialog that closes once its confirmation has, has asked by then
          // React Aria, and this hook as it left, to move the focus in
          // frames that come first.
          requestAnimationFrame(() => {
            requestAnimationFrame(() => {
              watch.stop();
              if (!watch.taken() && focusOnBody()) {
                focusOrFallBack(
                  undefined,
                  dialog?.isConnected === true ? dialog : openDialog(),
                );
              }
            });
          });
        });
      });
    };
  }, [ref, opener]);
}

interface FocusAfterCloseProps {
  children: ReactNode;
}

// The content of an overlay, such as a menu, whose focus moves as it closes
// as useFocusAfterClose states. It adds no box of its own to the layout.
export function FocusAfterClose({ children }: FocusAfterCloseProps) {
  const ref = useRef<HTMLDivElement>(null);
  useFocusAfterClose(ref);
  return (
    <div ref={ref} className="contents">
      {children}
    </div>
  );
}

interface FocusHandOffProps {
  children: ReactNode;
}

// Content that a read can replace without an action of the user, such as
// data that a 403 replaces: when it leaves the page while it holds the
// focus, the focus moves as useFocusAfterRemoval states, such as to the
// screen's heading. It adds no box of its own to the layout.
export function FocusHandOff({ children }: FocusHandOffProps) {
  const ref = useRef<HTMLDivElement>(null);
  useFocusAfterRemoval(ref);
  return (
    <div ref={ref} className="contents">
      {children}
    </div>
  );
}

interface ScreenHeadingProps {
  children: string;
  // Whether the heading is in the compact heading of a detail screen, in
  // text-16 (docs/design-system.md, Detail Screens).
  compact?: boolean;
}

// The level-one heading of a screen (docs/design-system.md, Main Content),
// in text-20, which also titles the page: the heading followed by "–
// Sentinel". The focus can move to it (focusScreenHeading), and passes to the
// heading that replaces it. It takes the focus as it appears when the screen
// changed before it (FocusAfterNavigation).
export function ScreenHeading({
  children,
  compact = false,
}: ScreenHeadingProps) {
  const ref = useRef<HTMLHeadingElement>(null);
  useFocusAfterRemoval(ref);
  const focus = use(NavigationFocusContext);
  useLayoutEffect(() => {
    focus?.screenShown();
    if (focus?.takesFocus() === true) {
      ref.current?.focus();
    }
  }, [focus]);
  useEffect(() => {
    document.title = `${children} – ${PRODUCT_NAME}`;
    return () => {
      document.title = PRODUCT_NAME;
    };
  }, [children]);
  return (
    <h1
      ref={ref}
      tabIndex={-1}
      className={`${compact ? "text-16" : "text-20"} font-semibold ${FOCUS_RING}`}
    >
      {children}
    </h1>
  );
}
