import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { flushSync } from "react-dom";
import {
  isRequestFailure,
  presentChangeFailure,
  type ChangeFailurePresentation,
  type RequestFailure,
} from "../api/errors";
import { Announcement } from "./announcer";
import { useShowMessage, type MessageRecord } from "./message-area";

// The outcome of a change that a screen makes (docs/behaviors.md, Outcome of
// a Change): what shows of it once Sentinel has answered, also after the user
// has left the screen, and its announcement once a read after it arrives.

// Runs what closes an overlay, such as a dialog, its confirmation, a popover,
// or a menu, once Sentinel has answered the change that started there,
// whether it succeeded or failed, so that the focus returns as it does when
// the user closes the overlay (docs/behaviors.md, Accessibility, Dialogs).
// React Aria returns the focus in the next frame, to an element that the
// overlay kept out of reach with inert, which React removes in an effect
// after the render: at once after a render that an event of the user starts,
// but in a later task after one that an answer starts, which can come after
// that frame, so that the focus does not land. A render in flushSync runs
// that effect at once. Every close on an answer runs through it, also one
// that useChangeOutcome runs.
export function closeOnAnswer(close: () => void) {
  flushSync(close);
}

// Whether the component is still on the page, so that the outcome of a
// change that ends after the user left the screen shows in the message area
// instead (docs/behaviors.md, Outcome of a Change).
export function useMounted(): RefObject<boolean> {
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  return mounted;
}

// The callbacks of a change, which apply also once the component that started
// it has left the page: readAgain reads again what the change affects, whatever
// its outcome, and the outcome of a change that ends after the user left the
// screen shows in the message area, naming the record that the change concerns
// with a link to it, and stays there until the user dismisses it
// (docs/behaviors.md, Outcome of a Change). The text of a success, given the
// response of the change, names what it changed. confirmed, when given,
// receives the response of a change that ends while the component is on the
// page, before the reads after it are sent, so that what waits for those reads,
// such as the announcement of the outcome (useOutcomeAfterRead), waits also for
// a read that ends at once; it runs through closeOnAnswer, since it closes the
// dialog of the change. present, when given, presents a failure that ends
// after the user left the screen, for a change whose screen document handles
// codes of it specifically; otherwise it has the presentation of a change.
export function useChangeOutcome<TData>(
  record: MessageRecord,
  success: (data: TData) => string,
  readAgain: () => void,
  confirmed?: (data: TData) => void,
  present: (
    failure: RequestFailure,
  ) => ChangeFailurePresentation | undefined = presentChangeFailure,
) {
  const mounted = useMounted();
  const showMessage = useShowMessage();
  return {
    gcTime: 0,
    onSuccess: (data: TData) => {
      if (!mounted.current) {
        showMessage({ tone: "success", text: success(data), record });
      } else if (confirmed !== undefined) {
        // confirmed closes the dialog of the change, when it does
        // (closeOnAnswer).
        closeOnAnswer(() => {
          confirmed(data);
        });
      }
    },
    onError: (failure: unknown) => {
      if (mounted.current || !isRequestFailure(failure)) {
        return;
      }
      const presentation = present(failure);
      if (presentation !== undefined) {
        showMessage({
          tone: presentation.unconfirmed ? "warning" : "danger",
          text: presentation.message,
          reference: presentation.reference,
          record,
        });
      }
    },
    onSettled: () => {
      readAgain();
    },
  };
}

// The announcement of the outcome of a change, with a key that changes with
// each, so that the same text is announced again.
interface OutcomeAnnouncement {
  key: number;
  text: string;
}

// The text of an outcome that the message area shows, with whether it stays
// there until the user dismisses it, since it says what the screen does not
// show, as its screen document states (docs/behaviors.md, Outcome of a
// Change).
export interface StayingText {
  text: string;
  stays: boolean;
}

// The text of an outcome, or what gives it once the read has arrived, such
// as a text that depends on the data of that read.
export type OutcomeText = string | (() => string | StayingText);

// The outcome of a change, which waits for the first read after it, from the
// instant at which Sentinel confirmed the change, and whether it shows in the
// message area.
interface WaitingOutcome {
  text: OutcomeText;
  at: number;
  message: boolean;
}

// The text of an outcome that waits, and whether its message stays.
function resolve(outcome: WaitingOutcome): StayingText {
  const text =
    typeof outcome.text === "function" ? outcome.text() : outcome.text;
  return typeof text === "string" ? { text, stays: false } : text;
}

function textOf(outcome: WaitingOutcome): string {
  return resolve(outcome).text;
}

