import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import app from "../src/app.js";
import config from "../src/config/env.js";
import { checkOnce } from "../src/modules/checks/check.service.js";

if (config.nodeEnv !== "development") {
    throw new Error("Local checks require NODE_ENV=development");
}

const server = createServer(app);
server.listen(config.port, "127.0.0.1");
await once(server, "listening");

try {
    const healthy = await checkOnce("local-health");
    console.log("GET /health", healthy);
    assert.equal(healthy.statusCode, 200);
    assert.equal(healthy.success, true);
    assert.equal(healthy.errorMessage, null);

    const missing = await checkOnce("local-missing");
    console.log("GET /missing", missing);
    assert.equal(missing.statusCode, 404);
    assert.equal(missing.success, false);
    assert.equal(missing.errorMessage, "HTTP 404");
} finally {
    await new Promise((resolve) => server.close(resolve));
}

// Reuse the approved target after closing our own listener.
const offline = await checkOnce("local-health");
console.log("Server offline", offline);
assert.equal(offline.statusCode, null);
assert.equal(offline.success, false);
assert.equal(offline.errorMessage, "Network error");
