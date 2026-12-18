import { beforeEach } from "vitest";

// Runs in the document of every unit and component test file before its
// tests (vite.config.ts, setupFiles). Vitest runs each test file in an iframe
// of a browser page, and the document of that iframe starts without the focus
// of the browser, which the UI's document has in the tab that the user works
// in. Focusing the iframe's window before each test gives the document of the
// tests that focus, also after an earlier test of the file ended without it.
// Vitest's Playwright provider focuses that window itself only before its
// clicks and the keys of userEvent.keyboard, and only while no element of the
// document has the focus; not before userEvent.tab or a focus that the UI
// moves. So each test starts as the UI does in the user's tab, whatever an
// earlier test did, and does not depend on how Playwright's Firefox moves the
// focus into an iframe, which has changed from one browser build to the next
// (microsoft/playwright#43506). It focuses no element, so a test still fails
// when the UI does not move the focus.
//
// A test that fails also says whether its document had that focus and which
// element last took the focus. Since each test starts with that focus, a
// document without it as a test fails tells a focus that the browser moved
// elsewhere during the test (microsoft/playwright#42933) from a defect of the
// UI or of the test, such as a key that did nothing.

// The element that last took the focus in the current test: the report of a
// failure runs once the test has removed what it rendered.
let lastFocused: Element | null = null;
document.addEventListener("focusin", (event) => {
  lastFocused = event.target instanceof Element ? event.target : null;
});

// An element as a tag with its id and its role, such as
// <section role="dialog">.
function describeElement(element: Element | null): string {
  if (element === null) {
    return "none";
  }
  const id = element.id === "" ? "" : ` id="${element.id}"`;
  const role = element.getAttribute("role");
  return `<${element.tagName.toLowerCase()}${id}${role === null ? "" : ` role="${role}"`}>`;
}

beforeEach(({ onTestFailed }) => {
  window.focus();
  lastFocused = null;
  onTestFailed(() => {
    console.warn(
      `The document of the test ${document.hasFocus() ? "had" : "did not have"} the focus of the browser as it failed; the element that last took the focus: ${describeElement(lastFocused)}.`,
    );
  });
});
