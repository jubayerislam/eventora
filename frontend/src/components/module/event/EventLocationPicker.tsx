"use client";

/** C10: owner picks the event's map pin (click the map, use a preset beach or type the coordinates). */
import { useState } from "react";
import { Crosshair, MapPinned, Trash2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import OsmMap, { COX_BAZAR_CENTER } from "@/components/module/map/OsmMap";

export interface LatLng {
  lat: number;
  lng: number;
}

/** Well-known spots around Cox's Bazar (approximate) */
export const LOCATION_PRESETS: { label: string; lat: number; lng: number }[] = [
  { label: "Laboni Beach", lat: 21.4337, lng: 91.9707 },
  { label: "Sugandha Beach", lat: 21.4225, lng: 91.9754 },
  { label: "Kolatoli Beach", lat: 21.4113, lng: 91.9804 },
  { label: "Himchari", lat: 21.3552, lng: 92.0228 },
  { label: "Inani Beach", lat: 21.2266, lng: 92.0449 },
  { label: "Marine Drive", lat: 21.3905, lng: 91.9948 },
  { label: "Sonadia Island", lat: 21.5067, lng: 91.8935 },
  { label: "St. Martin's Island", lat: 20.6273, lng: 92.3222 },
];

const inRange = (lat: number, lng: number) =>
  Number.isFinite(lat) && Number.isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;

export default function EventLocationPicker({
  value,
  onChange,
  disabled,
}: {
  value: LatLng | null;
  onChange: (value: LatLng | null) => void;
  disabled?: boolean;
}) {
  const [latText, setLatText] = useState(value ? String(value.lat) : "");
  const [lngText, setLngText] = useState(value ? String(value.lng) : "");
  const valueKey = value ? `${value.lat},${value.lng}` : "";
  const [syncedKey, setSyncedKey] = useState(valueKey);
  if (syncedKey !== valueKey) {
    // pin moved on the map / preset → show it in the inputs
    setSyncedKey(valueKey);
    setLatText(value ? String(value.lat) : "");
    setLngText(value ? String(value.lng) : "");
  }

  const commitTyped = (lat: string, lng: string) => {
    if (lat.trim() === "" && lng.trim() === "") return onChange(null);
    const la = Number(lat);
    const lo = Number(lng);
    if (lat.trim() !== "" && lng.trim() !== "" && inRange(la, lo)) onChange({ lat: la, lng: lo });
  };

  const typedInvalid =
    (latText.trim() !== "" || lngText.trim() !== "") && !inRange(Number(latText), Number(lngText));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 uppercase tracking-wider flex items-center gap-2">
            <MapPinned size={16} className="text-primary" aria-hidden="true" /> Map pin
          </h3>
          <p className="mt-1 text-xs text-slate-500">
            Click the map where guests should meet. The pin is shown on the event page and in the map view.
          </p>
        </div>
        {value && (
          <Button type="button" variant="outline" size="sm" className="rounded-xl" onClick={() => onChange(null)} disabled={disabled}>
            <Trash2 className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" /> Remove pin
          </Button>
        )}
      </div>

      <div className="flex flex-wrap gap-2" role="group" aria-label="Quick locations">
        {LOCATION_PRESETS.map((preset) => (
          <button
            key={preset.label}
            type="button"
            disabled={disabled}
            onClick={() => onChange({ lat: preset.lat, lng: preset.lng })}
            className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-bold text-slate-700 hover:border-primary hover:text-primary disabled:opacity-50"
          >
            {preset.label}
          </button>
        ))}
      </div>

      <OsmMap
        pins={value ? [{ id: "pin", lat: value.lat, lng: value.lng, label: "Event location" }] : []}
        center={value ?? COX_BAZAR_CENTER}
        defaultZoom={value ? 14 : 11}
        onPick={disabled ? undefined : (pos) => onChange(pos)}
        className="h-72 border border-slate-100"
        ariaLabel="Event location map. Click to place the pin."
      />

      <div className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-3 items-end">
        <div className="space-y-1.5">
          <Label htmlFor="event-lat" className="text-xs font-bold text-slate-500 uppercase">Latitude</Label>
          <Input
            id="event-lat"
            inputMode="decimal"
            placeholder="21.4272"
            value={latText}
            disabled={disabled}
            onChange={(e) => setLatText(e.target.value)}
            onBlur={() => commitTyped(latText, lngText)}
            className="h-11 bg-slate-50/50 rounded-xl"
            aria-invalid={typedInvalid}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="event-lng" className="text-xs font-bold text-slate-500 uppercase">Longitude</Label>
          <Input
            id="event-lng"
            inputMode="decimal"
            placeholder="91.9798"
            value={lngText}
            disabled={disabled}
            onChange={(e) => setLngText(e.target.value)}
            onBlur={() => commitTyped(latText, lngText)}
            className="h-11 bg-slate-50/50 rounded-xl"
            aria-invalid={typedInvalid}
          />
        </div>
        <Button
          type="button"
          variant="outline"
          className="h-11 rounded-xl"
          disabled={disabled}
          onClick={() => {
            if (!navigator.geolocation) return;
            navigator.geolocation.getCurrentPosition((pos) =>
              onChange({ lat: Number(pos.coords.latitude.toFixed(6)), lng: Number(pos.coords.longitude.toFixed(6)) }),
            );
          }}
        >
          <Crosshair className="mr-1.5 h-4 w-4" aria-hidden="true" /> My location
        </Button>
      </div>
      {typedInvalid && (
        <p className="text-xs font-medium text-rose-500">Enter both values: latitude −90…90 and longitude −180…180.</p>
      )}
    </div>
  );
}
