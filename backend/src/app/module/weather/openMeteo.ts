/**
 * B2 — Open-Meteo forecast client (free, no API key) and the known Cox's Bazar locations.
 * `fetchImpl` is injectable so tests never touch the network.
 */
import { z } from "zod";
import type { IHourPoint } from "./weatherRules.js";

export type FetchLike = (input: string, init?: { signal?: AbortSignal }) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

export interface IPlace {
    key: string;
    name: string;
    latitude: number;
    longitude: number;
}

/** Coastal points just off the beaches (the marine model has no data on land cells). */
const KNOWN_PLACES: (IPlace & { aliases: string[] })[] = [
    { key: "st-martin", name: "St. Martin's Island", latitude: 20.627, longitude: 92.323, aliases: ["st. martin", "st martin", "saint martin", "chhera", "narikel jinjira"] },
    { key: "teknaf", name: "Teknaf", latitude: 20.86, longitude: 92.29, aliases: ["teknaf", "shah porir"] },
    { key: "inani", name: "Inani", latitude: 21.22, longitude: 92.04, aliases: ["inani", "ukhia", "patuartek"] },
    { key: "himchari", name: "Himchari", latitude: 21.355, longitude: 92.02, aliases: ["himchari", "marine drive"] },
    { key: "sonadia", name: "Sonadia Island", latitude: 21.5, longitude: 91.88, aliases: ["sonadia"] },
    { key: "moheshkhali", name: "Moheshkhali", latitude: 21.55, longitude: 91.93, aliases: ["moheshkhali", "maheshkhali"] },
    { key: "coxs-bazar", name: "Cox's Bazar", latitude: 21.4272, longitude: 91.9798, aliases: ["laboni", "sugandha", "kolatoli", "cox"] },
];

/** Places visitors can pick for the public "sea today" widget, by key. */
export const findPlaceByKey = (key: string): IPlace | null => {
    const match = KNOWN_PLACES.find((p) => p.key === key);
    return match ? { key: match.key, name: match.name, latitude: match.latitude, longitude: match.longitude } : null;
};

/** Maps an event's free-text location to forecast coordinates; unknown → the admin's default point. */
export const resolvePlace = (location: string | null | undefined, fallback: { latitude: number; longitude: number }): IPlace => {
    const text = (location ?? "").toLowerCase();
    const match = text ? KNOWN_PLACES.find((p) => p.aliases.some((a) => text.includes(a))) : undefined;
    if (match) return { key: match.key, name: match.name, latitude: match.latitude, longitude: match.longitude };
    return { key: "default", name: "Cox's Bazar", latitude: fallback.latitude, longitude: fallback.longitude };
};

const numArray = z.array(z.number().nullable());
const marineSchema = z.object({ hourly: z.object({ time: z.array(z.number()), wave_height: numArray }) });
const weatherSchema = z.object({
    hourly: z.object({
        time: z.array(z.number()),
        wind_speed_10m: numArray,
        wind_gusts_10m: numArray.optional(),
        precipitation_probability: numArray.optional(),
        precipitation: numArray.optional(),
        weather_code: numArray.optional(),
    }),
});

export const MARINE_URL = "https://marine-api.open-meteo.com/v1/marine";
export const WEATHER_URL = "https://api.open-meteo.com/v1/forecast";

const getJson = async (fetchImpl: FetchLike, url: string, timeoutMs: number) => {
    const res = await fetchImpl(url, { signal: AbortSignal.timeout(timeoutMs) });
    if (!res.ok) throw new Error(`HTTP ${res.status} from ${new URL(url).hostname}`);
    return res.json();
};

export interface IForecast {
    points: IHourPoint[];
    wave_available: boolean;
    weather_available: boolean;
    /** Error of the half that failed (marine or weather), if any */
    partial_error: string | null;
}

/**
 * Hourly forecast for the next `days` days. Marine (waves) and weather (wind, rain, thunder) are fetched in
 * parallel; one of them failing still returns the other. Throws only when both fail.
 */
