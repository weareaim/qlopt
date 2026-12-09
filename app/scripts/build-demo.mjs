// Builds the static demo (client-only, sample data, hash URLs) into dist/client
// and rewrites asset paths so it runs from any folder on any static host.
import { execSync } from "node:child_process";
import { readFileSync, writeFileSync, rmSync, readdirSync } from "node:fs";

rmSync("dist", { recursive: true, force: true });
execSync("npx vite build --config vite.demo.config.ts", { stdio: "inherit" });
const file = "dist/client/index.html";
const html = readFileSync(file, "utf8")
  .replaceAll("/./assets/", "./assets/")
  .replaceAll('"/assets/', '"./assets/');
writeFileSync(file, html);
// Some hosts reject a literal U+FFFD or NUL in text files; write them as escapes (same meaning in JS strings).
for (const name of readdirSync("dist/client/assets").filter((f) => f.endsWith(".js"))) {
  const path = `dist/client/assets/${name}`;
  const js = readFileSync(path, "utf8");
  const fixed = js.replaceAll("\uFFFD", "\\uFFFD").replaceAll("\0", "\\0");
  if (fixed !== js) writeFileSync(path, fixed);
}
const page = readFileSync(file, "utf8").replaceAll("\0", "\\0");
writeFileSync(file, page);
console.log("Demo ready in dist/client");
