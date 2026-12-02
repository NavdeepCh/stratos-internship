import assert from "node:assert/strict";
import notificationWorker from "../worker.js";

for (const origin of [
  "https://internships.stratosglobal.tech",
  "https://stratos-internship.pages.dev"
]) {
  const response = await notificationWorker.fetch(new Request(
    "https://stratos-email-notifications.stratos-global.workers.dev/registration-notification",
    { method: "OPTIONS", headers: { Origin: origin } }
  ), {});
  assert.equal(response.status, 204);
  assert.equal(response.headers.get("Access-Control-Allow-Origin"), origin);
}

const rejectedOrigin = await notificationWorker.fetch(new Request(
  "https://stratos-email-notifications.stratos-global.workers.dev/registration-notification",
  { method: "OPTIONS", headers: { Origin: "https://preview.stratos-internship.pages.dev" } }
), {});
assert.equal(rejectedOrigin.status, 403);
assert.equal(rejectedOrigin.headers.has("Access-Control-Allow-Origin"), false);

const unauthenticated = await notificationWorker.fetch(new Request(
  "https://stratos-email-notifications.stratos-global.workers.dev/registration-notification",
  {
    method: "POST",
    headers: {
      Origin: "https://internships.stratosglobal.tech",
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ orderId: "SGE-26-INT-000001", event: "registration" })
  }
), {
  BREVO_API_KEY: "test-placeholder",
  GOOGLE_SERVICE_ACCOUNT_JSON: "{}",
  NOTIFY_FROM_EMAIL: "verified-sender@example.invalid",
  NOTIFY_TO_EMAIL: "admin@example.invalid"
});
assert.equal(unauthenticated.status, 401);

console.log("Notification Worker production-origin CORS and authentication checks passed without sending email.");
