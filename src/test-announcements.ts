import { notifyManager } from "@tanstack/react-query";
import { onTestFinished } from "vitest";
import { page, type Locator } from "vitest/browser";

// Whether assistive technologies can reach the element: React Aria hides
// the rest of the page while a modal overlay is open, with inert on the
// elements that hold it, which the locators of the tests do not take into
// account, or with aria-hidden, which they do.
export function inReach(element: Element): boolean {
  return element.closest('[inert], [aria-hidden="true"]') === null;
}

// Gives the answer of a change that closes an overlay, such as a dialog,
// its confirmation, or a menu, as the network gives it, and records whether
// the element to which the focus then returns could take the focus as the
// overlay left the page: whether it was on the page and no longer inert, as
// React Aria returns the focus in the next frame (closeOnAnswer,
// src/components/change-outcome.tsx). The answer, such as the resolution of
// a response that the change waits for, comes in a task of its own, outside
// any event, and TanStack Query tells React of nothing until the overlay has
// left, so that React renders the close itself, as after an answer from the
// network, rather than in a render of that notification or of an event,
// which would run the effects of the close at once; then it tells what it
// held. Called once the change is in progress; the result is known once the
// overlay has left the page.
export function answerClosing(
  overlay: Locator,
  returnsTo: Locator,
  answer: () => void,
): { couldTakeFocus: () => boolean | undefined } {
  const element = overlay.element();
  let could: boolean | undefined;
  const held: (() => void)[] = [];
  const release = () => {
    observer.disconnect();
    notifyManager.setScheduler((callback) => {
      setTimeout(callback, 0);
    });
    for (const callback of held.splice(0)) {
      setTimeout(callback, 0);
    }
  };
  // Runs in a microtask after the render that removed the overlay, before
  // React's task of the effects of that render.
  const observer = new MutationObserver(() => {
    if (element.isConnected) {
      return;
    }
    const target = returnsTo.query();
    could =
      target instanceof HTMLElement &&
      target.isConnected &&
      target.closest("[inert]") === null;
    release();
  });
  observer.observe(document.body, { childList: true, subtree: true });
  notifyManager.setScheduler((callback) => {
    held.push(callback);
  });
  onTestFinished(release);
  setTimeout(answer, 0);
  return { couldTakeFocus: () => could };
}

// What the announcer of the page holds, one entry for each announcement, in
// the order in which they arrived (src/components/announcer.tsx). The
// announcer is found by its role and name, as assistive technologies find
// it, and the function throws while they cannot reach it or one of its
// announcements, such as when an open modal overlay hides the announcer or
// the nodes added inside it, so a check that retries, such as expect.poll,
// waits until they can.
export function announcements(): string[] {
  const region = page.getByRole("status", { name: "Announcements" }).element();
  if (!inReach(region)) {
    throw new Error("The announcer is out of reach of assistive technologies");
  }
  const nodes = Array.from(region.children);
  if (!nodes.every(inReach)) {
    throw new Error(
      "An announcement is out of reach of assistive technologies",
    );
  }
  return nodes.map((node) => node.textContent ?? "");
}

// How many announcements of the announcer of the page say the words, such
// as those of a message, which the message area announces once, and which
// the part of the screen where the user acted does not announce again.
export function timesAnnounced(words: string): number {
  return announcements().filter((announced) => announced === words).length;
}

// The node of the announcer of the page that holds the words, or null while
// it holds none: a new announcement with the same words is a new node, which
// assistive technologies announce again.
export function announcementNode(words: string): Element | null {
  return page
    .getByRole("status", { name: "Announcements" })
    .getByText(words, { exact: true })
    .query();
}

// Whether the announcer of the page holds the words in a node other than the
// one before, as a new announcement with the same words.
export function announcedAgain(words: string, before: Element | null): boolean {
  const node = announcementNode(words);
  return node !== null && node !== before;
}
