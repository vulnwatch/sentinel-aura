import { describe, expect, test } from "vitest";
import { render } from "vitest-browser-react";
import "../styles.css";
import { FICTIONAL_PICTURE, FICTIONAL_PICTURE_COLOR } from "../test-api";
import { screenshot } from "../test-screenshot";
import {
  Actor,
  compactName,
  displayName,
  fullName,
  Roles,
  roleName,
  StackedUser,
  User,
  type UserFields,
} from "./user";

// The representation of a user (docs/behaviors.md, Representation of a User;
// docs/design-system.md, Representation of a User), at the browser's default
// text size, in the light theme.

const ALICE: UserFields = {
  id: "019a2b3c-4d5e-7f00-8000-00000000000a",
  username: "asmith",
  full_name: "Alice Smith",
  active: true,
  bot: false,
  avatar_url: null,
};
const SCANNER: UserFields = {
  id: "019a2b3c-4d5e-7f00-8000-00000000000d",
  username: "security-scanner",
  full_name: "Security Scanner",
  active: true,
  bot: true,
  avatar_url: null,
};

// fg and fg-muted of the light theme.
const FG = "rgb(31, 35, 40)";
const FG_MUTED = "rgb(89, 99, 110)";

describe("display name", () => {
  test("is the full name", () => {
    expect(displayName(ALICE)).toBe("Alice Smith");
  });

  test.each([
    ["null", null],
    ["empty", ""],
    ["blank", "  "],
  ])("is the username when the full name is %s", (_, storedName) => {
    expect(displayName({ ...ALICE, full_name: storedName })).toBe("asmith");
  });
});

test.each([
  ["a person", "Alice Smith", ALICE],
  ["an inactive person", "Alice Smith (inactive)", { ...ALICE, active: false }],
  ["a bot account", "Security Scanner (bot)", SCANNER],
  [
    "an inactive bot account",
    "Security Scanner (bot) (inactive)",
    { ...SCANNER, active: false },
  ],
  ["a user without a full name", "asmith", { ...ALICE, full_name: null }],
])("the compact name of %s is %j", (_, name, user) => {
  expect(compactName(user)).toBe(name);
});

describe("full name", () => {
  test.each([
    ["a person", ALICE, "Alice Smith", "Alice Smith @asmith"],
    [
      "an inactive person",
      { ...ALICE, active: false },
      "Alice Smith Inactive",
      "Alice Smith @asmith Inactive",
    ],
    [
      "a bot account",
      SCANNER,
      "Security Scanner Bot",
      "Security Scanner @security-scanner Bot",
    ],
    [
      "an inactive bot account",
      { ...SCANNER, active: false },
      "Security Scanner Bot Inactive",
      "Security Scanner @security-scanner Bot Inactive",
    ],
    [
      "a user without a full name",
      { ...ALICE, full_name: null },
      "asmith",
      "asmith @asmith",
    ],
  ])(
    "of %s is the display name, then the username where it shows, then the labels",
    (_, user, withoutUsername, withUsername) => {
      expect(fullName(user, false)).toBe(withoutUsername);
      expect(fullName(user, true)).toBe(withUsername);
    },
  );
});

describe("roles", () => {
  test.each([
    ["admin", "Admin"],
    ["vulnerability_analyst", "Vulnerability analyst"],
    ["restricted_analyst", "Restricted analyst"],
    ["fictional_role", "fictional_role"],
  ])("name the role %s %j", (role, name) => {
    expect(roleName(role)).toBe(name);
  });

  test("show the names of the roles in the order received, each a label of a list, a role that the pinned contract does not list as received", async () => {
    const screen = await render(
      <div className="text-fg">
        <Roles
          roles={[
            "restricted_analyst",
            "fictional_role",
            "admin",
            "vulnerability_analyst",
          ]}
        />
      </div>,
    );
    const list = screen.getByRole("list");

    await expect.element(list).toBeVisible();
    const items = list.getByRole("listitem").elements();
    expect(items.map((item) => item.textContent)).toEqual([
      "Restricted analyst",
      "fictional_role",
      "Admin",
      "Vulnerability analyst",
    ]);
    // Each in the look of a label: text-12, fg-muted, within a boundary.
    for (const item of items) {
      const style = getComputedStyle(item);
      expect([style.fontSize, style.color, style.borderTopWidth]).toEqual([
        "12px",
        FG_MUTED,
        "1px",
      ]);
    }
  });

  test("name the list of the roles where asked, as in the preview of a user", async () => {
    const screen = await render(
      <Roles roles={["admin", "vulnerability_analyst"]} label="Roles" />,
    );

    await expect
      .element(screen.getByRole("list", { name: "Roles" }))
      .toBeVisible();
  });

  test("say No roles in fg-muted without any", async () => {
    const screen = await render(
      <p className="text-fg">
        <Roles roles={[]} />
      </p>,
    );
    const absence = screen.getByText("No roles", { exact: true });

    await expect.element(absence).toBeVisible();
    expect(getComputedStyle(absence.element()).color).toBe(FG_MUTED);
  });
});

