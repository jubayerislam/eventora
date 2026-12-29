/**
 * B2 — weather / sea-safety agent.
 *
 *   scheduler (every N min) / admin "refresh now" / signal change
 *     → upcoming water-event slots (next `horizon_hours`)
 *     → Open-Meteo forecast per location (WeatherSnapshot)
 *     → rules (weatherRules.ts) + manual port signal → SAFE / CAUTION / UNSAFE with reasons
 *     → SafetyAlert per slot (+ AiLog entry per assessment)
 *   owner / admin decides: cancel (existing slot cancel → bookings cancelled → 100 % refund, A6) or continue.
 *
 * The agent never cancels anything by itself (human-in-the-loop). Network failures keep the last assessment
 * and mark it stale.
 */
import status from "http-status";
import { Prisma } from "../../../generated/prisma/client.js";
import { BookingStatus, PaymentStatus, RefundStatus, Role, SafetyAlertStatus, SafetyLevel, SlotStatus } from "../../../generated/prisma/enums.js";
import { prisma } from "../../lib/prisma.js";
import AppError from "../../errorHelpers/AppError.js";
import { calculatePagination } from "../../utils/calculatePagination.js";
import { roundMoney } from "../../utils/money.js";
import { publicEventWhere } from "../event/event.service.js";
import { slotService } from "../slot/slot.service.js";
import { IAiLogEntry, writeAiLog, writeAiLogs } from "../ai/aiLog.service.js";
import { FetchLike, fetchForecast, fetchTodayExtras, findPlaceByKey, IForecast, IPlace, ITodayExtras, resolvePlace } from "./openMeteo.js";
import { customerNotice, writeSafetyMessage } from "./weatherMessage.js";
import { assessRisk, IHourPoint, IThresholds, IWindowMetrics, nextAlertStatus, summarizeWindow, TSafetyLevel } from "./weatherRules.js";
import { TListAlertsQuery, TListLogsQuery, TSetSignal, TUpdateWeatherSettings } from "./weather.validation.js";

export const WEATHER_SETTINGS_ID = "default";
const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;
/** Snapshots older than this are deleted; AiLog assessments are kept longer */
const SNAPSHOT_RETENTION_MS = 7 * DAY_MS;
const ASSESS_LOG_RETENTION_MS = 90 * DAY_MS;
/** UNSAFE alerts nobody decided on are flagged for admins this long before the start */
export const ADMIN_ESCALATION_MS = 6 * HOUR_MS;
const ACTIVE_BOOKING_STATUSES = [BookingStatus.PENDING, BookingStatus.PAYMENT_SUBMITTED, BookingStatus.CONFIRMED];

export interface IWeatherActor {
    id: string;
    role: Role;
}

/* --------------------------------- Settings -------------------------------- */

export const getWeatherSettings = async () => {
    const existing = await prisma.weatherSettings.findUnique({ where: { id: WEATHER_SETTINGS_ID } });
    if (existing) return existing;
    return prisma.weatherSettings.upsert({ where: { id: WEATHER_SETTINGS_ID }, create: { id: WEATHER_SETTINGS_ID }, update: {} });
};

type WeatherSettingsRow = Awaited<ReturnType<typeof getWeatherSettings>>;

export const thresholdsOf = (s: WeatherSettingsRow): IThresholds => ({
    wave_caution_m: s.wave_caution_m,
    wave_unsafe_m: s.wave_unsafe_m,
    wind_caution_kmh: s.wind_caution_kmh,
    wind_unsafe_kmh: s.wind_unsafe_kmh,
    gust_caution_kmh: s.gust_caution_kmh,
    rain_prob_caution: s.rain_prob_caution,
    rain_mm_caution: s.rain_mm_caution,
    signal_unsafe_level: s.signal_unsafe_level,
});

const getAdminSettings = async () => {
    const settings = await getWeatherSettings();
    const now = new Date();
    const upcoming = { slot: { status: SlotStatus.OPEN, start_at: { gt: now } } };
    const [unsafe, caution, tracked] = await Promise.all([
        prisma.safetyAlert.count({ where: { ...upcoming, level: SafetyLevel.UNSAFE, status: SafetyAlertStatus.OPEN } }),
        prisma.safetyAlert.count({ where: { ...upcoming, level: SafetyLevel.CAUTION, status: SafetyAlertStatus.OPEN } }),
        prisma.safetyAlert.count({ where: upcoming }),
    ]);
    return { ...settings, stats: { open_unsafe: unsafe, open_caution: caution, tracked_slots: tracked } };
};

