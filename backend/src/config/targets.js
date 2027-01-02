import config from "./env.js";

const targets = new Map();

if (config.nodeEnv === "development") {
    const baseUrl = `http://127.0.0.1:${config.port}`;
    targets.set("local-health", `${baseUrl}/health`);
    targets.set("local-missing", `${baseUrl}/missing`);
}

export const isApprovedTarget = key => targets.has(key);

export function getTargetUrl(targetKey) {
    if (!targets.has(targetKey)) {
        throw new Error("Unknown monitoring target");
    }

    return targets.get(targetKey);
}
