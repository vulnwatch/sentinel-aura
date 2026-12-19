import { page, type Locator } from "vitest/browser";

// Moves the pointer to a corner of the window that the element does not
// cover. Vitest runs several test files one after another in each page, so
// the pointer rests where an earlier test left it, and where it rests on the
// element, the element shows its look under the pointer
// (docs/conventions.md, Tests). userEvent.unhover is no substitute: it moves
// the pointer to the center of the body, which the element can cover. React
// renders the end of React Aria's hover before the move returns, so the test
// reads the look at rest at once.
export async function pointerAwayFrom(element: Locator): Promise<void> {
  const box = element.element().getBoundingClientRect();
  const width = window.innerWidth;
  const height = window.innerHeight;
  const corners = [
    { x: 0, y: 0 },
    { x: width - 1, y: 0 },
    { x: 0, y: height - 1 },
    { x: width - 1, y: height - 1 },
  ];
  const corner =
    corners.find(
      ({ x, y }) =>
        x < box.left || x >= box.right || y < box.top || y >= box.bottom,
    ) ?? corners[0]!;
  // The root element starts at the top left corner of the window unless the
  // page scrolls; force skips the check that the pointer reaches the root
  // element itself, since an element of the page lies over it.
  const root = document.documentElement.getBoundingClientRect();
  await page.elementLocator(document.documentElement).hover({
    position: { x: corner.x - root.left, y: corner.y - root.top },
    force: true,
  });
}

// Starts a press of the pointer of a mouse on the element, at its center,
// with the event that the browser sends as a press starts, and nothing else:
// the pointer does not move. An action of Vitest, such as click, moves the
// pointer onto the element first, which starts the delays of what the
// pointer leaves, such as the delay to close a preview, and moves a fake
// clock for as long as it runs (docs/conventions.md, Tests), so a check of
// what the press alone does, such as closing a preview at once, could pass
// through those delays instead.
export function pressStartOn(element: Element): void {
  const box = element.getBoundingClientRect();
  element.dispatchEvent(
    new PointerEvent("pointerdown", {
      bubbles: true,
      cancelable: true,
      composed: true,
      pointerId: 1,
      pointerType: "mouse",
      isPrimary: true,
      button: 0,
      buttons: 1,
      clientX: box.left + box.width / 2,
      clientY: box.top + box.height / 2,
    }),
  );
}