const updateSettings = async (userId: string, payload: TUpdateWeatherSettings) => {
    const current = await getWeatherSettings();
    const merged = {
        wave_caution_m: payload.wave_caution_m ?? current.wave_caution_m,
        wave_unsafe_m: payload.wave_unsafe_m ?? current.wave_unsafe_m,
        wind_caution_kmh: payload.wind_caution_kmh ?? current.wind_caution_kmh,
        wind_unsafe_kmh: payload.wind_unsafe_kmh ?? current.wind_unsafe_kmh,
    };
    if (merged.wave_unsafe_m < merged.wave_caution_m) throw new AppError(status.BAD_REQUEST, "The unsafe wave height must be at least the caution height");
    if (merged.wind_unsafe_kmh < merged.wind_caution_kmh) throw new AppError(status.BAD_REQUEST, "The unsafe wind speed must be at least the caution speed");

    const data: Prisma.WeatherSettingsUpdateInput = { updated_by: userId };
    for (const [key, value] of Object.entries(payload)) {
        if (value !== undefined) (data as Record<string, unknown>)[key] = value;
    }
    if (payload.water_keywords) data.water_keywords = [...new Set(payload.water_keywords.filter(Boolean))];
    const updated = await prisma.weatherSettings.update({ where: { id: WEATHER_SETTINGS_ID }, data });
    await writeAiLog({ agent: "weather", action: "update_settings", provider: "human", actor_id: userId, input: payload });
    return updated;
};

/** Admin sets the Bangladesh port signal (0 = none). The slots are re-assessed right away. */
const setSignal = async (userId: string, payload: TSetSignal, fetchImpl?: FetchLike) => {
    await getWeatherSettings();
    const previous = await prisma.weatherSettings.findUniqueOrThrow({ where: { id: WEATHER_SETTINGS_ID }, select: { signal_level: true } });
    const settings = await prisma.weatherSettings.update({
        where: { id: WEATHER_SETTINGS_ID },
        data: {
            signal_level: payload.level,
            signal_note: payload.note || null,
            signal_updated_by: userId,
            signal_updated_at: new Date(),
        },
    });
    await writeAiLog({
        agent: "weather",
        action: "set_signal",
        provider: "human",
        actor_id: userId,
        input: { from: previous.signal_level, to: payload.level, note: payload.note ?? null },
    });
    const run = await runAssessment({ trigger: "signal", actorId: userId, fetchImpl });
    return { signal_level: settings.signal_level, signal_note: settings.signal_note, signal_updated_at: settings.signal_updated_at, run };
};

/* ------------------------------- Assessment -------------------------------- */

/** Active bookings + what a full refund would cost, per slot. */
const bookingStatsBySlot = async (slotIds: string[]) => {
    const stats = new Map<string, { active_bookings: number; seats: number; refund_total: number }>();
    for (const id of slotIds) stats.set(id, { active_bookings: 0, seats: 0, refund_total: 0 });
    if (slotIds.length === 0) return stats;
    const rows = await prisma.booking.findMany({
        where: { slot_id: { in: slotIds }, status: { in: ACTIVE_BOOKING_STATUSES } },
        select: { slot_id: true, status: true, payment_status: true, total_amount: true, seats: true },
    });
    for (const b of rows) {
        const s = stats.get(b.slot_id)!;
        s.active_bookings++;
        s.seats += b.seats;
        if (b.payment_status === PaymentStatus.PAID || b.status === BookingStatus.PAYMENT_SUBMITTED) {
            s.refund_total = roundMoney(s.refund_total + b.total_amount);
        }
    }
    return stats;
};

const waterEventWhere = (settings: WeatherSettingsRow): Prisma.EventWhereInput | null => {
    if (settings.assess_all_events) return publicEventWhere;
    const keywords = settings.water_keywords.map((k) => k.trim()).filter(Boolean);
    if (keywords.length === 0) return null;
    return {
        AND: [
            publicEventWhere,
            {
                OR: keywords.flatMap((k) => [
                    { title: { contains: k, mode: "insensitive" as const } },
                    { description: { contains: k, mode: "insensitive" as const } },
                    { location: { contains: k, mode: "insensitive" as const } },
                ]),
            },
        ],
    };
};

