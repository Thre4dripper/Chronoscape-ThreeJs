/**
 * Print the path of the Blender binary (see findBlender in scripts/lib/tools.mjs), or explain how to install it
 * and exit 1. Used by the shell scripts that run Blender, and handy by hand:
 *
 *   "$(node scripts/find-blender.mjs)" -b -P tools/blender/sketch.py -- /tmp/sketch rome/
 */
import { blenderInstallHelp, findBlender, loadDotEnv } from "./lib/tools.mjs";

loadDotEnv();
const b = findBlender();
if (b.path) {
  console.log(b.path);
} else {
  console.error(`${b.error} The 3D pipeline (tools/blender/) needs it; the app itself does not.\nInstall it:\n${blenderInstallHelp().map((l) => `  ${l}`).join("\n")}\nThen check with: pnpm check-setup`);
  process.exit(1);
}
