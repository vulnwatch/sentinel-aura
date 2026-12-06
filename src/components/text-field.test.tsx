import { Eye, EyeOff, type LucideIcon } from "lucide-react";
import { useRef, useState } from "react";
import { Form } from "react-aria-components";
import { describe, expect, test } from "vitest";
import { userEvent, type Locator } from "vitest/browser";
import { render } from "vitest-browser-react";
import "../styles.css";
import { Button } from "./button";
import { Link } from "./link";
import { PasswordField, TextAreaField, TextField } from "./text-field";

// The colors of docs/design-system.md (Color Tokens; Tones) in the light
// theme of the default color scheme.
const FG_MUTED = "rgb(89, 99, 110)";
const BORDER_STRONG = "rgb(129, 139, 152)";
const DANGER_ICON = "rgb(207, 34, 46)";
const DANGER_ON_SOFT = "rgb(164, 14, 38)";

// A form with one field that may not stay empty.
function NameForm() {
  const [value, setValue] = useState("");
  return (
    <Form
      onSubmit={(event) => {
        event.preventDefault();
      }}
    >
      <TextField
        label="Name"
        name="name"
        value={value}
        onChange={setValue}
        validate={(name) => (name === "" ? "Enter a name." : null)}
      />
      <Button type="submit">Save</Button>
    </Form>
  );
}

test("names its control with its label, above it", async () => {
  const screen = await render(<NameForm />);
  const field = screen.getByRole("textbox", { name: "Name" });
  const label = screen.getByText("Name", { exact: true });

  await expect.element(field).toBeVisible();
  expect(label.element().getBoundingClientRect().bottom).toBeLessThanOrEqual(
    field.element().getBoundingClientRect().top,
  );
});

test("is 40 px high, with a boundary in border-strong", async () => {
  const screen = await render(<NameForm />);
  const field = screen.getByRole("textbox", { name: "Name" }).element();

  expect(field.getBoundingClientRect().height).toBe(40);
  expect(getComputedStyle(field).borderTopColor).toBe(BORDER_STRONG);
  expect(getComputedStyle(field).borderTopWidth).toBe("1px");
});

test("states its error after it when the form is submitted, as the description of its control", async () => {
  const screen = await render(<NameForm />);
  const field = screen.getByRole("textbox", { name: "Name" });
  await expect
    .element(screen.getByText("Enter a name."))
    .not.toBeInTheDocument();

  await screen.getByRole("button", { name: "Save" }).click();

  const error = screen.getByText("Enter a name.");
  await expect.element(error).toBeVisible();
  await expect.element(field).toBeInvalid();
  await expect.element(field).toHaveAccessibleDescription("Enter a name.");
  await expect.element(field).toHaveFocus();
  expect(getComputedStyle(field.element()).borderTopColor).toBe(DANGER_ICON);
  expect(getComputedStyle(field.element()).borderTopWidth).toBe("2px");
  expect(field.element().getBoundingClientRect().height).toBe(40);
  expect(getComputedStyle(error.element()).color).toBe(DANGER_ON_SOFT);
  expect(error.element().getBoundingClientRect().top).toBeGreaterThanOrEqual(
    field.element().getBoundingClientRect().bottom,
  );
});

test("clears its error once the value is valid and the user leaves the field", async () => {
  const screen = await render(<NameForm />);
  await screen.getByRole("button", { name: "Save" }).click();
  await expect.element(screen.getByText("Enter a name.")).toBeVisible();

  await screen.getByRole("textbox", { name: "Name" }).fill("Fictional name");
  await userEvent.keyboard("{Tab}");

  await expect
    .element(screen.getByText("Enter a name."))
    .not.toBeInTheDocument();
  await expect
    .element(screen.getByRole("textbox", { name: "Name" }))
    .not.toBeInvalid();
});

// A field whose form focuses its control.
function FocusedField() {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <>
      <TextField label="Name" inputRef={ref} />
      <Button
        onPress={() => {
          ref.current?.focus();
        }}
      >
        Focus the name
      </Button>
    </>
  );
}