export interface IRunResult {
    trigger: "schedule" | "manual" | "signal";
    ran_at: Date;
    assessed: number;
    levels: Record<TSafetyLevel, number>;
    stale: number;
    signal_level: number;
    locations: { key: string; name: string; ok: boolean; error: string | null; used_fallback: boolean }[];
}

export interface IRunOptions {
    trigger: IRunResult["trigger"];
    actorId?: string | undefined;
    fetchImpl?: FetchLike | undefined;
    now?: Date;
}

let running: Promise<IRunResult> | null = null;

/**
 * Runs one assessment. Scheduled runs join a run already in progress; manual / signal runs wait for it and
 * start a fresh one (so a new signal is always applied).
 */
export const runAssessment = async (opts: IRunOptions): Promise<IRunResult> => {
    if (running) {
        if (opts.trigger === "schedule") return running;
        await running.catch(() => undefined);
    }
    const current = doRun(opts).finally(() => {
        if (running === current) running = null;
    });
    running = current;
    return current;
};

const toMetrics = (value: unknown): IWindowMetrics | null => {
    if (!value || typeof value !== "object") return null;
    const m = value as IWindowMetrics;
    return typeof m.hours === "number" ? m : null;
};

const doRun = async (opts: IRunOptions): Promise<IRunResult> => {
    const now = opts.now ?? new Date();
    const settings = await getWeatherSettings();
    const thresholds = thresholdsOf(settings);
    const horizonEnd = new Date(now.getTime() + settings.horizon_hours * HOUR_MS);
    const eventWhere = waterEventWhere(settings);

    const slots = eventWhere
        ? await prisma.eventSlot.findMany({
              where: { status: SlotStatus.OPEN, start_at: { gt: now, lte: horizonEnd }, event: eventWhere },
              select: {
                  id: true,
                  start_at: true,
                  end_at: true,
                  event_id: true,
                  event: { select: { title: true, location: true } },
                  safety_alert: { select: { status: true, decided_level: true, metrics: true, snapshot_id: true, forecast_at: true } },
              },
              orderBy: { start_at: "asc" },
              take: 2000,
          })
        : [];

    const stats = await bookingStatsBySlot(slots.map((s) => s.id));
    const fallbackPoint = { latitude: settings.latitude, longitude: settings.longitude };
    const groups = new Map<string, { place: IPlace; slots: typeof slots }>();
    for (const slot of slots) {
        const place = resolvePlace(slot.event.location, fallbackPoint);
        const group = groups.get(place.key) ?? { place, slots: [] };
        group.slots.push(slot);
        groups.set(place.key, group);
    }

    const days = Math.min(7, Math.ceil((horizonEnd.getTime() - now.getTime()) / DAY_MS) + 1);
    const logs: IAiLogEntry[] = [];
    const result: IRunResult = {
        trigger: opts.trigger,
        ran_at: now,
        assessed: 0,
        levels: { SAFE: 0, CAUTION: 0, UNSAFE: 0 },
        stale: 0,
        signal_level: settings.signal_level,
        locations: [],
    };

    for (const { place, slots: groupSlots } of groups.values()) {
        let forecast: IForecast | null = null;
        let snapshot: { id: string; fetched_at: Date; points: IHourPoint[] } | null = null;
        let fetchError: string | null = null;
        const fetchStarted = Date.now();
        try {
            forecast = await fetchForecast(place, days, opts.fetchImpl);
            const created = await prisma.weatherSnapshot.create({
                data: {
                    location_key: place.key,
                    latitude: place.latitude,
                    longitude: place.longitude,
                    fetched_at: now,
                    hourly: forecast.points as unknown as Prisma.InputJsonValue,
                    wave_available: forecast.wave_available,
                    weather_available: forecast.weather_available,
                },
                select: { id: true, fetched_at: true },
            });
            snapshot = { ...created, points: forecast.points };
        } catch (error) {
            fetchError = (error as Error)?.message ?? String(error);
        }
        logs.push({
            agent: "weather",
            action: "fetch_forecast",
            provider: "open-meteo",
            ref_type: "location",
            ref_id: place.key,
            input: { latitude: place.latitude, longitude: place.longitude, days },
            output: forecast
                ? { hours: forecast.points.length, wave_available: forecast.wave_available, weather_available: forecast.weather_available, partial_error: forecast.partial_error }
                : null,
            success: !fetchError,
            error: fetchError,
            duration_ms: Date.now() - fetchStarted,
            actor_id: opts.actorId ?? null,
        });

        // Network failure → the last good snapshot of this location (stale)
        let fallback: { id: string; fetched_at: Date; points: IHourPoint[] } | null = null;
        if (fetchError) {
            const last = await prisma.weatherSnapshot.findFirst({
                where: { location_key: place.key },
                orderBy: { fetched_at: "desc" },
                select: { id: true, fetched_at: true, hourly: true },
            });
            if (last) fallback = { id: last.id, fetched_at: last.fetched_at, points: (last.hourly ?? []) as unknown as IHourPoint[] };
        }
        result.locations.push({ key: place.key, name: place.name, ok: !fetchError, error: fetchError, used_fallback: Boolean(fallback) });

        for (const slot of groupSlots) {
            const started = Date.now();
            const existing = slot.safety_alert;
            let metrics: IWindowMetrics | null;
            let snapshotId: string | null = null;
            let forecastAt: Date | null = null;
            let stale = false;
            let staleReason: string | null = null;

            if (snapshot) {
                metrics = summarizeWindow(snapshot.points, slot.start_at, slot.end_at);
                snapshotId = snapshot.id;
                forecastAt = snapshot.fetched_at;
            } else {
                stale = true;
                staleReason = `Forecast refresh failed: ${fetchError}`;
                metrics = fallback ? summarizeWindow(fallback.points, slot.start_at, slot.end_at) : null;
                if (metrics && fallback) {
                    snapshotId = fallback.id;
                    forecastAt = fallback.fetched_at;
                } else if (existing) {
                    // keep the last assessment's data
                    metrics = toMetrics(existing.metrics);
                    snapshotId = existing.snapshot_id;
                    forecastAt = existing.forecast_at;
                }
            }

            const assessment = assessRisk(metrics, settings.signal_level, thresholds);
            const slotStats = stats.get(slot.id)!;
            const { message, log: messageLog } = await writeSafetyMessage({
                level: assessment.level,
                event_title: slot.event.title,
                slot_start: slot.start_at,
                location_name: place.name,
                reasons: assessment.reasons,
                active_bookings: slotStats.active_bookings,
                refund_total: slotStats.refund_total,
                stale,
            });
            if (messageLog) logs.push({ ...messageLog, ref_type: "slot", ref_id: slot.id });

            const nextStatus = nextAlertStatus(existing ? { status: existing.status, decided_level: existing.decided_level } : null, assessment.level);
            const fields = {
                event_id: slot.event_id,
                level: assessment.level,
                reasons: assessment.reasons.map((r) => r.en),
                reasons_bn: assessment.reasons.map((r) => r.bn),
                message_en: message.en,
                message_bn: message.bn,
                metrics: metrics ? (metrics as unknown as Prisma.InputJsonValue) : Prisma.DbNull,
                signal_level: settings.signal_level,
                location_key: place.key,
                location_name: place.name,
                snapshot_id: snapshotId,
                forecast_at: forecastAt,
                assessed_at: now,
                stale,
                stale_reason: staleReason,
                status: nextStatus,
            };
            await prisma.safetyAlert.upsert({
                where: { slot_id: slot.id },
                create: { slot_id: slot.id, ...fields },
                update: nextStatus === "OPEN" && existing?.status === "IGNORED" ? { ...fields, decided_by: null, decided_at: null, decided_level: null } : fields,
            });

            result.assessed++;
            result.levels[assessment.level]++;
            if (stale) result.stale++;
            logs.push({
                agent: "weather",
                action: "assess_slot",
                provider: "rules",
                ref_type: "slot",
                ref_id: slot.id,
                input: { event: slot.event.title, start_at: slot.start_at, location: place.key, metrics, signal_level: settings.signal_level, thresholds, stale },
                output: { level: assessment.level, reasons: assessment.reasons.map((r) => r.en), signal_override: assessment.signal_override, message_provider: message.provider },
                duration_ms: Date.now() - started,
                actor_id: opts.actorId ?? null,
            });
        }
    }

    const failed = result.locations.filter((l) => !l.ok);
    logs.push({
        agent: "weather",
        action: "run",
        provider: "rules",
        input: { trigger: opts.trigger, horizon_hours: settings.horizon_hours, signal_level: settings.signal_level },
        output: { assessed: result.assessed, levels: result.levels, stale: result.stale, locations: result.locations.length },
        success: failed.length === 0,
        error: failed.length ? failed.map((l) => `${l.key}: ${l.error}`).join("; ") : null,
        actor_id: opts.actorId ?? null,
    });
    await writeAiLogs(logs);

    await prisma.weatherSettings.update({
        where: { id: WEATHER_SETTINGS_ID },
        data: {
            last_run_at: now,
            last_run_ok: failed.length === 0,
            last_run_error: failed.length ? failed.map((l) => `${l.name}: ${l.error}`).join("; ").slice(0, 1000) : null,
        },
    });
    await Promise.all([
        prisma.weatherSnapshot.deleteMany({ where: { fetched_at: { lt: new Date(now.getTime() - SNAPSHOT_RETENTION_MS) } } }),
        prisma.aiLog.deleteMany({ where: { agent: "weather", action: "assess_slot", createdAt: { lt: new Date(now.getTime() - ASSESS_LOG_RETENTION_MS) } } }),
    ]).catch((error) => console.error("[weather] cleanup failed:", (error as Error)?.message ?? error));

    return result;
};

