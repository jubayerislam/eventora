import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fetchForecast, FetchLike, resolvePlace } from "../openMeteo.js";

const T = 1_798_156_800; // seconds
const marineBody = { hourly: { time: [T, T + 3600], wave_height: [1.2, null] } };
const weatherBody = {
    hourly: {
        time: [T, T + 3600],
        wind_speed_10m: [20, 50],
        wind_gusts_10m: [30, 70],
        precipitation_probability: [10, 80],
        precipitation: [0, 9],
        weather_code: [3, 95],
    },
};
const res = (body: unknown, ok = true, status = 200) => Promise.resolve({ ok, status, json: () => Promise.resolve(body) });

const networkGuard = vi.fn(() => {
    throw new Error("network access is disabled in tests");
});
beforeEach(() => vi.stubGlobal("fetch", networkGuard));
afterEach(() => {
    vi.unstubAllGlobals();
    expect(networkGuard).not.toHaveBeenCalled();
});

describe("fetchForecast (mocked fetch)", () => {
    it("merges marine and weather hours", async () => {
        const fetchImpl = vi.fn<FetchLike>((url) => (url.includes("marine") ? res(marineBody) : res(weatherBody)));
        const f = await fetchForecast({ latitude: 21.2, longitude: 92 }, 3, fetchImpl);
        expect(fetchImpl).toHaveBeenCalledTimes(2);
        expect(fetchImpl.mock.calls[0]![0]).toContain("hourly=wave_height");
        expect(fetchImpl.mock.calls[1]![0]).toContain("wind_speed_unit=kmh");
        expect(f.wave_available).toBe(true);
        expect(f.points).toEqual([
            { t: T * 1000, wave_m: 1.2, wind_kmh: 20, gust_kmh: 30, rain_prob: 10, rain_mm: 0, code: 3 },
            { t: (T + 3600) * 1000, wave_m: null, wind_kmh: 50, gust_kmh: 70, rain_prob: 80, rain_mm: 9, code: 95 },
        ]);
    });

    it("returns the weather half when the marine API fails", async () => {
        const fetchImpl = vi.fn<FetchLike>((url) => (url.includes("marine") ? res({}, false, 502) : res(weatherBody)));
        const f = await fetchForecast({ latitude: 21.2, longitude: 92 }, 3, fetchImpl);
        expect(f).toMatchObject({ wave_available: false, weather_available: true });
        expect(f.partial_error).toContain("HTTP 502");
    });

    it("throws when both fail (timeout / malformed body)", async () => {
        const fetchImpl = vi.fn<FetchLike>((url) => (url.includes("marine") ? Promise.reject(new Error("timeout")) : res({ nope: 1 })));
        await expect(fetchForecast({ latitude: 21.2, longitude: 92 }, 3, fetchImpl)).rejects.toThrow(/Forecast unavailable/);
    });
});

describe("resolvePlace", () => {
    it("maps known beaches and falls back to the admin's point", () => {
        expect(resolvePlace("St. Martin's Island", { latitude: 1, longitude: 2 }).key).toBe("st-martin");
        expect(resolvePlace("Inani Beach", { latitude: 1, longitude: 2 }).key).toBe("inani");
        expect(resolvePlace("Laboni Beach", { latitude: 1, longitude: 2 }).key).toBe("coxs-bazar");
        expect(resolvePlace("Somewhere", { latitude: 1, longitude: 2 })).toEqual({ key: "default", name: "Cox's Bazar", latitude: 1, longitude: 2 });
    });
});
