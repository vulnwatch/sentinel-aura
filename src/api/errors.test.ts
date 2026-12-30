import { describe, expect, test } from "vitest";
import {
  apiKeyExpiryError,
  apiKeyNameError,
  assigneeFieldError,
  cveIdError,
  cvssVectorError,
  duplicateOriginalError,
  grantAccessFieldError,
  ignoreReasonError,
  isAssigneeChanged,
  isCoordinatedReleaseBeforeCreation,
  isNotConfidential,
  isRequestFailure,
  MESSAGE_API_KEY_EXPIRY_PAST,
  MESSAGE_DUPLICATE_OF_ITSELF,
  MESSAGE_PASSWORD_LENGTH,
  packageNameError,
  passwordPolicyError,
  presentAddPackageFailure,
  presentAssociateCveFailure,
  presentChangeFailure,
  presentCoordinatedReleaseFailure,
  presentEditProfileFailure,
  presentEditRolesFailure,
  presentExitConflict,
  presentLeftAddPackageFailure,
  presentLeftAssociateCveFailure,
  presentLeftCreateTicketFailure,
  presentLeftIgnoreFailure,
  presentLeftMarkDuplicateFailure,
  presentFailure,
  presentMarkDuplicateFailure,
  presentMarkerConflict,
  presentRefetchFailure,
  presentResetPasswordFailure,
  presentSetSeverityFailure,
  presentSignInFailure,
  presentReactivateFailure,
  presentUserStatusFailure,
  referenceAddressError,
  userEmailError,
  userStatusRefusal,
  validationErrorFields,
  type ChangeFailurePresentation,
  type FailurePresentation,
  type NamedOriginal,
  type RequestFailure,
} from "./errors";
import { ApiError, NetworkError, UnreadableResponseError } from "./request";

const REQUEST_ID = "01890a5d-ac96-774b-bcce-b302099a8057";

function errorResponse(status: number, code?: string): ApiError {
  return new ApiError(
    status,
    code,
    code === undefined ? undefined : { code, detail: "A fictional detail" },
    REQUEST_ID,
  );
}

const NOT_LOADED = "This page couldn't be loaded";
const NETWORK =
  "Sentinel can't be reached. Check your connection and try again.";
const NOT_ACCEPTED = "Sentinel didn't accept this request.";
const CONFLICT =
  "This can't be done in the current state, which may have changed. Check it and try again.";
const TOO_MANY =
  "Sentinel is receiving too many requests right now. Try again later.";
const ACCOUNT_LOCKED = "Too many attempts. Try again later.";
const INTERNAL =
  "Something went wrong in Sentinel. Try again, and if it happens again, report it with the reference below.";
// The message of 500 for a response without a request identifier, which
// promises no reference.
const INTERNAL_WITHOUT_REFERENCE =
  "Something went wrong in Sentinel. Try again, and if it happens again, report it.";
const UNAVAILABLE = "Sentinel isn't available right now. Try again later.";
const GONE = "This no longer exists, or you no longer have access to it.";
const UNCONFIRMED =
  "Sentinel didn't confirm this change. It may have taken effect: check before trying again.";

function shown(
  message: string,
  { reference, retry }: { reference?: string; retry: boolean },
  heading = NOT_LOADED,
): FailurePresentation {
  return { heading, message, reference, retry };
}

// An error response without a request identifier, such as one of a proxy in
// front of Sentinel, with its code when it has one.
function withoutRequestId(status: number, code?: string): ApiError {
  return new ApiError(
    status,
    code,
    code === undefined ? undefined : { code, detail: "A fictional detail" },
    undefined,
  );
}

// The failures with the message of 500 whose response carries no request
// identifier, with whether they offer Try again: the message promises no
// reference, and none shows.
const INTERNAL_WITHOUT_REQUEST_ID: [string, RequestFailure, boolean][] = [
  ["500", withoutRequestId(500, "INTERNAL_ERROR"), true],
  ["a 500 of a proxy, without a code", withoutRequestId(500), true],
  [
    "403 AUTH_CROSS_ORIGIN_REJECTED",
    withoutRequestId(403, "AUTH_CROSS_ORIGIN_REJECTED"),
    false,
  ],
  [
    "a successful response that the UI cannot read",
    new UnreadableResponseError(200, undefined, {
      cause: new SyntaxError("Unexpected token"),
    }),
    true,
  ],
  [
    "a status that is neither successful nor an error",
    withoutRequestId(304),
    true,
  ],
];

// docs/behaviors.md, Default Presentation by Status. Each failure of a read
// shows the same in place of a part of a screen and of the screen, except a
// 403 and a 404 (below).
const READ_FAILURES: [string, RequestFailure, FailurePresentation][] = [
  [
    "a network failure",
    new NetworkError({ cause: new TypeError("Failed to fetch") }),
    shown(NETWORK, { retry: true }),
  ],
  ["400", errorResponse(400), shown(NOT_ACCEPTED, { retry: false })],
  [
    "a 4xx that no row names",
    errorResponse(418, "FICTIONAL_CONDITION"),
    shown(NOT_ACCEPTED, { retry: false }),
  ],
  [
    "422 VALIDATION_ERROR of a request that no form sent",
    errorResponse(422, "VALIDATION_ERROR"),
    shown(NOT_ACCEPTED, { retry: false }),
  ],
  [
    "a 422 other than VALIDATION_ERROR",
    errorResponse(422, "FETCHER_SETTING_INVALID"),
    shown(NOT_ACCEPTED, { retry: false }),
  ],
  [
    "403 AUTH_CROSS_ORIGIN_REJECTED",
    errorResponse(403, "AUTH_CROSS_ORIGIN_REJECTED"),
    shown(INTERNAL, { reference: REQUEST_ID, retry: false }),
  ],
  [
    "409",
    errorResponse(409, "TICKET_INVALID_TRANSITION"),
    shown(CONFLICT, { retry: false }),
  ],
  [
    "a 409 with a code that the pinned contract does not list",
    errorResponse(409, "TICKET_FICTIONAL_CONDITION"),
    shown(CONFLICT, { retry: false }),
  ],
  [
    "429 of a proxy, without a code",
    errorResponse(429),
    shown(TOO_MANY, { retry: true }),
  ],
  [
    "429 AUTH_ACCOUNT_LOCKED, which only Sign in handles",
    errorResponse(429, "AUTH_ACCOUNT_LOCKED"),
    shown(TOO_MANY, { retry: true }),
  ],
  [
    "500",
    errorResponse(500, "INTERNAL_ERROR"),
    shown(INTERNAL, { reference: REQUEST_ID, retry: true }),
  ],
  [
    "502 of a proxy, without a code",
    errorResponse(502),
    shown(UNAVAILABLE, { reference: REQUEST_ID, retry: true }),
  ],
  [
    "503",
    errorResponse(503, "REDIS_UNAVAILABLE"),
    shown(UNAVAILABLE, { reference: REQUEST_ID, retry: true }),
  ],
  [
    "504",
    errorResponse(504),
    shown(UNAVAILABLE, { reference: REQUEST_ID, retry: true }),
  ],
  [
    "a 5xx that no row names",
    errorResponse(507, "FICTIONAL_UNAVAILABLE"),
    shown(UNAVAILABLE, { reference: REQUEST_ID, retry: true }),
  ],
  [
    "a successful response that the UI cannot read",
    new UnreadableResponseError(200, REQUEST_ID, {
      cause: new SyntaxError("Unexpected token"),
    }),
    shown(INTERNAL, { reference: REQUEST_ID, retry: true }),
  ],
  [
    "a status that is neither successful nor an error",
    errorResponse(304),
    shown(INTERNAL, { reference: REQUEST_ID, retry: true }),
  ],
];

describe("presentFailure", () => {
  test.each(READ_FAILURES)(
    "presents %s of a read in place of a part",
    (_, failure, presentation) => {
      expect(presentFailure(failure, "part")).toEqual(presentation);
    },
  );

  test.each(READ_FAILURES)(
    "presents %s of a read in place of the content of a screen",
    (_, failure, presentation) => {
      expect(presentFailure(failure, "screen")).toEqual(presentation);
    },
  );

  test("shows no reference for a response without a request identifier", () => {
    const failure = new ApiError(503, undefined, undefined, undefined);

    expect(presentFailure(failure, "part")).toEqual(
      shown(UNAVAILABLE, { retry: true }),
    );
  });

  test.each(
    INTERNAL_WITHOUT_REQUEST_ID.flatMap(([name, failure, retry]) =>
      (["screen", "part", "session"] as const).map(
        (context) => [name, context, failure, retry] as const,
      ),
    ),
  )(
    "presents %s without a request identifier, of a %s, with the message of 500 that promises no reference",
    (_, context, failure, retry) => {
      expect(presentFailure(failure, context)).toEqual(
        shown(INTERNAL_WITHOUT_REFERENCE, { retry }),
      );
    },
  );

  test.each([
    ["a code", errorResponse(403, "AUTH_INSUFFICIENT_PERMISSION")],
    ["no code", errorResponse(403)],
  ])("presents a 403 with %s by where it appears", (_, failure) => {
    expect(presentFailure(failure, "screen")).toEqual(
      shown(
        "You don't have permission to view this page.",
        { retry: false },
        "No access",
      ),
    );
    expect(presentFailure(failure, "part")).toEqual(
      shown(
        "You don't have permission to do this.",
        { retry: false },
        "No access",
      ),
    );
    expect(presentFailure(failure, "change")).toEqual(
      shown(
        "You don't have permission to do this.",
        { retry: false },
        "No access",
      ),
    );
  });

  test.each([
    ["a code", errorResponse(404, "TICKET_NOT_FOUND")],
    ["the code of a route", errorResponse(404, "ROUTE_NOT_FOUND")],
    ["no code", errorResponse(404)],
  ])("presents a 404 with %s by where it appears", (_, failure) => {
    expect(presentFailure(failure, "screen")).toEqual(
      shown(
        "This page doesn't exist, or you don't have access to it.",
        { retry: false },
        "Not found",
      ),
    );
    expect(presentFailure(failure, "part")).toEqual(
      shown(GONE, { retry: false }),
    );
    expect(presentFailure(failure, "change")).toEqual(
      shown(GONE, { retry: false }),
    );
  });

  test.each(["screen", "part", "change", "session"] as const)(
    "shows no message for a 401 of a %s, whose session has ended",
    (context) => {
      expect(
        presentFailure(errorResponse(401, "AUTH_NOT_AUTHENTICATED"), context),
      ).toBeUndefined();
    },
  );

  test("decides by the status and the code, not by the detail", () => {
    const failure = new ApiError(
      409,
      "TICKET_INVALID_TRANSITION",
      { code: "TICKET_INVALID_TRANSITION", detail: "Ticket SNTL-1 is Ignored" },
      undefined,
    );

    expect(presentFailure(failure, "change")).toEqual(
      shown(CONFLICT, { retry: false }),
    );
  });

  describe("a change of Sentinel's data", () => {
    test("that receives no response is unconfirmed", () => {
      const failure = new NetworkError({
        cause: new TypeError("NetworkError"),
      });

      expect(presentFailure(failure, "change")?.message).toBe(UNCONFIRMED);
      expect(presentFailure(failure, "change")?.reference).toBeUndefined();
    });

    test.each([
      errorResponse(500, "INTERNAL_ERROR"),
      errorResponse(502),
      errorResponse(503, "CELERY_UNAVAILABLE"),
      errorResponse(507, "FICTIONAL_UNAVAILABLE"),
    ])(
      "that fails with $status is unconfirmed, with the reference",
      (failure) => {
        expect(presentFailure(failure, "change")).toMatchObject({
          message: UNCONFIRMED,
          reference: REQUEST_ID,
        });
      },
    );

    test.each([
      [
        "403 AUTH_CROSS_ORIGIN_REJECTED",
        errorResponse(403, "AUTH_CROSS_ORIGIN_REJECTED"),
        INTERNAL,
      ],
      ["409", errorResponse(409, "RESOURCE_CONFLICT"), CONFLICT],
      ["429", errorResponse(429), TOO_MANY],
      ["422", errorResponse(422, "VALIDATION_ERROR"), NOT_ACCEPTED],
    ])(
      "that fails with %s gets the message of its status",
      (_, failure, message) => {
        expect(presentFailure(failure, "change")?.message).toBe(message);
      },
    );

    // Every failure with the message of 500 but a 500 itself, which leaves
    // the outcome of a change unknown (below).
    test.each<[string, RequestFailure, boolean]>([
      [
        "403 AUTH_CROSS_ORIGIN_REJECTED",
        withoutRequestId(403, "AUTH_CROSS_ORIGIN_REJECTED"),
        false,
      ],
      [
        "a successful response that the UI cannot read",
        new UnreadableResponseError(202, undefined, {
          cause: new SyntaxError("Unexpected token"),
        }),
        true,
      ],
      [
        "a status that is neither successful nor an error",
        withoutRequestId(304),
        true,
      ],
    ])(
      "that fails with %s without a request identifier gets the message of 500 that promises no reference",
      (_, failure, retry) => {
        expect(presentFailure(failure, "change")).toEqual(
          shown(INTERNAL_WITHOUT_REFERENCE, { retry }),
        );
      },
    );

    test.each([
      ["500", withoutRequestId(500, "INTERNAL_ERROR")],
      ["a 500 of a proxy, without a code", withoutRequestId(500)],
    ])(
      "that fails with %s without a request identifier is unconfirmed, without a reference",
      (_, failure) => {
        expect(presentFailure(failure, "change")).toEqual(
          shown(UNCONFIRMED, { retry: true }),
        );
      },
    );
  });

  describe("sign-in and sign-out", () => {
    test.each([
      [
        "a network failure",
        new NetworkError({ cause: new TypeError("Failed to fetch") }),
        NETWORK,
      ],
      ["500", errorResponse(500, "INTERNAL_ERROR"), INTERNAL],
      ["503", errorResponse(503, "REDIS_UNAVAILABLE"), UNAVAILABLE],
    ])(
      "get the message of %s, not of an unconfirmed change",
      (_, failure, message) => {
        expect(presentFailure(failure, "session")?.message).toBe(message);
      },
    );
  });
});

