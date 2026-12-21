import crypto from "crypto";
import { execSync } from "child_process";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const REPO_ROOT = path.resolve(__dirname, "..", "..");

/**
 * Explicit allowlist of paths that affect application behaviour, tests, or builds.
 * Excluded: docs/, evidence/, results/, screenshots/, THINAI_IEEE_PAPER/, *.md reports,
 * dist/, and generated Capacitor assets (android/app/src/main/assets/public/**).
 */
export const SOURCE_ALLOWLIST = [
  "src",
  "tests",
  "e2e",
  "public/models",
  "public/data",
  "locales",
  "firestore.rules",
  "backend",
  "scripts",
  "electron",
  "android",
  "package.json",
  "package-lock.json",
  "vite.config.ts",
  "tsconfig.json",
  "playwright.config.ts",
  "capacitor.config.ts",
  "tailwind.config.ts",
  "tailwind.config.js",
  "postcss.config.js",
];

const EXCLUDED_PREFIXES = [
  "android/app/src/main/assets/public/",
  "android/app/build/",
  "android/build/",
  "android/.gradle/",
  "dist/",
  "docs/",
  "evidence/",
  "results/",
  "THINAI_IEEE_PAPER/",
];

function isExcluded(filePath) {
  const norm = filePath.replace(/\\/g, "/");
  return EXCLUDED_PREFIXES.some((p) => norm.startsWith(p));
}

/**
 * Computes a deterministic, Windows-safe SHA-256 hash over sorted "<path> <blob sha>"
 * lines from `git ls-tree -r <commit> -- <allowlist>`.
 */
export function sourceHash(commit = "HEAD", cwd = REPO_ROOT) {
  const raw = execSync(
    `git ls-tree -r ${commit} -- ${SOURCE_ALLOWLIST.map((p) => `"${p}"`).join(" ")}`,
    { cwd, maxBuffer: 64 * 1024 * 1024 }
  )
    .toString("utf8")
    .trim();

  const entries = raw
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => {
      // format: "<mode> <type> <sha>\t<path>"
      const tabIdx = line.indexOf("\t");
      const meta = line.slice(0, tabIdx).trim().split(/\s+/);
      const blobSha = meta[2];
      const filePath = line.slice(tabIdx + 1).replace(/\\/g, "/");
      return { filePath, blobSha };
    })
    .filter((e) => !isExcluded(e.filePath))
    .sort((a, b) => a.filePath.localeCompare(b.filePath, "en"));

  const payload = entries.map((e) => `${e.filePath} ${e.blobSha}`).join("\n");
  const hash = crypto.createHash("sha256").update(payload, "utf8").digest("hex");
  return { hash, fileCount: entries.length, allowlist: SOURCE_ALLOWLIST };
}

/**
 * Returns modified or untracked files under the allowlist (excluding generated outputs).
 */
export function getDirtyAllowlistFiles(cwd = REPO_ROOT) {
  const raw = execSync("git status --porcelain", { cwd, maxBuffer: 16 * 1024 * 1024 })
    .toString("utf8");
  const dirty = [];
  for (const line of raw.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const filePath = line.slice(3).trim().replace(/^"(.*)"$/, "$1").replace(/\\/g, "/");
    if (isExcluded(filePath)) continue;
    const inAllowlist = SOURCE_ALLOWLIST.some(
      (p) => filePath === p || filePath.startsWith(`${p}/`)
    );
    if (inAllowlist) dirty.push(filePath);
  }
  return dirty;
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const commit = process.argv[2] || "HEAD";
  const result = sourceHash(commit);
  console.log(JSON.stringify({ commit, ...result, dirtyAllowlistFiles: getDirtyAllowlistFiles() }, null, 2));
}
