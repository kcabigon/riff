// Only pass an operation label from the code, never a request value.
// Provider error messages, stack traces and Prisma arguments may contain
// personal data. Preserve a small set of useful diagnostic categories.
export function failureCategory(error: unknown): string {
  if (error && typeof error === "object") {
    if (
      "code" in error &&
      typeof error.code === "string" &&
      /^P\d{4}$/.test(error.code)
    ) {
      return error.code;
    }
    if ("name" in error) {
      switch (error.name) {
        case "rate_limit_exceeded":
        case "validation_error":
        case "invalid_parameter":
        case "missing_required_field":
        case "invalid_idempotent_request":
        case "concurrent_idempotent_requests":
        case "AbortError":
        case "TimeoutError":
        case "TypeError":
        case "SyntaxError":
          return error.name;
      }
    }
  }
  return "error";
}

export function logFailure(operation: string, error: unknown) {
  console.error(operation, failureCategory(error));
}
