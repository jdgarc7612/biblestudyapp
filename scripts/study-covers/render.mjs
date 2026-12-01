// Renders scripts/study-covers/out/*.svg to out/*.png at 1200x675; `python3 scenes.py --jpg` then saves them as assets/study-covers/<id>.jpg.
// Needs @resvg/resvg-js (run with NODE_PATH pointing at a folder where it's installed, or
// `npm i --no-save @resvg/resvg-js`). It isn't an app dependency, so it stays out of package.json.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { Resvg } = require("@resvg/resvg-js");

const here = dirname(fileURLToPath(import.meta.url));
const src = join(here, "out");
const dest = src;

for (const file of readdirSync(src).filter((f) => f.endsWith(".svg"))) {
  const svg = readFileSync(join(src, file), "utf8");
  const png = new Resvg(svg, { fitTo: { mode: "width", value: 1200 } }).render().asPng();
  writeFileSync(join(dest, file.replace(/\.svg$/, ".png")), png);
  console.log("rendered", file);
}