test("lets the form reach its control", async () => {
  const screen = await render(<FocusedField />);

  await screen.getByRole("button", { name: "Focus the name" }).click();

  await expect
    .element(screen.getByRole("textbox", { name: "Name" }))
    .toHaveFocus();
});

test("states in its label that it may stay empty, in fg-muted at weight 400 after the name at weight 500", async () => {
  const screen = await render(<TextField label="Title" optional />);

  const field = screen.getByRole("textbox", { name: "Title (optional)" });
  await expect.element(field).toBeVisible();
  const suffix = screen.getByText("(optional)").element();
  expect(getComputedStyle(suffix).color).toBe(FG_MUTED);
  expect(getComputedStyle(suffix).fontWeight).toBe("400");
  const label = screen.getByText("Title (optional)").element();
  expect(getComputedStyle(label).fontWeight).toBe("500");
});

test("names a field that may not stay empty by its label alone", async () => {
  const screen = await render(<TextField label="Address" />);

  await expect
    .element(screen.getByRole("textbox", { name: "Address", exact: true }))
    .toBeVisible();
  expect(screen.getByText("(optional)").query()).toBeNull();
});

test("states what it takes after its control, in text-13 and fg-muted, as the description of its control", async () => {
  const screen = await render(
    <TextField
      label="Vector"
      description="The metrics write it, and a vector entered here chooses them."
    />,
  );
  const field = screen.getByRole("textbox", { name: "Vector" });
  const description = screen.getByText(
    "The metrics write it, and a vector entered here chooses them.",
  );

  await expect
    .element(field)
    .toHaveAccessibleDescription(
      "The metrics write it, and a vector entered here chooses them.",
    );
  expect(
    description.element().getBoundingClientRect().top,
  ).toBeGreaterThanOrEqual(field.element().getBoundingClientRect().bottom);
  const style = getComputedStyle(description.element());
  expect([style.fontSize, style.color]).toEqual(["13px", FG_MUTED]);
});

test("has no description without one", async () => {
  const screen = await render(<TextField label="Vector" />);

  await expect
    .element(screen.getByRole("textbox", { name: "Vector" }))
    .not.toHaveAccessibleDescription();
});

test("shows a value that users copy character by character in monospace, and any other in the font of the text", async () => {
  const screen = await render(
    <>
      <TextField label="Vector" monospace />
      <TextField label="Title" />
    </>,
  );

  const vector = screen.getByRole("textbox", { name: "Vector" }).element();
  const title = screen.getByRole("textbox", { name: "Title" }).element();
  expect(getComputedStyle(vector).fontFamily).toContain("monospace");
  expect(getComputedStyle(title).fontFamily).not.toContain("monospace");
  expect(getComputedStyle(title).fontFamily).toContain("Inter");
});

// A form with a multi-line field of at most 20 characters.
function DescriptionForm() {
  const [value, setValue] = useState("");
  return (
    <Form
      onSubmit={(event) => {
        event.preventDefault();
      }}
    >
      <TextAreaField
        label="Description"
        name="description"
        optional
        value={value}
        onChange={setValue}
        validate={(text) =>
          text.length > 20 ? "Enter at most 20 characters." : null
        }
      />
      <Button type="submit">Save</Button>
    </Form>
  );
}

// A multi-line field whose form focuses its control.
function FocusedArea() {
  const ref = useRef<HTMLTextAreaElement>(null);
  return (
    <>
      <TextAreaField label="Description" inputRef={ref} />
      <Button
        onPress={() => {
          ref.current?.focus();
        }}
      >
        Focus the description
      </Button>
    </>
  );
}

// A form with a multi-line field whose error the form holds, which it takes
// away once the input changes.
function HeldErrorForm() {
  const [value, setValue] = useState("Fictional text too long");
  return (
    <Form>
      <TextAreaField
        label="Description"
        name="description"
        optional
        description="What the issue is."
        value={value}
        onChange={setValue}
        error={
          value === "Fictional text too long"
            ? "Enter at most 4,096 characters."
            : undefined
        }
      />
    </Form>
  );
}