/** Scheduler tick: runs when enabled and the configured interval has passed since the last run. */
export const runScheduledAssessment = async (now = new Date()) => {
    const settings = await getWeatherSettings();
    if (!settings.enabled) return null;
    if (settings.last_run_at && now.getTime() - settings.last_run_at.getTime() < settings.interval_minutes * MINUTE_MS) return null;
    return runAssessment({ trigger: "schedule", now });
};

/* ------------------------------ Alerts (owner) ------------------------------ */

const alertSelect = {
    id: true,
    slot_id: true,
    event_id: true,
    level: true,
    reasons: true,
    reasons_bn: true,
    message_en: true,
    message_bn: true,
    metrics: true,
    signal_level: true,
    location_key: true,
    location_name: true,
    forecast_at: true,
    assessed_at: true,
    stale: true,
    stale_reason: true,
    status: true,
    decided_by: true,
    decided_at: true,
    decided_level: true,
    decision_note: true,
    slot: { select: { id: true, start_at: true, end_at: true, status: true, capacity: true, remaining_seats: true } },
    event: { select: { id: true, title: true, location: true, owner: { select: { user_id: true, name: true, business_name: true } } } },
} satisfies Prisma.SafetyAlertSelect;

const isStale = (alert: { stale: boolean; assessed_at: Date }, staleAfterMinutes: number, now: Date) =>
    alert.stale || now.getTime() - alert.assessed_at.getTime() > staleAfterMinutes * MINUTE_MS;

