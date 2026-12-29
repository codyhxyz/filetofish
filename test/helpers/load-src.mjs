import { build } from "esbuild";
import { fileURLToPath } from "node:url";

/* src/ is ESM inside a CommonJS package, so bundle a module before importing it */
export async function loadSrc(name) {
  const result = await build({
    entryPoints: [fileURLToPath(new URL(`../../src/${name}`, import.meta.url))],
    bundle: true, write: false, format: "esm", platform: "node", logLevel: "silent",
  });
  return import(`data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString("base64")}`);
}
