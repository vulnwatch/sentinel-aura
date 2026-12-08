import { useCallback, useState, type ReactNode, type RefCallback } from "react";
import { Announcement } from "./announcer";

// The announcement of the errors of a submission that failed, of a form, a
// dialog, or the popover of a field, which the announcer of the page makes
// while the focus stays where it was (docs/behaviors.md, Accessibility,
// Announcements; 4.1.3 Status Messages). The message at the top of a dialog
// announces itself (DialogErrorMessage, src/components/modal-dialog.tsx);
// the errors of the fields are announced each after the label of its field,
// so that a user who does not see the form learns which field to correct.

// The label of a field and its error, or undefined while it has none.
export type LabeledError = readonly [label: string, error: string | undefined];

// The words that announce the errors of the fields, in the order given, which
// is that of the form, such as "Title: Enter at most 256 characters.", or ""
// without an error.
export function fieldErrorsText(errors: readonly LabeledError[]): string {
  return errors
    .flatMap(([label, error]) =>
      error === undefined ? [] : [`${label}: ${error}`],
    )
    .join(" ");
}

interface Announced {
  // A new key for each announcement, so that the same words are announced
  // again.
  key: number;
  text: string;
}

export interface ErrorAnnouncement {
  // Announces the words, once for each submission that fails, fixed as it
  // fails, so that they do not change, and are not announced again, as the
  // user corrects the input. Empty words announce nothing.
  announce: (text: string) => void;
  // The ref of a form that leaves checks to the browser, such as a required
  // field: React Aria moves the focus to the first field that fails them,
  // which assistive technologies read with its error; when that field holds
  // the focus already, as after Enter in it, it is not read again, so this
  // announces its error.
  formRef: RefCallback<HTMLFormElement>;
  // The announcement, which the component places anywhere inside the
  // announcer, and which leaves the announcer with the component.
  announcement: ReactNode;
}

// The first field of the form that fails the browser's check, to which React
// Aria moves the focus.
function firstInvalid(form: HTMLFormElement): Element | undefined {
  return [...form.elements].find(
    (element) =>
      "validity" in element &&
      element.validity instanceof ValidityState &&
      !element.validity.valid,
  );
}

// The label of a field as it shows, without what follows it in an element of
// its own, such as " (optional)" (src/components/text-field.tsx).
function labelOf(field: HTMLInputElement | HTMLTextAreaElement): string {
  const label = field.labels?.[0];
  if (label === undefined) {
    return "";
  }
  return [...label.childNodes]
    .filter((node) => node.nodeType === Node.TEXT_NODE)
    .map((node) => node.textContent)
    .join("")
    .trim();
}

export function useErrorAnnouncement(): ErrorAnnouncement {
  const [announced, setAnnounced] = useState<Announced>();
  const announce = useCallback((text: string) => {
    if (text !== "") {
      setAnnounced((current) => ({ key: (current?.key ?? 0) + 1, text }));
    }
  }, []);

  // In the capture phase, before React Aria moves the focus: the event does
  // not bubble.
  const formRef = useCallback(
    (form: HTMLFormElement | null) => {
      if (form === null) {
        return undefined;
      }
      const onInvalid = (event: Event) => {
        const field = event.target;
        if (
          (field instanceof HTMLInputElement ||
            field instanceof HTMLTextAreaElement) &&
          field === document.activeElement &&
          field === firstInvalid(form)
        ) {
          announce(
            fieldErrorsText([[labelOf(field), field.validationMessage]]),
          );
        }
      };
      form.addEventListener("invalid", onInvalid, true);
      return () => {
        form.removeEventListener("invalid", onInvalid, true);
      };
    },
    [announce],
  );

  return {
    announce,
    formRef,
    announcement: (
      <Announcement id={announced?.key}>{announced?.text ?? ""}</Announcement>
    ),
  };
}