test("shows the display name in the style of the surrounding text, and hides the avatar", async () => {
  const screen = await render(
    <p className="text-14">
      <User user={ALICE} />
    </p>,
  );
  const name = screen.getByText("Alice Smith", { exact: true });

  await expect.element(name).toBeVisible();
  expect(getComputedStyle(name.element()).fontSize).toBe("14px");
  expect(getComputedStyle(name.element()).color).toBe(FG);
  expect(screen.getByRole("img").query()).toBeNull();
  await expect.element(screen.getByText("Bot")).not.toBeInTheDocument();
  await expect.element(screen.getByText("Inactive")).not.toBeInTheDocument();
});

// An inactive user's name is in fg-muted too, so the @ sets the username
// apart from the name.
test.each([
  ["an active user", ALICE],
  ["an inactive user", { ...ALICE, active: false }],
])(
  "shows the username of %s after the display name, as @ and the username in fg-muted, when asked",
  async (_, user) => {
    const screen = await render(<User user={user} withUsername />);
    const username = screen.getByText("@asmith", { exact: true });

    await expect.element(screen.getByText("Alice Smith @asmith")).toBeVisible();
    expect(getComputedStyle(username.element()).color).toBe(FG_MUTED);
  },
);

test("shows the username also when it is the display name", async () => {
  const screen = await render(
    <section aria-label="Row">
      <User user={{ ...ALICE, full_name: null }} withUsername />
    </section>,
  );
  const row = screen.getByRole("region");

  await expect.element(row).toBeVisible();
  expect(row.element().textContent).toBe("asmith @asmith");
});

test("shows no username unless asked", async () => {
  const screen = await render(<User user={ALICE} />);

  await expect.element(screen.getByText("Alice Smith")).toBeVisible();
  await expect.element(screen.getByText("asmith")).not.toBeInTheDocument();
});

test("shows an inactive user's name in fg-muted, followed by Inactive", async () => {
  const screen = await render(<User user={{ ...ALICE, active: false }} />);
  const name = screen.getByText("Alice Smith");
  const label = screen.getByText("Inactive", { exact: true });

  await expect.element(label).toBeVisible();
  expect(getComputedStyle(name.element()).color).toBe(FG_MUTED);
  expect(getComputedStyle(label.element()).fontSize).toBe("12px");
  expect(label.element().getBoundingClientRect().left).toBeGreaterThan(
    name.element().getBoundingClientRect().right,
  );
});

test("shows Bot after a bot account's name, and Inactive after Bot", async () => {
  const screen = await render(<User user={{ ...SCANNER, active: false }} />);
  const name = screen.getByText("Security Scanner");
  const bot = screen.getByText("Bot", { exact: true });
  const inactive = screen.getByText("Inactive", { exact: true });

  await expect.element(bot).toBeVisible();
  await expect.element(inactive).toBeVisible();
  expect(bot.element().getBoundingClientRect().left).toBeGreaterThan(
    name.element().getBoundingClientRect().right,
  );
  expect(inactive.element().getBoundingClientRect().left).toBeGreaterThan(
    bot.element().getBoundingClientRect().right,
  );
});

