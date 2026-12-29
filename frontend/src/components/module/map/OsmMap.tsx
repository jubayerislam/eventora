"use client";

/**
 * C10: OpenStreetMap without extra dependencies. Leaflet is not installed, so the map is drawn from the standard
 * OSM raster tiles (256 px, Web Mercator) with plain <img> elements. Supports several pins, fit-to-pins, zoom
 * buttons, drag to pan and (picker mode) click to place a pin.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { MapPin, Minus, Plus, LocateFixed } from "lucide-react";
import { cn } from "@/lib/utils";

const TILE = 256;
const MIN_ZOOM = 3;
const MAX_ZOOM = 18;
const TILE_URL = (z: number, x: number, y: number) => `https://tile.openstreetmap.org/${z}/${x}/${y}.png`;

/** Cox's Bazar sea beach */
export const COX_BAZAR_CENTER = { lat: 21.4272, lng: 91.9798 };

export interface MapPinItem {
  id: string;
  lat: number;
  lng: number;
  label?: string;
}

interface View {
  lat: number;
  lng: number;
  zoom: number;
}

// ---- Web Mercator helpers ----
const clampLat = (lat: number) => Math.max(-85.05112878, Math.min(85.05112878, lat));
const project = (lat: number, lng: number, zoom: number) => {
  const scale = TILE * 2 ** zoom;
  const sin = Math.sin((clampLat(lat) * Math.PI) / 180);
  return {
    x: ((lng + 180) / 360) * scale,
    y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * scale,
  };
};
const unproject = (x: number, y: number, zoom: number) => {
  const scale = TILE * 2 ** zoom;
  const lng = (x / scale) * 360 - 180;
  const n = Math.PI - (2 * Math.PI * y) / scale;
  const lat = (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
  return { lat, lng: ((((lng + 180) % 360) + 360) % 360) - 180 };
};

/** Largest zoom at which every pin fits into the box (with padding). */
const fitView = (pins: MapPinItem[], width: number, height: number, fallback: View, maxZoom: number): View => {
  if (pins.length === 0 || width === 0 || height === 0) return fallback;
  if (pins.length === 1) return { lat: pins[0].lat, lng: pins[0].lng, zoom: Math.min(fallback.zoom, maxZoom) };
  const lats = pins.map((p) => p.lat);
  const lngs = pins.map((p) => p.lng);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const minLng = Math.min(...lngs);
  const maxLng = Math.max(...lngs);
  let zoom = maxZoom;
  for (; zoom > MIN_ZOOM; zoom--) {
    const a = project(maxLat, minLng, zoom);
    const b = project(minLat, maxLng, zoom);
    if (b.x - a.x <= width * 0.8 && b.y - a.y <= height * 0.75) break;
  }
  const centerPx = {
    x: (project(0, minLng, zoom).x + project(0, maxLng, zoom).x) / 2,
    y: (project(maxLat, 0, zoom).y + project(minLat, 0, zoom).y) / 2,
  };
  const center = unproject(centerPx.x, centerPx.y, zoom);
  return { ...center, zoom };
};

export interface OsmMapProps {
  pins: MapPinItem[];
  /** Tailwind height, e.g. "h-80" */
  className?: string;
  /** Zoom used for a single pin / no pins */
  defaultZoom?: number;
  maxFitZoom?: number;
  center?: { lat: number; lng: number };
  selectedId?: string | null;
  onSelect?: (id: string | null) => void;
  /** Picker mode: clicking the map calls this with the clicked position */
  onPick?: (position: { lat: number; lng: number }) => void;
  /** Rendered above the selected pin */
  renderPopup?: (pin: MapPinItem) => ReactNode;
  ariaLabel?: string;
}

export default function OsmMap({
  pins,
  className,
  defaultZoom = 13,
  maxFitZoom = 15,
  center,
  selectedId,
  onSelect,
  onPick,
  renderPopup,
  ariaLabel = "Map",
}: OsmMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  /** null = follow the pins (fit); set once the user pans / zooms */
  const [userView, setUserView] = useState<View | null>(null);
  const drag = useRef<{ x: number; y: number; view: View; moved: boolean; pointerId: number } | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => setSize({ width: el.clientWidth, height: el.clientHeight });
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const pinsKey = pins.map((p) => `${p.id}:${p.lat.toFixed(5)}:${p.lng.toFixed(5)}`).join("|");

  const fallback: View = useMemo(
    () => ({ lat: (center ?? COX_BAZAR_CENTER).lat, lng: (center ?? COX_BAZAR_CENTER).lng, zoom: defaultZoom }),
    [center, defaultZoom],
  );
  const fitted = useMemo(
    () => fitView(pins, size.width, size.height, fallback, maxFitZoom),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [pinsKey, size.width, size.height, fallback, maxFitZoom],
  );
  const view = userView ?? fitted;

  // New pins → adjusted during render (no effect needed): a new result set (filters changed) re-fits the map;
  // in picker mode a pin placed from outside (preset / typed) that is off-screen re-centres the map.
  const [fittedKey, setFittedKey] = useState(pinsKey);
  if (fittedKey !== pinsKey) {
    setFittedKey(pinsKey);
    if (!onPick) {
      setUserView(null);
    } else if (userView && pins[0]) {
      const c = project(userView.lat, userView.lng, userView.zoom);
      const p = project(pins[0].lat, pins[0].lng, userView.zoom);
      if (Math.abs(p.x - c.x) > size.width / 2 - 20 || Math.abs(p.y - c.y) > size.height / 2 - 20) {
        setUserView({ lat: pins[0].lat, lng: pins[0].lng, zoom: userView.zoom });
      }
    }
  }

  const centerPx = project(view.lat, view.lng, view.zoom);
  const topLeft = { x: centerPx.x - size.width / 2, y: centerPx.y - size.height / 2 };
  const tileCount = 2 ** view.zoom;

  const tiles: { key: string; src: string; left: number; top: number }[] = [];
  if (size.width > 0) {
    const x0 = Math.floor(topLeft.x / TILE);
    const x1 = Math.floor((topLeft.x + size.width) / TILE);
    const y0 = Math.max(0, Math.floor(topLeft.y / TILE));
    const y1 = Math.min(tileCount - 1, Math.floor((topLeft.y + size.height) / TILE));
    for (let tx = x0; tx <= x1; tx++) {
      for (let ty = y0; ty <= y1; ty++) {
        const wrapped = ((tx % tileCount) + tileCount) % tileCount;
        tiles.push({
          key: `${view.zoom}/${tx}/${ty}`,
          src: TILE_URL(view.zoom, wrapped, ty),
          left: tx * TILE - topLeft.x,
          top: ty * TILE - topLeft.y,
        });
      }
    }
  }

  const zoomBy = useCallback(
    (delta: number) => {
      const next = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, view.zoom + delta));
      setUserView({ ...view, zoom: next });
    },
    [view],
  );

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("[data-map-control]")) return;
    drag.current = { x: e.clientX, y: e.clientY, view, moved: false, pointerId: e.pointerId };
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (!d.moved && Math.hypot(dx, dy) < 4) return;
    if (!d.moved) {
      d.moved = true;
      e.currentTarget.setPointerCapture(d.pointerId);
    }
    const start = project(d.view.lat, d.view.lng, d.view.zoom);
    const next = unproject(start.x - dx, start.y - dy, d.view.zoom);
    setUserView({ ...next, zoom: d.view.zoom });
  };

  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    drag.current = null;
    if (!d || d.moved) return;
    if ((e.target as HTMLElement).closest("[data-map-pin]")) return;
    if (onPick && containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      const pos = unproject(topLeft.x + (e.clientX - rect.left), topLeft.y + (e.clientY - rect.top), view.zoom);
      setUserView(view); // keep the current view when the pin moves
      onPick({ lat: Number(pos.lat.toFixed(6)), lng: Number(pos.lng.toFixed(6)) });
    } else {
      onSelect?.(null);
    }
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const step = 80;
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    };
    if (e.key === "+" || e.key === "=") return zoomBy(1);
    if (e.key === "-") return zoomBy(-1);
    const move = moves[e.key];
    if (!move) return;
    e.preventDefault();
    const next = unproject(centerPx.x + move[0], centerPx.y + move[1], view.zoom);
    setUserView({ ...next, zoom: view.zoom });
  };

  const selected = pins.find((p) => p.id === selectedId) ?? null;

  return (
    <div
      ref={containerRef}
      role="application"
      aria-label={ariaLabel}
      aria-roledescription="map"
      tabIndex={0}
      onKeyDown={onKeyDown}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={() => (drag.current = null)}
      className={cn(
        "relative h-80 w-full touch-none select-none overflow-hidden rounded-card bg-sky-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
        onPick ? "cursor-crosshair" : "cursor-grab active:cursor-grabbing",
        className,
      )}
    >
      {tiles.map((tile) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={tile.key}
          src={tile.src}
          alt=""
          width={TILE}
          height={TILE}
          draggable={false}
          loading="lazy"
          decoding="async"
          className="pointer-events-none absolute max-w-none"
          style={{ left: tile.left, top: tile.top, width: TILE, height: TILE }}
        />
      ))}

      {pins.map((pin) => {
        const p = project(pin.lat, pin.lng, view.zoom);
        const left = p.x - topLeft.x;
        const top = p.y - topLeft.y;
        if (left < -40 || top < -40 || left > size.width + 40 || top > size.height + 40) return null;
        const active = pin.id === selectedId;
        return (
          <button
            key={pin.id}
            type="button"
            data-map-pin
            title={pin.label}
            aria-label={pin.label ? `Show ${pin.label}` : "Map pin"}
            aria-pressed={active}
            onClick={() => onSelect?.(active ? null : pin.id)}
            className="absolute -translate-x-1/2 -translate-y-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-full"
            style={{ left, top, zIndex: active ? 30 : 20 }}
          >
            <MapPin
              aria-hidden="true"
              className={cn(
                "drop-shadow-md transition-transform",
                active ? "h-10 w-10 scale-110 fill-secondary text-white" : "h-8 w-8 fill-primary text-white",
              )}
            />
          </button>
        );
      })}

      {selected && renderPopup && (() => {
        const p = project(selected.lat, selected.lng, view.zoom);
        return (
          <div
            data-map-control
            className="absolute z-40 w-64 -translate-x-1/2 -translate-y-[calc(100%+3rem)]"
            style={{ left: p.x - topLeft.x, top: p.y - topLeft.y }}
          >
            {renderPopup(selected)}
          </div>
        );
      })()}

      <div data-map-control className="absolute right-3 top-3 z-40 flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-md">
        <button type="button" onClick={() => zoomBy(1)} aria-label="Zoom in" className="grid h-9 w-9 place-items-center hover:bg-slate-50 disabled:opacity-40" disabled={view.zoom >= MAX_ZOOM}>
          <Plus size={16} aria-hidden="true" />
        </button>
        <button type="button" onClick={() => zoomBy(-1)} aria-label="Zoom out" className="grid h-9 w-9 place-items-center border-t border-slate-200 hover:bg-slate-50 disabled:opacity-40" disabled={view.zoom <= MIN_ZOOM}>
          <Minus size={16} aria-hidden="true" />
        </button>
        {userView && (
          <button type="button" onClick={() => setUserView(null)} aria-label="Reset view" className="grid h-9 w-9 place-items-center border-t border-slate-200 hover:bg-slate-50">
            <LocateFixed size={16} aria-hidden="true" />
          </button>
        )}
      </div>

      <div data-map-control className="absolute bottom-0 right-0 z-40 rounded-tl-md bg-white/85 px-1.5 py-0.5 text-[10px] text-slate-600">
        ©{" "}
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer" className="underline">
          OpenStreetMap
        </a>{" "}
        contributors
      </div>
    </div>
  );
}

/** Link to the full OpenStreetMap site at a point. */
export const osmLink = (lat: number, lng: number, zoom = 16) =>
  `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=${zoom}/${lat}/${lng}`;

/** OSM directions from the user's location (they fill in the start). */
export const osmDirectionsLink = (lat: number, lng: number) =>
  `https://www.openstreetmap.org/directions?route=%3B${lat}%2C${lng}`;
