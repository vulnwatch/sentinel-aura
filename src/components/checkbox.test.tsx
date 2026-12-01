import { Lock } from "lucide-react";
import { useState } from "react";
import { CheckboxGroup, Label } from "react-aria-components";
import { describe, expect, test } from "vitest";
import { page, userEvent, type Locator } from "vitest/browser";
import { render } from "vitest-browser-react";
import "../styles.css";
import { Checkbox, CheckboxField } from "./checkbox";
import { ClampedText } from "./clamped-text";

// A checkbox of a group of checkboxes, and a checkbox that stands alone in a
// form (docs/design-system.md, Forms), in the light theme.

// The colors of docs/design-system.md (Color Tokens) in the light theme.
const FG = "rgb(31, 35, 40)";
const FG_MUTED = "rgb(89, 99, 110)";
const SURFACE = "rgb(255, 255, 255)";
const BORDER_STRONG = "rgb(129, 139, 152)";
const ACCENT = "rgb(9, 105, 218)";
const ON_ACCENT = "rgb(255, 255, 255)";
const FOCUS = "rgb(9, 105, 218)";

// A group whose checkboxes start each its own line at the start of the group:
// Critical with its label as text, and High with its label in an element of
// its own, as a label with a mark.
async function renderGroup() {
  const screen = await render(
    <CheckboxGroup className="flex flex-col items-start">
      <Label>Severity</Label>
      <Checkbox value="critical">Critical</Checkbox>
      <Checkbox value="high">
        <span>High</span>
      </Checkbox>
    </CheckboxGroup>,
  );
  return {
    screen,
    group: screen.getByRole("group", { name: "Severity" }),
    critical: screen.getByRole("checkbox", { name: "Critical" }),
    // The whole target of Critical, its box and its label, which its text
    // finds.
    target: screen.getByText("Critical", { exact: true }),
  };
}

// The box of a checkbox, which is hidden from assistive technologies: what
// shows at the start of the line of its label, inside its boundary.
function boxOf(group: Locator, label: Locator): Element {
  const { left } = group.element().getBoundingClientRect();
  const { top, height } = label.element().getBoundingClientRect();
  return document.elementFromPoint(left + 1, top + height / 2)!;
}

// What shows at the center of the box, where its check shows.
function centerOf(box: Element): Element {
  const { left, top, width, height } = box.getBoundingClientRect();
  return document.elementFromPoint(left + width / 2, top + height / 2)!;
}

test("is named by its label, in its group", async () => {
  const { group, critical } = await renderGroup();

  await expect.element(critical).toBeVisible();
  await expect.element(critical).not.toBeChecked();
  await expect
    .element(group.getByRole("checkbox", { name: "High" }))
    .toBeVisible();
});

test("toggles when the user clicks its label or its box", async () => {
  const { group, critical, target } = await renderGroup();

  await target.click();
  await expect.element(critical).toBeChecked();

  const box = boxOf(group, target).getBoundingClientRect();
  const start = target.element().getBoundingClientRect();
  await target.click({
    position: {
      x: box.left - start.left + box.width / 2,
      y: box.top - start.top + box.height / 2,
    },
  });
  await expect.element(critical).not.toBeChecked();
});

test("toggles with Space", async () => {
  const { critical } = await renderGroup();

  await userEvent.keyboard("{Tab}");
  await expect.element(critical).toHaveFocus();
  await userEvent.keyboard(" ");
  await expect.element(critical).toBeChecked();
  await userEvent.keyboard(" ");
  await expect.element(critical).not.toBeChecked();
});

