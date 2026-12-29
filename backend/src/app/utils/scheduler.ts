import { CronJob } from "cron";
import { bookingService } from "../module/booking/booking.service.js";
import { weatherService } from "../module/weather/weather.service.js";
import { notify } from "../module/notification/notification.events.js";
import { retryFailedDeliveries } from "../module/notification/notification.dispatcher.js";
import { recommendationService } from "../module/recommendation/recommendation.service.js";
import { riskService } from "../module/risk/risk.service.js";
import { insightsService } from "../module/insights/insights.service.js";

/**
 * In-process scheduler for long-running servers (not used on Vercel, which calls
 * GET /api/v1/booking/cron/release-expired instead). QR payment holds are short (30 min by default),
 * so expired holds are released every minute; finished bookings are completed every 15 minutes.
 * B2: every 5 minutes the sea-safety agent checks whether its admin-configured interval has passed and, if so,
 * re-assesses the upcoming water-event slots (network failures keep the last assessment, marked stale).
 * Disable with INTERNAL_CRON=false (e.g. when several instances share one database and an external cron runs).
 */
export const startScheduler = () => {
    if (process.env.VERCEL || process.env.INTERNAL_CRON === "false") return [];

    let releasing = false;
    const release = CronJob.from({
        cronTime: "0 * * * * *",
        start: true,
        onTick: async () => {
            if (releasing) return;
            releasing = true;
            try {
                const result = await bookingService.releaseExpiredBookings();
                if (result.released > 0) console.log(`[scheduler] released ${result.released} expired booking hold(s)`);
            } catch (error) {
                console.error("[scheduler] release expired bookings failed:", (error as Error)?.message ?? error);
            } finally {
                releasing = false;
            }
        },
    });

    const complete = CronJob.from({
        cronTime: "0 */15 * * * *",
        start: true,
        onTick: async () => {
            try {
                await bookingService.completeFinishedBookings();
            } catch (error) {
                console.error("[scheduler] complete finished bookings failed:", (error as Error)?.message ?? error);
            }
        },
    });

    let assessing = false;
    const weather = CronJob.from({
        cronTime: "30 */5 * * * *",
        start: true,
        onTick: async () => {
            if (assessing) return;
            assessing = true;
            try {
                const result = await weatherService.runScheduledAssessment();
                if (result) {
                    console.log(
                        `[scheduler] sea safety: ${result.assessed} slot(s) assessed (${result.levels.UNSAFE} unsafe, ${result.levels.CAUTION} caution, ${result.stale} stale)`,
                    );
                }
            } catch (error) {
                console.error("[scheduler] sea-safety assessment failed:", (error as Error)?.message ?? error);
            } finally {
                assessing = false;
            }
        },
    });

    // B1: rebuild pre-computed recommendations every night (02:30 Asia/Dhaka), and once shortly after start-up
    // when nothing was computed in the last 24 hours.
    const recommend = async (force: boolean) => {
        try {
            const result = force ? await recommendationService.recomputeAll() : await recommendationService.recomputeIfStale();
            if (result) console.log(`[scheduler] recommendations: ${result.rows} row(s) for ${result.events} event(s) in ${result.duration_ms} ms`);
        } catch (error) {
            console.error("[scheduler] recommendations failed:", (error as Error)?.message ?? error);
        }
    };
    const recommendations = CronJob.from({
        cronTime: "0 30 2 * * *",
        timeZone: "Asia/Dhaka",
        start: true,
        onTick: () => recommend(true),
    });
    setTimeout(() => void recommend(false), 20_000).unref();

    // A5: 24-hour booking reminders (one per booking) and retries of failed emails / SMS, every 10 minutes
    let notifying = false;
    const notifications = CronJob.from({
        cronTime: "15 */10 * * * *",
        start: true,
        onTick: async () => {
            if (notifying) return;
            notifying = true;
            try {
                const { reminded } = await notify.sendDueReminders();
                const retry = await retryFailedDeliveries();
                if (reminded > 0 || retry.retried > 0) {
                    console.log(`[scheduler] notifications: ${reminded} reminder(s), ${retry.sent}/${retry.retried} failed deliveries re-sent`);
                }
            } catch (error) {
                console.error("[scheduler] notifications failed:", (error as Error)?.message ?? error);
            } finally {
                notifying = false;
            }
        },
    });

    // B7: hourly fraud / abuse scan (flags only, admins decide)
    const risk = CronJob.from({
        cronTime: "0 40 * * * *",
        start: true,
        onTick: async () => {
            try {
                const result = await riskService.runScan();
                if (result.created > 0) console.log(`[scheduler] risk scan: ${result.created} new flag(s)`);
            } catch (error) {
                console.error("[scheduler] risk scan failed:", (error as Error)?.message ?? error);
            }
        },
    });

    // B8: weekly insights e-mail to owners, Mondays 09:00 Asia/Dhaka
    const weeklyInsights = CronJob.from({
        cronTime: "0 0 9 * * 1",
        timeZone: "Asia/Dhaka",
        start: true,
        onTick: async () => {
            try {
                const result = await insightsService.sendWeeklyReports();
                console.log(`[scheduler] weekly insights: ${result.sent}/${result.owners} sent`);
            } catch (error) {
                console.error("[scheduler] weekly insights failed:", (error as Error)?.message ?? error);
            }
        },
    });

    return [release, complete, weather, recommendations, notifications, risk, weeklyInsights];
};
