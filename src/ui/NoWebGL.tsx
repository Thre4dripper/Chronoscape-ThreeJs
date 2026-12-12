import { Component, type ReactNode } from "react";
import { graphicsHelp, webglSupport } from "@/webgl";
import { useNav } from "@/nav";

/**
 * Shown in place of the map room or a city when the browser will not draw in 3D: what is wrong, how to switch
 * it on in this browser, and the browser's own reason for whoever is debugging it.
 */
export function NoWebGL({ reason }: { reason: string }) {
  const { browser, steps } = graphicsHelp();
  return (
    <div className="nogl" role="alert">
      <div className="nogl__card">
        <div className="nogl__kicker">The maps cannot be drawn</div>
        <h1 className="nogl__title">{browser} has its graphics switched off</h1>
        <p>
          The map room and the cities are drawn in 3D with WebGL, and this browser is not letting the page use it. Other
          browsers on this computer may work; to fix this one:
        </p>
        <ol className="nogl__steps">
          {steps.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ol>
        <div className="nogl__actions">
          <button className="btn btn--primary" onClick={() => location.reload()}>
            Try again
          </button>
          <button className="btn" onClick={() => useNav.getState().goTitle()}>
            Back to the title page
          </button>
        </div>
        <details className="nogl__details">
          <summary>What the browser said</summary>
          <code>{reason}</code>
        </details>
      </div>
    </div>
  );
}

/**
 * Catches a 3D view that fails while mounting or later (three.js throws when it cannot get a WebGL context), so
 * the page never goes blank: it explains the graphics problem if that is what it was, and otherwise says the view
 * failed and offers a way back.
 */
export class GraphicsBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  componentDidCatch(error: Error) {
    console.error("[chronoscape] a 3D view failed:", error);
  }
  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    const gl = webglSupport();
    if (!gl.ok || /WebGL/i.test(error.message)) return <NoWebGL reason={gl.ok ? error.message : gl.reason} />;
    return (
      <div className="nogl" role="alert">
        <div className="nogl__card">
          <div className="nogl__kicker">Something went wrong</div>
          <h1 className="nogl__title">This view could not be drawn</h1>
          <p>Reloading usually fixes it. If it keeps happening, please report it with the address of this page.</p>
          <div className="nogl__actions">
            <button className="btn btn--primary" onClick={() => location.reload()}>
              Reload
            </button>
            <button className="btn" onClick={() => useNav.getState().goTitle()}>
              Back to the title page
            </button>
          </div>
          <details className="nogl__details">
            <summary>Details</summary>
            <code>{error.message}</code>
          </details>
        </div>
      </div>
    );
  }
}
