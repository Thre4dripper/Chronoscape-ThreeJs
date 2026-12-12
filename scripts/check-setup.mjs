/**
 * `pnpm check-setup`: what this machine has, and what it is missing, for each part of the project.
 *
 *   The app          Node, pnpm, installed packages                        (required: exit 1 if missing)
 *   The build        Chrome (bakes the map plates), SITE_URL               (needed for `pnpm build`)
 *   Content          Python 3 (tools/content/*.py)                         (needed to rebuild a city pack)
 *   3D models        Blender (tools/blender/*.py)                          (needed to rebuild the models)
 *   Blender MCP      lets an AI assistant drive a live Blender: the MCP for Blender server (uvx), its addon
 *                    inside Blender, an MCP client that knows about the server, and the addon listening
 *
 * Only the first group is required: the models, plates' sources and pictures are all in the repository, so
 * `pnpm dev` runs without Chrome, Python or Blender. Nothing here installs or changes anything.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { createConnection } from "node:net";
import { join } from "node:path";
import { homedir, platform } from "node:os";
import { ROOT, blenderInstallHelp, blenderVersion, findBlender, findChrome, loadDotEnv, onPath } from "./lib/tools.mjs";

loadDotEnv();
const HOME = homedir();
const OS = platform();
const tty = process.stdout.isTTY && !process.env.NO_COLOR;
const paint = (code, s) => (tty ? `\x1b[${code}m${s}\x1b[0m` : s);
const MARK = { ok: paint(32, "✔"), warn: paint(33, "!"), fail: paint(31, "✖"), skip: paint(90, "–") };
let failed = 0;

function section(title, note) {
  console.log(`\n${paint(1, title)}${note ? paint(90, `  ${note}`) : ""}`);
}
/** One line of the report, with how to fix it underneath. */
function report(level, what, detail = "", fix = []) {
  if (level === "fail") failed++;
  console.log(`  ${MARK[level]} ${what}${detail ? paint(90, `  ${detail}`) : ""}`);
  for (const l of fix) console.log(paint(90, `      ${l}`));
}
const run = (cmd, args) => {
  const r = spawnSync(cmd, args, { encoding: "utf8", timeout: 20_000, shell: OS === "win32" });
  return r.status === 0 ? `${r.stdout}`.trim() : null;
};
const readJson = (p) => {
  try {
    return JSON.parse(readFileSync(p, "utf8"));
  } catch {
    return null;
  }
};

/* ------------------------------------------------------------------ the app */

section("The app", "required");
const [major, minor] = process.versions.node.split(".").map(Number);
if (major < 20 || (major === 20 && minor < 12)) report("fail", "Node.js", `${process.versions.node}: too old`, ["Install Node 24 (the version CI uses): https://nodejs.org"]);
else if (major < 24) report("warn", "Node.js", `${process.versions.node}; CI uses 24`, ["Works, but Node 24 matches CI: https://nodejs.org"]);
else report("ok", "Node.js", process.versions.node);

const pinned = /pnpm@([\d.]+)/.exec(readJson(join(ROOT, "package.json"))?.packageManager ?? "")?.[1];
const pnpm = run("pnpm", ["--version"]);
if (!pnpm) report("fail", "pnpm", "not found", ["corepack enable      (pnpm's version is pinned in package.json)"]);
else report(pnpm === pinned ? "ok" : "warn", "pnpm", pnpm === pinned ? pnpm : `${pnpm}; package.json pins ${pinned}`, pnpm === pinned ? [] : ["corepack enable      (then pnpm runs the pinned version)"]);

if (existsSync(join(ROOT, "node_modules", ".pnpm"))) report("ok", "Packages installed");
else report("fail", "Packages not installed", "", ["pnpm install"]);

/* ------------------------------------------------------------------ the build */

section("The build", "pnpm build, pnpm plates:bake");
const chrome = findChrome();
if (chrome) report("ok", "Chrome", chrome);
else report("warn", "Chrome not found", "the build bakes the map plates in headless Chrome; pnpm dev works without it", [process.env.CHROME ? `CHROME is set to "${process.env.CHROME}", but there is no file there` : "Install Google Chrome, or set CHROME=/path/to/chrome in .env"]);
const site = (process.env.SITE_URL ?? "").trim();
if (/^https?:\/\/[^/]+\/?$/.test(site)) report("ok", "SITE_URL", site);
else report("warn", "SITE_URL not set", "pnpm build needs the site's public address", ["cp .env.example .env"]);

/* ------------------------------------------------------------------ content */

section("Content", "python3 tools/content/build_city.py <id>");
const py = run(OS === "win32" ? "python" : "python3", ["--version"]);
if (py) report("ok", "Python", py.replace(/^Python /, ""));
else report("warn", "Python 3 not found", "needed only to rebuild a city pack from tools/content/", ["https://www.python.org/downloads/"]);

/* ------------------------------------------------------------------ 3D models */

section("3D models", "tools/blender/, optional: the built models are in the repository");
const blender = findBlender();
let blenderOk = false;
if (blender.path) {
  const v = blenderVersion(blender.path);
  blenderOk = !!v;
  if (v) report("ok", `Blender ${v}`, `${blender.path} (from ${blender.source})`);
  else report("warn", "Blender found but would not run", blender.path, ["Check it starts: <path> --version, or point BLENDER at another install"]);
} else {
  report("warn", blender.error, "", blenderInstallHelp());
}

/* ------------------------------------------------------------------ Blender MCP */