test("shows a box of 16 px with a border-strong boundary and a 4 px radius on surface, without its check, while it is not selected", async () => {
  const { group, target } = await renderGroup();
  await expect.element(target).toBeVisible();
  const box = boxOf(group, target);
  const style = getComputedStyle(box);

  const { width, height } = box.getBoundingClientRect();
  expect([width, height]).toEqual([16, 16]);
  expect([
    style.borderTopWidth,
    style.borderTopColor,
    style.borderTopLeftRadius,
    style.backgroundColor,
  ]).toEqual(["1px", BORDER_STRONG, "4px", SURFACE]);
  expect(centerOf(box)).toBe(box);
});

test("fills its box with accent, with its check in on-accent, while it is selected", async () => {
  const { group, critical, target } = await renderGroup();

  await target.click();

  await expect.element(critical).toBeChecked();
  const box = boxOf(group, target);
  const style = getComputedStyle(box);
  expect([style.borderTopColor, style.backgroundColor]).toEqual([
    ACCENT,
    ACCENT,
  ]);
  const check = centerOf(box);
  expect(check).toBeInstanceOf(SVGElement);
  expect(box.contains(check)).toBe(true);
  expect(getComputedStyle(check).color).toBe(ON_ACCENT);
});

test("is a target at least 24 px high, its label in text-14 and fg, 6 px after its box", async () => {
  const { screen, group, target } = await renderGroup();
  const high = screen.getByText("High", { exact: true });

  await expect.element(target).toBeVisible();
  const style = getComputedStyle(target.element());
  expect(
    target.element().getBoundingClientRect().height,
  ).toBeGreaterThanOrEqual(24);
  expect([style.fontSize, style.color]).toEqual(["14px", FG]);
  expect(
    high.element().getBoundingClientRect().left -
      boxOf(group, high).getBoundingClientRect().right,
  ).toBe(6);
});

test("shows the focus ring around its box on keyboard focus", async () => {
  const { group, critical, target } = await renderGroup();
  await expect.element(target).toBeVisible();
  expect(getComputedStyle(boxOf(group, target)).outlineStyle).toBe("none");

  await userEvent.keyboard("{Tab}");

  await expect.element(critical).toHaveFocus();
  const style = getComputedStyle(boxOf(group, target));
  expect([
    style.outlineStyle,
    style.outlineWidth,
    style.outlineColor,
    style.outlineOffset,
  ]).toEqual(["solid", "2px", FOCUS, "2px"]);
});

// What checking Confidential, a checkbox that stands alone, means.
const MEANING =
  "Only the users who see every Ticket see it. For a fictional embargo.";

interface ConfidentialFieldProps {
  readOnly?: boolean;
  onChange?: (selected: boolean) => void;
}

// Confidential, not checked at first, with lock after its label.
function ConfidentialField({
  readOnly = false,
  onChange = () => undefined,
}: ConfidentialFieldProps) {
  const [selected, setSelected] = useState(false);
  return (
    <CheckboxField
      description={MEANING}
      isSelected={selected}
      onChange={(value) => {
        setSelected(value);
        onChange(value);
      }}
      isReadOnly={readOnly}
    >
      Confidential
      <Lock aria-hidden className="size-3.5 shrink-0 text-fg-muted" />
    </CheckboxField>
  );
}

async function renderField(props: ConfidentialFieldProps = {}) {
  const screen = await render(<ConfidentialField {...props} />);
  return {
    screen,
    checkbox: screen.getByRole("checkbox", {
      name: "Confidential",
      exact: true,
    }),
    label: screen.getByText("Confidential", { exact: true }),
    meaning: screen.getByText(MEANING, { exact: true }),
  };
}

// The box of a checkbox that stands alone, which is hidden from assistive
// technologies: what shows at the start of the line of its label, at the
// start of the page.
function fieldBoxOf(
  screen: Awaited<ReturnType<typeof render>>,
  label: Locator,
): Element {
  const { left } = screen.container.getBoundingClientRect();
  const { top, height } = label.element().getBoundingClientRect();
  return document.elementFromPoint(left + 1, top + height / 2)!;
}

