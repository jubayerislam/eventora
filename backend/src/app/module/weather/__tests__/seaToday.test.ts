import { beforeEach, describe, expect, it, vi } from "vitest";
import type { FetchLike } from "../openMeteo.js";

const settings = {
    wave_caution_m: 1.5, wave_unsafe_m: 2.5, wind_caution_kmh: 30, wind_unsafe_kmh: 45, gust_caution_kmh: 50,
    rain_prob_caution: 60, rain_mm_caution: 7.5, signal_unsafe_level: 3, signal_level: 0,
};
const findUnique = vi.hoisted(() => vi.fn());
vi.mock("../../../lib/prisma.js", () => ({ prisma: { weatherSettings: { findUnique } } }));
vi.mock("../../event/event.service.js", () => ({ publicEventWhere: {} }));
vi.mock("../../slot/slot.service.js", () => ({ slotService: {} }));

const { weatherService, clearSeaTodayCache } = await import("../weather.service.js");

const T = 1_798_156_800;
const NOW = new Date((T + 600) * 1000);
const later = (min: number) => new Date(NOW.getTime() + min * 60_000);
const res = (body: unknown) => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(body) });
const api = (wave: number | null) =>
    vi.fn<FetchLike>((url) => {
        if (url.includes("marine")) return res({ hourly: { time: [T, T + 3600], wave_height: [wave, wave] } });
        if (url.includes("daily=")) return res({ current: { temperature_2m: 27.4, weather_code: 1 }, daily: { sunrise: [T], sunset: [T + 40_000] } });
        return res({ hourly: { time: [T, T + 3600], wind_speed_10m: [12, 14] } });
    });
const down: FetchLike = () => Promise.reject(new Error("offline"));

beforeEach(() => {
    clearSeaTodayCache();
    findUnique.mockResolvedValue(settings);
});

describe("getSeaToday", () => {
    it("returns current values and a level, and caches the forecast", async () => {
        const f = api(0.8);
        const a = await weatherService.getSeaToday("inani", NOW, f);
        expect(a).toMatchObject({ temp_c: 27.4, wave_m: 0.8, wind_kmh: 12, level: "SAFE", place: { key: "inani" } });
        expect(a.sunset).toEqual(new Date((T + 40_000) * 1000));
        await weatherService.getSeaToday("inani", later(5), f);
        expect(f).toHaveBeenCalledTimes(3);
    });
    it("applies the port signal at once, even with a cached forecast", async () => {
        const f = api(0.8);
        await weatherService.getSeaToday("inani", NOW, f);
        findUnique.mockResolvedValue({ ...settings, signal_level: 4 });
        expect((await weatherService.getSeaToday("inani", NOW, f)).level).toBe("UNSAFE");
    });
    it("never claims SAFE without a wave forecast", async () => {
        expect((await weatherService.getSeaToday("inani", NOW, api(null))).level).toBeNull();
    });
    it("serves recent data when the provider is down, then 503", async () => {
        await weatherService.getSeaToday("inani", NOW, api(1));
        expect((await weatherService.getSeaToday("inani", later(45), down)).updated_at).toEqual(NOW);
        await expect(weatherService.getSeaToday("inani", later(180), down)).rejects.toMatchObject({ statusCode: 503 });
    });
    it("rejects unknown places", async () => {
        await expect(weatherService.getSeaToday("paris", NOW, down)).rejects.toMatchObject({ statusCode: 404 });
    });
});
