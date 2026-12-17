// Renders each feature card in feature.html to a 1080x1350 PNG with headless Chrome/Edge.
//   node docs/whats-new/render.mjs            (all cards)
//   node docs/whats-new/render.mjs google     (one card)
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const browser = [
  process.env.CHROME_PATH,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "/usr/bin/google-chrome",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
].find((p) => p && existsSync(p));
if (!browser) throw new Error("Need Chrome or Edge (set CHROME_PATH)");

const html = readFileSync(join(here, "feature.html"), "utf8");
const all = [...html.matchAll(/data-id="([a-z-]+)"\s+data-file="([a-z0-9-]+)"/g)].map((m) => ({ id: m[1], file: m[2] }));
const only = process.argv[2];
const cards = only ? all.filter((c) => c.id === only) : all;
if (!cards.length) throw new Error(`No card "${only}". Cards: ${all.map((c) => c.id).join(", ")}`);

for (const { id, file } of cards) {
  const profile = mkdtempSync(join(tmpdir(), "rv-card-"));
  const out = join(here, `${file}.png`);
  const r = spawnSync(browser, [
    "--headless=new",
    `--user-data-dir=${profile}`,
    "--hide-scrollbars",
    "--force-device-scale-factor=1",
    "--window-size=1080,1350",
    "--allow-file-access-from-files",
    "--virtual-time-budget=4000",
    `--screenshot=${out}`,
    `${pathToFileURL(join(here, "feature.html")).href}#${id}`,
  ], { encoding: "utf8" });
  rmSync(profile, { recursive: true, force: true });
  console.log(existsSync(out) && r.status === 0 ? `ok  ${file}.png` : `FAIL ${id}: ${r.stderr?.slice(0, 300)}`);
}
