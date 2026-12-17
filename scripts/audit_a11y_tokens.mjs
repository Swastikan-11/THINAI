import fs from "node:fs";
import path from "node:path";

const SRC_DIR = path.resolve(process.cwd(), "src");
const FAIL_MODE = process.argv.includes("--fail");

const SUB14_REGEX = /\btext-\[(?:[0-9]|1[0-3])px\]/g;
const SUB44_BTN_REGEX = /<button\b[^>]*className=\{?["'`]([^"'`]+)["'`]/gs;
const SMALL_DIM_REGEX = /\b(?:h-(?:[1-9]|10)|w-(?:[1-9]|10))\b/;

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full, out);
    } else if (/\.(ts|tsx)$/.test(entry.name) && !entry.name.endsWith(".d.ts")) {
      out.push(full);
    }
  }
  return out;
}

const files = walk(SRC_DIR);
let sub14Count = 0;
const sub14Breakdown = {};
let sub44Count = 0;
const sub14Examples = [];
const sub44Examples = [];

for (const file of files) {
  const rel = path.relative(process.cwd(), file).replace(/\\/g, "/");
  const content = fs.readFileSync(file, "utf8");

  let m;
  SUB14_REGEX.lastIndex = 0;
  while ((m = SUB14_REGEX.exec(content)) !== null) {
    sub14Count++;
    sub14Breakdown[m[0]] = (sub14Breakdown[m[0]] || 0) + 1;
    if (sub14Examples.length < 15) {
      const line = content.slice(0, m.index).split("\n").length;
      sub14Examples.push(`${rel}:${line} (${m[0]})`);
    }
  }

  SUB44_BTN_REGEX.lastIndex = 0;
  while ((m = SUB44_BTN_REGEX.exec(content)) !== null) {
    const cls = m[1];
    if (
      SMALL_DIM_REGEX.test(cls) &&
      !/min-h-\[(?:4[4-9]|[5-9]\d|\d{3,})px\]/.test(cls) &&
      !/min-w-\[(?:4[4-9]|[5-9]\d|\d{3,})px\]/.test(cls) &&
      !/h-(?:1[1-9]|[2-9]\d)/.test(cls)
    ) {
      sub44Count++;
      if (sub44Examples.length < 15) {
        const line = content.slice(0, m.index).split("\n").length;
        sub44Examples.push(`${rel}:${line} (${cls.slice(0, 60)})`);
      }
    }
  }
}

console.log(JSON.stringify({ sub14Count, sub14Breakdown, sub44Count, sub14Examples, sub44Examples }, null, 2));

if (FAIL_MODE && (sub14Count > 0 || sub44Count > 0)) {
  console.error(`FAIL: Found ${sub14Count} sub-14px text classes and ${sub44Count} sub-44px button controls.`);
  process.exit(1);
}
