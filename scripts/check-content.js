#!/usr/bin/env node
// Fails (exit 1) when any content file's front matter is not valid YAML.
//
// Why this exists: one unquoted `: ` in a title (e.g. `title: A: B`) makes
// js-yaml throw, Eleventy then writes 0 files, and the whole Cloudflare deploy
// fails -- so a single bad entry stops *every* new article from publishing (this
// happened on 2026-12-04, ~17 hours of failed deploys). Decap CMS quotes such
// titles itself; the risk is hand- or tool-edited files. See docs/HANDOFF.md,
// gotcha 6.
//
// It uses the same parser Eleventy does (gray-matter -> js-yaml), so it fails on
// exactly what the build would fail on, but in ~0.1 s and with a message that
// names the file and line. Under GitHub Actions it also emits `::error`
// annotations so the failure shows on the PR's "Files changed" tab.
const fs = require("fs");
const path = require("path");
const matter = require("gray-matter");

const ROOT = path.join(__dirname, "..");
const CONTENT_DIRS = ["initiatives", "opinion", "ministers"].map((d) => path.join(ROOT, "src", d));
const inActions = process.env.GITHUB_ACTIONS === "true";

let checked = 0;
let failed = 0;

for (const dir of CONTENT_DIRS) {
  if (!fs.existsSync(dir)) continue;
  for (const name of fs.readdirSync(dir).filter((f) => f.endsWith(".md"))) {
    const file = path.join(dir, name);
    const rel = path.relative(ROOT, file);
    checked += 1;
    try {
      matter(fs.readFileSync(file, "utf8"));
    } catch (err) {
      failed += 1;
      // js-yaml's `mark.line` is 0-based, and gray-matter hands it the front matter
      // starting at the newline after the opening `---`, so index N is file line N+1.
      // (Checked against a real failure: the title on file line 4 gives mark.line 3.)
      const line = err.mark ? err.mark.line + 1 : 1;
      const reason = err.reason || err.message;
      console.error(`FAIL ${rel}:${line}: ${reason}`);
      console.error(`     If a title or summary contains ": ", wrap the whole value in double quotes.`);
      if (inActions) console.error(`::error file=${rel},line=${line}::Invalid front matter: ${reason}`);
    }
  }
}

console.log(`check-content: ${checked} files checked, ${failed} failing.`);
process.exit(failed ? 1 : 0);
