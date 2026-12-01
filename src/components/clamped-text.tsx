import { useId, useLayoutEffect, useRef, useState } from "react";
import { Button as AriaButton } from "react-aria-components";
import { FOCUS_RING } from "./focus-ring";

interface ClampedTextProps {
  // The text, such as the description of a CVE.
  children: string;
  // The id of the element of the text, without Show more, such as for a
  // control that the text describes.
  id?: string | undefined;
}

// The description of a record on its detail screen, cut to its first four
// lines, the last ending with an ellipsis, when it is longer, with Show more
// below it, a button in link, text-14, weight 500, that shows the text whole
// and becomes Show less (docs/design-system.md, Main Content). The text is
// running text, at most 720 px wide, which keeps its line breaks, shows a
// run of spaces as one, and breaks a word longer than its place; it shows as
// written, as plain text. It is cut on the screen only, so assistive
// technologies read it whole, and the button states whether the text is
// expanded. Whether the text is longer than four lines follows its
// width, as the window and the text size change, and is measured again for
// another text, which starts cut.
export function ClampedText({ children, id }: ClampedTextProps) {
  return (
    <Clamped key={children} id={id}>
      {children}
    </Clamped>
  );
}

function Clamped({ children, id: givenId }: ClampedTextProps) {
  const generatedId = useId();
  const id = givenId ?? generatedId;
  const text = useRef<HTMLParagraphElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [longer, setLonger] = useState(false);
  useLayoutEffect(() => {
    const element = text.current;
    if (element === null || expanded) {
      return undefined;
    }
    const measure = () => {
      setLonger(element.scrollHeight > element.clientHeight);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    measure();
    return () => {
      observer.disconnect();
    };
  }, [expanded]);
  return (
    <div className="flex max-w-180 flex-col items-start gap-1">
      <p
        ref={text}
        id={id}
        className={`max-w-full whitespace-pre-line wrap-break-word ${expanded ? "" : "line-clamp-4"}`}
      >
        {children}
      </p>
      {(longer || expanded) && (
        <AriaButton
          aria-expanded={expanded}
          aria-controls={id}
          onPress={() => {
            setExpanded(!expanded);
          }}
          className={`inline-flex h-6 items-center rounded text-14 font-medium text-link data-hovered:underline ${FOCUS_RING}`}
        >
          {expanded ? "Show less" : "Show more"}
        </AriaButton>
      )}
    </div>
  );
}
