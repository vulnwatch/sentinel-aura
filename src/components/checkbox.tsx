import { Check } from "lucide-react";
import { useId, type ReactNode } from "react";
import {
  CheckboxButton,
  CheckboxField as AriaCheckboxField,
} from "react-aria-components";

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
    <AriaCheckboxField value={value} className="flex">
      <CheckboxButton className="group inline-flex min-h-6 cursor-default items-center gap-1.5 text-14 text-fg">
        <span
          aria-hidden
          className="flex size-4 shrink-0 items-center justify-center rounded border border-border-strong bg-surface group-data-focus-visible:outline-2 group-data-focus-visible:outline-offset-2 group-data-focus-visible:outline-focus group-data-selected:border-accent group-data-selected:bg-accent"
        >
          <Check className="hidden size-3 text-on-accent group-data-selected:block" />
        </span>
        {children}
      </CheckboxButton>
    </AriaCheckboxField>
  );
}

// How the meaning of a checkbox that stands alone looks: as what checking it
// means, in text-13, fg-muted; or as the value that checking it chooses, such
// as the title of a CVE in place of the text of a field, in text-15, fg
// (docs/design-system.md, Forms).
const MEANING_LOOKS = {
  meaning: "text-13 text-fg-muted",
  value: "text-15 text-fg",
} as const;

interface CheckboxFieldProps {
  // Its label, which follows the box and names it, such as a name with an
  // icon that is hidden from assistive technologies.
  children: ReactNode;
  // What checking it means, below its label: a text, or the value that
  // checking it chooses, which can hold more than its text, such as the
  // Show more of a description cut to its first lines.
  description: ReactNode;
  // The look of the meaning (MEANING_LOOKS).
  descriptionLook?: keyof typeof MEANING_LOOKS;
  // The id of the element of the meaning that holds the text that describes
  // the checkbox, for a meaning that holds more than that text, such as Show
  // more, which assistive technologies would read in the description too;
  // otherwise the whole meaning describes it.
  descriptionTextId?: string | undefined;
  // The ids of the elements that describe it too, after its meaning, such as
  // the line below the field that it disables, which says what the change
  // does with the text of that field.
  alsoDescribedBy?: string | undefined;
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
// its meaning, as an option of a group of radio buttons shows them. The box
// and the label are one target, and the focus ring goes around the box on
// keyboard focus. Assistive technologies read the label as its name and its
// meaning, then what else describes it, as its description.
export function CheckboxField({
  children,
  description,
  descriptionLook = "meaning",
  descriptionTextId,
  alsoDescribedBy,
  isSelected,
  onChange,
  isReadOnly = false,
}: CheckboxFieldProps) {
  const descriptionId = useId();
  const describedBy = [descriptionTextId ?? descriptionId, alsoDescribedBy]
    .filter((id) => id !== undefined)
    .join(" ");
  return (
    <AriaCheckboxField
      isSelected={isSelected}
      onChange={onChange}
      isReadOnly={isReadOnly}
      aria-describedby={describedBy}
      className="flex flex-col"
    >
      <CheckboxButton className="group flex w-fit cursor-default items-start gap-2 text-15 text-fg">
        <span
          aria-hidden
          className="mt-1 flex size-4 shrink-0 items-center justify-center rounded border border-border-strong bg-surface group-data-focus-visible:outline-2 group-data-focus-visible:outline-offset-2 group-data-focus-visible:outline-focus group-data-selected:border-accent group-data-selected:bg-accent"
        >
          <Check className="hidden size-3 text-on-accent group-data-selected:block" />
        </span>
        <span className="inline-flex items-center gap-1.5">{children}</span>
      </CheckboxButton>
      <div
        id={descriptionId}
        className={`ps-6 ${MEANING_LOOKS[descriptionLook]}`}
      >
        {description}
      </div>
    </AriaCheckboxField>
  );
}