describe("a multi-line field", () => {
  test("names its control with its label, above it, and keeps the line breaks of its text", async () => {
    const screen = await render(<DescriptionForm />);
    const field = screen.getByRole("textbox", {
      name: "Description (optional)",
    });

    await field.fill("First line\nSecond line");

    await expect.element(field).toHaveValue("First line\nSecond line");
    expect(
      screen
        .getByText("Description (optional)")
        .element()
        .getBoundingClientRect().bottom,
    ).toBeLessThanOrEqual(field.element().getBoundingClientRect().top);
  });

  test("is at least 88 px high, three lines of text, with a boundary in border-strong, and lets the user make it taller", async () => {
    const screen = await render(<DescriptionForm />);
    const field = screen
      .getByRole("textbox", { name: "Description (optional)" })
      .element();

    expect(field.getBoundingClientRect().height).toBeGreaterThanOrEqual(88);
    expect(getComputedStyle(field).borderTopColor).toBe(BORDER_STRONG);
    expect(getComputedStyle(field).borderTopWidth).toBe("1px");
    expect(getComputedStyle(field).resize).toBe("vertical");
    // Three lines of text fit without scrolling.
    await screen
      .getByRole("textbox", { name: "Description (optional)" })
      .fill("One\nTwo\nThree");
    expect(field.scrollHeight).toBeLessThanOrEqual(field.clientHeight);
  });

  test("states its error after it when the form is submitted, as the description of its control", async () => {
    const screen = await render(<DescriptionForm />);
    const field = screen.getByRole("textbox", {
      name: "Description (optional)",
    });
    await field.fill("A fictional description too long");
    // From the keyboard: leaving the field shows its error, which moves the
    // button away from the pointer before its press ends.
    screen.getByRole("button", { name: "Save" }).element().focus();

    await userEvent.keyboard("{Enter}");

    const error = screen.getByText("Enter at most 20 characters.");
    await expect.element(error).toBeVisible();
    await expect.element(field).toBeInvalid();
    await expect
      .element(field)
      .toHaveAccessibleDescription("Enter at most 20 characters.");
    await expect.element(field).toHaveFocus();
    expect(getComputedStyle(field.element()).borderTopColor).toBe(DANGER_ICON);
    expect(getComputedStyle(field.element()).borderTopWidth).toBe("2px");
    expect(error.element().getBoundingClientRect().top).toBeGreaterThanOrEqual(
      field.element().getBoundingClientRect().bottom,
    );
  });

  test("states what it takes after its control, as the description of its control", async () => {
    const screen = await render(
      <TextAreaField
        label="Description"
        description="What the reference holds."
      />,
    );
    const field = screen.getByRole("textbox", { name: "Description" });

    await expect
      .element(field)
      .toHaveAccessibleDescription("What the reference holds.");
    expect(
      screen
        .getByText("What the reference holds.")
        .element()
        .getBoundingClientRect().top,
    ).toBeGreaterThanOrEqual(field.element().getBoundingClientRect().bottom);
  });

  test("shows an error that its form holds after its control and its description, read with the control, until the form takes it away", async () => {
    const screen = await render(<HeldErrorForm />);
    const field = screen.getByRole("textbox", {
      name: "Description (optional)",
    });
    const error = screen.getByText("Enter at most 4,096 characters.");

    await expect.element(error).toBeVisible();
    await expect.element(field).toBeInvalid();
    await expect
      .element(field)
      .toHaveAccessibleDescription(
        "What the issue is. Enter at most 4,096 characters.",
      );
    expect(getComputedStyle(field.element()).borderTopColor).toBe(DANGER_ICON);
    expect(getComputedStyle(field.element()).borderTopWidth).toBe("2px");
    expect(getComputedStyle(error.element()).color).toBe(DANGER_ON_SOFT);
    expect(error.element().getBoundingClientRect().top).toBeGreaterThanOrEqual(
      screen
        .getByText("What the issue is.", { exact: true })
        .element()
        .getBoundingClientRect().bottom,
    );

    await field.fill("Fictional text");

    await expect.element(error).not.toBeInTheDocument();
    await expect.element(field).not.toBeInvalid();
    await expect
      .element(field)
      .toHaveAccessibleDescription("What the issue is.");
    expect(getComputedStyle(field.element()).borderTopWidth).toBe("1px");
  });

  test("lets the form reach its control", async () => {
    const screen = await render(<FocusedArea />);

    await screen.getByRole("button", { name: "Focus the description" }).click();

    await expect
      .element(screen.getByRole("textbox", { name: "Description" }))
      .toHaveFocus();
  });
});

