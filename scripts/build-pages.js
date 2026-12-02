import { cp, mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const output = resolve(root, "dist");
const files = [
  "_redirects",
  "_headers",
  "admin.html",
  "apple-touch-icon.png",
  "category-pages.css",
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
  "privacy-policy.html",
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
const directories = ["assets", "functions", "js"];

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
await writeFile(join(output, "version.json"), `${JSON.stringify({
  version,
  builtAt: new Date().toISOString()
}, null, 2)}\n`);

console.log(`Built Pages assets in ${relative(root, output)} (Worker sources and local configuration excluded).`);
