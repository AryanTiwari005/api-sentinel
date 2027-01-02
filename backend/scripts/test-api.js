import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { mock } from "node:test";
import mongoose from "mongoose";
import Monitor from "../src/modules/monitors/monitor.model.js";
import Check from "../src/modules/checks/check.model.js";

const database = "sentinel_test_" + new mongoose.Types.ObjectId();
const uri = `mongodb://127.0.0.1:27017/${database}?directConnection=true`;
let status = 200;
let requests = 0;
let hold;
const target = createServer((req, res) => {
    requests++;
    if (hold) return hold.resolve(res);
    res.writeHead(status).end();
});
const api = createServer();

async function listen(server) {
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    return server.address().port;
}

try {
    process.env.NODE_ENV = "development";
    process.env.MONGO_URI = uri;
    process.env.PORT = String(await listen(target));
    const { default: app } = await import("../src/app.js");
    api.on("request", app);
    const base = `http://127.0.0.1:${await listen(api)}/api/v1/monitors`;
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
    await Promise.all([Monitor.init(), Check.init()]);
    console.log("Compass database:", database);

    async function request(method, path, expected, body) {
        const response = await fetch(base + path, {
            method,
            headers: { "Content-Type": "application/json" },
            body: typeof body === "string" ? body : JSON.stringify(body),
            signal: AbortSignal.timeout(10000)
        });
        const json = await response.json();
        assert.equal(response.status, expected, method + " " + path + " " + JSON.stringify(json));
        if (expected >= 400) {
            assert.equal(typeof json.error.message, "string");
            assert.deepEqual(json, { error: { message: json.error.message } });
        } else {
            assert.ok(json.data);
        }
        return json;
    }

    const valid = { name: "  Phase 5  ", targetKey: "local-health" };
    await request("POST", "", 400, "{");
    for (const fields of [
        { name: " " }, { name: 5 }, { name: "a".repeat(101) }, { targetKey: null },
        { targetKey: "https://example.org" }, { url: "http://localhost" },
        { intervalSeconds: 29 }, { intervalSeconds: 30.1 }, { intervalSeconds: "45" },
        { timeoutMs: 999 }, { timeoutMs: 30001 }, { timeoutMs: 1000.5 },
        { timeoutMs: 30000, intervalSeconds: 30 }, { isActive: "true" }, { status: "up" }
    ]) await request("POST", "", 400, { ...valid, ...fields });
    await request("GET", "/bad", 400);
    await request("GET", "/" + new mongoose.Types.ObjectId(), 404);
    await request("GET", "/unknown/route", 404);
    const { data: { monitor } } = await request("POST", "", 201, valid);
    const path = "/" + monitor._id;
    const check = path + "/check";
    const history = path + "/checks";
    assert.equal(monitor.name, "Phase 5");
    assert.equal(monitor.intervalSeconds, 300);
    assert.equal(monitor.timeoutMs, 5000);
    assert.deepEqual((await request("GET", path, 200)).data.monitor, monitor);
    assert.deepEqual((await request("GET", "", 200)).data.monitors, [monitor]);
    for (const key of ["targetKey", "consecutiveFailures", "status", "deletedAt", "lastCheckedAt",
        "createdAt", "updatedAt", "nextCheckAt", "_id", "$set", "extra"]) {
        await request("PATCH", path, 400, { [key]: "local-health" });
    }
    await request("PATCH", path, 400, {});
    await request("POST", check, 400, { url: "http://localhost" });
    const patch = async fields => (await request("PATCH", path, 200, fields)).data.monitor;
    const start = Date.now();
    const edited = await patch({ name: "Edited", intervalSeconds: 30 });
    assert.equal(edited.name, "Edited");
    assert.ok(Date.parse(edited.nextCheckAt) >= start + 30000);
    await request("PATCH", path, 400, { timeoutMs: 30000 });
    assert.equal((await patch({ isActive: false })).nextCheckAt, null);
    await request("POST", check, 409);
    assert.equal(requests, 0);
    const resumed = await patch({ isActive: true });
    assert.ok(resumed.isActive && resumed.nextCheckAt && Date.parse(resumed.nextCheckAt) <= Date.now());
    console.log("Creation, reads, validation, update, pause and resume passed");

    hold = Promise.withResolvers();
    const first = request("POST", check, 200);
    const pending = await Promise.race([hold.promise, first.then(() => assert.fail("Expected held check"))]);
    await request("POST", check.toUpperCase(), 409);
    await request("PATCH", path, 409, { isActive: false });
    await request("DELETE", path, 409);
    assert.equal(requests, 1);
    hold = null;
    pending.writeHead(200).end();
    const success = (await first).data;
    assert.equal(success.check.success, true);
    assert.equal(success.monitor.status, "up");
    status = 503;
    const failure = (await request("POST", check, 200)).data;
    assert.equal(failure.check.statusCode, 503);
    assert.equal(failure.check.success, false);
    assert.equal(failure.monitor.status, "degraded");
    assert.equal(failure.monitor.consecutiveFailures, 1);
    assert.deepEqual((await request("GET", path, 200)).data.monitor, failure.monitor);
    console.log("Overlap, successful check and recorded HTTP 503 passed");

    const filter = { monitorId: monitor._id };
    assert.equal(await Check.countDocuments(filter), 2);
    // Force a timestamp tie inside this fresh database.
    await Check.updateMany(filter, { checkedAt: new Date() });
    const page = await request("GET", history + "?limit=1", 200);
    assert.deepEqual(page.pagination, { page: 1, limit: 1, total: 2, totalPages: 2 });
    assert.deepEqual(page.data.checks.map(c => c._id), [failure.check._id]);
    const second = await request("GET", history + "?page=2&limit=1", 200);
    assert.deepEqual(second.data.checks.map(c => c._id), [success.check._id]);
    for (const query of ["page=0", "page=10001", "limit=101", "limit=1.5", "page=1&page=2"]) {
        await request("GET", history + "?" + query, 400);
    }

    mock.method(Check, "create", async () => { throw new Error("private detail"); }, { times: 1 });
    const failed = await request("POST", check, 500);
    assert.equal(failed.error.message, "Internal server error");
    const archived = (await request("DELETE", path, 200)).data.monitor;
    assert.ok(archived.deletedAt && !archived.isActive && archived.nextCheckAt === null);
    assert.equal((await request("GET", "", 200)).pagination.total, 0);
    await request("GET", path, 404);
    await request("PATCH", path, 404, { isActive: true });
    await request("POST", check, 404);
    await request("GET", history, 404);
    assert.equal(requests, 3);
    assert.equal(await Check.countDocuments(filter), 2);
    assert.ok((await Monitor.findById(monitor._id)).deletedAt);
    console.log("History, pagination, error redaction, lock release and archive passed");
} finally {
    mock.restoreAll();
    for (const server of [api, target]) {
        server.close();
        server.closeAllConnections();
    }
    await mongoose.disconnect();
}
