import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const files = [
  "index.html",
  "sign-in.html",
  "my-internships.html",
  "my-internships-detail.html",
  "admin.html",
  "certificate-verification.html",
  "short-term-internships/index.html",
  "long-term-internships/index.html",
  "summer-internships/index.html"
];
const temporaryDirectory = await mkdtemp(join(tmpdir(), "stratos-inline-js-"));
let checked = 0;

try {
  for (const relativePath of files) {
    const html = await readFile(join(root, relativePath), "utf8");
    if (relativePath === "index.html") {
      assert.doesNotMatch(html, /BETA STAGE|stratosBetaBuild/i,
        "homepage must not expose internal beta build markers");
      assert.doesNotMatch(html, /<script\b[^>]*src=["']https:\/\/checkout\.razorpay\.com/i,
        "homepage must not load Razorpay until checkout is requested");
      assert.match(html, /script\.src = "https:\/\/checkout\.razorpay\.com\/v1\/checkout\.js"/,
        "homepage checkout loads Razorpay on demand");
      assert.match(html, /await loadRazorpay\(\)/,
        "homepage waits for Razorpay before opening checkout");
    }
    const scripts = html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi);
    for (const [, attributes, source] of scripts) {
      if (/\bsrc\s*=/i.test(attributes) || !source.trim()) continue;
      const type = attributes.match(/\btype\s*=\s*["']([^"']+)["']/i)?.[1].toLowerCase();
      if (type && !["module", "text/javascript", "application/javascript"].includes(type)) continue;
      const isModule = type === "module";
      const scriptPath = join(temporaryDirectory, `inline-${checked}.${isModule ? "mjs" : "js"}`);
      await writeFile(scriptPath, source);
      const result = spawnSync(process.execPath, ["--check", scriptPath], { encoding: "utf8" });
      if (result.status !== 0) {
        throw new Error(`${relativePath}: ${result.stderr || result.stdout || "JavaScript syntax check failed."}`);
      }
      checked += 1;
    }
  }
} finally {
  await rm(temporaryDirectory, { recursive: true, force: true });
}

console.log(`Inline script syntax checks passed: ${checked} scripts.`);
