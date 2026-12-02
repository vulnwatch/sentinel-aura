import { beforeEach } from "vitest";

// Runs in the document of every unit and component test file before its
// tests (vite.config.ts, setupFiles). Vitest runs each test file in an iframe
// of a browser page that runs several files one after another. In
// Playwright's Firefox, after an earlier file of the same page moved the
// focus by script, a single focus() of an element in that iframe can leave
// the focus where it was, so a test of the focus fails although the UI asked
// for it (microsoft/playwright#43506). Focusing the iframe's window first
// gives the document of the tests the focus that the UI's document has in
// the tab that the user works in. It focuses no element, so a test still
// fails when the UI does not move the focus.
//
// It does so again before each test, since a test can end with the document
// without that focus, as one that fails during a click can, and the next test
// of the file would then start without it. A test that fails also says
// whether its document had that focus and which element last took the
// focus, so that the failure of a key that did nothing tells a focus that the
// browser moved elsewhere (microsoft/playwright#42933) from a defect of the
// UI.
window.focus();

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