/** GET /weather/alerts — OWNER: own events · ADMIN: all. Upcoming slots, CAUTION/UNSAFE by default. */
const listAlerts = async (actor: IWeatherActor, query: TListAlertsQuery) => {
    const { page, limit, skip } = calculatePagination({ page: query.page, limit: query.limit });
    const settings = await getWeatherSettings();
    const now = new Date();
    const and: Prisma.SafetyAlertWhereInput[] = [{ slot: { start_at: { gt: now } } }];
    if (query.level) and.push({ level: query.level });
    else if (!query.include_safe) and.push({ level: { in: [SafetyLevel.CAUTION, SafetyLevel.UNSAFE] } });
    and.push(query.status ? { status: query.status } : { status: { not: SafetyAlertStatus.CANCELLED } });
    if (query.event_id) and.push({ event_id: query.event_id });
    if (actor.role === Role.OWNER) and.push({ event: { owner: { user_id: actor.id } } });
    const where: Prisma.SafetyAlertWhereInput = { AND: and };

    const ownerScope: Prisma.SafetyAlertWhereInput = actor.role === Role.OWNER ? { event: { owner: { user_id: actor.id } } } : {};
    const openUpcoming = { ...ownerScope, status: SafetyAlertStatus.OPEN, slot: { status: SlotStatus.OPEN, start_at: { gt: now } } };
    const [rows, total, unsafe, caution] = await Promise.all([
        prisma.safetyAlert.findMany({ where, select: alertSelect, orderBy: [{ level: "desc" }, { slot: { start_at: "asc" } }], skip, take: limit }),
        prisma.safetyAlert.count({ where }),
        prisma.safetyAlert.count({ where: { ...openUpcoming, level: SafetyLevel.UNSAFE } }),
        prisma.safetyAlert.count({ where: { ...openUpcoming, level: SafetyLevel.CAUTION } }),
    ]);
    const stats = await bookingStatsBySlot(rows.map((r) => r.slot_id));

    const data = rows.map((row) => {
        const { user_id: ownerUserId, ...owner } = row.event.owner;
        const slotOpen = row.slot.status === SlotStatus.OPEN;
        return {
            ...row,
            event: { ...row.event, owner },
            stale: isStale(row, settings.stale_after_minutes, now),
            ...stats.get(row.slot_id)!,
            can_decide: slotOpen && row.status !== SafetyAlertStatus.CANCELLED && (actor.role === Role.ADMIN || ownerUserId === actor.id),
            needs_admin_attention:
                row.level === SafetyLevel.UNSAFE &&
                row.status === SafetyAlertStatus.OPEN &&
                slotOpen &&
                row.slot.start_at.getTime() - now.getTime() <= ADMIN_ESCALATION_MS,
        };
    });

    return {
        meta: { page, limit, total },
        data,
        summary: {
            open_unsafe: unsafe,
            open_caution: caution,
            signal_level: settings.signal_level,
            signal_unsafe_level: settings.signal_unsafe_level,
            signal_note: settings.signal_note,
            last_run_at: settings.last_run_at,
            last_run_ok: settings.last_run_ok,
        },
    };
};

