/**
 * Whether this browser will give the page a WebGL context. The map room and the cities are drawn with it; the
 * title page is not. A browser with its graphics acceleration off (or a GPU process that failed to start, as
 * Chrome's can after an update it has not been relaunched for) refuses every context, and three.js then throws
 * while the page is mounting, which left nothing but a dark screen. Asked once per visit, before any 3D view
 * mounts, so the visitor is told what is wrong instead.
 */
export type WebGLSupport = { ok: true } | { ok: false; reason: string };

let cached: WebGLSupport | null = null;

export function webglSupport(): WebGLSupport {
  if (cached) return cached;
  if (typeof document === "undefined") return { ok: true };
  let reason = "";
  for (const kind of ["webgl2", "webgl"] as const) {
    const canvas = document.createElement("canvas");
    const onError = (e: Event) => (reason = (e as WebGLContextEvent).statusMessage || reason);
    canvas.addEventListener("webglcontextcreationerror", onError, false);
    let gl: WebGLRenderingContext | WebGL2RenderingContext | null = null;
    try {
      gl = canvas.getContext(kind) as WebGLRenderingContext | WebGL2RenderingContext | null;
    } catch (e) {
      reason = (e as Error).message;
    }
    canvas.removeEventListener("webglcontextcreationerror", onError, false);
    if (gl) {
      // give the probe's context back at once: browsers keep only a handful alive
      gl.getExtension("WEBGL_lose_context")?.loseContext();
      return (cached = { ok: true });
    }
  }
  return (cached = { ok: false, reason: reason || (typeof WebGLRenderingContext === "undefined" ? "This browser has no WebGL." : "The browser refused to create a WebGL context.") });
}

/** What to tell the visitor to switch on, for the browser they are using. */
export function graphicsHelp(): { browser: string; steps: string[] } {
  const ua = typeof navigator === "undefined" ? "" : navigator.userAgent;
  const relaunch = "If it is already on, quit the browser completely and open it again: after an update, the browser can keep running without its graphics until it is restarted.";
  if (/Edg\//.test(ua))
    return { browser: "Edge", steps: ["Open Settings → System and performance, and turn on “Use graphics acceleration when available”.", "Click Restart.", relaunch] };
  if (/Firefox\//.test(ua))
    return { browser: "Firefox", steps: ["Open Settings → General → Performance, and turn on “Use hardware acceleration when available”.", "Check that about:config has webgl.disabled set to false.", "Restart Firefox."] };
  if (/Safari\//.test(ua) && !/Chrome\/|Chromium\//.test(ua))
    return { browser: "Safari", steps: ["Update Safari and macOS: WebGL is on in every current version.", "If you changed it under Develop → Feature Flags, turn WebGL back on.", "Quit Safari completely and open it again."] };
  const browser = /OPR\//.test(ua) ? "Opera" : /Brave/.test(ua) ? "Brave" : "Chrome";
  return { browser, steps: [`Open Settings → System, and turn on “Use graphics acceleration when available”.`, `Click Relaunch.`, relaunch, `chrome://gpu shows whether WebGL is available (type it into the address bar).`] };
}
