import { useQueryClient } from "@tanstack/react-query";
import {
  createRoute,
  useNavigate,
  useRouter,
  useRouterState,
} from "@tanstack/react-router";
import { useEffect, useMemo, useState, type SyntheticEvent } from "react";
import { Form } from "react-aria-components";
import {
  isRequestFailure,
  MESSAGE_INVALID_VALUE,
  presentSignInFailure,
  validationErrorFields,
  type MessagePresentation,
} from "../api/errors";
import { useLogin } from "../api/generated/authentication";
import { getGetCurrentUserProfileQueryOptions } from "../api/generated/users";
import { Button } from "../components/button";
import { withReference } from "../components/announcer";
import {
  fieldErrorsText,
  useErrorAnnouncement,
} from "../components/error-announcement";
import { Message } from "../components/message";
import { ScreenHeading } from "../components/screen-heading";
import { TextField } from "../components/text-field";
import { hasSessionRecord } from "../session";
import { readSignedInUser } from "../session-gate";
import { rootRoute } from "./root";

// Sign in (docs/screens/sign-in.md): local sign-in with a username and a
// password (Sentinel docs/features/identity/local-authentication.md, Login).
// It shows only without a session; once one exists, the session gate leaves
// it (src/session-gate.tsx).

const FIELDS = ["username", "password"] as const;
type Field = (typeof FIELDS)[number];

// The labels of the fields, which name their errors as they are announced.
const LABELS: Record<Field, string> = {
  username: "Username",
  password: "Password",
};

// What a submission that failed shows: a message at the top of the form, with
// its reference, and the fields with an error, in the order of the form.
interface Failure {
  top: MessagePresentation | undefined;
  fields: readonly Field[];
}

const NO_FAILURE: Failure = { top: undefined, fields: [] };

// A username without its surrounding whitespace, which Sentinel removes
// before it looks the user up (same section).
function validateUsername(value: string): string | null {
  return value.trim() === "" ? "Enter your username." : null;
}

function validatePassword(value: string): string | null {
  return value === "" ? "Enter your password." : null;
}

// What a failure of the sign-in, or of the read of the signed-in user that
// follows it, shows (docs/screens/sign-in.md, States; docs/behaviors.md,
// Where Errors Appear): the field errors of a VALIDATION_ERROR at their
// fields, and any other error as the message at the top of the form. A
// failure of the UI itself is thrown, for the router to show.
function failureOf(
  failure: unknown,
  request: "sign-in" | "signed-in user",
): Failure {
  if (!isRequestFailure(failure)) {
    throw failure;
  }
  const { fields, unmatched } = validationErrorFields(failure, FIELDS);
  return {
    top: unmatched ? presentSignInFailure(failure, request) : undefined,
    fields,
  };
}

function SignInForm() {
  const client = useQueryClient();
  const router = useRouter();
  // The input lives in the form until it is submitted; the change keeps none
  // of it once the form is gone.
  const signIn = useLogin({ mutation: { gcTime: 0 } });
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState(NO_FAILURE);
  // A failure of the UI itself, which the router shows (src/router.ts).
  const [uiFailure, setUiFailure] = useState<{ error: unknown }>();

  // After a submission that failed, the message at the top of the form, or
  // the errors of its fields, are announced while the focus stays where it
  // was; the checks of the form are left to the browser, which moves the
  // focus to the first field that fails them, whose error is announced when
  // it holds the focus already, as after Enter in it (docs/behaviors.md,
  // Accessibility, Announcements).
  const { announce, formRef, announcement } = useErrorAnnouncement();

  // The field errors of the failure, which the form shows until the user
  // changes the value of their field. The form shows them again only for
  // another failure, so they are built once for each.
  const validationErrors = useMemo(
    () =>
      Object.fromEntries(
        failure.fields.map((field) => [field, MESSAGE_INVALID_VALUE]),
      ),
    [failure],
  );

  if (uiFailure !== undefined) {
    throw uiFailure.error;
  }

  const fail = (error: unknown, request: "sign-in" | "signed-in user") => {
    try {
      const failed = failureOf(error, request);
      setFailure(failed);
      announce(
        [
          failed.top === undefined
            ? ""
            : withReference(failed.top.message, failed.top.reference),
          fieldErrorsText(
            failed.fields.map((field) => [
              LABELS[field],
              MESSAGE_INVALID_VALUE,
            ]),
          ),
        ]
          .filter((text) => text !== "")
          .join(" "),
      );
    } catch (uiError) {
      setUiFailure({ error: uiError });
    }
    setBusy(false);
  };

  // Signs in, then reads the signed-in user, from which the session gate
  // learns that a session exists and leaves Sign in. The button stays busy
  // until then. The token of the response is not used: the browser holds the
  // session cookie (docs/architecture.md, Session Cookie).
  const submit = async () => {
    setBusy(true);
    setFailure(NO_FAILURE);
    try {
      await signIn.mutateAsync({ data: { username, password } });
    } catch (error) {
      fail(error, "sign-in");
      return;
    }
    try {
      await client.query(
        getGetCurrentUserProfileQueryOptions({
          query: { queryFn: readSignedInUser(client, router), staleTime: 0 },
        }),
      );
    } catch (error) {
      fail(error, "signed-in user");
    }
  };

  // While the button is busy, it does not submit the form, and Enter in a
  // field does not either: a form without a submit button and with two fields
  // is not submitted implicitly (HTML, Implicit submission). A form with one
  // field would guard its submission itself.
  const onSubmit = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    void submit();
  };

  return (
    <Form
      onSubmit={onSubmit}
      validationErrors={validationErrors}
      ref={formRef}
      className="flex flex-col gap-3"
    >
      {failure.top !== undefined && (
        <Message tone="danger" reference={failure.top.reference}>
          {failure.top.message}
        </Message>
      )}
      <TextField
        label="Username"
        name="username"
        autoComplete="username"
        isRequired
        value={username}
        onChange={setUsername}
        validate={validateUsername}
      />
      <TextField
        label="Password"
        name="password"
        type="password"
        autoComplete="current-password"
        isRequired
        value={password}
        onChange={setPassword}
        validate={validatePassword}
      />
      {announcement}
      <div className="mt-1 flex justify-end">
        <Button type="submit" variant="primary" size="large" isBusy={busy}>
          Sign in
        </Button>
      </div>
    </Form>
  );
}

export function SignInPage() {
  const navigate = useNavigate();
  const search = useRouterState({
    select: (state) => state.location.searchStr,
  });
  const ledHere = useRouterState({
    select: (state) => state.location.state.ledToSignIn === true,
  });
  // The UI led here, as the entry of Sign in in the browser history records
  // (src/session-gate.tsx), and the browser had a session before, which only
  // the session record shows (docs/behaviors.md, Session Expiration Message).
  // Read once, so that the message stays while Sign in shows.
  const [expired] = useState(() => ledHere && hasSessionRecord());

  // Sign in accepts no search parameter, so it drops every one from its URL
  // (docs/behaviors.md, Invalid Search Parameters).
  useEffect(() => {
    if (search !== "") {
      void navigate({ to: "/login", hash: true, replace: true });
    }
  }, [search, navigate]);

  // In the card of the column of the Sign In Page, which the root layout
  // shows while no signed-in user is known (src/routes/root.tsx).
  return (
    <>
      <ScreenHeading>Sign in</ScreenHeading>
      {expired && (
        <Message tone="info">Your session has expired. Sign in again.</Message>
      )}
      <SignInForm />
    </>
  );
}

export const signInRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/login",
  staticData: { session: "sign-in" },
  component: SignInPage,
});