/** Alert the actor may decide on (owner of the event or admin). */
const getDecidableAlert = async (alertId: string, actor: IWeatherActor) => {
    const alert = await prisma.safetyAlert.findUnique({
        where: { id: alertId },
        select: {
            id: true,
            slot_id: true,
            level: true,
            status: true,
            slot: { select: { status: true, start_at: true } },
            event: { select: { title: true, owner: { select: { user_id: true } } } },
        },
    });
    if (!alert) throw new AppError(status.NOT_FOUND, "Safety alert not found");
    if (actor.role !== Role.ADMIN && alert.event.owner.user_id !== actor.id) {
        throw new AppError(status.FORBIDDEN, "You can only decide on alerts for your own events");
    }
    if (alert.status === SafetyAlertStatus.CANCELLED || alert.slot.status === SlotStatus.CANCELLED) {
        throw new AppError(status.CONFLICT, "This slot is already cancelled");
    }
    if (alert.slot.start_at.getTime() <= Date.now()) throw new AppError(status.BAD_REQUEST, "This slot has already started");
    return alert;
};

/**
 * POST /weather/alerts/:id/cancel — the owner/admin accepts the suggestion: the slot is cancelled with the
 * existing slot cancel (every active booking cancelled, 100 % refund: Stripe automatically, QR payments as
 * "refund due" for the receiver to send).
 */
const cancelFromAlert = async (alertId: string, actor: IWeatherActor, note?: string) => {
    const alert = await getDecidableAlert(alertId, actor);
    const decidedAt = new Date();
    const result = await slotService.cancelSlot(alert.slot_id, actor);

    if (!result.deleted) {
        await prisma.safetyAlert.update({
            where: { id: alert.id },
            data: { status: SafetyAlertStatus.CANCELLED, decided_by: actor.id, decided_at: decidedAt, decided_level: alert.level, decision_note: note || null },
        });
    }

    const refunded = await prisma.booking.findMany({
        where: { slot_id: alert.slot_id, status: BookingStatus.CANCELLED, cancelled_at: { gte: decidedAt } },
        select: { refund_amount: true, refund_percent: true, refund_status: true, payment_status: true },
    });
    const refunds = {
        bookings: refunded.length,
        refund_total: roundMoney(refunded.reduce((sum, b) => sum + (b.refund_amount ?? 0), 0)),
        all_full_refund: refunded.every((b) => (b.refund_amount ?? 0) === 0 || b.refund_percent === 100),
        /** QR payments: to be sent back by the receiver (Refunds page) */
        manual_refunds_due: refunded.filter((b) => b.refund_status === RefundStatus.PENDING).length,
    };

    await writeAiLog({
        agent: "weather",
        action: "decision",
        provider: "human",
        ref_type: "slot",
        ref_id: alert.slot_id,
        actor_id: actor.id,
        input: { alert_id: alert.id, suggested_level: alert.level, decision: "CANCEL", note: note ?? null, role: actor.role },
        output: { ...result, refunds },
    });

    return { alert_id: alert.id, event_title: alert.event.title, ...result, refunds };
};

