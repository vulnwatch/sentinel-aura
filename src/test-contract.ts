import documentText from "../contract/sentinel.openapi.json?raw";

// What several unit tests share: the input constraints that the pinned
// OpenAPI document publishes for a request-body member or a query parameter
// of an operation (Sentinel docs/api-spec.md, Published Input Constraints),
// with which a test compares the constraints that a module copies, so that a
// change of the pinned Sentinel version that changes or adds one fails the
// test of the module (docs/conventions.md, Tests). Only the tests read the
// document, so the build does not hold it.

// The keywords of a schema that state which values an input accepts.
const KEYWORDS = [
  "enum",
  "const",
  "format",
  "pattern",
  "minLength",
  "maxLength",
  "minimum",
  "maximum",
  "exclusiveMinimum",
  "exclusiveMaximum",
  "multipleOf",
] as const;

export type PublishedConstraints = Partial<
  Record<(typeof KEYWORDS)[number], unknown>
>;

type JsonObject = Record<string, unknown>;

function isObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

// The member of an object of the document, or an error that names what is
// missing.
function memberOf(value: unknown, key: string, where: string): JsonObject {
  const member = isObject(value) ? value[key] : undefined;
  if (!isObject(member)) {
    throw new Error(`The pinned OpenAPI document has no ${where}`);
  }
  return member;
}

const DOCUMENT: unknown = JSON.parse(documentText);

// The schema that a $ref names, with the keywords written beside the $ref,
// such as the maxLength of a query parameter whose values a component schema
// lists.
function resolved(schema: JsonObject): JsonObject {
  const ref = schema.$ref;
  if (typeof ref !== "string") {
    return schema;
  }
  const name = ref.replace("#/components/schemas/", "");
  const schemas = memberOf(DOCUMENT, "components", "components").schemas;
  const beside = Object.entries(schema).filter(([key]) => key !== "$ref");
  return {
    ...resolved(memberOf(schemas, name, `schema ${name}`)),
    ...Object.fromEntries(beside),
  };
}

// The constraints of an input: for a nullable member, those of its
// alternative other than null; for a repeatable parameter, those of each of
// its values.
function constraintsOf(given: JsonObject, where: string): PublishedConstraints {
  const schema = resolved(given);
  if (Array.isArray(schema.anyOf)) {
    const [only, ...others] = schema.anyOf.filter(
      (alternative) => !isObject(alternative) || alternative.type !== "null",
    );
    if (!isObject(only) || others.length > 0) {
      throw new Error(`The ${where} has not one alternative other than null`);
    }
    return constraintsOf(only, where);
  }
  if (schema.type === "array") {
    return constraintsOf(memberOf(schema, "items", `items of ${where}`), where);
  }
  return Object.fromEntries(
    KEYWORDS.filter((keyword) => keyword in schema).map((keyword) => [
      keyword,
      schema[keyword],
    ]),
  );
}

function operationOf(method: string, path: string): JsonObject {
  const paths = memberOf(DOCUMENT, "paths", "paths");
  return memberOf(
    memberOf(paths, path, `path ${path}`),
    method,
    `operation ${method.toUpperCase()} ${path}`,
  );
}

// The constraints of a member of the JSON request body of an operation, such
// as bodyConstraints("post", "/api/v1/tickets", "title").
export function bodyConstraints(
  method: string,
  path: string,
  member: string,
): PublishedConstraints {
  const where = `member ${member} of the body of ${method.toUpperCase()} ${path}`;
  const content = memberOf(
    memberOf(operationOf(method, path), "requestBody", where),
    "content",
    where,
  );
  const body = resolved(
    memberOf(memberOf(content, "application/json", where), "schema", where),
  );
  return constraintsOf(
    memberOf(memberOf(body, "properties", where), member, where),
    where,
  );
}

// The constraints of a query parameter of an operation, such as
// queryConstraints("get", "/api/v1/tickets", "search").
export function queryConstraints(
  method: string,
  path: string,
  parameter: string,
): PublishedConstraints {
  const where = `query parameter ${parameter} of ${method.toUpperCase()} ${path}`;
  const parameters = operationOf(method, path).parameters;
  const declared = Array.isArray(parameters)
    ? parameters.find(
        (item) =>
          isObject(item) && item.in === "query" && item.name === parameter,
      )
    : undefined;
  return constraintsOf(
    memberOf(memberOf({ declared }, "declared", where), "schema", where),
    where,
  );
}