test("cuts only the name, with its username, when the place is too narrow, and keeps it whole for assistive technologies", async () => {
  const longName = "Alice Fictional Smith-Wilson-Brown";
  const screen = await render(
    <section aria-label="Narrow place" className="w-40">
      <User
        user={{ ...SCANNER, full_name: longName, active: false }}
        withUsername
      />
    </section>,
  );
  const place = screen.getByRole("region").element().getBoundingClientRect();
  const name = screen.getByText(`${longName} @security-scanner`).element();

  await expect.element(screen.getByText("Inactive")).toBeVisible();
  expect(name.scrollWidth).toBeGreaterThan(name.clientWidth);
  expect(getComputedStyle(name).textOverflow).toBe("ellipsis");
  for (const label of ["Bot", "Inactive"]) {
    const box = screen
      .getByText(label, { exact: true })
      .element()
      .getBoundingClientRect();
    expect(box.right, label).toBeLessThanOrEqual(place.right);
  }
});

test("shows the labels that the place adds after Bot and Inactive, whole within a place too narrow for the name", async () => {
  const longName = "Alice Fictional Smith-Wilson-Brown";
  const screen = await render(
    <section aria-label="Narrow place" className="flex w-60">
      <User
        user={{ ...SCANNER, full_name: longName, active: false }}
        withUsername
        labels={["You"]}
      />
    </section>,
  );
  const region = screen.getByRole("region").element();
  const place = region.getBoundingClientRect();
  const name = screen.getByText(`${longName} @security-scanner`).element();

  await expect.element(screen.getByText("You", { exact: true })).toBeVisible();
  expect(region.textContent).toBe(
    `${longName} @security-scanner Bot Inactive You`,
  );
  expect(getComputedStyle(name).textOverflow).toBe("ellipsis");
  expect(name.scrollWidth).toBeGreaterThan(name.clientWidth);
  const boxes = ["Bot", "Inactive", "You"].map((label) =>
    screen.getByText(label, { exact: true }).element().getBoundingClientRect(),
  );
  for (const [index, box] of boxes.entries()) {
    expect(box.right).toBeLessThanOrEqual(place.right);
    expect(box.left).toBeGreaterThan(name.getBoundingClientRect().right);
    if (index > 0) {
      expect(box.left).toBeGreaterThan(boxes[index - 1]!.right);
    }
  }
});

test("wraps the name, with its username, where the place is too narrow when asked, and keeps the labels within it", async () => {
  const longName = "Alice Fictional Smith-Wilson-Brown";
  const screen = await render(
    <section aria-label="Narrow place" className="w-40">
      <User
        user={{ ...SCANNER, full_name: longName, active: false }}
        withUsername
        wrap
      />
    </section>,
  );
  const place = screen.getByRole("region").element().getBoundingClientRect();
  const name = screen.getByText(`${longName} @security-scanner`).element();

  await expect.element(screen.getByText("Inactive")).toBeVisible();
  expect(name.scrollWidth).toBeLessThanOrEqual(name.clientWidth);
  expect(name.getBoundingClientRect().height).toBeGreaterThan(24);
  for (const text of ["Bot", "Inactive"]) {
    const box = screen
      .getByText(text, { exact: true })
      .element()
      .getBoundingClientRect();
    expect(box.right, text).toBeLessThanOrEqual(place.right);
  }
});

test("shows the name form without the avatar: the name at the start of its place, as high as the surrounding text, followed by the labels", async () => {
  const screen = await render(
    <section aria-label="Row" className="flex text-14">
      <User user={{ ...SCANNER, active: false }} withAvatar={false} />
    </section>,
  );
  const row = screen.getByRole("region").element().getBoundingClientRect();
  const name = screen.getByText("Security Scanner", { exact: true }).element();

  await expect.element(screen.getByText("Inactive")).toBeVisible();
  expect(screen.getByRole("region").element().textContent).toBe(
    "Security Scanner Bot Inactive",
  );
  expect(name.getBoundingClientRect().left).toBe(row.left);
  // The line of text-14, 20 px, below the 24 px of the small avatar.
  expect(row.height).toBe(20);
  expect(getComputedStyle(name).color).toBe(FG_MUTED);
});