/** POST /weather/alerts/:id/ignore — continue as planned (re-opens if the risk gets worse). */
const ignoreAlert = async (alertId: string, actor: IWeatherActor, note?: string) => {
    const alert = await getDecidableAlert(alertId, actor);
    const updated = await prisma.safetyAlert.update({
        where: { id: alert.id },
        data: { status: SafetyAlertStatus.IGNORED, decided_by: actor.id, decided_at: new Date(), decided_level: alert.level, decision_note: note || null },
        select: { id: true, status: true, level: true, decided_at: true, decided_level: true },
    });
    await writeAiLog({
        agent: "weather",
        action: "decision",
        provider: "human",
        ref_type: "slot",
        ref_id: alert.slot_id,
        actor_id: actor.id,
        input: { alert_id: alert.id, suggested_level: alert.level, decision: "CONTINUE", note: note ?? null, role: actor.role },
    });
    return updated;
};

/* ------------------------------- Public view -------------------------------- */

/** GET /weather/event/:eventId — safety badges for the upcoming slots of a public event. */
const getEventSafety = async (eventId: string) => {
    const event = await prisma.event.findFirst({ where: { AND: [{ id: eventId }, publicEventWhere] }, select: { id: true } });
    if (!event) throw new AppError(status.NOT_FOUND, "Event not found");
    const settings = await getWeatherSettings();
    const now = new Date();
    const alerts = await prisma.safetyAlert.findMany({
        where: { event_id: eventId, slot: { status: SlotStatus.OPEN, start_at: { gt: now } } },
        select: { slot_id: true, level: true, reasons: true, reasons_bn: true, stale: true, assessed_at: true, slot: { select: { start_at: true, end_at: true } } },
        orderBy: { slot: { start_at: "asc" } },
        take: 500,
    });
    const slots = alerts.map((a) => ({
        slot_id: a.slot_id,
        start_at: a.slot.start_at,
        end_at: a.slot.end_at,
        level: a.level,
        reasons: a.reasons,
        reasons_bn: a.reasons_bn,
        stale: isStale(a, settings.stale_after_minutes, now),
        assessed_at: a.assessed_at,
        notice: customerNotice(a.level),
    }));
    const risky = slots.filter((s) => s.level !== SafetyLevel.SAFE);
    return {
        event_id: eventId,
        signal_level: settings.signal_level,
        signal_in_force: settings.signal_level >= settings.signal_unsafe_level,
        worst_level: risky.some((s) => s.level === SafetyLevel.UNSAFE) ? SafetyLevel.UNSAFE : risky.length ? SafetyLevel.CAUTION : slots.length ? SafetyLevel.SAFE : null,
        risky_slots: risky.length,
        slots,
    };
};

const SEA_TODAY_TTL_MS = 30 * MINUTE_MS;
/** When the provider is down, the last answer is shown for at most this long */
const SEA_TODAY_MAX_STALE_MS = 2 * HOUR_MS;
/** "Right now" looks this many hours ahead for the safety level */
const SEA_TODAY_WINDOW_MS = 3 * HOUR_MS;
const NO_EXTRAS: ITodayExtras = { temp_c: null, weather_code: null, sunrise: null, sunset: null };

interface ISeaForecast {
    at: number;
    forecast: IForecast;
    extras: ITodayExtras;
}
const seaTodayCache = new Map<string, ISeaForecast>();
const seaTodayInFlight = new Map<string, Promise<ISeaForecast>>();

/** Test helper */
export const clearSeaTodayCache = () => {
    seaTodayCache.clear();
    seaTodayInFlight.clear();
};