section("Blender MCP", "optional: lets an AI assistant (Claude Code, Claude Desktop, Cursor) drive a live Blender");
if (!blenderOk) {
  report("skip", "Skipped: needs Blender first");
} else {
  // 1. the server runs with uvx
  const uvx = onPath("uvx");
  if (uvx) report("ok", "uv", uvx);
  else report("warn", "uv not found", "the MCP server is started with uvx", ["https://docs.astral.sh/uv/getting-started/installation/"]);

  // 2. the addon inside Blender, which opens the socket the server talks to
  const addon = findMcpAddon();
  if (addon) report("ok", "MCP for Blender addon installed", addon);
  else report("warn", "MCP for Blender addon not installed in Blender", "", ["uvx mcp-for-blender install-addon", "then in Blender: Edit → Preferences → Add-ons → enable 'MCP for Blender'"]);

  // 3. an MCP client that starts the server
  const clients = mcpClients();
  if (clients.length) {
    for (const c of clients) report(c.legacy ? "warn" : "ok", `MCP server registered in ${c.where}`, c.cmd, c.legacy ? ["This is the package's old name; the current one is mcp-for-blender: uvx mcp-for-blender"] : []);
  } else {
    report("warn", "No MCP client has the Blender server registered", "", [
      "Claude Code:     claude mcp add blender -- uvx mcp-for-blender",
      'Claude Desktop / Cursor: add  "blender": { "command": "uvx", "args": ["mcp-for-blender"] }  under "mcpServers"',
    ]);
  }

  // 4. the addon's server, running inside an open Blender
  const host = process.env.BLENDER_HOST || "localhost";
  const port = Number(process.env.BLENDER_PORT || 9876);
  if (await listening(host, port)) report("ok", "Blender is listening for MCP", `${host}:${port}`);
  else
    report("warn", "Blender is not listening for MCP", `${host}:${port}; normal unless you are using it now`, [
      "Open Blender, press N in the 3D Viewport, open the 'MCP for Blender' tab and start the server",
      "(the port is BLENDER_PORT, default 9876)",
    ]);
}

console.log(failed ? `\n${paint(31, `${failed} required check(s) failed.`)}` : `\n${paint(32, "Ready.")} Warnings only matter for the part they are under.`);
process.exit(failed ? 1 : 0);

/* ------------------------------------------------------------------ helpers */

/** Blender's per-user folders (one subfolder per version), as the addon installer uses them. */
function blenderConfigBases() {
  if (OS === "darwin") return [join(HOME, "Library", "Application Support", "Blender")];
  if (OS === "win32") return process.env.APPDATA ? [join(process.env.APPDATA, "Blender Foundation", "Blender")] : [];
  return [join(HOME, ".config", "blender"), join(HOME, ".var", "app", "org.blender.Blender", "config", "blender")];
}

/** The installed MCP for Blender addon (its bl_info names it), newest Blender version first. */
function findMcpAddon() {
  const NAME = /["']name["']\s*:\s*["'](?:MCP for Blender|Blender MCP)["']/;
  const list = (d) => {
    try {
      return readdirSync(d);
    } catch {
      return [];
    }
  };
  for (const base of blenderConfigBases()) {
    const versions = list(base)
      .filter((n) => /^\d+\.\d+/.test(n))
      .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
    for (const v of versions) {
      for (const dir of [join(base, v, "scripts", "addons"), join(base, v, "extensions", "user_default")]) {
        for (const n of list(dir)) {
          const p = join(dir, n);
          const file = n.endsWith(".py") ? p : join(p, "__init__.py");
          try {
            if (statSync(file).isFile() && NAME.test(readFileSync(file, "utf8"))) return p;
          } catch {
            /* not an addon */
          }
        }
      }
    }
  }
  return null;
}

/** MCP clients configured to start the Blender server: this project's .mcp.json, Claude Code, Claude Desktop, Cursor. */
function mcpClients() {
  const isBlender = (name, s) => /blender/i.test(name) || /blender-mcp|mcp-for-blender/.test(`${s?.command ?? ""} ${(s?.args ?? []).join(" ")}`);
  const describe = (s) => [s?.command, ...(s?.args ?? [])].filter(Boolean).join(" ") || s?.url || "";
  const out = [];
  const scan = (where, servers) => {
    for (const [name, s] of Object.entries(servers ?? {})) {
      if (!isBlender(name, s)) continue;
      const cmd = describe(s);
      out.push({ where, cmd, legacy: /(^|\s)blender-mcp(\s|$)/.test(cmd) && !/mcp-for-blender/.test(cmd) });
    }
  };
  scan("this project's .mcp.json", readJson(join(ROOT, ".mcp.json"))?.mcpServers);
  const claude = readJson(join(HOME, ".claude.json"));
  scan("Claude Code (user)", claude?.mcpServers);
  scan("Claude Code (this project, local)", claude?.projects?.[ROOT]?.mcpServers);
  const desktop =
    OS === "darwin"
      ? join(HOME, "Library", "Application Support", "Claude", "claude_desktop_config.json")
      : OS === "win32"
        ? join(process.env.APPDATA ?? "", "Claude", "claude_desktop_config.json")
        : join(HOME, ".config", "Claude", "claude_desktop_config.json");
  scan("Claude Desktop", readJson(desktop)?.mcpServers);
  scan("Cursor", readJson(join(HOME, ".cursor", "mcp.json"))?.mcpServers);
  return out;
}

/** Whether something accepts connections at host:port (the addon's socket server). */
function listening(host, port) {
  return new Promise((res) => {
    const s = createConnection({ host, port });
    const done = (ok) => (s.destroy(), res(ok));
    s.setTimeout(1500, () => done(false));
    s.once("connect", () => done(true));
    s.once("error", () => done(false));
  });
}
