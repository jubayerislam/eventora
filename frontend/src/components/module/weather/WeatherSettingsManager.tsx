"use client";

import * as React from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Anchor, Bot, CloudOff, RefreshCw, Save, ShieldAlert } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { ErrorState, ListPageHeader } from "@/components/DashboardCommonFile/listUI";
import { StatTile } from "@/components/module/payment/paymentUi";
import { getWeatherSettings, refreshWeather, setPortSignal, updateWeatherSettings } from "@/components/services/weather.service";
import type { IUpdateWeatherSettings, IWeatherSettings } from "@/types/weather.types";
import { cn } from "@/lib/utils";
import { relativeTime } from "./weatherUi";
import AiActivityLog from "./AiActivityLog";

const errorMessage = (error: unknown) => (error instanceof Error ? error.message : "Something went wrong");

type Draft = Required<Omit<IUpdateWeatherSettings, "water_keywords">> & { water_keywords: string };

const toDraft = (s: IWeatherSettings): Draft => ({
  enabled: s.enabled,
  interval_minutes: s.interval_minutes,
  horizon_hours: s.horizon_hours,
  stale_after_minutes: s.stale_after_minutes,
  wave_caution_m: s.wave_caution_m,
  wave_unsafe_m: s.wave_unsafe_m,
  wind_caution_kmh: s.wind_caution_kmh,
  wind_unsafe_kmh: s.wind_unsafe_kmh,
  gust_caution_kmh: s.gust_caution_kmh,
  rain_prob_caution: s.rain_prob_caution,
  rain_mm_caution: s.rain_mm_caution,
  signal_unsafe_level: s.signal_unsafe_level,
  latitude: s.latitude,
  longitude: s.longitude,
  water_keywords: s.water_keywords.join(", "),
  assess_all_events: s.assess_all_events,
});