test("shows an error that its form holds with a link, which names a record, after its control, read with the control", async () => {
  const screen = await render(
    <Form>
      <TextField
        label="Code"
        name="code"
        value="FICTIONAL-1"
        error={
          <>
            FICTIONAL-1 is already the code of{" "}
            <Link placement="message" href="/fictional/7">
              Fictional record 7
            </Link>
            .
          </>
        }
      />
    </Form>,
  );

  const field = screen.getByRole("textbox", { name: "Code" });
  await expect
    .element(field)
    .toHaveAccessibleDescription(
      "FICTIONAL-1 is already the code of Fictional record 7.",
    );
  await expect.element(field).toHaveAttribute("aria-invalid", "true");
  const link = screen.getByRole("link", {
    name: "Fictional record 7",
    exact: true,
  });
  await expect.element(link).toHaveAttribute("href", "/fictional/7");
  // In the color of the error, underlined.
  const style = getComputedStyle(link.element());
  expect([style.color, style.textDecorationLine]).toEqual([
    DANGER_ON_SOFT,
    "underline",
  ]);
  expect(link.element().getBoundingClientRect().top).toBeGreaterThanOrEqual(
    field.element().getBoundingClientRect().bottom,
  );
});

interface NewPasswordFormProps {
  description?: string;
  // The error that the form holds, until the input changes.
  error?: string;
}

// A form with the field of a new password, whose error the form holds until
// the input changes.
function NewPasswordForm({ description, error }: NewPasswordFormProps) {
  const [value, setValue] = useState("");
  const [held, setHeld] = useState(error);
  return (
    <Form
      onSubmit={(event) => {
        event.preventDefault();
      }}
    >
      <PasswordField
        label="New password"
        name="password"
        holds="new password"
        description={description}
        value={value}
        onChange={(next) => {
          setValue(next);
          setHeld(undefined);
        }}
        error={held}
      />
      <Button type="submit">Save</Button>
    </Form>
  );
}

// A field of a new password whose form focuses its control.
function FocusedPassword() {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <>
      <PasswordField label="New password" holds="new password" inputRef={ref} />
      <Button
        onPress={() => {
          ref.current?.focus();
        }}
      >
        Focus the password
      </Button>
    </>
  );
}

type Rendered = Awaited<ReturnType<typeof render>>;

// The control of the field of a new password, by its label, whatever its
// characters show.
function passwordControl(screen: Rendered) {
  return screen.getByLabelText("New password", { exact: true });
}

function showButton(screen: Rendered) {
  return screen.getByRole("button", { name: "Show new password", exact: true });
}

// The drawing of the icon of a button, which a test compares with that of a
// Lucide icon.
function iconOf(button: Locator): string | undefined {
  return button.element().querySelector("svg")?.innerHTML;
}

async function drawingOf(Icon: LucideIcon): Promise<string | undefined> {
  const icon = await render(<Icon />);
  return icon.container.querySelector("svg")?.innerHTML;
}

