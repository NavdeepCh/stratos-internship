const API_PATHS = new Set([
  "student/session",
  "student/registrations",
  "student/registration",
  "student/register-category",
  "student/recover-category-registration",
  "student/payment-status",
  "student/project-submission",
  "admin/session",
  "admin/metrics",
  "admin/registrations",
  "admin/registration"
]);

export class StudentApiError extends Error {
  constructor(message, { status = 0, code = "SERVICE_UNAVAILABLE", retryable = true } = {}) {
    super(message);
    this.name = "StudentApiError";
    this.status = status;
    this.code = code;
    this.retryable = retryable;
  }
}

export async function apiRequest(endpoint, { method = "GET", body, signal } = {}) {
  const [path] = String(endpoint).split("?", 1);
  if (!API_PATHS.has(path)) throw new StudentApiError("This service request is not supported.", { status: 400, code: "INVALID_ENDPOINT", retryable: false });

  const testServices = typeof window !== "undefined"
    && ["localhost", "127.0.0.1"].includes(window.location.hostname)
    && window.__STRATOS_TEST_MODE__ === true
    ? window.__STRATOS_STUDENT_SERVICES__
    : null;
  if (typeof testServices?.request === "function") {
    return testServices.request({ endpoint, method, body, signal });
  }

  const controller = new AbortController();
  const timeout = globalThis.setTimeout(() => controller.abort(), 15_000);
  if (signal?.aborted) controller.abort();
  else signal?.addEventListener("abort", () => controller.abort(), { once: true });
  try {
    const response = await fetch(`/api/${endpoint}`, {
      method,
      headers: {
        Accept: "application/json",
        ...(body === undefined ? {} : { "Content-Type": "application/json" })
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      credentials: "same-origin",
      cache: "no-store",
      redirect: "error",
      signal: controller.signal
    });
    if (response.status === 204) return null;
    const result = await response.json().catch(() => null);
    if (!result || typeof result !== "object") {
      throw new StudentApiError("The secure service returned an invalid response.", {
        status: response.status,
        code: "INVALID_RESPONSE",
        retryable: response.status >= 500
      });
    }
    if (!response.ok) {
      throw new StudentApiError(
        typeof result.message === "string" ? result.message : "The secure service could not complete this request.",
        {
          status: response.status,
          code: typeof result.code === "string" ? result.code : "SERVICE_ERROR",
          retryable: result.retryable === true
        }
      );
    }
    return result;
  } catch (error) {
    if (error instanceof StudentApiError) throw error;
    if (error?.name === "AbortError") {
      throw new StudentApiError("The secure service timed out. Your information has been kept; retry when ready.", {
        code: "REQUEST_TIMEOUT"
      });
    }
    throw new StudentApiError("The secure service is temporarily unavailable. Check your connection and retry.", {
      code: "SERVICE_UNAVAILABLE"
    });
  } finally {
    globalThis.clearTimeout(timeout);
  }
}
