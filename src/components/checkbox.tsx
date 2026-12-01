import { Check } from "lucide-react";
import { useId, type ReactNode } from "react";
import { Checkbox as AriaCheckbox } from "react-aria-components";

interface CheckboxProps {
  // The value that the checkbox adds to the values of its group.
  value: string;
  // Its label, which follows the box.
  children: ReactNode;
}

// A checkbox of a group of checkboxes (docs/design-system.md, Forms): a box
// of 16 px with a border-strong boundary and a 4 px radius, and when it is
// selected an accent fill with check in on-accent, then its label in text-14,
// 6 px later. The box and the label are one target, at least 24 px high, and
// the focus ring goes around the box on keyboard focus.
export function Checkbox({ value, children }: CheckboxProps) {
  return (
    <AriaCheckbox
      value={value}
      className="group inline-flex min-h-6 cursor-default items-center gap-1.5 text-14 text-fg"
    >
      <span
        aria-hidden
        className="flex size-4 shrink-0 items-center justify-center rounded border border-border-strong bg-surface group-data-focus-visible:outline-2 group-data-focus-visible:outline-offset-2 group-data-focus-visible:outline-focus group-data-selected:border-accent group-data-selected:bg-accent"
      >
        <Check className="hidden size-3 text-on-accent group-data-selected:block" />
      </span>
      {children}
    </AriaCheckbox>
  );
}

interface CheckboxFieldProps {
  // Its label, which follows the box and names it, such as a name with an
  // icon that is hidden from assistive technologies.
  children: ReactNode;
  // What checking it means, below its label.
  description: string;
  isSelected: boolean;
  onChange: (selected: boolean) => void;
  // Whether the choice cannot change, as while the change that sends it is
  // in progress: the checkbox keeps its look and the focus.
  isReadOnly?: boolean | undefined;
}

// A checkbox of a form that stands alone, such as Confidential in Create
// Ticket (docs/design-system.md, Forms): a box of 16 px with a border-strong
// boundary and a 4 px radius, and when it is selected an accent fill with
// check in on-accent, then, 8 px later, its label in text-15 and below it
// its meaning in text-13, fg-muted, as an option of a group of radio buttons
// shows them. The box and the label are one target, and the focus ring goes
// around the box on keyboard focus. Assistive technologies read the label as
// its name and its meaning as its description.
export function CheckboxField({
  children,
  description,
  isSelected,
  onChange,
  isReadOnly = false,
}: CheckboxFieldProps) {
  const descriptionId = useId();
  return (
    <div className="flex flex-col">
      <AriaCheckbox
        isSelected={isSelected}
        onChange={onChange}
        isReadOnly={isReadOnly}
        aria-describedby={descriptionId}
        className="group flex w-fit cursor-default items-start gap-2 text-15 text-fg"
      >
        <span
          aria-hidden
          className="mt-1 flex size-4 shrink-0 items-center justify-center rounded border border-border-strong bg-surface group-data-focus-visible:outline-2 group-data-focus-visible:outline-offset-2 group-data-focus-visible:outline-focus group-data-selected:border-accent group-data-selected:bg-accent"
        >
          <Check className="hidden size-3 text-on-accent group-data-selected:block" />
        </span>
        <span className="inline-flex items-center gap-1.5">{children}</span>
      </AriaCheckbox>
      <span id={descriptionId} className="ps-6 text-13 text-fg-muted">
        {description}
      </span>
    </div>
  );
}