// Waits until the browser has rendered two more frames, after which React
// has rendered what an event set.
async function nextFrames() {
  await new Promise((done) => requestAnimationFrame(done));
  await new Promise((done) => requestAnimationFrame(done));
}

describe("a checkbox that stands alone in a form", () => {
  test("is named by its label alone, without the icon after it, and read with its meaning as its description", async () => {
    const { checkbox } = await renderField();

    await expect.element(checkbox).toBeInTheDocument();
    await expect.element(checkbox).not.toBeChecked();
    await expect.element(checkbox).toHaveAccessibleDescription(MEANING);
  });

  test("shows the choice that its form holds, and gives a change of it, without being read-only unless its form says so", async () => {
    const choices: boolean[] = [];
    const screen = await render(
      <CheckboxField
        description={MEANING}
        isSelected
        onChange={(selected) => choices.push(selected)}
      >
        Confidential
      </CheckboxField>,
    );
    const checkbox = screen.getByRole("checkbox", { name: "Confidential" });
    await expect.element(checkbox).toBeChecked();

    await screen.getByText("Confidential", { exact: true }).click();

    await expect.poll(() => choices).toEqual([false]);
  });

  test("toggles when the user clicks its label or its box, and with Space, giving each choice", async () => {
    const choices: boolean[] = [];
    const { screen, checkbox, label } = await renderField({
      onChange: (selected) => choices.push(selected),
    });

    await label.click();
    await expect.element(checkbox).toBeChecked();

    await page.elementLocator(fieldBoxOf(screen, label)).click();
    await expect.element(checkbox).not.toBeChecked();

    checkbox.element().focus();
    await userEvent.keyboard(" ");
    await expect.element(checkbox).toBeChecked();
    expect(choices).toEqual([true, false, true]);
  });

  test("keeps its choice and the focus while it is read-only, as while the change that sends it is in progress", async () => {
    const choices: boolean[] = [];
    const onChange = (selected: boolean) => choices.push(selected);
    const { screen, checkbox, label } = await renderField({ onChange });
    await userEvent.keyboard("{Tab}");
    await expect.element(checkbox).toHaveFocus();
    await userEvent.keyboard(" ");
    await expect.element(checkbox).toBeChecked();

    await screen.rerender(<ConfidentialField readOnly onChange={onChange} />);
    await userEvent.keyboard(" ");
    await label.click();

    await nextFrames();
    await expect.element(checkbox).toBeChecked();
    await expect.element(checkbox).toHaveFocus();
    await expect.element(checkbox).not.toBeDisabled();
    expect(choices).toEqual([true]);
  });

  test("shows a box of 16 px with a border-strong boundary and a 4 px radius, its label in text-15 and fg 8 px after it, and its meaning below the label, in text-13 and fg-muted", async () => {
    const { screen, label, meaning } = await renderField();
    await expect.element(meaning).toBeVisible();
    const box = fieldBoxOf(screen, label);
    const style = getComputedStyle(box);

    const { width, height, right } = box.getBoundingClientRect();
    expect([width, height]).toEqual([16, 16]);
    expect([
      style.borderTopWidth,
      style.borderTopColor,
      style.borderTopLeftRadius,
      style.backgroundColor,
    ]).toEqual(["1px", BORDER_STRONG, "4px", SURFACE]);
    const labelBox = label.element().getBoundingClientRect();
    expect(labelBox.left - right).toBe(8);
    const labelStyle = getComputedStyle(label.element());
    expect([labelStyle.fontSize, labelStyle.color]).toEqual(["15px", FG]);
    // Where the text of the meaning shows.
    const text = document.createRange();
    text.selectNodeContents(meaning.element());
    const meaningBox = text.getBoundingClientRect();
    expect(meaningBox.top).toBeGreaterThanOrEqual(labelBox.bottom);
    expect(meaningBox.left).toBe(labelBox.left);
    const meaningStyle = getComputedStyle(meaning.element());
    expect([meaningStyle.fontSize, meaningStyle.color]).toEqual([
      "13px",
      FG_MUTED,
    ]);
  });

  test("fills its box with accent, with its check in on-accent, while it is selected", async () => {
    const { screen, checkbox, label } = await renderField();

    await label.click();

    await expect.element(checkbox).toBeChecked();
    const box = fieldBoxOf(screen, label);
    const style = getComputedStyle(box);
    expect([style.borderTopColor, style.backgroundColor]).toEqual([
      ACCENT,
      ACCENT,
    ]);
    const check = centerOf(box);
    expect(check).toBeInstanceOf(SVGElement);
    expect(box.contains(check)).toBe(true);
    expect(getComputedStyle(check).color).toBe(ON_ACCENT);
  });

  test("shows the focus ring around its box on keyboard focus", async () => {
    const { screen, checkbox, label } = await renderField();
    await expect.element(label).toBeVisible();
    expect(getComputedStyle(fieldBoxOf(screen, label)).outlineStyle).toBe(
      "none",
    );

    await userEvent.keyboard("{Tab}");

    await expect.element(checkbox).toHaveFocus();
    const style = getComputedStyle(fieldBoxOf(screen, label));
    expect([
      style.outlineStyle,
      style.outlineWidth,
      style.outlineColor,
      style.outlineOffset,
    ]).toEqual(["solid", "2px", FOCUS, "2px"]);
  });
});

