import { lazy, Suspense, useEffect } from "react";
import { useStore } from "./engine/store";
import { syncFromUrl, useNav } from "./nav";
import { TitlePage } from "./ui/title/TitlePage";
import { Flight } from "./ui/Flight";
import { useSeo } from "./seo";
import { webglSupport } from "./webgl";
import { GraphicsBoundary, NoWebGL } from "./ui/NoWebGL";

// three.js and everything 3D load only when they are needed
const CityView = lazy(() => import("./CityView"));
const MapRoom = lazy(() => import("./ui/room/MapRoom"));

export function App() {
  const view = useNav((s) => s.view);
  const flight = useNav((s) => s.flight);
  const city = useStore((s) => s.city);
  const cityId = useStore((s) => s.cityId);
  const loading = useStore((s) => s.loading);
  const error = useStore((s) => s.error);

  useSeo();
  useEffect(() => {
    syncFromUrl();
    addEventListener("popstate", syncFromUrl);
    return () => removeEventListener("popstate", syncFromUrl);
  }, []);

  // the map room and the cities are drawn with WebGL: without it, say so instead of mounting a view that throws.
  // Not for the plate baker's page (dev server only, /<city>/?bake, see CityView): it draws on 2D canvases, and
  // runs in a headless Chrome on a GPU-less CI runner, which has no WebGL at all
  const bake = import.meta.env.DEV && new URLSearchParams(location.search).has("bake");
  const gl = view === "title" || bake ? null : webglSupport();
  if (gl && !gl.ok) {
    return (
      <div className="app" data-view={view}>
        <NoWebGL reason={gl.reason} />
      </div>
    );
  }

  return (
    <div className="app" data-view={view}>
      {view === "title" && <TitlePage />}
      {view === "room" && (
        <GraphicsBoundary key="room">
          <Suspense fallback={<div className="loading">Opening the map room …</div>}>
            <MapRoom />
          </Suspense>
        </GraphicsBoundary>
      )}
      {view === "city" && city && (
        <GraphicsBoundary key={`city:${city.id}`}>
          <Suspense fallback={null}>
            <CityView key={city.id} city={city} />
          </Suspense>
        </GraphicsBoundary>
      )}
      {flight && <Flight key={`${flight.kind}:${flight.map.title}:${flight.image}`} flight={flight} />}
      {view === "city" && loading && !flight && <div className="loading">Unrolling {cityId} …</div>}
      {error && <div className="loading loading--error">{error}</div>}
    </div>
  );
}