// A VALIDATION_ERROR response with its field errors.
function validationError(errors: unknown): ApiError {
  return new ApiError(
    422,
    "VALIDATION_ERROR",
    { code: "VALIDATION_ERROR", detail: "A fictional detail", errors },
    REQUEST_ID,
  );
}

// A field error at the location.
function entry(loc: unknown) {
  return { loc, msg: "A fictional message", type: "string_type" };
}

// A change whose outcome Sentinel left unknown shows as a warning, every
// other failure of a change as an error (docs/behaviors.md, Retries and
// Unconfirmed Changes; docs/design-system.md, Messages).
const CHANGE_FAILURES: [string, RequestFailure, ChangeFailurePresentation][] = [
  [
    "a network failure",
    new NetworkError({ cause: new TypeError("Failed to fetch") }),
    { message: UNCONFIRMED, reference: undefined, unconfirmed: true },
  ],
  [
    "503 CELERY_UNAVAILABLE",
    errorResponse(503, "CELERY_UNAVAILABLE"),
    { message: UNCONFIRMED, reference: REQUEST_ID, unconfirmed: true },
  ],
  [
    "500 without a code",
    errorResponse(500),
    { message: UNCONFIRMED, reference: REQUEST_ID, unconfirmed: true },
  ],
  [
    "409",
    errorResponse(409, "FETCHER_DISABLED"),
    { message: CONFLICT, reference: undefined, unconfirmed: false },
  ],
  [
    "a 4xx that no row names",
    errorResponse(418, "FICTIONAL_CONDITION"),
    { message: NOT_ACCEPTED, reference: undefined, unconfirmed: false },
  ],
  [
    "a successful response that the UI cannot read",
    new UnreadableResponseError(202, REQUEST_ID, {
      cause: new SyntaxError("Unexpected token"),
    }),
    { message: INTERNAL, reference: REQUEST_ID, unconfirmed: false },
  ],
];

describe("presentChangeFailure", () => {
  test.each(CHANGE_FAILURES)(
    "presents %s, and whether its outcome is unknown",
    (_, failure, presentation) => {
      expect(presentChangeFailure(failure)).toEqual(presentation);
    },
  );

  test("presents no message for a 401", () => {
    expect(
      presentChangeFailure(errorResponse(401, "AUTH_NOT_AUTHENTICATED")),
    ).toBeUndefined();
  });

  test.each<[string, RequestFailure, ChangeFailurePresentation]>([
    [
      "403 AUTH_CROSS_ORIGIN_REJECTED",
      withoutRequestId(403, "AUTH_CROSS_ORIGIN_REJECTED"),
      {
        message: INTERNAL_WITHOUT_REFERENCE,
        reference: undefined,
        unconfirmed: false,
      },
    ],
    [
      "a successful response that the UI cannot read",
      new UnreadableResponseError(202, undefined, {
        cause: new SyntaxError("Unexpected token"),
      }),
      {
        message: INTERNAL_WITHOUT_REFERENCE,
        reference: undefined,
        unconfirmed: false,
      },
    ],
    [
      "a 500",
      withoutRequestId(500, "INTERNAL_ERROR"),
      { message: UNCONFIRMED, reference: undefined, unconfirmed: true },
    ],
  ])(
    "presents %s without a request identifier without a reference, the message of 500 promising none",
    (_, failure, presentation) => {
      expect(presentChangeFailure(failure)).toEqual(presentation);
    },
  );
});

describe("presentRefetchFailure", () => {
  test("says that no source can refetch the CVE after 503 CVE_FETCH_FAILED, with its reference, as a failure whose outcome is known", () => {
    expect(
      presentRefetchFailure(errorResponse(503, "CVE_FETCH_FAILED")),
    ).toEqual({
      message: "No enabled source can refetch this CVE.",
      reference: REQUEST_ID,
      unconfirmed: false,
    });
  });

  test.each(CHANGE_FAILURES)(
    "presents %s as any other change",
    (_, failure, presentation) => {
      expect(presentRefetchFailure(failure)).toEqual(presentation);
    },
  );

  test("presents CVE_FETCH_FAILED with another status by its status", () => {
    expect(
      presentRefetchFailure(errorResponse(500, "CVE_FETCH_FAILED")),
    ).toEqual({
      message: UNCONFIRMED,
      reference: REQUEST_ID,
      unconfirmed: true,
    });
  });
});

describe("grantAccessFieldError", () => {
  test.each([
    [404, "USER_NOT_FOUND", "Sentinel doesn't know this user."],
    [
      409,
      "USER_INACTIVE",
      "This user is inactive, so they can't be granted access.",
    ],
  ])("states the error of the user field of %i %s", (status, code, message) => {
    expect(grantAccessFieldError(errorResponse(status, code))).toBe(message);
  });

  test.each([
    ["the codes with another status", errorResponse(409, "USER_NOT_FOUND")],
    ["another code", errorResponse(409, "TICKET_NOT_CONFIDENTIAL")],
    [
      "a code that the pinned contract does not list",
      errorResponse(404, "FICTIONAL_CODE"),
    ],
    ["an error without a code", errorResponse(404)],
    [
      "a network failure",
      new NetworkError({ cause: new TypeError("Failed to fetch") }),
    ],
  ])("leaves %s to the form", (_, failure) => {
    expect(grantAccessFieldError(failure)).toBeUndefined();
  });
});

describe("assigneeFieldError", () => {
  test.each([
    [404, "USER_NOT_FOUND", "Sentinel doesn't know this user."],
    [
      409,
      "TICKET_ASSIGNEE_INACTIVE",
      "This user is inactive, so they can't be the assignee.",
    ],
    [
      400,
      "TICKET_ASSIGNEE_NOT_ELIGIBLE",
      "This user can't be the assignee of this Ticket.",
    ],
  ])("states the error of the user field of %i %s", (status, code, message) => {
    expect(assigneeFieldError(errorResponse(status, code))).toBe(message);
  });

  test.each([
    ["the codes with another status", errorResponse(409, "USER_NOT_FOUND")],
    ["another code", errorResponse(409, "TICKET_ASSIGNEE_CHANGED")],
    [
      "a code that the pinned contract does not list",
      errorResponse(400, "FICTIONAL_CODE"),
    ],
    ["an error without a code", errorResponse(404)],
    [
      "a network failure",
      new NetworkError({ cause: new TypeError("Failed to fetch") }),
    ],
  ])("leaves %s to the popover", (_, failure) => {
    expect(assigneeFieldError(failure)).toBeUndefined();
  });
});

describe("isAssigneeChanged", () => {
  test.each(["TICKET_ASSIGNEE_CHANGED", "TICKET_ASSIGNEE_NOT_CALLER"])(
    "tells that the assignee changed from 409 %s",
    (code) => {
      expect(isAssigneeChanged(errorResponse(409, code))).toBe(true);
    },
  );

  test.each([
    [
      "the code with another status",
      errorResponse(400, "TICKET_ASSIGNEE_CHANGED"),
    ],
    ["another code", errorResponse(409, "TICKET_NOT_MUTABLE")],
    [
      "a code that the pinned contract does not list",
      errorResponse(409, "FICTIONAL_CODE"),
    ],
    ["an error without a code", errorResponse(409)],
    [
      "a network failure",
      new NetworkError({ cause: new TypeError("Failed to fetch") }),
    ],
  ])("does not for %s", (_, failure) => {
    expect(isAssigneeChanged(failure)).toBe(false);
  });
});

describe("referenceAddressError", () => {
  test("states the error of the address field of 409 RESOURCE_CONFLICT", () => {
    expect(referenceAddressError(errorResponse(409, "RESOURCE_CONFLICT"))).toBe(
      "This Ticket already has a reference with this address.",
    );
  });

  test.each([
    ["the code with another status", errorResponse(400, "RESOURCE_CONFLICT")],
    ["another code", errorResponse(409, "RESOURCE_NOT_EDITABLE")],
    [
      "a code that the pinned contract does not list",
      errorResponse(409, "FICTIONAL_CODE"),
    ],
    ["an error without a code", errorResponse(409)],
    [
      "a network failure",
      new NetworkError({ cause: new TypeError("Failed to fetch") }),
    ],
  ])("leaves %s to the form", (_, failure) => {
    expect(referenceAddressError(failure)).toBeUndefined();
  });
});

