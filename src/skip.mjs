/* skip -- what never becomes a fish.

   The lists are other people's. Inside a repo its own .gitignore says what is
   generated, and `ignore` (the matcher ESLint uses) reads it the way git does.
   System litter is `junk`'s list. What is written down here is only the few
   folders tools fill in places no .gitignore covers. */
import ignore from "ignore";
import { isJunk } from "junk";

const FOLDERS = new Set([
  "node_modules", "bower_components", "site-packages", "__pycache__", "Pods", "DerivedData",
  "$RECYCLE.BIN", "System Volume Information",
]);

export const skipFolder = name => name[0] === "." || FOLDERS.has(name) || isJunk(name);
/* "~$" is the lock Office leaves beside an open document */
export const skipFile = name => name[0] === "." || name.startsWith("~$") || isJunk(name);

/* one .gitignore, and the folder it speaks for: "" or "a/b/" */
export const rulesFrom = (text, base) => ({ base, matcher: ignore().add(text) });

/* `rules` runs outermost first and the deepest file with an opinion wins. A
   folder's path ends in "/", which is how a pattern like `build/` knows it. */
export function isIgnored(rules, path) {
  let out = false;
  for (const { base, matcher } of rules) {
    const t = matcher.test(path.slice(base.length));
    if (t.ignored) out = true; else if (t.unignored) out = false;
  }
  return out;
}
