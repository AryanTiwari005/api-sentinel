import mongoose from "mongoose";
import Monitor from "./monitor.model.js";
import Check from "../checks/check.model.js";
import { checkOnce } from "../checks/check.service.js";

function nextHealth(monitor, result) {
    const consecutiveFailures = result.success ? 0 : monitor.consecutiveFailures + 1;
    let status = "up";
    if (!result.success) {
        status = consecutiveFailures >= 3 ? "down" : "degraded";
    }

    const nextCheckAt = new Date(
        result.checkedAt.getTime() + monitor.intervalSeconds * 1000
    );
    if (Number.isNaN(nextCheckAt.getTime())) {
        throw new RangeError("Invalid next check date");
    }

    return { status, consecutiveFailures, lastCheckedAt: result.checkedAt, nextCheckAt };
}

export async function runMonitorCheck(monitorId) {
    if (!mongoose.isObjectIdOrHexString(monitorId)) {
        throw new TypeError("Invalid monitor ID");
    }

    const monitor = await Monitor.findById(monitorId);
    if (!monitor) {
        throw new Error("Monitor not found");
    }
    if (!monitor.isActive) {
        return { skipped: true, check: null, monitor };
    }

    if (!Number.isInteger(monitor.intervalSeconds) || monitor.intervalSeconds < 30) {
        throw new RangeError("intervalSeconds must be an integer of at least 30");
    }

    const result = await checkOnce(monitor.targetKey, monitor.timeoutMs);
    const health = nextHealth(monitor, result);
    const check = await Check.create({ ...result, monitorId: monitor._id });

    // Separate writes on standalone MongoDB. Preserve history if the summary fails.
    try {
        monitor.set(health);
        await monitor.save();
    } catch (cause) {
        throw new Error(`Check ${check._id} saved, monitor update unconfirmed`, { cause });
    }

    return { skipped: false, check, monitor };
}
