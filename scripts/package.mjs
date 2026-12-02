import { cp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { execFile } from "node:child_process";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const run = promisify(execFile);

const root = fileURLToPath(new URL("../", import.meta.url));
const dist = join(root, "dist");

async function packageBrowser(browser, manifestFile) {
  const target = join(dist, browser);
  await rm(target, { recursive: true, force: true });
  await mkdir(target, { recursive: true });
  for (const entry of await readdir(root, { withFileTypes: true })) {
    if ([".git", ".gitignore", "README.es.md", "README.md", "dist", "docs", "downloads", "scripts"].includes(entry.name) || entry.name.startsWith("manifest.")) continue;
    await cp(join(root, entry.name), join(target, entry.name), { recursive: true });
  }
  const manifest = await readFile(join(root, manifestFile), "utf8");
  await writeFile(join(target, "manifest.json"), manifest);
  const archive = join(dist, `zabbix-support-${browser}.zip`);
  await rm(archive, { force: true });
  await run("zip", ["-qr", archive, "."], { cwd: target });
  process.stdout.write(`Prepared ${browser} extension at ${target}\n`);
}

await packageBrowser("chrome", "manifest.chrome.json");
await packageBrowser("firefox", "manifest.firefox.json");