describe("apiKeyNameError", () => {
  test.each([
    [
      422,
      "AUTH_API_KEY_NAME_INVALID",
      "Use 1 to 128 letters, digits, dots, hyphens, and underscores.",
    ],
    [
      409,
      "AUTH_API_KEY_NAME_CONFLICT",
      "Another API key of yours that isn't revoked has this name, also if it has expired. Choose another name, or revoke that key first.",
    ],
  ])("states the error of the name field of %i %s", (status, code, message) => {
    expect(apiKeyNameError(errorResponse(status, code))).toBe(message);
  });

  test.each([
    [
      "AUTH_API_KEY_NAME_INVALID with another status",
      errorResponse(400, "AUTH_API_KEY_NAME_INVALID"),
    ],
    [
      "AUTH_API_KEY_NAME_CONFLICT with another status",
      errorResponse(422, "AUTH_API_KEY_NAME_CONFLICT"),
    ],
    ["another 409 code", errorResponse(409, "USER_INACTIVE")],
    [
      "the error of the expiration",
      errorResponse(400, "AUTH_API_KEY_INVALID_EXPIRY"),
    ],
    ["a VALIDATION_ERROR", errorResponse(422, "VALIDATION_ERROR")],
    [
      "a code that the pinned contract does not list",
      errorResponse(422, "FICTIONAL_CODE"),
    ],
    [
      "a status that the pinned contract does not list",
      errorResponse(418, "FICTIONAL_CODE"),
    ],
    ["an error without a code", errorResponse(422)],
    [
      "a network failure",
      new NetworkError({ cause: new TypeError("Failed to fetch") }),
    ],
    [
      "a response that the UI cannot read",
      new UnreadableResponseError(201, REQUEST_ID, {
        cause: new SyntaxError("Unexpected token"),
      }),
    ],
  ])("leaves %s to another field or the form", (_, failure) => {
    expect(apiKeyNameError(failure)).toBeUndefined();
  });
});

describe("apiKeyExpiryError", () => {
  test("states the error of the expiration field of 400 AUTH_API_KEY_INVALID_EXPIRY", () => {
    expect(
      apiKeyExpiryError(errorResponse(400, "AUTH_API_KEY_INVALID_EXPIRY")),
    ).toBe("Enter a date and time in the future.");
    expect(MESSAGE_API_KEY_EXPIRY_PAST).toBe(
      "Enter a date and time in the future.",
    );
  });

  test.each([
    [
      "the code with another status",
      errorResponse(422, "AUTH_API_KEY_INVALID_EXPIRY"),
    ],
    [
      "the errors of the name",
      errorResponse(409, "AUTH_API_KEY_NAME_CONFLICT"),
    ],
    ["another 400 code", errorResponse(400, "FICTIONAL_CODE")],
    ["a VALIDATION_ERROR", errorResponse(422, "VALIDATION_ERROR")],
    [
      "a status that the pinned contract does not list",
      errorResponse(418, "FICTIONAL_CODE"),
    ],
    ["an error without a code", errorResponse(400)],
    [
      "a network failure",
      new NetworkError({ cause: new TypeError("Failed to fetch") }),
    ],
  ])("leaves %s to another field or the form", (_, failure) => {
    expect(apiKeyExpiryError(failure)).toBeUndefined();
  });
});

// The messages of Edit profile and Edit roles of the page of a user
// (docs/screens/user.md, States).
const EMAIL_TAKEN = "Another user has this email.";
const EXTERNAL_USER =
  "This user is external: their identity provider manages their email, their full name, and whether they're a bot account.";
const SELF_ROLE_REMOVAL =
  "You can't remove your own Admin role while no other origin grants it to you. Another administrator can remove it.";

describe("userEmailError", () => {
  test("states the error of the email field of 409 USER_ALREADY_EXISTS", () => {
    expect(userEmailError(errorResponse(409, "USER_ALREADY_EXISTS"))).toBe(
      EMAIL_TAKEN,
    );
  });

  test.each([
    [
      "USER_ALREADY_EXISTS with another status",
      errorResponse(422, "USER_ALREADY_EXISTS"),
    ],
    [
      "the 409 of an external user",
      errorResponse(409, "USER_EXTERNAL_FIELD_READONLY"),
    ],
    [
      "a 409 with a code that the pinned contract does not list",
      errorResponse(409, "FICTIONAL_CODE"),
    ],
    ["a VALIDATION_ERROR", errorResponse(422, "VALIDATION_ERROR")],
    [
      "a status that the pinned contract does not list",
      errorResponse(418, "FICTIONAL_CODE"),
    ],
    ["an error without a code", errorResponse(409)],
    [
      "a network failure",
      new NetworkError({ cause: new TypeError("Failed to fetch") }),
    ],
    [
      "a response that the UI cannot read",
      new UnreadableResponseError(200, REQUEST_ID, {
        cause: new SyntaxError("Unexpected token"),
      }),
    ],
  ])("leaves %s to another field or the form", (_, failure) => {
    expect(userEmailError(failure)).toBeUndefined();
  });
});

describe("presentEditProfileFailure", () => {
  test.each([
    [
      "that the identity provider manages the profile of an external user after 409 USER_EXTERNAL_FIELD_READONLY",
      "USER_EXTERNAL_FIELD_READONLY",
      EXTERNAL_USER,
    ],
    [
      "that another user has the email after 409 USER_ALREADY_EXISTS, in the words of its field, for a failure that ends after the user left the page",
      "USER_ALREADY_EXISTS",
      EMAIL_TAKEN,
    ],
  ])(
    "says %s, without a reference, as a failure whose outcome is known",
    (_, code, message) => {
      expect(presentEditProfileFailure(errorResponse(409, code))).toEqual({
        message,
        reference: undefined,
        unconfirmed: false,
      });
    },
  );

  test.each(CHANGE_FAILURES)(
    "presents %s as any other change",
    (_, failure, presentation) => {
      expect(presentEditProfileFailure(failure)).toEqual(presentation);
    },
  );

  test.each<[string, RequestFailure, ChangeFailurePresentation]>([
    [
      "USER_EXTERNAL_FIELD_READONLY with another status",
      errorResponse(503, "USER_EXTERNAL_FIELD_READONLY"),
      { message: UNCONFIRMED, reference: REQUEST_ID, unconfirmed: true },
    ],
    [
      "USER_ALREADY_EXISTS with another status",
      errorResponse(422, "USER_ALREADY_EXISTS"),
      { message: NOT_ACCEPTED, reference: undefined, unconfirmed: false },
    ],
    [
      "the 409 of Edit roles",
      errorResponse(409, "USER_SELF_ROLE_REMOVAL"),
      { message: CONFLICT, reference: undefined, unconfirmed: false },
    ],
    [
      "a 409 with a code that the pinned contract does not list",
      errorResponse(409, "FICTIONAL_CODE"),
      { message: CONFLICT, reference: undefined, unconfirmed: false },
    ],
    [
      "a 409 without a code",
      errorResponse(409),
      { message: CONFLICT, reference: undefined, unconfirmed: false },
    ],
    [
      "404 USER_NOT_FOUND",
      errorResponse(404, "USER_NOT_FOUND"),
      { message: GONE, reference: undefined, unconfirmed: false },
    ],
  ])("presents %s by its status", (_, failure, presentation) => {
    expect(presentEditProfileFailure(failure)).toEqual(presentation);
  });

  test("presents no message for a 401", () => {
    expect(
      presentEditProfileFailure(errorResponse(401, "AUTH_NOT_AUTHENTICATED")),
    ).toBeUndefined();
  });
});

describe("presentEditRolesFailure", () => {
  test("says after 409 USER_SELF_ROLE_REMOVAL that the signed-in administrator can't remove their own Admin role, without a reference, as a failure whose outcome is known", () => {
    expect(
      presentEditRolesFailure(errorResponse(409, "USER_SELF_ROLE_REMOVAL")),
    ).toEqual({
      message: SELF_ROLE_REMOVAL,
      reference: undefined,
      unconfirmed: false,
    });
  });

  test.each(CHANGE_FAILURES)(
    "presents %s as any other change",
    (_, failure, presentation) => {
      expect(presentEditRolesFailure(failure)).toEqual(presentation);
    },
  );

  test.each<[string, RequestFailure, ChangeFailurePresentation]>([
    [
      "USER_SELF_ROLE_REMOVAL with another status",
      errorResponse(422, "USER_SELF_ROLE_REMOVAL"),
      { message: NOT_ACCEPTED, reference: undefined, unconfirmed: false },
    ],
    [
      "the 409 codes of Edit profile",
      errorResponse(409, "USER_EXTERNAL_FIELD_READONLY"),
      { message: CONFLICT, reference: undefined, unconfirmed: false },
    ],
    [
      "a 409 with a code that the pinned contract does not list",
      errorResponse(409, "FICTIONAL_CODE"),
      { message: CONFLICT, reference: undefined, unconfirmed: false },
    ],
    [
      "404 USER_NOT_FOUND",
      errorResponse(404, "USER_NOT_FOUND"),
      { message: GONE, reference: undefined, unconfirmed: false },
    ],
  ])("presents %s by its status", (_, failure, presentation) => {
    expect(presentEditRolesFailure(failure)).toEqual(presentation);
  });

  test("presents no message for a 401", () => {
    expect(
      presentEditRolesFailure(errorResponse(401, "AUTH_NOT_AUTHENTICATED")),
    ).toBeUndefined();
  });
});

// The messages of Reset password, Deactivate, and Reactivate of the page of a
// user (docs/screens/user.md, States).
const PASSWORD_LENGTH = "Use 16 to 128 characters.";
const EXTERNAL_PASSWORD =
  "This user is external: they sign in through their identity provider, so they have no password in Sentinel.";
const EXTERNAL_STATUS =
  "This user is external: their identity provider decides whether they're active.";
const SELF_DEACTIVATION =
  "You can't deactivate your own account. Another administrator can.";

describe("passwordPolicyError", () => {
  test("states the error of the new password of 422 USER_PASSWORD_POLICY_VIOLATION", () => {
    expect(
      passwordPolicyError(errorResponse(422, "USER_PASSWORD_POLICY_VIOLATION")),
    ).toBe(PASSWORD_LENGTH);
    expect(MESSAGE_PASSWORD_LENGTH).toBe(PASSWORD_LENGTH);
  });

  test.each([
    [
      "USER_PASSWORD_POLICY_VIOLATION with another status",
      errorResponse(400, "USER_PASSWORD_POLICY_VIOLATION"),
    ],
    [
      "the 409 of an external user",
      errorResponse(409, "USER_EXTERNAL_PASSWORD_FORBIDDEN"),
    ],
    ["a VALIDATION_ERROR", errorResponse(422, "VALIDATION_ERROR")],
    [
      "a 422 with a code that the pinned contract does not list",
      errorResponse(422, "FICTIONAL_CODE"),
    ],
    [
      "a status that the pinned contract does not list",
      errorResponse(418, "FICTIONAL_CODE"),
    ],
    ["an error without a code", errorResponse(422)],
    [
      "a network failure",
      new NetworkError({ cause: new TypeError("Failed to fetch") }),
    ],
    [
      "a response that the UI cannot read",
      new UnreadableResponseError(200, REQUEST_ID, {
        cause: new SyntaxError("Unexpected token"),
      }),
    ],
  ])("leaves %s to the form", (_, failure) => {
    expect(passwordPolicyError(failure)).toBeUndefined();
  });
});

