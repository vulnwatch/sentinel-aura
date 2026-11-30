import { ChevronDown } from "lucide-react";
import type { ReactNode, Ref } from "react";
import {
  Button as AriaButton,
  Label,
  ListBox,
  Popover,
  Select,
  SelectValue,
} from "react-aria-components";
import { FOCUS_RING } from "./focus-ring";
import { Option, OPTIONS_POPOVER } from "./options";
import { FieldErrorMessage } from "./text-field";

export interface FieldOption<T extends string> {
  // The value that the field holds when the option is chosen.
  value: T;
  // Its label, which the field shows once it is chosen, and by which the
  // keyboard finds it.
  label: string;
  // What the option shows in place of its label, such as a severity with its
  // mark, in the option and in the field once it is chosen.
  content?: ReactNode;
}

interface SelectFieldProps<T extends string> {
  // The label above the field.
  label: string;
  // The name of the field in its form, by which an error of the form finds
  // it.
  name: string;
  options: readonly FieldOption<T>[];
  // The option chosen, or null before the user chooses one, which shows the
  // field empty.
  value: T | null;
  // Whether the field may stay empty, which its label states.
  optional?: boolean;
  onChange: (value: T) => void;
  // The button of the field, which a form focuses when the field has an
  // error.
  buttonRef?: Ref<HTMLButtonElement>;
  // What sets the value while another field of the form disables the field,
  // such as "From the CVE" for the severity of a Ticket with a CVE ID, or
  // undefined while the field is enabled.
  disabledValue?: string | undefined;
}

// A select of a form (docs/design-system.md, Forms): its label above it, in
// text-15, weight 500, then a field-like button 40 px high that shows the
// option chosen and ends with chevron-down, which opens the options below it
// as a menu, at least as wide as the button, each 36 px high with check at
// its end when it is chosen; and its error after it, as the error of every
// field of a form. While another field disables it, it shows what sets its
// value in place of a value, in fg-muted, at 60 % opacity, as a disabled
// button does, and keeps the option chosen for when it is enabled again.
export function SelectField<T extends string>({
  label,
  name,
  options,
  value,
  optional = false,
  onChange,
  buttonRef,
  disabledValue,
}: SelectFieldProps<T>) {
  const chosen = options.find((option) => option.value === value);
  const disabled = disabledValue !== undefined;
  return (
    <Select
      name={name}
      value={disabled ? null : value}
      isDisabled={disabled}
      onChange={(key) => {
        const option = options.find((item) => item.value === key);
        if (option !== undefined) {
          onChange(option.value);
        }
      }}
      className="group/select flex flex-col gap-1.5"
    >
      <Label className="text-15 font-medium">
        {label}
        {optional && (
          <span className="font-normal text-fg-muted"> (optional)</span>
        )}
      </Label>
      <AriaButton
        ref={buttonRef}
        className={`flex h-10 items-center justify-between gap-2 rounded-md border border-border-strong bg-surface px-4 text-start text-15 text-fg group-data-invalid/select:border-2 group-data-invalid/select:border-danger-icon group-data-invalid/select:px-3.75 data-disabled:opacity-60 ${FOCUS_RING}`}
      >
        <SelectValue className="flex min-w-0 items-center">
          {({ selectedText, isPlaceholder }) => (
            <span className="truncate">
              {disabled ? (
                <span className="text-fg-muted">{disabledValue}</span>
              ) : isPlaceholder ? (
                ""
              ) : (
                (chosen?.content ?? selectedText)
              )}
            </span>
          )}
        </SelectValue>
        <ChevronDown aria-hidden className="size-4 shrink-0 text-fg-muted" />
      </AriaButton>
      <FieldErrorMessage />
      <Popover offset={4} className={OPTIONS_POPOVER}>
        <ListBox className="outline-none">
          {options.map((option) => (
            <Option
              key={option.value}
              id={option.value}
              textValue={option.label}
            >
              {option.content ?? option.label}
            </Option>
          ))}
        </ListBox>
      </Popover>
    </Select>
  );
}