// The outcome of a change that ends while the user is on the screen, which
// waits for the first read after it of what the component shows
// (docs/behaviors.md, Outcome of a Change; Accessibility, Announcements): after
// records it once Sentinel has confirmed the change, and region, where the
// screen places it, has the announcer of the page announce it once that read
// has arrived (src/components/announcer.tsx); with inMessageArea, for an
// outcome that shows nowhere where the user acted, the message area shows it
// then instead, also when that read fails, as a message that goes on its own,
// unless its text says that it stays. When that read fails, the result does not
// show where the user acted, so any other outcome shows as a message: in the
// message area, where it stays until the user dismisses it, or where elsewhere
// shows it, such as at the top of an open dialog, which keeps the rest of the
// page out of reach. An outcome whose region is not on the page as its read
// arrives, as in a dialog that has closed meanwhile, shows in the message area
// too, since nothing would announce it, and goes on its own. An outcome that
// still waits as the component leaves the page stays (docs/behaviors.md,
// Outcome of a Change). A text given as a function is taken as the outcome
// shows, so that it can state what that read shows. The outcomes of several
// changes that wait at once, as when the user starts a change before the read
// after the one before it has arrived, each wait for their read, and those that
// one read releases are announced together, in their order, or shown together
// where elsewhere shows them. The record keeps its identity while it names the
// same record, as from useMemo: another record shows at once in the message
// area what waits.
export function useOutcomeAfterRead(
  read: { dataUpdatedAt: number; errorUpdatedAt: number },
  record: MessageRecord,
  elsewhere?: (text: string) => void,
): {
  after: (text: OutcomeText, inMessageArea?: boolean) => void;
  region: ReactNode;
} {
  const showMessage = useShowMessage();
  const [announcement, setAnnouncement] = useState<OutcomeAnnouncement>();
  const waiting = useRef<WaitingOutcome[]>([]);
  // Whether the region is on the page.
  const regionShown = useRef(false);
  // Where an outcome shows after a failed read, as the caller last gave it.
  const failedPlace = useRef(elsewhere);
  useLayoutEffect(() => {
    failedPlace.current = elsewhere;
  }, [elsewhere]);

  // The outcomes that still wait for their read as the component leaves the
  // page, as when the user leaves it or when that read replaces it, such as
  // with a 404 after a change that ended the user's access, show at once in
  // the message area, naming the record, as the outcome of a change that
  // ends after the user left does (useChangeOutcome).
  useEffect(
    () => () => {
      const done = waiting.current;
      waiting.current = [];
      for (const outcome of done) {
        showMessage({ tone: "success", text: textOf(outcome), record });
      }
    },
    [showMessage, record],
  );

  const readAt = read.dataUpdatedAt;
  const failedAt = read.errorUpdatedAt;
  // Each outcome waits for the first read after its change; failed tells
  // that the read failed, so that the outcome shows nowhere where the user
  // acted.
  const release = useCallback(
    (done: readonly WaitingOutcome[], failed: boolean) => {
      waiting.current = waiting.current.filter(
        (outcome) => !done.includes(outcome),
      );
      for (const outcome of done) {
        if (outcome.message) {
          const { text, stays } = resolve(outcome);
          showMessage({
            tone: "success",
            text,
            goesOnItsOwn: !stays,
          });
        }
      }
      const texts = done.filter((outcome) => !outcome.message).map(textOf);
      if (texts.length === 0) {
        return;
      }
      const place = failedPlace.current;
      if (failed && place !== undefined) {
        place(texts.join(" "));
      } else if (failed || !regionShown.current) {
        for (const text of texts) {
          showMessage({ tone: "success", text, goesOnItsOwn: !failed });
        }
      } else {
        setAnnouncement((current) => ({
          key: (current?.key ?? 0) + 1,
          text: texts.join(" "),
        }));
      }
    },
    [showMessage],
  );
  useLayoutEffect(() => {
    const done = waiting.current.filter(
      (outcome) => readAt >= outcome.at || failedAt >= outcome.at,
    );
    if (done.length === 0) {
      return;
    }
    // A read that fails can replace the component in the next render, as a
    // 404 of the record of a screen does: the outcomes that only a failure
    // releases wait for the next frame, by which the cleanup above has shown
    // them in the message area, naming the record, if the component has left
    // the page.
    const failed = done.filter((outcome) => readAt < outcome.at);
    release(
      done.filter((outcome) => readAt >= outcome.at),
      false,
    );
    if (failed.length > 0) {
      requestAnimationFrame(() => {
        release(
          failed.filter((outcome) => waiting.current.includes(outcome)),
          true,
        );
      });
    }
  }, [readAt, failedAt, release]);

  const after = useCallback((text: OutcomeText, inMessageArea = false) => {
    waiting.current = [
      ...waiting.current,
      { text, at: Date.now(), message: inMessageArea },
    ];
  }, []);
  return {
    after,
    region: (
      <OutcomeRegion shownRef={regionShown} announcement={announcement} />
    ),
  };
}

interface OutcomeRegionProps {
  // Whether the region is on the page, which it keeps up to date.
  shownRef: RefObject<boolean>;
  announcement: OutcomeAnnouncement | undefined;
}

// Where the outcomes of useOutcomeAfterRead are announced, as the screen
// places it: its announcement, which the announcer of the page announces
// while the region is on the page.
function OutcomeRegion({ shownRef, announcement }: OutcomeRegionProps) {
  useLayoutEffect(() => {
    shownRef.current = true;
    return () => {
      shownRef.current = false;
    };
  }, [shownRef]);
  return (
    <Announcement id={announcement?.key}>
      {announcement?.text ?? ""}
    </Announcement>
  );
}
