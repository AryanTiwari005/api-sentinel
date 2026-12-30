import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { mock } from "node:test";
import mongoose from "mongoose";
import Monitor from "../src/modules/monitors/monitor.model.js";
import Check from "../src/modules/checks/check.model.js";

const id = new mongoose.Types.ObjectId();
const database = `sentinel_test_${id}`;
const uri = `mongodb://127.0.0.1:27017/${database}?directConnection=true`;
let statusCode = 200;
let requests = 0;
const server = createServer((req, res) => {
    requests++;
    res.writeHead(req.url === "/health" ? statusCode : 404);
    res.end();
});

try {
    server.listen(0, "127.0.0.1");
    await once(server, "listening");

    // Set process-local values before the target registry reads config.
    process.env.NODE_ENV = "development";
    process.env.PORT = String(server.address().port);
    process.env.MONGO_URI = uri;
    const { runMonitorCheck } = await import("../src/modules/monitors/monitor.service.js");

    await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
    console.log("Compass database:", database);
    await Monitor.create({
        _id: id,
        name: "TEST - Phase 4 recovery",
        targetKey: "local-health",
        intervalSeconds: 45,
        timeoutMs: 2000
    });
    const history = { monitorId: id };

    async function verifyCheck(code, status, failures) {
        statusCode = code;
        const { skipped, check, monitor } = await runMonitorCheck(id.toString());
        assert.equal(skipped, false);
        const saved = await Check.findById(check._id).lean();
        const current = await Monitor.findById(id).lean();
        assert.deepEqual(saved, check.toObject());
        assert.deepEqual(current, monitor.toObject());
        assert.ok(saved.monitorId.equals(id));
        assert.equal(saved.statusCode, code);
        assert.equal(saved.success, code === 200);
        assert.equal(current.status, status);
        assert.equal(current.consecutiveFailures, failures);
        assert.deepEqual(current.lastCheckedAt, saved.checkedAt);
        assert.equal(current.nextCheckAt - saved.checkedAt, 45000);
        assert.equal(await Check.countDocuments(history), requests);
        console.log(code, status, failures);
    }

    await verifyCheck(200, "up", 0);
    await verifyCheck(503, "degraded", 1);
    await verifyCheck(503, "degraded", 2);
    await verifyCheck(503, "down", 3);
    await verifyCheck(200, "up", 0);

    await assert.rejects(runMonitorCheck("bad-id"), /Invalid monitor ID/);
    await assert.rejects(runMonitorCheck(new mongoose.Types.ObjectId()), /Monitor not found/);
    await Monitor.updateOne({ _id: id }, { isActive: false });
    const paused = await Monitor.findById(id).lean();
    const skipped = await runMonitorCheck(id);
    assert.equal(skipped.skipped, true);
    assert.equal(skipped.check, null);
    assert.deepEqual(await Monitor.findById(id).lean(), paused);

    async function verifyInvalid(settings, message) {
        await Monitor.updateOne({ _id: id }, { isActive: true, ...settings });
        const before = await Monitor.findById(id).lean();
        await assert.rejects(runMonitorCheck(id), message);
        assert.deepEqual(await Monitor.findById(id).lean(), before);
    }
    await verifyInvalid({ targetKey: "unapproved" }, /Unknown monitoring target/);
    await verifyInvalid({ targetKey: "local-health", timeoutMs: 1500.5 }, /timeoutMs/);
    await verifyInvalid({ timeoutMs: 2000, intervalSeconds: 0 }, /intervalSeconds/);
    await Monitor.updateOne({ _id: id }, { intervalSeconds: 45 });
    assert.equal(requests, 5);
    assert.equal(await Check.countDocuments({}), 5);

    // Use a separate fixture to keep the recovery history easy to inspect.
    const fixture = await Monitor.create({
        name: "TEST - Phase 4 simulated write errors",
        targetKey: "local-health"
    });
    statusCode = 503;
    const failWrite = async () => { throw new Error("Simulated write error"); };
    const filter = { monitorId: fixture._id };
    mock.method(Check, "create", failWrite, { times: 1 });
    await assert.rejects(runMonitorCheck(fixture._id), /Simulated write error/);
    assert.equal(await Check.countDocuments(filter), 0);
    mock.method(Monitor.prototype, "save", failWrite, { times: 1 });
    await assert.rejects(runMonitorCheck(fixture._id), /saved, monitor update unconfirmed/);
    assert.equal(await Check.countDocuments(filter), 1);
    assert.deepEqual(await Monitor.findById(fixture._id).lean(), fixture.toObject());
    console.log("Phase 4 assertions passed");
} finally {
    mock.restoreAll();
    const closed = new Promise(resolve => server.close(resolve));
    server.closeAllConnections();
    await Promise.all([closed, mongoose.disconnect()]);
}