describe("the field of a new password", () => {
  test("names its control with its label, above it, hides the characters typed, and states its purpose to the browser as a new password", async () => {
    const screen = await render(<NewPasswordForm />);
    const field = passwordControl(screen);

    await field.fill("Fictional passphrase 2099");

    await expect.element(field).toHaveValue("Fictional passphrase 2099");
    await expect.element(field).toHaveAttribute("type", "password");
    await expect.element(field).toHaveAttribute("autocomplete", "new-password");
    expect(
      screen
        .getByText("New password", { exact: true })
        .element()
        .getBoundingClientRect().bottom,
    ).toBeLessThanOrEqual(field.element().getBoundingClientRect().top);
  });

  test("shows the characters as typed with its show button, a toggle named Show and what the field holds, with eye, read as pressed, with eye-off, while it shows them, and hides them again", async () => {
    const screen = await render(<NewPasswordForm />);
    const field = passwordControl(screen);
    const toggle = showButton(screen);
    await field.fill("Fictional passphrase 2099");
    await expect.element(toggle).toHaveAttribute("aria-pressed", "false");
    const eye = await drawingOf(Eye);
    const eyeOff = await drawingOf(EyeOff);
    expect(iconOf(toggle)).toBe(eye);

    await toggle.click();

    await expect.element(toggle).toHaveAttribute("aria-pressed", "true");
    await expect.element(field).toHaveAttribute("type", "text");
    await expect.element(field).toHaveValue("Fictional passphrase 2099");
    expect(iconOf(toggle)).toBe(eyeOff);
    await toggle.click();
    await expect.element(toggle).toHaveAttribute("aria-pressed", "false");
    await expect.element(field).toHaveAttribute("type", "password");
    await expect.element(field).toHaveValue("Fictional passphrase 2099");
    expect(iconOf(toggle)).toBe(eye);
  });

  test("shows the name of its show button in its tooltip, the same while the characters show", async () => {
    const screen = await render(
      <>
        <Button>Before</Button>
        <NewPasswordForm />
      </>,
    );
    await screen.getByRole("button", { name: "Before" }).click();

    // To the control, then to its show button.
    await userEvent.keyboard("{Tab}{Tab}");

    await expect.element(showButton(screen)).toHaveFocus();
    const tooltip = screen.getByRole("tooltip");
    await expect.element(tooltip).toBeVisible();
    expect(tooltip.element().textContent).toBe("Show new password");
    await userEvent.keyboard(" ");
    await expect
      .element(showButton(screen))
      .toHaveAttribute("aria-pressed", "true");
    // Away and back, so that the tooltip shows again.
    await userEvent.keyboard("{Shift>}{Tab}{/Shift}");
    await expect.element(passwordControl(screen)).toHaveFocus();
    await expect.element(tooltip).not.toBeInTheDocument();
    await userEvent.keyboard("{Tab}");
    await expect.element(showButton(screen)).toHaveFocus();
    await expect.element(tooltip).toBeVisible();
    expect(tooltip.element().textContent).toBe("Show new password");
  });

  test("shows in the tooltip of its show button what the field holds, as its name says", async () => {
    const screen = await render(
      <>
        <Button>Before</Button>
        <PasswordField
          label="Confirm new password"
          holds="confirmed password"
        />
      </>,
    );
    await screen.getByRole("button", { name: "Before" }).click();

    await userEvent.keyboard("{Tab}{Tab}");

    await expect
      .element(
        screen.getByRole("button", {
          name: "Show confirmed password",
          exact: true,
        }),
      )
      .toHaveFocus();
    const tooltip = screen.getByRole("tooltip");
    await expect.element(tooltip).toBeVisible();
    expect(tooltip.element().textContent).toBe("Show confirmed password");
  });

  test("is 40 px high, and ends with its show button, 24 px square with its icon at 16 px in fg-muted, inside its control, where the text never runs, also with an error", async () => {
    const screen = await render(
      <>
        <NewPasswordForm />
        <PasswordField
          label="Confirm new password"
          holds="confirmed password"
          error="The passwords don't match."
        />
      </>,
    );

    for (const [control, toggle] of [
      [passwordControl(screen), showButton(screen)],
      [
        screen.getByLabelText("Confirm new password", { exact: true }),
        screen.getByRole("button", {
          name: "Show confirmed password",
          exact: true,
        }),
      ],
    ] as const) {
      const box = control.element().getBoundingClientRect();
      const button = toggle.element().getBoundingClientRect();
      const style = getComputedStyle(control.element());
      expect(box.height).toBe(40);
      expect([button.width, button.height]).toEqual([24, 24]);
      expect(getComputedStyle(toggle.element()).color).toBe(FG_MUTED);
      const icon = toggle
        .element()
        .querySelector("svg")
        ?.getBoundingClientRect();
      expect([icon?.width, icon?.height]).toEqual([16, 16]);
      expect(button.left).toBeGreaterThanOrEqual(box.left);
      expect(button.right).toBeLessThanOrEqual(box.right);
      expect((button.top + button.bottom) / 2).toBeCloseTo(
        (box.top + box.bottom) / 2,
        0,
      );
      // Where the text of the control ends.
      const textEnd =
        box.right -
        Number.parseFloat(style.borderRightWidth) -
        Number.parseFloat(style.paddingRight);
      expect(textEnd).toBeLessThanOrEqual(button.left);
    }
  });

  test("states what it takes after its control, and an error that its form holds after both, read with the control, until the input changes", async () => {
    const screen = await render(
      <NewPasswordForm
        description="16 to 128 characters."
        error="Enter a password."
      />,
    );
    const field = passwordControl(screen);
    const error = screen.getByText("Enter a password.", { exact: true });

    await expect.element(error).toBeVisible();
    await expect.element(field).toBeInvalid();
    await expect
      .element(field)
      .toHaveAccessibleDescription("16 to 128 characters. Enter a password.");
    expect(getComputedStyle(field.element()).borderTopColor).toBe(DANGER_ICON);
    expect(getComputedStyle(field.element()).borderTopWidth).toBe("2px");
    expect(getComputedStyle(error.element()).color).toBe(DANGER_ON_SOFT);
    expect(error.element().getBoundingClientRect().top).toBeGreaterThanOrEqual(
      screen
        .getByText("16 to 128 characters.", { exact: true })
        .element()
        .getBoundingClientRect().bottom,
    );

    await field.fill("Fictional passphrase 2099");

    await expect.element(error).not.toBeInTheDocument();
    await expect.element(field).not.toBeInvalid();
    await expect
      .element(field)
      .toHaveAccessibleDescription("16 to 128 characters.");
  });

  test("lets the form reach its control", async () => {
    const screen = await render(<FocusedPassword />);

    await screen.getByRole("button", { name: "Focus the password" }).click();

    await expect.element(passwordControl(screen)).toHaveFocus();
  });
});