describe("presentResetPasswordFailure", () => {
  test.each([
    [
      "that an external user has no password in Sentinel after 409 USER_EXTERNAL_PASSWORD_FORBIDDEN",
      409,
      "USER_EXTERNAL_PASSWORD_FORBIDDEN",
      EXTERNAL_PASSWORD,
    ],
    [
      "the policy after 422 USER_PASSWORD_POLICY_VIOLATION, in the words of its field, for a failure that ends after the user left the page",
      422,
      "USER_PASSWORD_POLICY_VIOLATION",
      PASSWORD_LENGTH,
    ],
  ])(
    "says %s, without a reference, as a failure whose outcome is known",
    (_, status, code, message) => {
      expect(presentResetPasswordFailure(errorResponse(status, code))).toEqual({
        message,
        reference: undefined,
        unconfirmed: false,
      });
    },
  );

  test.each(CHANGE_FAILURES)(
    "presents %s as any other change",
    (_, failure, presentation) => {
      expect(presentResetPasswordFailure(failure)).toEqual(presentation);
    },
  );

  test.each<[string, RequestFailure, ChangeFailurePresentation]>([
    [
      "USER_EXTERNAL_PASSWORD_FORBIDDEN with another status",
      errorResponse(503, "USER_EXTERNAL_PASSWORD_FORBIDDEN"),
      { message: UNCONFIRMED, reference: REQUEST_ID, unconfirmed: true },
    ],
    [
      "USER_PASSWORD_POLICY_VIOLATION with another status",
      errorResponse(400, "USER_PASSWORD_POLICY_VIOLATION"),
      { message: NOT_ACCEPTED, reference: undefined, unconfirmed: false },
    ],
    [
      "the 409 of the active status of an external user",
      errorResponse(409, "USER_EXTERNAL_STATUS_READONLY"),
      { message: CONFLICT, reference: undefined, unconfirmed: false },
    ],
    [
      "a 409 with a code that the pinned contract does not list",
      errorResponse(409, "FICTIONAL_CODE"),
      { message: CONFLICT, reference: undefined, unconfirmed: false },
    ],
    [
      "a 409 without a code",
      errorResponse(409),
      { message: CONFLICT, reference: undefined, unconfirmed: false },
    ],
    [
      "a VALIDATION_ERROR",
      validationError([entry(["body", "password"])]),
      { message: NOT_ACCEPTED, reference: undefined, unconfirmed: false },
    ],
    [
      "404 USER_NOT_FOUND",
      errorResponse(404, "USER_NOT_FOUND"),
      { message: GONE, reference: undefined, unconfirmed: false },
    ],
  ])("presents %s by its status", (_, failure, presentation) => {
    expect(presentResetPasswordFailure(failure)).toEqual(presentation);
  });

  test("presents no message for a 401", () => {
    expect(
      presentResetPasswordFailure(errorResponse(401, "AUTH_NOT_AUTHENTICATED")),
    ).toBeUndefined();
  });
});

describe("userStatusRefusal", () => {
  test.each([
    [
      "that the identity provider of an external user decides whether they're active",
      "USER_EXTERNAL_STATUS_READONLY",
      EXTERNAL_STATUS,
    ],
    [
      "that the signed-in administrator can't deactivate their own account",
      "USER_SELF_DEACTIVATION",
      SELF_DEACTIVATION,
    ],
  ])("says after 409 %s", (_, code, message) => {
    expect(userStatusRefusal(errorResponse(409, code))).toBe(message);
  });

  test.each([
    [
      "USER_EXTERNAL_STATUS_READONLY with another status",
      errorResponse(422, "USER_EXTERNAL_STATUS_READONLY"),
    ],
    [
      "USER_SELF_DEACTIVATION with another status",
      errorResponse(403, "USER_SELF_DEACTIVATION"),
    ],
    [
      "the 409 of the password of an external user",
      errorResponse(409, "USER_EXTERNAL_PASSWORD_FORBIDDEN"),
    ],
    [
      "a 409 with a code that the pinned contract does not list",
      errorResponse(409, "FICTIONAL_CODE"),
    ],
    [
      "a status that the pinned contract does not list",
      errorResponse(418, "FICTIONAL_CODE"),
    ],
    ["a 409 without a code", errorResponse(409)],
    ["a 500", errorResponse(500, "INTERNAL_ERROR")],
    [
      "a network failure",
      new NetworkError({ cause: new TypeError("Failed to fetch") }),
    ],
    [
      "a response that the UI cannot read",
      new UnreadableResponseError(200, REQUEST_ID, {
        cause: new SyntaxError("Unexpected token"),
      }),
    ],
  ])("leaves %s to the presentation of its status", (_, failure) => {
    expect(userStatusRefusal(failure)).toBeUndefined();
  });
});

describe("presentReactivateFailure", () => {
  test("says that the identity provider decides after 409 USER_EXTERNAL_STATUS_READONLY, without a reference, as a failure whose outcome is known", () => {
    expect(
      presentReactivateFailure(
        errorResponse(409, "USER_EXTERNAL_STATUS_READONLY"),
      ),
    ).toEqual({
      message: EXTERNAL_STATUS,
      reference: undefined,
      unconfirmed: false,
    });
  });

  test.each(CHANGE_FAILURES)(
    "presents %s as any other change",
    (_, failure, presentation) => {
      expect(presentReactivateFailure(failure)).toEqual(presentation);
    },
  );

  test.each<[string, RequestFailure, ChangeFailurePresentation]>([
    [
      "409 USER_SELF_DEACTIVATION, which Reactivate User never returns",
      errorResponse(409, "USER_SELF_DEACTIVATION"),
      { message: CONFLICT, reference: undefined, unconfirmed: false },
    ],
    [
      "USER_EXTERNAL_STATUS_READONLY with another status",
      errorResponse(422, "USER_EXTERNAL_STATUS_READONLY"),
      { message: NOT_ACCEPTED, reference: undefined, unconfirmed: false },
    ],
    [
      "a 409 with a code that the pinned contract does not list",
      errorResponse(409, "FICTIONAL_CODE"),
      { message: CONFLICT, reference: undefined, unconfirmed: false },
    ],
  ])("presents %s by its status", (_, failure, presentation) => {
    expect(presentReactivateFailure(failure)).toEqual(presentation);
  });

  test("presents no message for a 401", () => {
    expect(
      presentReactivateFailure(errorResponse(401, "AUTH_NOT_AUTHENTICATED")),
    ).toBeUndefined();
  });
});

describe("presentUserStatusFailure", () => {
  test.each([
    ["USER_EXTERNAL_STATUS_READONLY", EXTERNAL_STATUS],
    ["USER_SELF_DEACTIVATION", SELF_DEACTIVATION],
  ])(
    "says why Sentinel refused after 409 %s, without a reference, as a failure whose outcome is known",
    (code, message) => {
      expect(presentUserStatusFailure(errorResponse(409, code))).toEqual({
        message,
        reference: undefined,
        unconfirmed: false,
      });
    },
  );

  test.each(CHANGE_FAILURES)(
    "presents %s as any other change",
    (_, failure, presentation) => {
      expect(presentUserStatusFailure(failure)).toEqual(presentation);
    },
  );

  test.each<[string, RequestFailure, ChangeFailurePresentation]>([
    [
      "USER_EXTERNAL_STATUS_READONLY with another status",
      errorResponse(500, "USER_EXTERNAL_STATUS_READONLY"),
      { message: UNCONFIRMED, reference: REQUEST_ID, unconfirmed: true },
    ],
    [
      "USER_SELF_DEACTIVATION with another status",
      errorResponse(422, "USER_SELF_DEACTIVATION"),
      { message: NOT_ACCEPTED, reference: undefined, unconfirmed: false },
    ],
    [
      "the 409 of the password of an external user",
      errorResponse(409, "USER_EXTERNAL_PASSWORD_FORBIDDEN"),
      { message: CONFLICT, reference: undefined, unconfirmed: false },
    ],
    [
      "a 409 with a code that the pinned contract does not list",
      errorResponse(409, "FICTIONAL_CODE"),
      { message: CONFLICT, reference: undefined, unconfirmed: false },
    ],
    [
      "a 409 without a code",
      errorResponse(409),
      { message: CONFLICT, reference: undefined, unconfirmed: false },
    ],
    [
      "404 USER_NOT_FOUND",
      errorResponse(404, "USER_NOT_FOUND"),
      { message: GONE, reference: undefined, unconfirmed: false },
    ],
  ])("presents %s by its status", (_, failure, presentation) => {
    expect(presentUserStatusFailure(failure)).toEqual(presentation);
  });

  test("presents no message for a 401", () => {
    expect(
      presentUserStatusFailure(errorResponse(401, "AUTH_NOT_AUTHENTICATED")),
    ).toBeUndefined();
  });
});

describe("presentMarkerConflict", () => {
  test("says that the record is already excluded after 409 PACKAGE_ALREADY_EXCLUDED of an exclusion", () => {
    expect(
      presentMarkerConflict(
        errorResponse(409, "PACKAGE_ALREADY_EXCLUDED"),
        "exclude",
        "Package fictional-openssl",
      ),
    ).toBe("Package fictional-openssl is already excluded.");
  });

  test("says that the record is no longer excluded after 422 PACKAGE_NOT_EXCLUDED of a restore", () => {
    expect(
      presentMarkerConflict(
        errorResponse(422, "PACKAGE_NOT_EXCLUDED"),
        "restore",
        "Track fictional-zlib · SUSE:FLFO:16.0",
      ),
    ).toBe("Track fictional-zlib · SUSE:FLFO:16.0 is no longer excluded.");
  });

  test.each<[string, RequestFailure, "exclude" | "restore"]>([
    [
      "409 PACKAGE_ALREADY_EXCLUDED of a restore",
      errorResponse(409, "PACKAGE_ALREADY_EXCLUDED"),
      "restore",
    ],
    [
      "422 PACKAGE_NOT_EXCLUDED of an exclusion",
      errorResponse(422, "PACKAGE_NOT_EXCLUDED"),
      "exclude",
    ],
    [
      "the code with another status",
      errorResponse(422, "PACKAGE_ALREADY_EXCLUDED"),
      "exclude",
    ],
    [
      "a code that the pinned contract does not list",
      errorResponse(409, "FICTIONAL_CODE"),
      "exclude",
    ],
    ["an error without a code", errorResponse(409), "exclude"],
    [
      "a network failure",
      new NetworkError({ cause: new TypeError("Failed to fetch") }),
      "restore",
    ],
  ])("leaves %s to the presentation of a change", (_, failure, change) => {
    expect(
      presentMarkerConflict(failure, change, "Package fictional-openssl"),
    ).toBeUndefined();
  });
});

describe("packageNameError", () => {
  test.each([
    [
      422,
      "PACKAGE_NOT_FOUND_IN_SMELT",
      "SMELT doesn't maintain a package of this name. Check the name, whose letter case counts.",
    ],
    [
      422,
      "PACKAGE_TARGETS_UNRESOLVED",
      "Sentinel can't add any of the Products that SMELT lists for this package, so it added nothing.",
    ],
    [
      409,
      "PACKAGE_ALREADY_EXCLUDED",
      "This package is excluded from this Ticket: Show hidden shows it, and Restore in the menu of its actions includes it again.",
    ],
  ])("states the error of the name field of %i %s", (status, code, message) => {
    expect(packageNameError(errorResponse(status, code))).toBe(message);
  });

  test.each([
    [
      "PACKAGE_NOT_FOUND_IN_SMELT with another status",
      errorResponse(409, "PACKAGE_NOT_FOUND_IN_SMELT"),
    ],
    [
      "PACKAGE_TARGETS_UNRESOLVED with another status",
      errorResponse(400, "PACKAGE_TARGETS_UNRESOLVED"),
    ],
    [
      "PACKAGE_ALREADY_EXCLUDED with another status",
      errorResponse(422, "PACKAGE_ALREADY_EXCLUDED"),
    ],
    ["another 409 code", errorResponse(409, "TICKET_NOT_MUTABLE")],
    ["a VALIDATION_ERROR", errorResponse(422, "VALIDATION_ERROR")],
    [
      "a code that the pinned contract does not list",
      errorResponse(422, "FICTIONAL_CODE"),
    ],
    [
      "a status that the pinned contract does not list",
      errorResponse(418, "FICTIONAL_CODE"),
    ],
    ["an error without a code", errorResponse(422)],
    [
      "a network failure",
      new NetworkError({ cause: new TypeError("Failed to fetch") }),
    ],
  ])("leaves %s to the form", (_, failure) => {
    expect(packageNameError(failure)).toBeUndefined();
  });
});

