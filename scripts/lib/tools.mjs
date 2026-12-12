/**
 * Where the outside programs this project drives live on this machine: Chrome (the plate baker) and Blender (the
 * 3D pipeline). One place for the search, used by scripts/bake-plates.mjs, scripts/find-blender.mjs (and through it
 * the shell scripts) and scripts/check-setup.mjs, so a clone works on any machine without editing paths.
 *
 * Both can be pinned with an environment variable (CHROME, BLENDER), in the shell or in .env.
 */
import { existsSync, readdirSync, statSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { delimiter, join, resolve } from "node:path";
import { homedir, platform } from "node:os";

export const ROOT = resolve(import.meta.dirname, "..", "..");
const HOME = homedir();
const OS = platform();

/** Read .env into process.env (variables already set in the shell win). */
export function loadDotEnv() {
  const file = join(ROOT, ".env");
  if (existsSync(file)) process.loadEnvFile(file);
}

const isFile = (p) => {
  try {
    return statSync(p).isFile();
  } catch {
    return false;
  }
};

/** A program on PATH, like `which`. */
export function onPath(name) {
  const exts = OS === "win32" ? (process.env.PATHEXT ?? ".EXE;.CMD;.BAT").split(";") : [""];
  for (const dir of (process.env.PATH ?? "").split(delimiter)) {
    if (!dir) continue;
    for (const ext of exts) {
      const p = join(dir, name + ext);
      if (isFile(p)) return p;
    }
  }
  return null;
}

/** Folders in `dir` whose names match, newest version first (Blender 5.2 before Blender 4.2). */
function matching(dir, re) {
  try {
    return readdirSync(dir)
      .filter((n) => re.test(n))
      .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }))
      .map((n) => join(dir, n));
  } catch {
    return [];
  }
}

/* ------------------------------------------------------------------ Chrome */

export function findChrome() {
  if (process.env.CHROME) return isFile(process.env.CHROME) ? process.env.CHROME : null;
  const candidates =
    OS === "darwin"
      ? [`${HOME}/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"]
      : OS === "win32"
        ? [process.env.PROGRAMFILES, process.env["PROGRAMFILES(X86)"], process.env.LOCALAPPDATA].filter(Boolean).map((d) => join(d, "Google", "Chrome", "Application", "chrome.exe"))
        : ["/usr/bin/google-chrome", "/usr/bin/google-chrome-stable", "/usr/bin/chromium", "/usr/bin/chromium-browser"];
  return candidates.find(isFile) ?? onPath("google-chrome") ?? onPath("chromium") ?? null;
}

/* ------------------------------------------------------------------ Blender */

/** Every place Blender is usually installed on this platform, most likely first. */
function blenderCandidates() {
  if (OS === "darwin") {
    return [...matching("/Applications", /^Blender.*\.app$/), ...matching(join(HOME, "Applications"), /^Blender.*\.app$/)].map((app) => join(app, "Contents", "MacOS", "Blender"));
  }
  if (OS === "win32") {
    const roots = [process.env.PROGRAMFILES, process.env["PROGRAMFILES(X86)"]].filter(Boolean);
    return roots.flatMap((r) => matching(join(r, "Blender Foundation"), /^Blender/).map((d) => join(d, "blender.exe")));
  }
  return [
    "/usr/bin/blender",
    "/usr/local/bin/blender",
    "/snap/bin/blender",
    "/var/lib/flatpak/exports/bin/org.blender.Blender",
    join(HOME, ".local", "share", "flatpak", "exports", "bin", "org.blender.Blender"),
    ...matching("/opt", /^blender/i).map((d) => join(d, "blender")),
    ...matching(join(HOME, "Applications"), /^blender/i).map((d) => join(d, "blender")),
  ];
}

/**
 * The Blender binary: $BLENDER if set, else `blender` on PATH, else the usual install locations.
 * Returns { path, source } or { path: null, error }.
 */
export function findBlender() {
  const pinned = process.env.BLENDER;
  if (pinned) return isFile(pinned) ? { path: pinned, source: "BLENDER" } : { path: null, error: `BLENDER is set to "${pinned}", but there is no file there.` };
  const fromPath = onPath("blender");
  if (fromPath) return { path: fromPath, source: "PATH" };
  const found = blenderCandidates().find(isFile);
  return found ? { path: found, source: "install location" } : { path: null, error: "Blender was not found on this machine." };
}

/** "5.2.1" from `blender --version`, or null if it would not run. */
export function blenderVersion(path) {
  const r = spawnSync(path, ["--version"], { encoding: "utf8", timeout: 60_000 });
  return /Blender\s+(\d+\.\d+(?:\.\d+)?)/.exec(`${r.stdout ?? ""}`)?.[1] ?? null;
}

/** How to get Blender, for this platform. */
export function blenderInstallHelp() {
  const how =
    OS === "darwin"
      ? ["brew install --cask blender", "or download it from https://www.blender.org/download/ and drag it into /Applications"]
      : OS === "win32"
        ? ["winget install BlenderFoundation.Blender", "or download it from https://www.blender.org/download/"]
        : ["sudo snap install blender --classic", "or: flatpak install flathub org.blender.Blender", "or unpack the tarball from https://www.blender.org/download/ into /opt"];
  return [...how, "If it is installed somewhere else, set BLENDER=/path/to/blender in .env or your shell."];
}
