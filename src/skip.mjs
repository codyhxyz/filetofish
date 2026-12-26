/* skip -- what never becomes a fish.

   Names only, so the answer is known before a folder is opened or a file is
   read. Two kinds of thing: what is hidden or kept by the system, and folders
   a package manager or compiler fills by itself. Folders like build/ and dist/
   are not here: the name alone cannot say whether a person made what is in
   them. */
const FOLDERS = new Set([
  "node_modules", "bower_components", "site-packages", "__pycache__", "Pods", "DerivedData",
  "$RECYCLE.BIN", "System Volume Information",
]);
const FILES = new Set(["thumbs.db", "ehthumbs.db", "desktop.ini", "icon\r"]);

export const skipFolder = name => name[0] === "." || FOLDERS.has(name);
/* "~$" is the lock Office leaves beside an open document */
export const skipFile = name => name[0] === "." || name.startsWith("~$") || FILES.has(name.toLowerCase());