describe("presentAddPackageFailure", () => {
  test.each([
    [
      "SMELT_UNAVAILABLE",
      "Sentinel couldn't get the tracks and Products of this package from SMELT, so it added nothing. Try again later.",
    ],
    [
      "PRODUCT_CATALOG_NOT_READY",
      "Sentinel hasn't loaded the Products from SMELT yet, so it added nothing. Try again later.",
    ],
  ])(
    "says after 503 %s that Sentinel added nothing, with its reference, as a failure whose outcome is known",
    (code, message) => {
      expect(presentAddPackageFailure(errorResponse(503, code))).toEqual({
        message,
        reference: REQUEST_ID,
        unconfirmed: false,
      });
    },
  );

  test.each(CHANGE_FAILURES)(
    "presents %s as any other change",
    (_, failure, presentation) => {
      expect(presentAddPackageFailure(failure)).toEqual(presentation);
    },
  );

  test.each<[string, RequestFailure, ChangeFailurePresentation]>([
    [
      "SMELT_UNAVAILABLE with another status",
      errorResponse(500, "SMELT_UNAVAILABLE"),
      { message: UNCONFIRMED, reference: REQUEST_ID, unconfirmed: true },
    ],
    [
      "PRODUCT_CATALOG_NOT_READY with another status",
      errorResponse(409, "PRODUCT_CATALOG_NOT_READY"),
      { message: CONFLICT, reference: undefined, unconfirmed: false },
    ],
    [
      "a 503 with a code that the pinned contract does not list",
      errorResponse(503, "FICTIONAL_UNAVAILABLE"),
      { message: UNCONFIRMED, reference: REQUEST_ID, unconfirmed: true },
    ],
    [
      "a 503 without a code",
      errorResponse(503),
      { message: UNCONFIRMED, reference: REQUEST_ID, unconfirmed: true },
    ],
  ])("presents %s by its status", (_, failure, presentation) => {
    expect(presentAddPackageFailure(failure)).toEqual(presentation);
  });

  test("presents no message for a 401", () => {
    expect(
      presentAddPackageFailure(errorResponse(401, "AUTH_NOT_AUTHENTICATED")),
    ).toBeUndefined();
  });
});

// The message of a failure of Add package that ends after the user left the
// screen, after the package that it concerns.
function named(message: string): string {
  return `Package fictional-openssl: ${message}`;
}

describe("presentLeftAddPackageFailure", () => {
  test.each([
    [
      422,
      "PACKAGE_NOT_FOUND_IN_SMELT",
      "SMELT doesn't maintain a package of this name. Check the name, whose letter case counts.",
    ],
    [
      422,
      "PACKAGE_TARGETS_UNRESOLVED",
      "Sentinel can't add any of the Products that SMELT lists for this package, so it added nothing.",
    ],
    [
      409,
      "PACKAGE_ALREADY_EXCLUDED",
      "This package is excluded from this Ticket: Show hidden shows it, and Restore in the menu of its actions includes it again.",
    ],
  ])(
    "presents %i %s with the message of the name field after the package, as an error without a reference",
    (status, code, message) => {
      expect(
        presentLeftAddPackageFailure(
          errorResponse(status, code),
          "fictional-openssl",
        ),
      ).toEqual({
        message: named(message),
        reference: undefined,
        unconfirmed: false,
      });
    },
  );

  test.each([
    [
      "SMELT_UNAVAILABLE",
      "Sentinel couldn't get the tracks and Products of this package from SMELT, so it added nothing. Try again later.",
    ],
    [
      "PRODUCT_CATALOG_NOT_READY",
      "Sentinel hasn't loaded the Products from SMELT yet, so it added nothing. Try again later.",
    ],
  ])(
    "presents 503 %s as the form does, after the package, as an error with its reference",
    (code, message) => {
      expect(
        presentLeftAddPackageFailure(
          errorResponse(503, code),
          "fictional-openssl",
        ),
      ).toEqual({
        message: named(message),
        reference: REQUEST_ID,
        unconfirmed: false,
      });
    },
  );

  test.each<[string, RequestFailure, ChangeFailurePresentation]>([
    [
      "a network failure",
      new NetworkError({ cause: new TypeError("Failed to fetch") }),
      { message: named(UNCONFIRMED), reference: undefined, unconfirmed: true },
    ],
    [
      "a 5xx that the pinned contract does not list",
      errorResponse(507, "FICTIONAL_UNAVAILABLE"),
      { message: named(UNCONFIRMED), reference: REQUEST_ID, unconfirmed: true },
    ],
    [
      "a 503 with a code that the pinned contract does not list",
      errorResponse(503, "FICTIONAL_UNAVAILABLE"),
      { message: named(UNCONFIRMED), reference: REQUEST_ID, unconfirmed: true },
    ],
    [
      "409 TICKET_NOT_MUTABLE",
      errorResponse(409, "TICKET_NOT_MUTABLE"),
      { message: named(CONFLICT), reference: undefined, unconfirmed: false },
    ],
    [
      "a code that the pinned contract does not list",
      errorResponse(422, "FICTIONAL_CODE"),
      {
        message: named(NOT_ACCEPTED),
        reference: undefined,
        unconfirmed: false,
      },
    ],
    [
      "a status that the pinned contract does not list",
      errorResponse(418, "FICTIONAL_CODE"),
      {
        message: named(NOT_ACCEPTED),
        reference: undefined,
        unconfirmed: false,
      },
    ],
    [
      "a code of the name field with another status",
      errorResponse(400, "PACKAGE_NOT_FOUND_IN_SMELT"),
      {
        message: named(NOT_ACCEPTED),
        reference: undefined,
        unconfirmed: false,
      },
    ],
    [
      "a field error of the name, whose field is no longer shown",
      validationError([entry(["body", "package_name"])]),
      {
        message: named(NOT_ACCEPTED),
        reference: undefined,
        unconfirmed: false,
      },
    ],
  ])(
    "presents %s by its status, after the package",
    (_, failure, presentation) => {
      expect(
        presentLeftAddPackageFailure(failure, "fictional-openssl"),
      ).toEqual(presentation);
    },
  );

  test("names the package that it is given", () => {
    expect(
      presentLeftAddPackageFailure(
        errorResponse(409, "TICKET_NOT_MUTABLE"),
        "libxml++",
      )?.message,
    ).toBe(`Package libxml++: ${CONFLICT}`);
  });

  test("presents no message for a 401", () => {
    expect(
      presentLeftAddPackageFailure(
        errorResponse(401, "AUTH_NOT_AUTHENTICATED"),
        "fictional-openssl",
      ),
    ).toBeUndefined();
  });
});

// The messages of Mark as duplicate.
const SELF_DUPLICATE = "A Ticket can't be a duplicate of itself.";
const DUPLICATES_BUSY =
  "A duplicate of this Ticket was being changed at the same time, so Sentinel changed nothing. Try again.";

// SNTL-41, sent as the original of SNTL-30, of which no read of the dialog
// shows the original.
const SENT_SNTL_41: NamedOriginal = {
  original: "SNTL-41",
  duplicateOf: undefined,
  ticketId: "SNTL-30",
};

// The codes of Mark Ticket as Duplicate that the field of the original shows,
// with their messages for SNTL-41, which name it, since "this Ticket" is the
// Ticket that the request marks.
const ORIGINAL_FIELD_ERRORS: [number, string, string][] = [
  [400, "TICKET_SELF_DUPLICATE", SELF_DUPLICATE],
  [
    404,
    "TICKET_NOT_FOUND",
    "SNTL-41 doesn't exist, or you don't have access to it.",
  ],
  [
    409,
    "TICKET_DUPLICATE_TARGET_DUPLICATED",
    "SNTL-41 is a duplicate itself: choose its original instead.",
  ],
];

describe("duplicateOriginalError", () => {
  test.each(ORIGINAL_FIELD_ERRORS)(
    "states the error of the field of the original of %i %s",
    (status, code, message) => {
      expect(
        duplicateOriginalError(errorResponse(status, code), SENT_SNTL_41),
      ).toBe(message);
    },
  );

  test.each([
    [
      404,
      "TICKET_NOT_FOUND",
      "SNTL-2147483647 doesn't exist, or you don't have access to it.",
    ],
    [
      409,
      "TICKET_DUPLICATE_TARGET_DUPLICATED",
      "SNTL-2147483647 is a duplicate itself: choose its original instead.",
    ],
  ])(
    "names after %i %s the original that it is given",
    (status, code, message) => {
      expect(
        duplicateOriginalError(errorResponse(status, code), {
          original: "SNTL-2147483647",
          duplicateOf: undefined,
          ticketId: "SNTL-8",
        }),
      ).toBe(message);
    },
  );

  test("states the same error as the check of the form for the Ticket itself", () => {
    expect(MESSAGE_DUPLICATE_OF_ITSELF).toBe(SELF_DUPLICATE);
  });

  test.each<[string, NamedOriginal, string]>([
    [
      "the original of the Ticket named, which the user chooses instead",
      { original: "SNTL-41", duplicateOf: "SNTL-40", ticketId: "SNTL-30" },
      "SNTL-41 is a duplicate of SNTL-40: choose SNTL-40 instead.",
    ],
    [
      "that the Ticket named is a duplicate of the Ticket itself, which Revert duplicate makes the original",
      { original: "SNTL-31", duplicateOf: "SNTL-30", ticketId: "SNTL-30" },
      "SNTL-31 is a duplicate of this Ticket: to make it the original, use Revert duplicate on SNTL-31 first.",
    ],
    [
      "no original when the screen does not know the original of the Ticket named",
      SENT_SNTL_41,
      "SNTL-41 is a duplicate itself: choose its original instead.",
    ],
  ])(
    "names after 409 TICKET_DUPLICATE_TARGET_DUPLICATED %s",
    (_, known, message) => {
      expect(
        duplicateOriginalError(
          errorResponse(409, "TICKET_DUPLICATE_TARGET_DUPLICATED"),
          known,
        ),
      ).toBe(message);
    },
  );

  test("names after 409 TICKET_DUPLICATE_TARGET_DUPLICATED the Tickets that it is given", () => {
    expect(
      duplicateOriginalError(
        errorResponse(409, "TICKET_DUPLICATE_TARGET_DUPLICATED"),
        {
          original: "SNTL-2147483647",
          duplicateOf: "SNTL-7",
          ticketId: "SNTL-8",
        },
      ),
    ).toBe("SNTL-2147483647 is a duplicate of SNTL-7: choose SNTL-7 instead.");
  });

  test.each([
    [
      "TICKET_SELF_DUPLICATE with another status",
      errorResponse(409, "TICKET_SELF_DUPLICATE"),
    ],
    [
      "TICKET_NOT_FOUND with another status",
      errorResponse(409, "TICKET_NOT_FOUND"),
    ],
    [
      "TICKET_DUPLICATE_TARGET_DUPLICATED with another status",
      errorResponse(400, "TICKET_DUPLICATE_TARGET_DUPLICATED"),
    ],
    [
      "another 409 code",
      errorResponse(409, "TICKET_DUPLICATE_CONCURRENT_MODIFICATION"),
    ],
    ["another 404 code", errorResponse(404, "RESOURCE_NOT_FOUND")],
    ["a VALIDATION_ERROR", errorResponse(422, "VALIDATION_ERROR")],
    [
      "a code that the pinned contract does not list",
      errorResponse(409, "FICTIONAL_CODE"),
    ],
    [
      "a status that the pinned contract does not list",
      errorResponse(418, "FICTIONAL_CODE"),
    ],
    ["an error without a code", errorResponse(404)],
    [
      "a network failure",
      new NetworkError({ cause: new TypeError("Failed to fetch") }),
    ],
    [
      "a successful response that the UI cannot read",
      new UnreadableResponseError(200, REQUEST_ID, {
        cause: new SyntaxError("Unexpected token"),
      }),
    ],
  ])("leaves %s to the form", (_, failure) => {
    expect(duplicateOriginalError(failure, SENT_SNTL_41)).toBeUndefined();
  });
});