const loadSeaForecast = async (place: IPlace, now: Date, fetchImpl?: FetchLike): Promise<ISeaForecast> => {
    const cached = seaTodayCache.get(place.key);
    if (cached && now.getTime() - cached.at < SEA_TODAY_TTL_MS) return cached;
    let pending = seaTodayInFlight.get(place.key);
    if (!pending) {
        pending = Promise.all([fetchForecast(place, 2, fetchImpl), fetchTodayExtras(place, fetchImpl).catch(() => NO_EXTRAS)])
            .then(([forecast, extras]) => {
                const entry = { at: now.getTime(), forecast, extras };
                seaTodayCache.set(place.key, entry);
                return entry;
            })
            .finally(() => seaTodayInFlight.delete(place.key));
        seaTodayInFlight.set(place.key, pending);
    }
    try {
        return await pending;
    } catch {
        if (cached && now.getTime() - cached.at < SEA_TODAY_MAX_STALE_MS) return cached;
        throw new AppError(status.SERVICE_UNAVAILABLE, "Sea conditions are not available right now");
    }
};

/**
 * GET /weather/today?place= — sea conditions for the home and destination pages. Uses the same thresholds and
 * port signal as the safety agent. Forecasts are cached per place, so visitors never hit the provider directly.
 */
const getSeaToday = async (placeKey: string, now = new Date(), fetchImpl?: FetchLike) => {
    const place = findPlaceByKey(placeKey);
    if (!place) throw new AppError(status.NOT_FOUND, "Unknown place");
    const [settings, sea] = await Promise.all([getWeatherSettings(), loadSeaForecast(place, now, fetchImpl)]);
    const { points } = sea.forecast;
    const current = points.find((p) => p.t <= now.getTime() && p.t + HOUR_MS > now.getTime()) ?? null;
    const metrics = summarizeWindow(points, now, new Date(now.getTime() + SEA_TODAY_WINDOW_MS));
    const risk = assessRisk(metrics, settings.signal_level, thresholdsOf(settings));
    // Without waves AND wind a "safe" verdict would be a guess
    const known = risk.level !== "SAFE" || (metrics !== null && metrics.wave_m !== null && metrics.wind_kmh !== null);
    return {
        place: { key: place.key, name: place.name },
        temp_c: sea.extras.temp_c,
        weather_code: sea.extras.weather_code,
        sunrise: sea.extras.sunrise,
        sunset: sea.extras.sunset,
        wave_m: current?.wave_m ?? null,
        wind_kmh: current?.wind_kmh ?? null,
        rain_prob: current?.rain_prob ?? null,
        level: known ? risk.level : null,
        reasons: risk.reasons.map((r) => r.en),
        reasons_bn: risk.reasons.map((r) => r.bn),
        signal_level: settings.signal_level,
        updated_at: new Date(sea.at),
    };
};

/* --------------------------------- AI logs ---------------------------------- */

const listLogs = async (query: TListLogsQuery) => {
    const { page, limit, skip } = calculatePagination({ page: query.page, limit: query.limit });
    const where: Prisma.AiLogWhereInput = {
        agent: "weather",
        ...(query.action ? { action: query.action } : {}),
        ...(query.success ? { success: query.success === "true" } : {}),
    };
    const [rows, total] = await Promise.all([
        prisma.aiLog.findMany({ where, orderBy: { createdAt: "desc" }, skip, take: limit }),
        prisma.aiLog.count({ where }),
    ]);
    const actorIds = [...new Set(rows.map((r) => r.actor_id).filter((id): id is string => Boolean(id)))];
    const users = actorIds.length ? await prisma.user.findMany({ where: { id: { in: actorIds } }, select: { id: true, name: true, role: true } }) : [];
    const byId = new Map(users.map((u) => [u.id, u]));
    return {
        meta: { page, limit, total },
        data: rows.map((r) => ({ ...r, actor: r.actor_id ? (byId.get(r.actor_id) ?? null) : null })),
    };
};

export const weatherService = {
    getAdminSettings,
    updateSettings,
    setSignal,
    runAssessment,
    runScheduledAssessment,
    listAlerts,
    cancelFromAlert,
    ignoreAlert,
    getEventSafety,
    getSeaToday,
    listLogs,
};
