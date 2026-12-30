/* scan -- walk a folder and hand back the files that become fish.

   One walker for both ways in. The directory picker gives live handles; an
   <input webkitdirectory> gives a flat list, which `folderFromList` folds back
   into the same shape, so what is left out cannot differ between browsers. */
import { skipFile, skipFolder, rulesFrom, isIgnored } from "./skip.mjs";

const FOLDERS_AT_ONCE = 32;
const FILES_AT_ONCE = 256;

async function list(h) {
  const kids = [];
  try { for await (const k of h.values()) kids.push(k); }
  catch (e) { return null; }                       // unreadable directory: skip it
  return kids;
}

/* What is in one folder that we want. An ignored folder is worth a look only
   because it may be a repo of its own, which its parent's rules do not cover. */
async function open({ h, path, rules, ignored }) {
  const kids = await list(h);
  if (!kids) return null;
  const isRepo = kids.some(k => k.name === ".git");
  if (ignored && !isRepo) return null;
  if (isRepo) rules = [];
  const own = kids.find(k => k.kind === "file" && k.name === ".gitignore");
  if (own) rules = [...rules, rulesFrom(await (await own.getFile()).text(), path)];
  const folders = [], files = [];
  for (const k of kids) {
    if (k.kind === "directory") {
      if (skipFolder(k.name)) continue;
      const at = path + k.name + "/";
      folders.push({ h: k, path: at, rules, ignored: isIgnored(rules, at) });
    } else if (!skipFile(k.name) && !isIgnored(rules, path + k.name)) files.push({ h: k, path, dir: h });
  }
  return { folders, files, repo: isRepo ? path.slice(0, -1) : null };
}

/* Resolves to [{ name, path, dir, file }]: `path` is the folder under the root,
   "" or "a/b", and `file` the File. Folders go out in waves, and each wave is
   put back in order, so the same folder always comes back the same way round.
   The root itself is never tested: opening a skipped folder on purpose works.
   `onRepo` hears the path of every folder that holds a .git, which is the one
   thing about a repo that never becomes a fish. */
export async function scanFolder(root, { max, onProgress, onRepo }) {
  const out = [];
  const stack = [{ h: root, path: "", rules: [], ignored: false }];
  let painted = performance.now();
  while (stack.length) {
    const wave = (await Promise.all(stack.splice(-FOLDERS_AT_ONCE).map(open))).filter(Boolean);
    for (const w of wave) {
      stack.push(...w.folders);
      if (w.repo !== null) onRepo?.(w.repo);
    }
    const files = wave.flatMap(w => w.files);
    /* getFile() is the expensive call and there is no metadata-only API */
    for (let i = 0; i < files.length; i += FILES_AT_ONCE) {
      const chunk = files.slice(i, i + FILES_AT_ONCE);
      const got = await Promise.all(chunk.map(f => f.h.getFile().catch(() => null)));
      got.forEach((file, j) => {
        const { h, path, dir } = chunk[j];
        if (file) out.push({ name: h.name, path: path.slice(0, -1), dir, file });
      });
      onProgress(out.length, chunk.at(-1).path.slice(0, -1));
      if (out.length >= max) return out.slice(0, max);
      if (performance.now() - painted > 50) {      // let the progress bar paint
        await new Promise(r => setTimeout(r, 0));
        painted = performance.now();
      }
    }
  }
  return out;
}

/* the flat list as a folder: the first path segment is the one that was picked */
export function folderFromList(files) {
  const folder = name => {
    const kids = new Map();
    return { kind: "directory", name, kids, async *values() { yield* kids.values(); } };
  };
  const root = folder(files[0].webkitRelativePath.split("/")[0]);
  for (const f of files) {
    const parts = f.webkitRelativePath.split("/").slice(1), name = parts.pop();
    let at = root;
    for (const p of parts) {
      if (!at.kids.has(p)) at.kids.set(p, folder(p));
      at = at.kids.get(p);
    }
    at.kids.set(name, { kind: "file", name, getFile: async () => f });
  }
  return root;
}
