// Copies non-TypeScript runtime assets (EJS templates) next to the compiled code,
// so `fileURLToPath(new URL("../templates/", import.meta.url))` resolves in dist/ too.
import fs from "node:fs";
import path from "node:path";

const assets = [["src/app/templates", "dist/src/app/templates"]];

for (const [from, to] of assets) {
  fs.rmSync(to, { recursive: true, force: true });
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.cpSync(from, to, { recursive: true });
  console.log(`copied ${from} -> ${to}`);
}