// The title and the description of a fictional advisory, which a checkbox
// chooses in place of the text of a field.
const ADVISORY_TITLE = "Fictional flaw in fictional-zlib";
const ADVISORY_DESCRIPTION = Array.from(
  { length: 40 },
  (_, index) => `Fictional sentence ${index + 1} of the advisory.`,
).join(" ");

describe("a checkbox that stands alone whose meaning is a value", () => {
  test("shows its meaning in text-15 and fg, below its label", async () => {
    const screen = await render(
      <CheckboxField
        description={ADVISORY_TITLE}
        descriptionLook="value"
        isSelected={false}
        onChange={() => undefined}
      >
        Use the title of the advisory
      </CheckboxField>,
    );
    const value = screen.getByText(ADVISORY_TITLE, { exact: true });

    await expect
      .element(
        screen.getByRole("checkbox", { name: "Use the title of the advisory" }),
      )
      .toHaveAccessibleDescription(ADVISORY_TITLE);
    const style = getComputedStyle(value.element());
    expect([style.fontSize, style.color]).toEqual(["15px", FG]);
    // Where the text of the value shows, below the label and aligned with
    // it.
    const text = document.createRange();
    text.selectNodeContents(value.element());
    const label = screen
      .getByText("Use the title of the advisory", { exact: true })
      .element()
      .getBoundingClientRect();
    expect(text.getBoundingClientRect().left).toBe(label.left);
    expect(text.getBoundingClientRect().top).toBeGreaterThanOrEqual(
      label.bottom,
    );
  });

  test("is described by the text of its meaning alone, without Show more, and by the elements that describe it too, in their order", async () => {
    const screen = await render(
      <>
        <CheckboxField
          description={
            <ClampedText id="advisory-text">{ADVISORY_DESCRIPTION}</ClampedText>
          }
          descriptionLook="value"
          descriptionTextId="advisory-text"
          alsoDescribedBy="advisory-line"
          isSelected
          onChange={() => undefined}
        >
          Use the description of the advisory
        </CheckboxField>
        <p id="advisory-line">Save removes this fictional description.</p>
      </>,
    );

    await expect
      .element(screen.getByRole("button", { name: "Show more" }))
      .toBeVisible();
    await expect
      .element(
        screen.getByRole("checkbox", {
          name: "Use the description of the advisory",
        }),
      )
      .toHaveAccessibleDescription(
        `${ADVISORY_DESCRIPTION} Save removes this fictional description.`,
      );
  });
});
