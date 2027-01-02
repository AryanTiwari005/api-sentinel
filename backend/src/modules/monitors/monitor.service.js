import mongoose from "mongoose";
import { HttpError } from "../../http.js";
import * as monitors from "./monitor.repository.js";
import * as checks from "../checks/check.repository.js";
import { checkOnce } from "../checks/check.service.js";

// Reserve synchronously before the first database read. Local to this process.
const busy = new Set();

async function withMonitor(id, operation) {
    if (!mongoose.isObjectIdOrHexString(id)) throw new TypeError("Invalid monitor ID");
    const key = String(id).toLowerCase();
    if (busy.has(key)) throw new HttpError(409, "Monitor operation in progress");
    busy.add(key);
    try {
        const monitor = await getMonitor(id);
        return await operation(monitor);
    } finally {
        busy.delete(key);
    }
}

export async function getMonitor(id) {
    const monitor = await monitors.find(id);
    if (!monitor) throw new HttpError(404, "Monitor not found");
    return monitor;
}

function validateTiming({ intervalSeconds, timeoutMs }) {
    if (timeoutMs >= intervalSeconds * 1000) {
        throw new HttpError(400, "Timeout must be shorter than the interval");
    }
}

export function createMonitor(fields) {
    const monitor = monitors.build(fields);
    validateTiming(monitor);
    if (!monitor.isActive) monitor.nextCheckAt = null;
    return monitors.save(monitor);
}

export function updateMonitor(id, fields) {
    return withMonitor(id, monitor => {
        const { isActive, intervalSeconds } = monitor;
        monitor.set(fields);
        validateTiming(monitor);
        if (!monitor.isActive) {
            monitor.nextCheckAt = null;
        } else if (!isActive) {
            monitor.nextCheckAt = new Date();
        } else if (intervalSeconds !== monitor.intervalSeconds) {
            monitor.nextCheckAt = new Date(Date.now() + monitor.intervalSeconds * 1000);
        }
        return monitors.save(monitor);
    });
}

export function archiveMonitor(id) {
    return withMonitor(id, monitor => {
        monitor.deletedAt = new Date();
        monitor.isActive = false;
        monitor.nextCheckAt = null;
        return monitors.save(monitor);
    });
}

async function paginated({ page, limit }, load) {
    const { total, ...data } = await load((page - 1) * limit, limit);
    return { data, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } };
}

export function listMonitors(options) {
    return paginated(options, monitors.list);
}

export async function listChecks(id, options) {
    await getMonitor(id);
    return paginated(options, (skip, limit) => checks.history(id, skip, limit));
}

export async function runMonitorCheck(id) {
    return withMonitor(id, executeCheck);
}

async function executeCheck(monitor) {
    if (!monitor.isActive) {
        return { skipped: true, check: null, monitor };
    }
    if (!Number.isInteger(monitor.intervalSeconds) || monitor.intervalSeconds < 30) {
        throw new RangeError("intervalSeconds must be an integer of at least 30");
    }
    validateTiming(monitor);
    const result = await checkOnce(monitor.targetKey, monitor.timeoutMs);
    const health = nextHealth(monitor, result);
    const check = await checks.insert({ ...result, monitorId: monitor._id });

    // Separate writes on standalone MongoDB. Preserve history if the summary fails.
    try {
        monitor.set(health);
        await monitors.save(monitor);
    } catch (cause) {
        throw new Error(`Check ${check._id} saved, monitor update unconfirmed`, { cause });
    }

    return { skipped: false, check, monitor };
}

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