test.each([
  ["cut", false],
  ["wrapped", true],
])(
  "stands the name form, %s, on the baseline of the text around it",
  async (_, wrap) => {
    const screen = await render(
      <p className="text-13">
        Granted by{" "}
        <User
          user={{ ...ALICE, active: false }}
          withAvatar={false}
          wrap={wrap}
        />{" "}
        on
      </p>,
    );
    const line = screen.getByText(/^Granted by/).element();
    const name = screen.getByText("Alice Smith", { exact: true }).element();

    await expect.element(screen.getByText("Inactive")).toBeVisible();
    const around = document.createRange();
    around.selectNodeContents(line.firstChild!);
    const words = document.createRange();
    words.selectNodeContents(name);
    expect(words.getBoundingClientRect().bottom).toBeCloseTo(
      around.getBoundingClientRect().bottom,
      0,
    );
  },
);

// The bottom of the text of an element, which stands on its baseline.
function textBottom(node: Node): number {
  const range = document.createRange();
  range.selectNodeContents(node);
  return range.getBoundingClientRect().bottom;
}

// The vertical middle of a box.
function middleOf(element: Element): number {
  const box = element.getBoundingClientRect();
  return (box.top + box.bottom) / 2;
}

describe.each([
  ["a person", ALICE, "Alice Smith"],
  ["System", null, "System"],
] as const)("the full form of %s in running text", (_, actor, name) => {
  test.each(["text-14", "text-13"])(
    "stands the name on the baseline of the text around it, in %s, with the picture centered on the line",
    async (size) => {
      const screen = await render(
        <p className={`${size} leading-6`}>
          <span className="font-medium">
            <Actor actor={actor} />
          </span>{" "}
          set the status
        </p>,
      );
      const line = screen.getByText(/set the status$/).element();
      const nameText = screen.getByText(name, { exact: true }).element();
      await expect
        .element(screen.getByText(name, { exact: true }))
        .toBeVisible();

      expect(textBottom(nameText)).toBeCloseTo(textBottom(line.lastChild!), 1);
      // The picture, as high as the line, fills it without making it higher,
      // so it is centered on it.
      expect(line.getBoundingClientRect().height).toBe(24);
    },
  );
});

test.each([
  ["small, by default", undefined],
  ["medium", "medium"],
  ["large", "large"],
] as const)(
  "keeps the name in the middle of its avatar outside running text: %s",
  async (_, size) => {
    const screen = await render(
      <section aria-label="Row" className="flex items-center text-14">
        <User user={{ ...ALICE, active: false }} size={size} />
      </section>,
    );
    const row = screen.getByRole("region").element();
    const name = screen.getByText("Alice Smith", { exact: true }).element();
    const label = screen.getByText("Inactive", { exact: true }).element();

    await expect.element(screen.getByText("Alice Smith")).toBeVisible();
    const words = document.createRange();
    words.selectNodeContents(name);
    const text = words.getBoundingClientRect();
    // Within a pixel, which the ascent and the descent of the font take
    // apart, as they do when the name is centered in a box of its own.
    expect(
      Math.abs((text.top + text.bottom) / 2 - middleOf(row)),
    ).toBeLessThanOrEqual(1);
    expect(Math.abs(middleOf(label) - middleOf(row))).toBeLessThanOrEqual(1);
  },
);