describe("a disabled field", () => {
  test.each([
    ["single-line", TextField],
    ["multi-line", TextAreaField],
  ])(
    "shows its %s control at an opacity of 0.6, keeps its text, and leaves the order of the keyboard focus",
    async (_, Field) => {
      const screen = await render(
        <>
          <Button>Before</Button>
          <Field label="Title" isDisabled value="A fictional title" />
          <Button>After</Button>
        </>,
      );
      const field = screen.getByRole("textbox", { name: "Title" });

      await expect.element(field).toBeDisabled();
      await expect.element(field).toHaveValue("A fictional title");
      expect(getComputedStyle(field.element()).opacity).toBe("0.6");
      // Its label keeps its look.
      expect(
        getComputedStyle(screen.getByText("Title", { exact: true }).element())
          .opacity,
      ).toBe("1");
      screen.getByRole("button", { name: "Before" }).element().focus();
      await userEvent.keyboard("{Tab}");
      await expect
        .element(screen.getByRole("button", { name: "After" }))
        .toHaveFocus();
    },
  );

  test("shows its control at full opacity while enabled", async () => {
    const screen = await render(<TextField label="Title" />);

    expect(
      getComputedStyle(screen.getByRole("textbox", { name: "Title" }).element())
        .opacity,
    ).toBe("1");
  });
});
