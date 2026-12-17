import fs from "node:fs";
import path from "node:path";

const GUARDED_FILES = [
  "src/app/App.tsx",
  "src/app/components/FieldSelector.tsx",
  "src/app/components/SyncStatusBar.tsx",
];

const BANNED_LITERALS = [
  "Main Plot - North",
  "Live GPS",
  "6 Sub-Scores",
  "What-If Lab",
  "Offline • ஆஃப்லைன்",
  "Online • இணைப்பில்",
  "pending • காத்திருக்கிறது",
];

const violations = [];
for (const rel of GUARDED_FILES) {
  const full = path.resolve(process.cwd(), rel);
  if (!fs.existsSync(full)) continue;
  const content = fs.readFileSync(full, "utf8");
  for (const lit of BANNED_LITERALS) {
    if (content.includes(`"${lit}"`) || content.includes(`>${lit}<`)) {
      violations.push({ file: rel, literal: lit });
    }
  }
}

console.log(JSON.stringify({ checkedFiles: GUARDED_FILES.length, violations }, null, 2));
if (violations.length > 0) {
  console.error(`FAIL: Found ${violations.length} literal user-visible string(s) in guarded JSX files.`);
  process.exit(1);
}