describe("with the username on a line of its own", () => {
  test.each([
    ["a user with a full name", ALICE, "Alice Smith", "@asmith"],
    [
      "a user whose display name is the username",
      { ...ALICE, full_name: null },
      "asmith",
      "@asmith",
    ],
  ])(
    "shows the username below the name, always: %s",
    async (_, user, name, username) => {
      const screen = await render(
        <p className="font-semibold">
          <StackedUser user={user} size="medium" />
        </p>,
      );
      const nameText = screen.getByText(name, { exact: true });
      const usernameText = screen.getByText(username, { exact: true });

      await expect.element(usernameText).toBeVisible();
      expect(
        usernameText.element().getBoundingClientRect().top,
      ).toBeGreaterThanOrEqual(
        nameText.element().getBoundingClientRect().bottom,
      );
      const style = getComputedStyle(usernameText.element());
      expect([style.fontSize, style.fontWeight, style.color]).toEqual([
        "13px",
        "400",
        FG_MUTED,
      ]);
      expect(getComputedStyle(nameText.element()).fontWeight).toBe("600");
      expect(screen.getByRole("img").query()).toBeNull();
    },
  );

  test("shows the labels after the name, on its line", async () => {
    const screen = await render(
      <StackedUser user={{ ...SCANNER, active: false }} size="medium" />,
    );
    const name = screen.getByText("Security Scanner", { exact: true });
    const bot = screen.getByText("Bot", { exact: true });
    const inactive = screen.getByText("Inactive", { exact: true });

    await expect.element(inactive).toBeVisible();
    const nameBox = name.element().getBoundingClientRect();
    const usernameBox = screen
      .getByText("@security-scanner")
      .element()
      .getBoundingClientRect();
    expect(bot.element().getBoundingClientRect().left).toBeGreaterThan(
      nameBox.right,
    );
    expect(inactive.element().getBoundingClientRect().left).toBeGreaterThan(
      bot.element().getBoundingClientRect().right,
    );
    // The labels on the line of the name, above the username.
    for (const label of [bot, inactive]) {
      expect(
        label.element().getBoundingClientRect().bottom,
      ).toBeLessThanOrEqual(usernameBox.top);
    }
    expect(usernameBox.top).toBeGreaterThanOrEqual(nameBox.bottom);
    expect(getComputedStyle(name.element()).color).toBe(FG_MUTED);
  });

  test("shows the labels that the place adds after Bot and Inactive, whole on the line of the name, and the username after them in its text", async () => {
    const screen = await render(
      <section aria-label="Narrow place" className="w-48">
        <StackedUser
          user={{
            ...SCANNER,
            full_name: "Alice Fictional Smith-Wilson-Brown",
            active: false,
          }}
          size="medium"
          labels={["You"]}
        />
      </section>,
    );
    const region = screen.getByRole("region").element();
    const place = region.getBoundingClientRect();
    const you = screen.getByText("You", { exact: true });

    await expect.element(you).toBeVisible();
    expect(region.textContent).toBe(
      "Alice Fictional Smith-Wilson-Brown Bot Inactive You @security-scanner",
    );
    const box = you.element().getBoundingClientRect();
    expect(box.left).toBeGreaterThan(
      screen
        .getByText("Inactive", { exact: true })
        .element()
        .getBoundingClientRect().right,
    );
    // On the line of the name, which wraps: after it, within its lines.
    const name = screen
      .getByText("Alice Fictional Smith-Wilson-Brown", { exact: true })
      .element()
      .getBoundingClientRect();
    expect(box.left).toBeGreaterThan(name.right);
    expect(box.top).toBeGreaterThanOrEqual(name.top);
    expect(box.bottom).toBeLessThanOrEqual(name.bottom);
    expect(box.right).toBeLessThanOrEqual(place.right);
    expect(box.bottom).toBeLessThanOrEqual(
      screen.getByText("@security-scanner").element().getBoundingClientRect()
        .top,
    );
  });

  test("shows a person's profile picture as the avatar", async () => {
    const screen = await render(
      <section aria-label="Signed-in user" className="w-64">
        <StackedUser
          user={{ ...ALICE, avatar_url: FICTIONAL_PICTURE }}
          size="medium"
        />
      </section>,
    );
    const place = screen.getByRole("region");

    // The avatar, 32 px, is centered on the two lines beside it.
    const picture = await screenshot(place);
    expect(picture.at(16, picture.height / 2)).toBe(FICTIONAL_PICTURE_COLOR);
    expect(screen.getByRole("img").query()).toBeNull();
  });

  test("wraps the name and the username where the place is too narrow, instead of cutting them", async () => {
    const longName = "Alice Fictional Smith-Wilson-Brown";
    const screen = await render(
      <section aria-label="Narrow place" className="w-40">
        <StackedUser
          user={{
            ...SCANNER,
            full_name: longName,
            username: "security-scanner-of-the-fictional-pipelines",
          }}
          size="medium"
        />
      </section>,
    );
    const place = screen.getByRole("region").element().getBoundingClientRect();

    await expect.element(screen.getByText("Bot")).toBeVisible();
    for (const text of [
      longName,
      "@security-scanner-of-the-fictional-pipelines",
    ]) {
      const element = screen.getByText(text, { exact: true }).element();
      expect(element.scrollWidth, text).toBeLessThanOrEqual(
        element.clientWidth,
      );
      expect(element.getBoundingClientRect().height, text).toBeGreaterThan(24);
      expect(element.getBoundingClientRect().right, text).toBeLessThanOrEqual(
        place.right,
      );
    }
  });
});