describe("presentMarkDuplicateFailure", () => {
  test("says after 409 TICKET_DUPLICATE_CONCURRENT_MODIFICATION that Sentinel changed nothing, without a reference, as a failure whose outcome is known", () => {
    expect(
      presentMarkDuplicateFailure(
        errorResponse(409, "TICKET_DUPLICATE_CONCURRENT_MODIFICATION"),
      ),
    ).toEqual({
      message: DUPLICATES_BUSY,
      reference: undefined,
      unconfirmed: false,
    });
  });

  test.each(CHANGE_FAILURES)(
    "presents %s as any other change",
    (_, failure, presentation) => {
      expect(presentMarkDuplicateFailure(failure)).toEqual(presentation);
    },
  );

  test.each<[string, RequestFailure, ChangeFailurePresentation]>([
    [
      "TICKET_DUPLICATE_CONCURRENT_MODIFICATION with another status",
      errorResponse(503, "TICKET_DUPLICATE_CONCURRENT_MODIFICATION"),
      { message: UNCONFIRMED, reference: REQUEST_ID, unconfirmed: true },
    ],
    [
      "409 TICKET_NOT_MUTABLE",
      errorResponse(409, "TICKET_NOT_MUTABLE"),
      { message: CONFLICT, reference: undefined, unconfirmed: false },
    ],
    [
      "a 409 with a code that the pinned contract does not list",
      errorResponse(409, "FICTIONAL_CODE"),
      { message: CONFLICT, reference: undefined, unconfirmed: false },
    ],
    [
      "a 409 without a code",
      errorResponse(409),
      { message: CONFLICT, reference: undefined, unconfirmed: false },
    ],
  ])("presents %s by its status", (_, failure, presentation) => {
    expect(presentMarkDuplicateFailure(failure)).toEqual(presentation);
  });

  test("presents no message for a 401", () => {
    expect(
      presentMarkDuplicateFailure(errorResponse(401, "AUTH_NOT_AUTHENTICATED")),
    ).toBeUndefined();
  });
});

describe("presentLeftMarkDuplicateFailure", () => {
  test.each([
    [400, "TICKET_SELF_DUPLICATE", SELF_DUPLICATE],
    [
      409,
      "TICKET_DUPLICATE_TARGET_DUPLICATED",
      "SNTL-21 is a duplicate itself: choose its original instead.",
    ],
  ])(
    "presents %i %s with the message of the field, which names the original and no original of a duplicate, as an error without a reference",
    (status, code, message) => {
      expect(
        presentLeftMarkDuplicateFailure(errorResponse(status, code), "SNTL-21"),
      ).toEqual({
        message,
        reference: undefined,
        unconfirmed: false,
      });
    },
  );

  test("presents 404 TICKET_NOT_FOUND naming both the Ticket and the original, which Sentinel does not tell apart, as an error without a reference", () => {
    expect(
      presentLeftMarkDuplicateFailure(
        errorResponse(404, "TICKET_NOT_FOUND"),
        "SNTL-21",
      ),
    ).toEqual({
      message:
        "This Ticket or the original SNTL-21 doesn't exist, or you don't have access to it.",
      reference: undefined,
      unconfirmed: false,
    });
  });

  test("presents 409 TICKET_DUPLICATE_CONCURRENT_MODIFICATION as the form does, without the original", () => {
    expect(
      presentLeftMarkDuplicateFailure(
        errorResponse(409, "TICKET_DUPLICATE_CONCURRENT_MODIFICATION"),
        "SNTL-21",
      ),
    ).toEqual({
      message: DUPLICATES_BUSY,
      reference: undefined,
      unconfirmed: false,
    });
  });

  test.each<[string, RequestFailure, ChangeFailurePresentation]>([
    [
      "a network failure",
      new NetworkError({ cause: new TypeError("Failed to fetch") }),
      { message: UNCONFIRMED, reference: undefined, unconfirmed: true },
    ],
    [
      "a 503 with a code that the pinned contract does not list",
      errorResponse(503, "FICTIONAL_UNAVAILABLE"),
      { message: UNCONFIRMED, reference: REQUEST_ID, unconfirmed: true },
    ],
    [
      "409 TICKET_NOT_MUTABLE",
      errorResponse(409, "TICKET_NOT_MUTABLE"),
      { message: CONFLICT, reference: undefined, unconfirmed: false },
    ],
    [
      "a status that the pinned contract does not list",
      errorResponse(418, "FICTIONAL_CODE"),
      { message: NOT_ACCEPTED, reference: undefined, unconfirmed: false },
    ],
    [
      "a code of the field with another status",
      errorResponse(409, "TICKET_NOT_FOUND"),
      { message: CONFLICT, reference: undefined, unconfirmed: false },
    ],
    [
      "a field error of the original, whose field is no longer shown",
      validationError([entry(["body", "duplicate_of_ticket_id"])]),
      { message: NOT_ACCEPTED, reference: undefined, unconfirmed: false },
    ],
  ])("presents %s by its status", (_, failure, presentation) => {
    expect(presentLeftMarkDuplicateFailure(failure, "SNTL-21")).toEqual(
      presentation,
    );
  });

  test.each([
    [
      404,
      "TICKET_NOT_FOUND",
      "This Ticket or the original SNTL-2147483647 doesn't exist, or you don't have access to it.",
    ],
    [
      409,
      "TICKET_DUPLICATE_TARGET_DUPLICATED",
      "SNTL-2147483647 is a duplicate itself: choose its original instead.",
    ],
  ])(
    "names the original that it is given after %i %s",
    (status, code, message) => {
      expect(
        presentLeftMarkDuplicateFailure(
          errorResponse(status, code),
          "SNTL-2147483647",
        )?.message,
      ).toBe(message);
    },
  );

  test("presents no message for a 401", () => {
    expect(
      presentLeftMarkDuplicateFailure(
        errorResponse(401, "AUTH_NOT_AUTHENTICATED"),
        "SNTL-21",
      ),
    ).toBeUndefined();
  });
});

describe("presentExitConflict", () => {
  test.each([
    ["Ignored", "SNTL-17 is no longer Ignored."],
    ["Duplicated", "SNTL-17 is no longer Duplicated."],
  ] as const)(
    "says after 409 TICKET_INVALID_TRANSITION that the Ticket is no longer %s",
    (status, message) => {
      expect(
        presentExitConflict(
          errorResponse(409, "TICKET_INVALID_TRANSITION"),
          "SNTL-17",
          status,
        ),
      ).toBe(message);
    },
  );

  test("names the Ticket that it is given", () => {
    expect(
      presentExitConflict(
        errorResponse(409, "TICKET_INVALID_TRANSITION"),
        "SNTL-22",
        "Duplicated",
      ),
    ).toBe("SNTL-22 is no longer Duplicated.");
  });

  test.each([
    [
      "the code with another status",
      errorResponse(400, "TICKET_INVALID_TRANSITION"),
    ],
    ["another 409 code", errorResponse(409, "TICKET_NOT_MUTABLE")],
    [
      "a code that the pinned contract does not list",
      errorResponse(409, "FICTIONAL_CODE"),
    ],
    [
      "a status that the pinned contract does not list",
      errorResponse(418, "TICKET_INVALID_TRANSITION"),
    ],
    ["an error without a code", errorResponse(409)],
    [
      "a network failure",
      new NetworkError({ cause: new TypeError("Failed to fetch") }),
    ],
    [
      "a successful response that the UI cannot read",
      new UnreadableResponseError(200, REQUEST_ID, {
        cause: new SyntaxError("Unexpected token"),
      }),
    ],
  ])("leaves %s to the presentation of a change", (_, failure) => {
    expect(presentExitConflict(failure, "SNTL-17", "Ignored")).toBeUndefined();
  });
});

const NOT_REJECTED =
  "CVE-2099-0027 is no longer rejected. Choose another reason.";

// The failures of Ignore… that are no error of its reason.
const NOT_OF_THE_REASON: [string, RequestFailure][] = [
  [
    "the code with another status",
    errorResponse(400, "TICKET_CVE_NOT_REJECTED"),
  ],
  ["another 409 code", errorResponse(409, "TICKET_INVALID_TRANSITION")],
  [
    "a code that the pinned contract does not list",
    errorResponse(409, "FICTIONAL_CODE"),
  ],
  [
    "a status that the pinned contract does not list",
    errorResponse(418, "TICKET_CVE_NOT_REJECTED"),
  ],
  ["an error without a code", errorResponse(409)],
  ["a field error of the reason", validationError([entry(["body", "reason"])])],
  [
    "a network failure",
    new NetworkError({ cause: new TypeError("Failed to fetch") }),
  ],
  [
    "a successful response that the UI cannot read",
    new UnreadableResponseError(200, REQUEST_ID, {
      cause: new SyntaxError("Unexpected token"),
    }),
  ],
];

describe("ignoreReasonError", () => {
  test("says after 409 TICKET_CVE_NOT_REJECTED that the CVE is no longer rejected, and to choose another reason", () => {
    expect(
      ignoreReasonError(
        errorResponse(409, "TICKET_CVE_NOT_REJECTED"),
        "CVE-2099-0027",
      ),
    ).toBe(NOT_REJECTED);
  });

  test("names the CVE that it is given", () => {
    expect(
      ignoreReasonError(
        errorResponse(409, "TICKET_CVE_NOT_REJECTED"),
        "CVE-2099-10031",
      ),
    ).toBe("CVE-2099-10031 is no longer rejected. Choose another reason.");
  });

  test.each(NOT_OF_THE_REASON)(
    "leaves %s to the rest of the form",
    (_, failure) => {
      expect(ignoreReasonError(failure, "CVE-2099-0027")).toBeUndefined();
    },
  );
});

