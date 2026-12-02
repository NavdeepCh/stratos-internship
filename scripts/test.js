import { spawnSync } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const syntaxFiles = [
  "worker.js",
  "functions/_middleware.js",
  "js/admin-dashboard.js",
  "js/category-checkout.js",
  "js/category-enrollment.js",
  "js/category-page.js",
  "js/enrollment-service.js",
  "js/firebase.js",
  "js/internship-catalog.js"
];
const scripts = [
  ...syntaxFiles.map((path) => ["--check", path]),
  ["scripts/test-inline-scripts.js"],
  ["scripts/test-internship-catalog.js"],
  ["scripts/test-category-enrollment.js"],
  ["scripts/test-category-checkout.js"],
  ["scripts/test-notification-worker.js"]
];

for (const args of scripts) {
  const result = spawnSync(process.execPath, args, { cwd: root, encoding: "utf8" });
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  if (result.status !== 0) process.exit(result.status ?? 1);
}
