import { performance } from "node:perf_hooks";
import { getTargetUrl } from "../../config/targets.js";

export async function checkOnce(targetKey, timeoutMs = 5000) {
    const url = getTargetUrl(targetKey);

    if (!Number.isInteger(timeoutMs) || timeoutMs < 1000 || timeoutMs > 30000) {
        throw new RangeError("timeoutMs must be an integer from 1000 to 30000");
    }

    const signal = AbortSignal.timeout(timeoutMs);
    const checkedAt = new Date();
    const start = performance.now();
    let response;

    try {
        response = await fetch(url, {
            method: "GET",
            redirect: "manual",
            signal
        });
    } catch (error) {
        const timedOut = signal.aborted && error === signal.reason;
        if (!timedOut && !(error instanceof TypeError)) {
            throw error;
        }

        return {
            statusCode: null,
            responseTimeMs: performance.now() - start,
            success: false,
            errorMessage: timedOut ? `Request timed out after ${timeoutMs} ms` : "Network error",
            checkedAt
        };
    }

    // Measure time to headers. Discard the body without changing the HTTP outcome.
    const responseTimeMs = performance.now() - start;
    await response.body?.cancel().catch(() => {
        // The stream may already have failed after headers arrived.
    });

    return {
        statusCode: response.status,
        responseTimeMs,
        success: response.ok,
        errorMessage: response.ok ? null : `HTTP ${response.status}`,
        checkedAt
    };
}