const Section = ({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) => (
  <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
    <header className="border-b border-slate-100 px-5 py-4 md:px-6">
      <h2 className="text-base font-semibold text-slate-900">{title}</h2>
      {description && <p className="mt-0.5 text-sm text-slate-500">{description}</p>}
    </header>
    <div className="p-5 md:p-6">{children}</div>
  </section>
);

const NumberField = ({
  id,
  label,
  hint,
  value,
  step = 1,
  min,
  max,
  onChange,
}: {
  id: string;
  label: string;
  hint?: string;
  value: number;
  step?: number;
  min?: number;
  max?: number;
  onChange: (value: number) => void;
}) => (
  <div className="space-y-1.5">
    <Label htmlFor={id}>{label}</Label>
    <Input id={id} type="number" step={step} min={min} max={max} value={value} onChange={(e) => onChange(Number(e.target.value))} className="h-10 rounded-xl" />
    {hint && <p className="text-xs text-slate-500">{hint}</p>}
  </div>
);

const SIGNALS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

/** Admin: /admin-dashboard/settings/weather — B2 port signal, rule thresholds, manual refresh, AI activity. */
export default function WeatherSettingsManager() {
  const queryClient = useQueryClient();
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: ["weather-settings"], queryFn: getWeatherSettings });
  const settings = data?.data;
  const [draft, setDraft] = React.useState<Draft | null>(null);
  const [syncedAt, setSyncedAt] = React.useState<string | null>(null);
  const [signal, setSignal] = React.useState<number>(0);
  const [signalNote, setSignalNote] = React.useState("");

  if (settings && settings.updatedAt !== syncedAt) {
    setSyncedAt(settings.updatedAt);
    setDraft(toDraft(settings));
    setSignal(settings.signal_level);
    setSignalNote(settings.signal_note ?? "");
  }

  const invalidate = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ["weather-settings"] }),
      queryClient.invalidateQueries({ queryKey: ["safety-alerts"] }),
      queryClient.invalidateQueries({ queryKey: ["ai-logs"] }),
    ]);

  const save = useMutation({
    mutationFn: (payload: IUpdateWeatherSettings) => updateWeatherSettings(payload),
    onSuccess: () => {
      toast.success("Sea-safety settings saved. They apply from the next check (or press Refresh now).");
      void invalidate();
    },
    onError: (error) => toast.error(errorMessage(error)),
  });

  const signalMutation = useMutation({
    mutationFn: () => setPortSignal(signal, signalNote.trim() || undefined),
    onSuccess: (res) => {
      toast.success(res.message);
      void invalidate();
    },
    onError: (error) => toast.error(errorMessage(error)),
  });

  const refresh = useMutation({
    mutationFn: refreshWeather,
    onSuccess: (res) => {
      const failed = res.data.locations.filter((l) => !l.ok);
      if (failed.length) toast.warning(res.message, { description: failed.map((l) => `${l.name}: ${l.error}`).join(" · ") });
      else toast.success(res.message, { description: `${res.data.levels.UNSAFE} unsafe · ${res.data.levels.CAUTION} caution · ${res.data.levels.SAFE} safe` });
      void invalidate();
    },
    onError: (error) => toast.error(errorMessage(error)),
  });

  const dirty = Boolean(settings && draft && JSON.stringify(toDraft(settings)) !== JSON.stringify(draft));
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((d) => (d ? { ...d, [key]: value } : d));

  const submit = () => {
    if (!draft) return;
    if (draft.wave_unsafe_m < draft.wave_caution_m) return toast.error("The unsafe wave height must be at least the caution height");
    if (draft.wind_unsafe_kmh < draft.wind_caution_kmh) return toast.error("The unsafe wind speed must be at least the caution speed");
    const keywords = draft.water_keywords
      .split(",")
      .map((k) => k.trim().toLowerCase())
      .filter((k) => k.length >= 2);
    save.mutate({ ...draft, water_keywords: keywords });
  };

  const signalChanged = settings ? signal !== settings.signal_level || signalNote.trim() !== (settings.signal_note ?? "") : false;
  const signalUnsafe = settings ? signal >= settings.signal_unsafe_level : false;

  return (
    <div className="mx-auto w-full space-y-6 pb-24">
      <ListPageHeader
        title="Sea safety"
        description="The agent checks the Open-Meteo marine and weather forecast for upcoming water activities. Owners decide whether to cancel."
        action={
          <div className="flex gap-2">
            <Button asChild variant="outline" className="h-10 rounded-xl">
              <Link href="/admin-dashboard/safety">View warnings</Link>
            </Button>
            <Button onClick={() => refresh.mutate()} disabled={refresh.isPending} className="h-10 gap-2 rounded-xl">
              <RefreshCw size={16} className={cn(refresh.isPending && "animate-spin")} aria-hidden="true" />
              {refresh.isPending ? "Checking…" : "Refresh now"}
            </Button>
          </div>
        }
      />

      {isError ? (
        <div className="rounded-2xl border border-slate-200 bg-white">
          <ErrorState message="We couldn't load the sea-safety settings." onRetry={() => refetch()} />
        </div>
      ) : isLoading || !draft || !settings ? (
        <div className="space-y-4">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-40 animate-pulse rounded-2xl border border-slate-200 bg-white" />
          ))}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <StatTile label="Unsafe (open)" value={settings.stats.open_unsafe} tone={settings.stats.open_unsafe > 0 ? "rose" : "slate"} />
            <StatTile label="Caution (open)" value={settings.stats.open_caution} tone={settings.stats.open_caution > 0 ? "amber" : "slate"} />
            <StatTile label="Slots tracked" value={settings.stats.tracked_slots} />
            <StatTile
              label="Last check"
              value={<span className="text-base">{settings.last_run_at ? relativeTime(settings.last_run_at) : "Never"}</span>}
              tone={settings.last_run_ok === false ? "amber" : "emerald"}
            />
          </div>
          {settings.last_run_ok === false && settings.last_run_error && (
            <p className="flex items-start gap-2 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
              <CloudOff size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
              <span>
                The last forecast download failed; the previous assessments are kept and marked stale. {settings.last_run_error}
              </span>
            </p>
          )}

          <Section
            title="Port signal (Bangladesh Meteorological Department)"
            description="There is no public API for the maritime signals, so set it here. It overrides the forecast rules immediately."
          >
            <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
              <div className="space-y-1.5">
                <Label htmlFor="signal-level">Signal in force</Label>
                <select
                  id="signal-level"
                  value={signal}
                  onChange={(e) => setSignal(Number(e.target.value))}
                  className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-800 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                >
                  {SIGNALS.map((n) => (
                    <option key={n} value={n}>
                      {n === 0 ? "No signal" : `Signal ${n}${n >= settings.signal_unsafe_level ? " (unsafe)" : ""}`}
                    </option>
                  ))}
                </select>
                <p className="text-xs text-slate-500">From signal {settings.signal_unsafe_level} every water activity is marked unsafe.</p>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="signal-note">Note for owners (optional)</Label>
                <Textarea
                  id="signal-note"
                  rows={2}
                  maxLength={300}
                  placeholder="e.g. Local cautionary signal 3 for Cox's Bazar port (BMD bulletin 10:00)"
                  value={signalNote}
                  onChange={(e) => setSignalNote(e.target.value)}
                  className="rounded-xl"
                />
              </div>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <Button
                onClick={() => signalMutation.mutate()}
                disabled={!signalChanged || signalMutation.isPending}
                variant={signalUnsafe ? "destructive" : "default"}
                className="h-10 gap-2 rounded-xl"
              >
                <Anchor size={16} aria-hidden="true" /> {signalMutation.isPending ? "Applying…" : signal === 0 ? "Clear signal" : `Set signal ${signal}`}
              </Button>
              {settings.signal_updated_at && (
                <p className="text-xs text-slate-500">
                  Current: {settings.signal_level === 0 ? "no signal" : `signal ${settings.signal_level}`}, set {relativeTime(settings.signal_updated_at)}
                </p>
              )}
            </div>
          </Section>

          <Section title="Risk rules" description="Worst value from one hour before the start until the end of each slot.">
            <div className="grid gap-5 md:grid-cols-2">
              <div className="space-y-4 rounded-xl border border-amber-200 bg-amber-50/40 p-4">
                <p className="flex items-center gap-2 text-sm font-semibold text-amber-900">🟡 Caution when</p>
                <div className="grid gap-4 sm:grid-cols-2">
                  <NumberField id="wave-caution" label="Waves ≥ (m)" step={0.1} min={0.1} value={draft.wave_caution_m} onChange={(v) => set("wave_caution_m", v)} />
                  <NumberField id="wind-caution" label="Wind ≥ (km/h)" min={1} value={draft.wind_caution_kmh} onChange={(v) => set("wind_caution_kmh", v)} />
                  <NumberField id="gust-caution" label="Gusts ≥ (km/h)" min={1} value={draft.gust_caution_kmh} onChange={(v) => set("gust_caution_kmh", v)} />
                  <NumberField id="rain-prob" label="Rain chance > (%)" min={0} max={100} value={draft.rain_prob_caution} onChange={(v) => set("rain_prob_caution", v)} />
                  <NumberField id="rain-mm" label="Heavy rain ≥ (mm/h)" step={0.5} min={0.1} value={draft.rain_mm_caution} onChange={(v) => set("rain_mm_caution", v)} />
                </div>
                <p className="text-xs text-amber-900/80">A thunderstorm in the forecast is always a caution.</p>
              </div>
              <div className="space-y-4 rounded-xl border border-rose-200 bg-rose-50/40 p-4">
                <p className="flex items-center gap-2 text-sm font-semibold text-rose-900">
                  <ShieldAlert size={16} aria-hidden="true" /> Unsafe when
                </p>
                <div className="grid gap-4 sm:grid-cols-2">
                  <NumberField id="wave-unsafe" label="Waves > (m)" step={0.1} min={0.1} value={draft.wave_unsafe_m} onChange={(v) => set("wave_unsafe_m", v)} />
                  <NumberField id="wind-unsafe" label="Wind > (km/h)" min={1} value={draft.wind_unsafe_kmh} onChange={(v) => set("wind_unsafe_kmh", v)} />
                  <NumberField id="signal-unsafe" label="Port signal ≥" min={1} max={10} value={draft.signal_unsafe_level} onChange={(v) => set("signal_unsafe_level", v)} />
                </div>
              </div>
            </div>
          </Section>

          <Section title="Schedule and scope">
            <div className="grid gap-5 md:grid-cols-4">
              <div className="space-y-1.5">
                <Label htmlFor="weather-enabled">Automatic checks</Label>
                <div className="flex h-10 items-center gap-3">
                  <Switch id="weather-enabled" checked={draft.enabled} onCheckedChange={(v) => set("enabled", v)} />
                  <span className="text-sm text-slate-700">{draft.enabled ? "On" : "Off"}</span>
                </div>
              </div>
              <NumberField id="interval" label="Every (minutes)" min={15} max={1440} value={draft.interval_minutes} onChange={(v) => set("interval_minutes", v)} />
              <NumberField id="horizon" label="Look ahead (hours)" min={6} max={168} value={draft.horizon_hours} onChange={(v) => set("horizon_hours", v)} />
              <NumberField id="stale" label="Stale after (minutes)" min={15} value={draft.stale_after_minutes} onChange={(v) => set("stale_after_minutes", v)} hint="Older checks show a “last known” marker." />
            </div>
            <div className="mt-5 grid gap-5 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
              <div className="space-y-1.5">
                <Label htmlFor="keywords">Water-activity keywords</Label>
                <Textarea id="keywords" rows={2} value={draft.water_keywords} onChange={(e) => set("water_keywords", e.target.value)} className="rounded-xl" />
                <p className="text-xs text-slate-500">Comma separated. Events whose title, description or location contains one are checked.</p>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="assess-all">Check every event</Label>
                <div className="flex h-10 items-center gap-3">
                  <Switch id="assess-all" checked={draft.assess_all_events} onCheckedChange={(v) => set("assess_all_events", v)} />
                  <span className="text-sm text-slate-700">{draft.assess_all_events ? "All events" : "Only water activities"}</span>
                </div>
              </div>
            </div>
            <div className="mt-5 grid gap-5 md:grid-cols-4">
              <NumberField id="lat" label="Default latitude" step={0.0001} value={draft.latitude} onChange={(v) => set("latitude", v)} />
              <NumberField id="lng" label="Default longitude" step={0.0001} value={draft.longitude} onChange={(v) => set("longitude", v)} />
              <p className="self-end pb-2 text-xs text-slate-500 md:col-span-2">
                Used when an event location is not one of the known places (Inani, Himchari, Laboni, St. Martin&apos;s, Teknaf, Sonadia, Moheshkhali).
              </p>
            </div>
          </Section>
        </>
      )}

      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <Bot size={18} className="text-slate-400" aria-hidden="true" />
          <h2 className="text-base font-semibold text-slate-900">AI activity</h2>
          <span className="text-sm text-slate-500">· what the agent suggested and what people decided</span>
        </div>
        <AiActivityLog />
      </section>

      {dirty && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 px-4 py-3 shadow-lg backdrop-blur md:left-[var(--sidebar-width,16rem)]">
          <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
            <p className="text-sm text-slate-600">You have unsaved changes.</p>
            <div className="flex gap-2">
              <Button variant="ghost" onClick={() => settings && setDraft(toDraft(settings))} disabled={save.isPending}>
                Discard
              </Button>
              <Button onClick={submit} disabled={save.isPending} className="gap-2 rounded-xl">
                <Save size={16} aria-hidden="true" /> {save.isPending ? "Saving…" : "Save changes"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