export const fetchForecast = async (
    place: { latitude: number; longitude: number },
    days: number,
    fetchImpl: FetchLike = fetch as unknown as FetchLike,
    timeoutMs = 10_000,
): Promise<IForecast> => {
    const common = `latitude=${place.latitude}&longitude=${place.longitude}&timeformat=unixtime&timezone=GMT&forecast_days=${days}`;
    const [marine, weather] = await Promise.allSettled([
        getJson(fetchImpl, `${MARINE_URL}?${common}&hourly=wave_height`, timeoutMs).then((j) => marineSchema.parse(j)),
        getJson(
            fetchImpl,
            `${WEATHER_URL}?${common}&wind_speed_unit=kmh&hourly=wind_speed_10m,wind_gusts_10m,precipitation_probability,precipitation,weather_code`,
            timeoutMs,
        ).then((j) => weatherSchema.parse(j)),
    ]);

    const errorText = (r: PromiseSettledResult<unknown>, what: string) =>
        r.status === "rejected" ? `${what}: ${(r.reason as Error)?.message ?? String(r.reason)}` : null;
    if (marine.status === "rejected" && weather.status === "rejected") {
        throw new Error(`Forecast unavailable (${errorText(marine, "marine")}; ${errorText(weather, "weather")})`);
    }

    const byTime = new Map<number, IHourPoint>();
    const point = (t: number) => {
        let p = byTime.get(t);
        if (!p) {
            p = { t, wave_m: null, wind_kmh: null, gust_kmh: null, rain_prob: null, rain_mm: null, code: null };
            byTime.set(t, p);
        }
        return p;
    };

    let waveAvailable = false;
    if (marine.status === "fulfilled") {
        const h = marine.value.hourly;
        h.time.forEach((sec, i) => {
            const v = h.wave_height[i] ?? null;
            point(sec * 1000).wave_m = v;
            if (v !== null) waveAvailable = true;
        });
    }
    if (weather.status === "fulfilled") {
        const h = weather.value.hourly;
        h.time.forEach((sec, i) => {
            const p = point(sec * 1000);
            p.wind_kmh = h.wind_speed_10m[i] ?? null;
            p.gust_kmh = h.wind_gusts_10m?.[i] ?? null;
            p.rain_prob = h.precipitation_probability?.[i] ?? null;
            p.rain_mm = h.precipitation?.[i] ?? null;
            p.code = h.weather_code?.[i] ?? null;
        });
    }

    return {
        points: [...byTime.values()].sort((a, b) => a.t - b.t),
        wave_available: waveAvailable,
        weather_available: weather.status === "fulfilled",
        partial_error: errorText(marine, "marine") ?? errorText(weather, "weather"),
    };
};

const todaySchema = z.object({
    current: z.object({ temperature_2m: z.number().nullable(), weather_code: z.number().nullable() }),
    daily: z.object({ sunrise: numArray, sunset: numArray }),
});

export interface ITodayExtras {
    temp_c: number | null;
    weather_code: number | null;
    sunrise: Date | null;
    sunset: Date | null;
}

/** Current temperature / sky and today's (Asia/Dhaka) sunrise and sunset. */
export const fetchTodayExtras = async (
    place: { latitude: number; longitude: number },
    fetchImpl: FetchLike = fetch as unknown as FetchLike,
    timeoutMs = 10_000,
): Promise<ITodayExtras> => {
    const url =
        `${WEATHER_URL}?latitude=${place.latitude}&longitude=${place.longitude}&timeformat=unixtime&timezone=Asia%2FDhaka` +
        `&forecast_days=1&current=temperature_2m,weather_code&daily=sunrise,sunset`;
    const body = todaySchema.parse(await getJson(fetchImpl, url, timeoutMs));
    const toDate = (sec: number | null | undefined) => (typeof sec === "number" ? new Date(sec * 1000) : null);
    return {
        temp_c: body.current.temperature_2m,
        weather_code: body.current.weather_code,
        sunrise: toDate(body.daily.sunrise[0]),
        sunset: toDate(body.daily.sunset[0]),
    };
};
