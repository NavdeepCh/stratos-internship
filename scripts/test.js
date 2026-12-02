import { spawnSync } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const syntaxFiles = [
  "worker.js",
  "functions/_middleware.js",
  "functions/_shared/worker-proxy.js",
  "functions/api/admin/metrics.js",
  "functions/api/admin/registration.js",
  "functions/api/admin/registrations.js",
  "functions/api/admin/session.js",
  "functions/api/student/payment-status.js",
  "functions/api/student/project-submission.js",
  "functions/api/student/recover-category-registration.js",
  "functions/api/student/register-category.js",
  "functions/api/student/registration.js",
  "functions/api/student/registrations.js",
  "functions/api/student/session.js",
  "js/admin-dashboard.js",
  "js/auth.js",
  "js/category-checkout.js",
  "js/category-enrollment.js",
  "js/category-page.js",
  "js/enrollment-service.js",
  "js/internship-catalog.js",
  "js/portal-shell.js",
  "js/phone-number.js",
  "js/student-api.js",
  "js/stats-counter.js"
];
const scripts = [
  ...syntaxFiles.map((path) => ["--check", path]),
  ["scripts/test-inline-scripts.js"],
  ["scripts/test-internship-catalog.js"],
  ["scripts/test-category-enrollment.js"],
  ["scripts/test-phone-number.js"],
  ["scripts/test-category-checkout.js"],
  ["scripts/test-student-access.js"],
  ["scripts/test-notification-worker.js"]
];

for (const args of scripts) {
  const result = spawnSync(process.execPath, args, { cwd: root, encoding: "utf8" });
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  if (result.status !== 0) process.exit(result.status ?? 1);
}