test("shows the username at weight 400 after a name at another weight", async () => {
  const screen = await render(
    <p className="font-semibold">
      <User user={ALICE} withUsername />
    </p>,
  );
  const username = screen.getByText("@asmith", { exact: true });

  await expect.element(username).toBeVisible();
  expect(getComputedStyle(username.element()).fontWeight).toBe("400");
  expect(
    getComputedStyle(screen.getByText("Alice Smith @asmith").element())
      .fontWeight,
  ).toBe("600");
});

// The small avatar is as high as the line of the name, so only the medium
// and the large sizes show in the height; a small avatar by default does
// not show a medium one.
test.each([
  ["small, by default", 24, undefined],
  ["medium", 32, "medium"],
  ["large", 64, "large"],
] as const)(
  "takes the height of its avatar: %s, %i px",
  async (_, pixels, size) => {
    const screen = await render(
      <section aria-label="Row" className="flex">
        <User user={ALICE} size={size} />
      </section>,
    );

    await expect.element(screen.getByText("Alice Smith")).toBeVisible();
    expect(
      screen.getByRole("region").element().getBoundingClientRect().height,
    ).toBe(pixels);
  },
);

test("shows a person's profile picture as the avatar, while the name stays the text of the user", async () => {
  const screen = await render(
    <section aria-label="Row" className="flex">
      <User user={{ ...ALICE, avatar_url: FICTIONAL_PICTURE }} />
    </section>,
  );
  const row = screen.getByRole("region");

  expect((await screenshot(row)).at(12, 12)).toBe(FICTIONAL_PICTURE_COLOR);
  expect(row.element().textContent).toBe("Alice Smith");
  expect(screen.getByRole("img").query()).toBeNull();
  expect(row.element().getBoundingClientRect().height).toBe(24);
});

describe("actor of a recorded action", () => {
  test("is the user in the full form", async () => {
    const screen = await render(<Actor actor={SCANNER} />);

    await expect.element(screen.getByText("Security Scanner")).toBeVisible();
    await expect
      .element(screen.getByText("Bot", { exact: true }))
      .toBeVisible();
  });

  test("is System, with its picture hidden from assistive technologies, when no user is recorded", async () => {
    const screen = await render(<Actor actor={null} />);

    await expect
      .element(screen.getByText("System", { exact: true }))
      .toBeVisible();
    expect(screen.getByRole("img").query()).toBeNull();
  });

  test.each([
    ["small, by default", 24, undefined],
    ["medium", 32, "medium"],
    ["large", 64, "large"],
  ] as const)(
    "System takes the height of its picture: %s, %i px",
    async (_, pixels, size) => {
      const screen = await render(
        <section aria-label="Row" className="flex">
          <Actor actor={null} size={size} />
        </section>,
      );

      await expect.element(screen.getByText("System")).toBeVisible();
      expect(
        screen.getByRole("region").element().getBoundingClientRect().height,
      ).toBe(pixels);
    },
  );

  test.each([
    ["small, by default", undefined],
    ["medium", "medium"],
    ["large", "large"],
  ] as const)(
    "keeps System in the middle of its picture outside running text: %s",
    async (_, size) => {
      const screen = await render(
        <section aria-label="Row" className="flex items-center text-14">
          <Actor actor={null} size={size} />
        </section>,
      );
      const row = screen.getByRole("region").element();
      const name = screen.getByText("System", { exact: true }).element();

      await expect.element(screen.getByText("System")).toBeVisible();
      const words = document.createRange();
      words.selectNodeContents(name);
      const text = words.getBoundingClientRect();
      // Within a pixel, as the name of a user (above).
      expect(
        Math.abs((text.top + text.bottom) / 2 - middleOf(row)),
      ).toBeLessThanOrEqual(1);
    },
  );
});
