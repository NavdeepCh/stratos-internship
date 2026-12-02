import assert from "node:assert/strict";

globalThis.window = {
  location: {
    hostname: "localhost",
    origin: "http://localhost",
    pathname: "/my-internships.html",
    search: "",
    hash: "",
    replacements: [],
    replace(value) { this.replacements.push(value); }
  },
  __STRATOS_TEST_MODE__: true
};

const { apiRequest, StudentApiError } = await import("../js/student-api.js");
const { getStudentSession, requestStudentSession, requireStudent, safePostSignInPath } = await import("../js/auth.js");
const { getEnrollment, getStudentEnrollmentCollection } = await import("../js/enrollment-service.js");
let mode = "authorized";
const calls = [];
window.__STRATOS_STUDENT_SERVICES__ = {
  async request(request) {
    calls.push(request);
    if (mode === "session-unauthorized" && request.endpoint === "student/session") {
      throw new StudentApiError("Unavailable", { status: 401, code: "AUTHORIZATION_REQUIRED", retryable: false });
    }
    if (mode === "registration-error" && request.endpoint === "student/registrations") {
      throw new StudentApiError("Unavailable", { status: 503, code: "SERVICE_UNAVAILABLE" });
    }
    if (request.endpoint === "student/registrations") {
      return { authorized: true, registrations: [] };
    }
    if (request.endpoint.startsWith("student/registration?")) {
      throw new StudentApiError("Not found", { status: 404, code: "REGISTRATION_NOT_FOUND", retryable: false });
    }
    return { authorized: true, student: { maskedMobile: "+91******3210" } };
  }
};

assert.equal(safePostSignInPath("/my-internships-detail.html?registrationId=SGE-26-INT-000001"), "/my-internships-detail.html?registrationId=SGE-26-INT-000001");
assert.equal(safePostSignInPath("/admin.html"), "/admin.html");
assert.equal(safePostSignInPath("/short-term-internships/#application"), "/short-term-internships/#application");
assert.equal(safePostSignInPath("/short-term-internships/index.html"), "/short-term-internships/");
assert.equal(safePostSignInPath("https://example.com/"), "/my-internships.html");
assert.equal(safePostSignInPath("/admin.html?next=https://example.com"), "/admin.html");

assert.deepEqual(await requestStudentSession("9876543210"), { maskedMobile: "+91******3210" });
assert.deepEqual(await getStudentSession(), { maskedMobile: "+91******3210" });
assert.equal(calls.find((call) => call.method === "POST").body.mobile, "+919876543210");
assert.equal((await getStudentEnrollmentCollection()).enrollments.length, 0);
assert.equal((await getStudentEnrollmentCollection()).categoryRecordsUnavailable, false);
assert.equal(await getEnrollment("SGE-26-INT-000001"), null);
assert.equal(await getEnrollment("invalid-id"), null);

mode = "registration-error";
await assert.rejects(getStudentEnrollmentCollection(), (error) => error.status === 503);
mode = "session-unauthorized";
const redirectedSession = await requireStudent("/short-term-internships/#application");
assert.equal(redirectedSession, null);
assert.match(window.location.replacements.at(-1), /sign-in\.html\?next=/);
assert.match(decodeURIComponent(window.location.replacements.at(-1)), /short-term-internships\/#application/);
await assert.rejects(apiRequest("student/arbitrary-path"), (error) => error.code === "INVALID_ENDPOINT");

const { proxyWorkerRequest } = await import("../functions/_shared/worker-proxy.js");
const originalFetch = globalThis.fetch;
let upstreamRequest;
globalThis.fetch = async (url, options) => {
  upstreamRequest = { url, options };
  return new Response(JSON.stringify({ authorized: true, student: { maskedMobile: "+91******3210" } }), {
    status: 200,
    headers: {
      "Content-Type": "application/json",
      "Set-Cookie": "__Host-stratos_session=newToken123; Domain=example.com; Path=/; Secure; HttpOnly; SameSite=None; Max-Age=3600"
    }
  });
};

const denied = await proxyWorkerRequest(new Request("https://site.example/api/student/session", {
  method: "POST",
  headers: { Origin: "https://attacker.example", "Content-Type": "application/json" },
  body: JSON.stringify({ mobile: "+919876543210" })
}), "https://worker.example", "/student/session");
assert.equal(denied.status, 403);
assert.equal(upstreamRequest, undefined, "cross-origin writes never reach the Worker");

const proxied = await proxyWorkerRequest(new Request("https://site.example/api/student/session", {
  method: "POST",
  headers: {
    Origin: "https://site.example",
    "Content-Type": "application/json",
    Cookie: "__Host-stratos_session=oldToken123; analytics=unrelated"
  },
  body: JSON.stringify({ mobile: "+919876543210" })
}), "https://worker.example", "/student/session");
assert.equal(proxied.status, 200);
assert.equal(upstreamRequest.url, "https://worker.example/student/session");
assert.equal(upstreamRequest.options.headers.get("Cookie"), "__Host-stratos_session=oldToken123");
assert.equal(upstreamRequest.options.headers.get("Origin"), "https://site.example");
assert.match(proxied.headers.get("Set-Cookie"), /HttpOnly/);
assert.match(proxied.headers.get("Set-Cookie"), /SameSite=Lax/);
assert.doesNotMatch(proxied.headers.get("Set-Cookie"), /Domain=/i);
assert.equal(proxied.headers.get("Cache-Control"), "no-store");

globalThis.fetch = async () => new Response(null, {
  status: 204,
  headers: { "Set-Cookie": "__Host-stratos_session=; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=0" }
});
const signedOut = await proxyWorkerRequest(new Request("https://site.example/api/student/session", {
  method: "DELETE",
  headers: { Origin: "https://site.example", Cookie: "__Host-stratos_session=oldToken123" }
}), "https://worker.example", "/student/session");
assert.equal(signedOut.status, 204);
assert.match(signedOut.headers.get("Set-Cookie"), /Max-Age=0/);

const oversized = await proxyWorkerRequest(new Request("https://site.example/api/student/session", {
  method: "POST",
  headers: {
    Origin: "https://site.example",
    "Content-Type": "application/json"
  },
  body: JSON.stringify({ value: "x".repeat(65 * 1024) })
}), "https://worker.example", "/student/session");
assert.equal(oversized.status, 413);

globalThis.fetch = originalFetch;
console.log("Student access and same-origin Worker proxy checks passed.");