describe("presentLeftIgnoreFailure", () => {
  test("presents 409 TICKET_CVE_NOT_REJECTED with the message of the reason, which names the CVE, as an error without a reference", () => {
    expect(
      presentLeftIgnoreFailure(
        errorResponse(409, "TICKET_CVE_NOT_REJECTED"),
        "CVE-2099-0027",
      ),
    ).toEqual({
      message: NOT_REJECTED,
      reference: undefined,
      unconfirmed: false,
    });
  });

  test.each(CHANGE_FAILURES)(
    "presents %s as any other change",
    (_, failure, presentation) => {
      expect(presentLeftIgnoreFailure(failure, "CVE-2099-0027")).toEqual(
        presentation,
      );
    },
  );

  test.each<[string, RequestFailure, ChangeFailurePresentation]>([
    [
      "TICKET_CVE_NOT_REJECTED with another status",
      errorResponse(503, "TICKET_CVE_NOT_REJECTED"),
      { message: UNCONFIRMED, reference: REQUEST_ID, unconfirmed: true },
    ],
    [
      "409 TICKET_INVALID_TRANSITION",
      errorResponse(409, "TICKET_INVALID_TRANSITION"),
      { message: CONFLICT, reference: undefined, unconfirmed: false },
    ],
    [
      "a code that the pinned contract does not list",
      errorResponse(409, "FICTIONAL_CODE"),
      { message: CONFLICT, reference: undefined, unconfirmed: false },
    ],
    [
      "a field error of the reason, whose field is no longer shown",
      validationError([entry(["body", "reason"])]),
      { message: NOT_ACCEPTED, reference: undefined, unconfirmed: false },
    ],
  ])("presents %s by its status", (_, failure, presentation) => {
    expect(presentLeftIgnoreFailure(failure, "CVE-2099-0027")).toEqual(
      presentation,
    );
  });

  test("presents no message for a 401", () => {
    expect(
      presentLeftIgnoreFailure(
        errorResponse(401, "AUTH_NOT_AUTHENTICATED"),
        "CVE-2099-0027",
      ),
    ).toBeUndefined();
  });
});

describe("cvssVectorError", () => {
  test.each(["3.1", "4.0"])(
    "states the error of the vector field of 422 CVSS_INVALID_VECTOR, naming the version %s",
    (version) => {
      expect(
        cvssVectorError(errorResponse(422, "CVSS_INVALID_VECTOR"), version),
      ).toBe(
        `Sentinel doesn't accept this vector. Enter a complete CVSS v${version} Base vector.`,
      );
    },
  );

  test.each([
    ["the code with another status", errorResponse(400, "CVSS_INVALID_VECTOR")],
    ["another 422 code", errorResponse(422, "VALIDATION_ERROR")],
    [
      "a 422 code that the pinned contract does not list",
      errorResponse(422, "FICTIONAL_CODE"),
    ],
    ["a 422 without a code", errorResponse(422)],
    [
      "a network failure",
      new NetworkError({ cause: new TypeError("Failed to fetch") }),
    ],
  ])("leaves %s to the form", (_, failure) => {
    expect(cvssVectorError(failure, "3.1")).toBeUndefined();
  });
});

describe("isNotConfidential", () => {
  test("tells 409 TICKET_NOT_CONFIDENTIAL", () => {
    expect(
      isNotConfidential(errorResponse(409, "TICKET_NOT_CONFIDENTIAL")),
    ).toBe(true);
  });

  test.each([
    ["another status", errorResponse(400, "TICKET_NOT_CONFIDENTIAL")],
    ["another code", errorResponse(409, "FICTIONAL_CODE")],
    [
      "a network failure",
      new NetworkError({ cause: new TypeError("Failed to fetch") }),
    ],
    ["any other error", new Error("A fictional error")],
  ])("tells nothing else: %s", (_, error) => {
    expect(isNotConfidential(error)).toBe(false);
  });
});

describe("isCoordinatedReleaseBeforeCreation", () => {
  test("tells 422 TICKET_COORDINATED_RELEASE_BEFORE_CREATION", () => {
    expect(
      isCoordinatedReleaseBeforeCreation(
        errorResponse(422, "TICKET_COORDINATED_RELEASE_BEFORE_CREATION"),
      ),
    ).toBe(true);
  });

  test.each<[string, RequestFailure]>([
    [
      "another status",
      errorResponse(400, "TICKET_COORDINATED_RELEASE_BEFORE_CREATION"),
    ],
    ["another 422 code", errorResponse(422, "VALIDATION_ERROR")],
    ["a 422 without a code", errorResponse(422)],
    [
      "a network failure",
      new NetworkError({ cause: new TypeError("Failed to fetch") }),
    ],
  ])("tells nothing else: %s", (_, failure) => {
    expect(isCoordinatedReleaseBeforeCreation(failure)).toBe(false);
  });
});

const NOT_CONFIDENTIAL_RELEASE =
  "SNTL-21 is no longer confidential and has no Coordinated Release Date.";

describe("presentCoordinatedReleaseFailure", () => {
  test("presents 409 TICKET_NOT_CONFIDENTIAL as an error, without a reference, that names the Ticket", () => {
    expect(
      presentCoordinatedReleaseFailure(
        errorResponse(409, "TICKET_NOT_CONFIDENTIAL"),
        "SNTL-21",
      ),
    ).toEqual({
      message: NOT_CONFIDENTIAL_RELEASE,
      reference: undefined,
      unconfirmed: false,
    });
  });

  test.each<[string, RequestFailure, ChangeFailurePresentation | undefined]>([
    [
      "the code with another status",
      errorResponse(400, "TICKET_NOT_CONFIDENTIAL"),
      { message: NOT_ACCEPTED, reference: undefined, unconfirmed: false },
    ],
    [
      "another 409 code",
      errorResponse(409, "FICTIONAL_CONFLICT"),
      { message: CONFLICT, reference: undefined, unconfirmed: false },
    ],
    [
      "422 TICKET_COORDINATED_RELEASE_BEFORE_CREATION, which its form shows at the field",
      errorResponse(422, "TICKET_COORDINATED_RELEASE_BEFORE_CREATION"),
      { message: NOT_ACCEPTED, reference: undefined, unconfirmed: false },
    ],
    [
      "a 503",
      errorResponse(503, "FICTIONAL_UNAVAILABLE"),
      { message: UNCONFIRMED, reference: REQUEST_ID, unconfirmed: true },
    ],
    [
      "a network failure",
      new NetworkError({ cause: new TypeError("Failed to fetch") }),
      { message: UNCONFIRMED, reference: undefined, unconfirmed: true },
    ],
    [
      "a 401, which shows nothing",
      errorResponse(401, "AUTH_NOT_AUTHENTICATED"),
      undefined,
    ],
  ])("presents %s as a change", (_, failure, presentation) => {
    expect(presentCoordinatedReleaseFailure(failure, "SNTL-21")).toEqual(
      presentation,
    );
  });
});

describe("validationErrorFields", () => {
  const FIELDS = ["username", "password"] as const;

  test("finds the fields that the errors locate in the request body, each once, in the order of the form", () => {
    const failure = validationError([
      entry(["body", "password"]),
      entry(["body", "username"]),
      entry(["body", "password"]),
    ]);

    expect(validationErrorFields(failure, FIELDS)).toEqual({
      fields: ["username", "password"],
      unmatched: false,
    });
  });

  test.each([
    ["the body as a whole", ["body"]],
    ["a member that the form does not have", ["body", "full_name"]],
    ["a member under a field", ["body", "username", 0]],
    ["a query parameter", ["query", "username"]],
    ["a malformed location", "body.username"],
  ])("makes an error of %s an error of the form", (_, loc) => {
    const failure = validationError([entry(["body", "username"]), entry(loc)]);

    expect(validationErrorFields(failure, FIELDS)).toEqual({
      fields: ["username"],
      unmatched: true,
    });
  });

  test.each([
    ["without errors", validationError(undefined)],
    ["with an empty list of errors", validationError([])],
    ["with an entry that is not an object", validationError(["username"])],
    [
      "of another code that locates its errors",
      new ApiError(
        422,
        "FETCHER_SETTING_INVALID",
        {
          code: "FETCHER_SETTING_INVALID",
          detail: "A fictional detail",
          errors: [entry(["body", "username"])],
        },
        REQUEST_ID,
      ),
    ],
    ["of another status", errorResponse(400)],
    [
      "that receives no response",
      new NetworkError({ cause: new TypeError("Failed to fetch") }),
    ],
  ])("locates no field for a failure %s", (_, failure) => {
    expect(validationErrorFields(failure, FIELDS)).toEqual({
      fields: [],
      unmatched: true,
    });
  });
});

describe("presentSignInFailure", () => {
  test.each([
    [
      "AUTH_INVALID_CREDENTIALS",
      errorResponse(401, "AUTH_INVALID_CREDENTIALS"),
    ],
    ["no code", errorResponse(401)],
  ])(
    "presents a 401 of sign-in with %s as rejected credentials",
    (_, failure) => {
      expect(presentSignInFailure(failure, "sign-in")).toEqual({
        message: "The username or password isn't correct.",
        reference: undefined,
      });
    },
  );

  test("presents a 401 of the read of the signed-in user after a sign-in as a session that the browser did not keep", () => {
    expect(
      presentSignInFailure(
        errorResponse(401, "AUTH_NOT_AUTHENTICATED"),
        "signed-in user",
      ),
    ).toEqual({
      message:
        "Sentinel signed you in, but this browser didn't keep the session. Allow cookies for Sentinel, then sign in again.",
      reference: undefined,
    });
  });

  test("presents 429 AUTH_ACCOUNT_LOCKED of the sign-in as too many attempts", () => {
    expect(
      presentSignInFailure(
        errorResponse(429, "AUTH_ACCOUNT_LOCKED"),
        "sign-in",
      ),
    ).toEqual({ message: ACCOUNT_LOCKED, reference: undefined });
  });

  test("presents 429 AUTH_ACCOUNT_LOCKED of the read of the signed-in user, which the contract does not list for it, as its status", () => {
    expect(
      presentSignInFailure(
        errorResponse(429, "AUTH_ACCOUNT_LOCKED"),
        "signed-in user",
      ),
    ).toEqual({ message: TOO_MANY, reference: undefined });
  });

  test.each([
    ["sign-in", "sign-in"],
    ["the read of the signed-in user", "signed-in user"],
  ] as const)(
    "presents every other failure of %s as for sign-in",
    (_, request) => {
      expect(presentSignInFailure(errorResponse(429), request)).toEqual({
        message: TOO_MANY,
        reference: undefined,
      });
      expect(
        presentSignInFailure(
          errorResponse(429, "AUTH_FICTIONAL_LIMIT"),
          request,
        ),
      ).toEqual({ message: TOO_MANY, reference: undefined });
      expect(
        presentSignInFailure(errorResponse(503, "REDIS_UNAVAILABLE"), request),
      ).toEqual({ message: UNAVAILABLE, reference: REQUEST_ID });
      expect(
        presentSignInFailure(
          new NetworkError({ cause: new TypeError("Failed to fetch") }),
          request,
        ),
      ).toEqual({ message: NETWORK, reference: undefined });
    },
  );

  test.each([
    ["sign-in", "sign-in"],
    ["the read of the signed-in user", "signed-in user"],
  ] as const)(
    "presents a 500 of %s with its reference, or, without a request identifier, with the message of 500 that promises none",
    (_, request) => {
      expect(
        presentSignInFailure(errorResponse(500, "INTERNAL_ERROR"), request),
      ).toEqual({ message: INTERNAL, reference: REQUEST_ID });
      expect(
        presentSignInFailure(withoutRequestId(500, "INTERNAL_ERROR"), request),
      ).toEqual({ message: INTERNAL_WITHOUT_REFERENCE, reference: undefined });
    },
  );
});

