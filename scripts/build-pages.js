import { createHash } from "node:crypto";
import { cp, mkdir, readFile, readdir, rm, stat, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const output = resolve(root, "dist");
const files = [
  "_redirects",
  "_headers",
  "admin.html",
  "about.html",
  "apple-touch-icon.png",
  "certificate-eligibility-policy.html",
  "certificate-verification.html",
  "category-pages.css",
  "contact.html",
  "favicon-192x192.png",
  "favicon-48x48.png",
  "favicon-96x96.png",
  "favicon.ico",
  "favicon.svg",
  "firebase-config.js",
  "google631a4e03df4eb680.html",
  "index.html",
  "long-term-internships/index.html",
  "Modern Professional Completion Certificate.png",
  "my-internships-detail.html",
  "my-internships.html",
  "payment-and-delivery-policy.html",
  "portal.css",
  "privacy-policy.html",
  "refund-policy.html",
  "robots.txt",
  "short-term-internships/index.html",
  "sign-in.html",
  "sitemap.xml",
  "stratos-favicon.svg",
  "stratos-logo.svg",
  "stratos-social-card.png",
  "summer-internships/index.html",
  "terms-of-service.html",
  "404.html"
];
const directories = ["assets", "js"];

async function sourceFiles(path) {
  const entry = join(root, path);
  const details = await stat(entry);
  if (details.isFile()) return [path];
  const children = await readdir(entry);
  const nested = await Promise.all(children.map((child) => sourceFiles(join(path, child))));
  return nested.flat();
}

async function sourceFingerprint() {
  const paths = (await Promise.all([...files, ...directories].map(sourceFiles)))
    .flat()
    .map((path) => path.split(sep).join("/"))
    .sort();
  const hash = createHash("sha256");
  for (const path of paths) {
    hash.update(path);
    hash.update("\0");
    hash.update(await readFile(join(root, ...path.split("/"))));
    hash.update("\0");
  }
  return hash.digest("hex");
}

if (output === root || !output.startsWith(`${root}${sep}`)) {
  throw new Error("Pages output must remain inside the repository's dist directory.");
}

await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });

for (const path of files) {
  const source = join(root, path);
  const destination = join(output, path);
  await stat(source);
  await mkdir(dirname(destination), { recursive: true });
  await cp(source, destination);
}

for (const path of directories) {
  const source = join(root, path);
  await stat(source);
  await cp(source, join(output, path), { recursive: true });
}

const { version } = JSON.parse(await readFile(join(root, "package.json"), "utf8"));
const sourceVersion = JSON.parse(await readFile(join(root, "version.json"), "utf8"));
const pagesCommit = process.env.CF_PAGES_COMMIT_SHA?.trim();
if (pagesCommit && !/^[a-f0-9]{7,64}$/i.test(pagesCommit)) {
  throw new Error("CF_PAGES_COMMIT_SHA must contain a valid Git commit SHA.");
}
let commit = pagesCommit || null;
if (!commit) {
  try {
    const gitCommit = execFileSync("git", ["rev-parse", "--verify", "HEAD"], {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"]
    }).trim();
    if (/^[a-f0-9]{7,64}$/i.test(gitCommit)) commit = gitCommit;
  } catch {
    commit = null;
  }
}
const fingerprint = commit ? null : await sourceFingerprint();
await writeFile(join(output, "version.json"), `${JSON.stringify({
  ...sourceVersion,
  version,
  commit,
  buildId: `${sourceVersion.build}-${commit ? commit.slice(0, 7) : fingerprint.slice(0, 12)}`,
  builtAt: new Date().toISOString()
}, null, 2)}\n`);

console.log(`Built Pages assets in ${relative(root, output)} (Functions remain at repository root; local configuration excluded).`);
