import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const output = join(root, "dist");
const requiredFiles = [
  "_headers",
  "_redirects",
  "404.html",
  "about.html",
  "admin.html",
  "apple-touch-icon.png",
  "certificate-eligibility-policy.html",
  "certificate-verification.html",
  "category-pages.css",
  "contact.html",
  "favicon.ico",
  "favicon.svg",
  "favicon-48x48.png",
  "favicon-96x96.png",
  "favicon-192x192.png",
  "index.html",
  "long-term-internships/index.html",
  "my-internships.html",
  "my-internships-detail.html",
  "payment-and-delivery-policy.html",
  "privacy-policy.html",
  "refund-policy.html",
  "robots.txt",
  "short-term-internships/index.html",
  "sign-in.html",
  "sitemap.xml",
  "stratos-logo.svg",
  "stratos-social-card.png",
  "summer-internships/index.html",
  "terms-of-service.html",
  "version.json",
  "js/category-checkout.js",
  "js/category-page.js",
  "js/auth.js",
  "js/enrollment-service.js",
  "js/internship-catalog.js",
  "js/phone-number.js",
  "js/student-api.js",
  "js/stats-counter.js",
  "js/portal-shell.js",
  "portal.css"
];

for (const path of requiredFiles) await access(join(output, path));
for (const forbidden of [".env", ".dev.vars", "worker.js", "node_modules", ".git", "functions"]) {
  await assert.rejects(access(join(output, forbidden)), { code: "ENOENT" }, `${forbidden} must not ship in Pages output`);
}

const redirects = (await readFile(join(output, "_redirects"), "utf8"))
  .split(/\r?\n/)
  .map((line) => line.trim())
  .filter(Boolean);
for (const line of redirects) {
  const [source, destination, status] = line.split(/\s+/);
  assert.ok(source.startsWith("/"), `Redirect source must be root-relative: ${line}`);
  assert.ok(destination.startsWith("/"), `Redirect destination must be root-relative: ${line}`);
  assert.ok(["200", "301", "302", "307", "308"].includes(status), `Unsupported redirect status: ${line}`);
  if (status === "200") {
    const destinationPath = destination.replace(/^\/+/, "");
    if (!destinationPath.includes("*")) {
      const candidates = destinationPath.endsWith("/")
        ? [join(output, destinationPath, "index.html")]
        : [join(output, destinationPath), join(output, `${destinationPath}.html`), join(output, destinationPath, "index.html")];
      let found = false;
      for (const candidate of candidates) {
        try {
          await access(candidate);
          found = true;
          break;
        } catch (error) {
          if (error?.code !== "ENOENT") throw error;
        }
      }
      assert.ok(found, `Rewrite destination must map to a built page: ${line}`);
    }
    assert.ok(!destinationPath.endsWith(".html"), `Avoid Pages pretty-URL rewrite loops: ${line}`);
  }
}

const sitemap = await readFile(join(output, "sitemap.xml"), "utf8");
assert.match(sitemap, /^<\?xml version="1\.0" encoding="UTF-8"\?>/);
assert.match(sitemap, /<urlset\b[^>]*>[\s\S]*<\/urlset>/);
assert.doesNotMatch(sitemap, /\/(sign-in|my-internships|admin|certificate-verification)(\/|<)/);
assert.match(await readFile(join(output, "robots.txt"), "utf8"), /Sitemap: https:\/\/internships\.stratosglobal\.tech\/sitemap\.xml/);
for (const path of ["sign-in.html", "my-internships.html", "my-internships-detail.html", "admin.html"]) {
  assert.match(await readFile(join(output, path), "utf8"), /<meta name="robots" content="noindex\s*,\s*nofollow">/i, `${path} must not be indexed`);
}

const version = JSON.parse(await readFile(join(output, "version.json"), "utf8"));
if (version.commit === null) {
  assert.match(version.buildId, new RegExp(`^${version.build}-[a-f0-9]{12}$`));
} else {
  assert.match(version.commit, /^[a-f0-9]{7,64}$/i);
  assert.match(version.buildId, new RegExp(`${version.commit.slice(0, 7)}$`));
}
for (const path of [
  "short-term-internships/index.html",
  "long-term-internships/index.html",
  "summer-internships/index.html"
]) {
  const html = await readFile(join(output, path), "utf8");
  assert.doesNotMatch(html, /data-release-version|deployment check|DP 1/i, `${path} must not show internal deployment markers`);
  assert.match(html, /href="\/category-pages\.css\?v=dp1"/, `${path} must load versioned category CSS`);
  assert.match(html, /src="\/js\/category-page\.js\?v=dp1"/, `${path} must load versioned category JavaScript`);
}
const categoryPage = await readFile(join(output, "js/category-page.js"), "utf8");
assert.doesNotMatch(categoryPage, /data-release-version|deployment check|DP 1/i);
assert.doesNotMatch(categoryPage, /not configured|additional domains are still under review/i);
assert.match(categoryPage, /from "\.\/internship-catalog\.js\?v=dp1"/);
assert.match(categoryPage, /import\("\.\/category-checkout\.js\?v=dp1"\)/);
assert.doesNotMatch(categoryPage, /mobile-verification|one-time-code|firebase\.js/i);
assert.doesNotMatch(categoryPage, /stratosCategoryFormDraft/);
const categoryCheckout = await readFile(join(output, "js/category-checkout.js"), "utf8");
assert.match(categoryCheckout, /from "\.\/category-enrollment\.js\?v=dp1"/);
assert.match(categoryCheckout, /from "\.\/internship-catalog\.js\?v=dp1"/);
assert.match(categoryCheckout, /requestStudentRegistration\("register-category"/);
assert.doesNotMatch(categoryCheckout, /firebase\.js|beginMobileSignIn|confirmMobileSignIn/);
const signIn = await readFile(join(output, "sign-in.html"), "utf8");
assert.match(signIn, /Welcome to Stratos/);
assert.match(signIn, /Continue to My Internships/);
assert.doesNotMatch(signIn, /verification code|one-time-code|email link|password/i);
const enrollmentService = await readFile(join(output, "js/enrollment-service.js"), "utf8");
assert.match(enrollmentService, /student\/registrations/);
assert.doesNotMatch(enrollmentService, /firebase-firestore|collection\(db/);
const adminDashboard = await readFile(join(output, "js/admin-dashboard.js"), "utf8");
assert.match(adminDashboard, /admin\/registrations/);
assert.doesNotMatch(adminDashboard, /firebase-firestore|onAuthStateChanged|emailVerified/);
await access(join(root, "functions", "_middleware.js"));
await access(join(root, "functions", "api", "student", "session.js"));
await access(join(root, "functions", "_shared", "worker-proxy.js"));

console.log(`Pages deployment manifest checks passed (${requiredFiles.length} required files, ${redirects.length} routes).`);