describe("isRequestFailure", () => {
  test.each([
    errorResponse(404),
    new NetworkError({ cause: new TypeError("Failed to fetch") }),
    new UnreadableResponseError(200, undefined, { cause: undefined }),
  ])("is true for a failure of a request: %s", (error) => {
    expect(isRequestFailure(error)).toBe(true);
  });

  test.each([
    new TypeError("Cannot read properties of undefined"),
    new DOMException("The operation was aborted.", "AbortError"),
    "a string",
    undefined,
  ])("is false for anything else: %s", (error) => {
    expect(isRequestFailure(error)).toBe(false);
  });
});

// A 409 TICKET_CVE_CONFLICT whose body names the Ticket that holds the CVE,
// or names none.
function cveConflict(existing?: unknown): ApiError {
  const body: Record<string, unknown> = {
    code: "TICKET_CVE_CONFLICT",
    detail: "A fictional detail",
  };
  if (existing !== undefined) {
    body.existing_ticket_id = existing;
  }
  return new ApiError(409, "TICKET_CVE_CONFLICT", body, REQUEST_ID);
}

const DERIVED =
  "SNTL-21 now has a CVE, whose CVSS assessments set its severity.";
const ALREADY_SET = "SNTL-21 already has a CVE.";
const CVE_ID_FORMAT = "Enter a CVE ID, such as CVE-2099-1234.";

describe("presentSetSeverityFailure", () => {
  test("presents 409 TICKET_SEVERITY_DERIVED as an error, without a reference, that names the Ticket", () => {
    expect(
      presentSetSeverityFailure(
        errorResponse(409, "TICKET_SEVERITY_DERIVED"),
        "SNTL-21",
      ),
    ).toEqual({ message: DERIVED, reference: undefined, unconfirmed: false });
  });

  test.each<[string, RequestFailure, ChangeFailurePresentation]>([
    [
      "the code with another status",
      errorResponse(400, "TICKET_SEVERITY_DERIVED"),
      { message: NOT_ACCEPTED, reference: undefined, unconfirmed: false },
    ],
    [
      "another 409 code",
      errorResponse(409, "TICKET_NOT_MUTABLE"),
      { message: CONFLICT, reference: undefined, unconfirmed: false },
    ],
    [
      "a 503",
      errorResponse(503, "FICTIONAL_UNAVAILABLE"),
      { message: UNCONFIRMED, reference: REQUEST_ID, unconfirmed: true },
    ],
  ])("presents %s as a change", (_, failure, presentation) => {
    expect(presentSetSeverityFailure(failure, "SNTL-21")).toEqual(presentation);
  });
});

describe("cveIdError", () => {
  test("says after 422 CVE_INVALID_FORMAT to enter a CVE ID", () => {
    expect(
      cveIdError(errorResponse(422, "CVE_INVALID_FORMAT"), "CVE-2099-1234"),
    ).toEqual({ message: CVE_ID_FORMAT, holder: undefined });
  });

  test("names after 409 TICKET_CVE_CONFLICT the CVE and the Ticket that holds it", () => {
    expect(cveIdError(cveConflict("SNTL-12"), "CVE-2099-0012")).toEqual({
      message: "CVE-2099-0012 is already the CVE of SNTL-12.",
      holder: "SNTL-12",
    });
  });

  test.each([
    ["without the Ticket", undefined],
    ["with a Ticket that is not in the form SNTL-{n}", "sntl-12"],
    ["with a Ticket with a leading zero", "SNTL-012"],
    ["with a Ticket that is not text", 12],
    ["with a Ticket in a list, which is not text either", ["SNTL-12"]],
  ])(
    "names after 409 TICKET_CVE_CONFLICT %s another Ticket, without a holder",
    (_, existing) => {
      expect(cveIdError(cveConflict(existing), "CVE-2099-0012")).toEqual({
        message: "CVE-2099-0012 is already the CVE of another Ticket.",
        holder: undefined,
      });
    },
  );

  test.each<[string, RequestFailure]>([
    [
      "the code of the format with another status",
      errorResponse(400, "CVE_INVALID_FORMAT"),
    ],
    [
      "the code of the conflict with another status",
      errorResponse(400, "TICKET_CVE_CONFLICT"),
    ],
    [
      "400 TICKET_CVE_ALREADY_SET",
      errorResponse(400, "TICKET_CVE_ALREADY_SET"),
    ],
    [
      "a code that the pinned contract does not list",
      errorResponse(409, "FICTIONAL_CODE"),
    ],
    ["an error without a code", errorResponse(409)],
    [
      "a network failure",
      new NetworkError({ cause: new TypeError("Failed to fetch") }),
    ],
  ])("leaves %s to the rest of the form", (_, failure) => {
    expect(cveIdError(failure, "CVE-2099-1234")).toBeUndefined();
  });
});

describe("presentAssociateCveFailure", () => {
  test("presents 400 TICKET_CVE_ALREADY_SET as an error, without a reference, that names the Ticket", () => {
    expect(
      presentAssociateCveFailure(
        errorResponse(400, "TICKET_CVE_ALREADY_SET"),
        "SNTL-21",
      ),
    ).toEqual({
      message: ALREADY_SET,
      reference: undefined,
      unconfirmed: false,
    });
  });

  test.each<[string, RequestFailure, ChangeFailurePresentation]>([
    [
      "the code with another status",
      errorResponse(409, "TICKET_CVE_ALREADY_SET"),
      { message: CONFLICT, reference: undefined, unconfirmed: false },
    ],
    [
      "a status and a code that the pinned contract does not list",
      errorResponse(418, "FICTIONAL_CODE"),
      { message: NOT_ACCEPTED, reference: undefined, unconfirmed: false },
    ],
    [
      "a 503",
      errorResponse(503, "FICTIONAL_UNAVAILABLE"),
      { message: UNCONFIRMED, reference: REQUEST_ID, unconfirmed: true },
    ],
  ])("presents %s as a change", (_, failure, presentation) => {
    expect(presentAssociateCveFailure(failure, "SNTL-21")).toEqual(
      presentation,
    );
  });
});

describe("presentLeftAssociateCveFailure", () => {
  test.each<[string, RequestFailure, string]>([
    [
      "409 TICKET_CVE_CONFLICT",
      cveConflict("SNTL-12"),
      "CVE-2099-0012 is already the CVE of SNTL-12.",
    ],
    [
      "422 CVE_INVALID_FORMAT",
      errorResponse(422, "CVE_INVALID_FORMAT"),
      CVE_ID_FORMAT,
    ],
    [
      "400 TICKET_CVE_ALREADY_SET",
      errorResponse(400, "TICKET_CVE_ALREADY_SET"),
      ALREADY_SET,
    ],
  ])(
    "presents %s with its message as an error without a reference",
    (_, failure, message) => {
      expect(
        presentLeftAssociateCveFailure(failure, "CVE-2099-0012", "SNTL-21"),
      ).toEqual({ message, reference: undefined, unconfirmed: false });
    },
  );

  test("presents every other failure as a change", () => {
    expect(
      presentLeftAssociateCveFailure(
        errorResponse(503, "FICTIONAL_UNAVAILABLE"),
        "CVE-2099-0012",
        "SNTL-21",
      ),
    ).toEqual({
      message: UNCONFIRMED,
      reference: REQUEST_ID,
      unconfirmed: true,
    });
  });
});

describe("presentLeftCreateTicketFailure", () => {
  test.each<[string, RequestFailure, string]>([
    [
      "409 TICKET_CVE_CONFLICT, naming the Ticket that holds the CVE",
      cveConflict("SNTL-12"),
      "CVE-2099-0012 is already the CVE of SNTL-12.",
    ],
    [
      "409 TICKET_CVE_CONFLICT with a Ticket that is not in the form SNTL-{n}, naming another Ticket",
      cveConflict("SNTL-012"),
      "CVE-2099-0012 is already the CVE of another Ticket.",
    ],
    [
      "422 CVE_INVALID_FORMAT",
      errorResponse(422, "CVE_INVALID_FORMAT"),
      CVE_ID_FORMAT,
    ],
  ])(
    "presents %s of a request with a CVE ID with the message of its field, as an error without a reference",
    (_, failure, message) => {
      expect(presentLeftCreateTicketFailure(failure, "CVE-2099-0012")).toEqual({
        message,
        reference: undefined,
        unconfirmed: false,
      });
    },
  );

  test.each<[string, RequestFailure, ChangeFailurePresentation]>([
    [
      "409 TICKET_CVE_CONFLICT",
      cveConflict("SNTL-12"),
      { message: CONFLICT, reference: undefined, unconfirmed: false },
    ],
    [
      "422 CVE_INVALID_FORMAT",
      errorResponse(422, "CVE_INVALID_FORMAT"),
      { message: NOT_ACCEPTED, reference: undefined, unconfirmed: false },
    ],
  ])(
    "presents %s of a request without a CVE ID as a change, by its status",
    (_, failure, presentation) => {
      expect(presentLeftCreateTicketFailure(failure, "")).toEqual(presentation);
    },
  );

  test.each(CHANGE_FAILURES)(
    "presents %s as any other change",
    (_, failure, presentation) => {
      expect(presentLeftCreateTicketFailure(failure, "CVE-2099-0012")).toEqual(
        presentation,
      );
    },
  );

  test.each<[string, RequestFailure, ChangeFailurePresentation]>([
    [
      "a 500, as a change that Sentinel did not confirm",
      errorResponse(500, "INTERNAL_ERROR"),
      { message: UNCONFIRMED, reference: REQUEST_ID, unconfirmed: true },
    ],
    [
      "403 AUTH_INSUFFICIENT_PERMISSION",
      errorResponse(403, "AUTH_INSUFFICIENT_PERMISSION"),
      {
        message: "You don't have permission to do this.",
        reference: undefined,
        unconfirmed: false,
      },
    ],
    [
      "409 TICKET_SEVERITY_DERIVED, which the form never causes",
      errorResponse(409, "TICKET_SEVERITY_DERIVED"),
      { message: CONFLICT, reference: undefined, unconfirmed: false },
    ],
    [
      "a field error of a VALIDATION_ERROR, whose field is no longer shown",
      validationError([entry(["body", "title"])]),
      { message: NOT_ACCEPTED, reference: undefined, unconfirmed: false },
    ],
    [
      "the code of the format of the CVE ID with another status",
      errorResponse(400, "CVE_INVALID_FORMAT"),
      { message: NOT_ACCEPTED, reference: undefined, unconfirmed: false },
    ],
    [
      "a status and a code that the pinned contract does not list",
      errorResponse(418, "FICTIONAL_CODE"),
      { message: NOT_ACCEPTED, reference: undefined, unconfirmed: false },
    ],
  ])("presents %s by its status", (_, failure, presentation) => {
    expect(presentLeftCreateTicketFailure(failure, "CVE-2099-0012")).toEqual(
      presentation,
    );
  });

  test("presents no message for a 401", () => {
    expect(
      presentLeftCreateTicketFailure(
        errorResponse(401, "AUTH_NOT_AUTHENTICATED"),
        "CVE-2099-0012",
      ),
    ).toBeUndefined();
  });
});
