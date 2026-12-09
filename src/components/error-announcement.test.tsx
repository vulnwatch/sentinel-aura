import { useState } from "react";
import { Form } from "react-aria-components";
import { expect, test } from "vitest";
import { userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import "../styles.css";
import {
  announcedAgain,
  announcementNode,
  announcements,
} from "../test-announcements";
import { nextFrames } from "../test-frames";
import { Announcer } from "./announcer";
import { Button } from "./button";
import { fieldErrorsText, useErrorAnnouncement } from "./error-announcement";
import { TextField } from "./text-field";

// The announcement of the errors of a submission that failed, through the
// announcer of the page, while the focus stays where it was
// (docs/behaviors.md, Accessibility, Announcements).

test("gives the errors of the fields each after the label of its field, in the order given, joined by a space", () => {
  expect(
    fieldErrorsText([
      ["Title", "Enter at most 256 characters."],
      ["Description", "Enter a description."],
    ]),
  ).toBe(
    "Title: Enter at most 256 characters. Description: Enter a description.",
  );
  expect(
    fieldErrorsText([
      ["Description", "Enter a description."],
      ["Title", "Enter at most 256 characters."],
    ]),
  ).toBe(
    "Description: Enter a description. Title: Enter at most 256 characters.",
  );
});

test("leaves out the fields without an error", () => {
  expect(
    fieldErrorsText([
      ["Title", undefined],
      ["Description", "Enter a description."],
      ["CVE ID", undefined],
    ]),
  ).toBe("Description: Enter a description.");
});

test("gives no words without an error", () => {
  expect(fieldErrorsText([])).toBe("");
  expect(
    fieldErrorsText([
      ["Title", undefined],
      ["Description", undefined],
    ]),
  ).toBe("");
});

// A form that announces the words that its buttons give, as a form announces
// the errors of a submission that failed.
function AnnouncingForm() {
  const { announce, announcement } = useErrorAnnouncement();
  return (
    <>
      <Button
        onPress={() => {
          announce("Title: Enter a title.");
        }}
      >
        Fail
      </Button>
      <Button
        onPress={() => {
          announce("");
        }}
      >
        Fail without words
      </Button>
      {announcement}
    </>
  );
}

// The form, which a button removes from the page.
function RemovableForm() {
  const [shown, setShown] = useState(true);
  return (
    <>
      {shown && <AnnouncingForm />}
      <Button
        onPress={() => {
          setShown(false);
        }}
      >
        Close
      </Button>
    </>
  );
}

async function renderAnnouncingForm() {
  const screen = await render(
    <Announcer>
      <RemovableForm />
    </Announcer>,
  );
  await expect
    .element(screen.getByRole("button", { name: "Fail", exact: true }))
    .toBeVisible();
  return screen;
}

test("announces the words through the announcer of the page, and again in a new node for the same words", async () => {
  const screen = await renderAnnouncingForm();
  const fail = screen.getByRole("button", { name: "Fail", exact: true });
  expect(announcements()).toEqual([]);

  await fail.click();

  await expect.poll(announcements).toEqual(["Title: Enter a title."]);
  await expect.element(fail).toHaveFocus();
  const before = announcementNode("Title: Enter a title.");

  await fail.click();

  await expect
    .poll(() => announcedAgain("Title: Enter a title.", before))
    .toBe(true);
  expect(announcements()).toEqual(["Title: Enter a title."]);
});

test("announces nothing for empty words, and does not announce again the words before", async () => {
  const screen = await renderAnnouncingForm();

  await screen.getByRole("button", { name: "Fail without words" }).click();
  await nextFrames();

  expect(announcements()).toEqual([]);

  await screen.getByRole("button", { name: "Fail", exact: true }).click();
  await expect.poll(announcements).toEqual(["Title: Enter a title."]);
  const before = announcementNode("Title: Enter a title.");
  await screen.getByRole("button", { name: "Fail without words" }).click();
  await nextFrames();

  expect(announcements()).toEqual(["Title: Enter a title."]);
  expect(announcementNode("Title: Enter a title.")).toBe(before);
});

test("takes its announcement away from the announcer as its form leaves the page", async () => {
  const screen = await renderAnnouncingForm();
  await screen.getByRole("button", { name: "Fail", exact: true }).click();
  await expect.poll(announcements).toEqual(["Title: Enter a title."]);

  await screen.getByRole("button", { name: "Close" }).click();

  await expect
    .element(screen.getByRole("button", { name: "Fail", exact: true }))
    .not.toBeInTheDocument();
  await expect.poll(announcements).toEqual([]);
});

// A form that leaves its checks to the browser: an optional title of at most
// 10 characters, then a required address.
function CheckedForm() {
  const { formRef, announcement } = useErrorAnnouncement();
  const [title, setTitle] = useState("");
  const [address, setAddress] = useState("");
  return (
    <Form
      ref={formRef}
      onSubmit={(event) => {
        event.preventDefault();
      }}
    >
      <TextField
        label="Title"
        optional
        name="title"
        value={title}
        onChange={setTitle}
        validate={(value) =>
          value.length > 10 ? "Enter at most 10 characters." : null
        }
      />
      <TextField
        label="Address"
        name="url"
        value={address}
        onChange={setAddress}
        validate={(value) => (value === "" ? "Enter an address." : null)}
      />
      <Button type="submit">Save</Button>
      {announcement}
    </Form>
  );
}

async function renderCheckedForm() {
  const screen = await render(
    <Announcer>
      <CheckedForm />
    </Announcer>,
  );
  const title = screen.getByRole("textbox", { name: "Title (optional)" });
  const address = screen.getByRole("textbox", { name: "Address" });
  await expect.element(title).toBeVisible();
  return { screen, title, address };
}

test("announces the error of the first field that fails a check of the browser after Enter in it, after its label without (optional), while it keeps the focus, and again for each Enter", async () => {
  const { title } = await renderCheckedForm();
  await title.fill("Fictional title");

  await userEvent.keyboard("{Enter}");

  await expect
    .poll(announcements)
    .toEqual(["Title: Enter at most 10 characters."]);
  await expect.element(title).toHaveFocus();
  await expect
    .element(title)
    .toHaveAccessibleDescription("Enter at most 10 characters.");
  const before = announcementNode("Title: Enter at most 10 characters.");

  await userEvent.keyboard("{Enter}");

  await expect
    .poll(() => announcedAgain("Title: Enter at most 10 characters.", before))
    .toBe(true);
  await expect.element(title).toHaveFocus();
});

test("announces nothing when the submission from its button moves the focus to the first field that fails a check of the browser", async () => {
  const { screen, address } = await renderCheckedForm();

  await screen.getByRole("button", { name: "Save" }).click();

  await expect.element(address).toHaveFocus();
  await expect
    .element(address)
    .toHaveAccessibleDescription("Enter an address.");
  await nextFrames();
  expect(announcements()).toEqual([]);
});

test("announces nothing when Enter in a later field that fails a check of the browser moves the focus to the first one", async () => {
  const { title, address } = await renderCheckedForm();
  await title.fill("Fictional title");
  await userEvent.tab();
  await expect.element(address).toHaveFocus();

  await userEvent.keyboard("{Enter}");

  await expect.element(title).toHaveFocus();
  await expect
    .element(address)
    .toHaveAccessibleDescription("Enter an address.");
  await nextFrames();
  expect(announcements()).toEqual([]);
});
