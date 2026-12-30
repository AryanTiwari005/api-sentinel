# Running one monitor check

Call `await runMonitorCheck(monitorId)` from a process connected to MongoDB.
Run one check at a time per monitor. This function checks immediately, even
before `nextCheckAt`. No scheduler runs.

1. Validate the ObjectId or 24-digit hexadecimal string and load the monitor
   by its indexed primary key. An invalid or missing ID throws. Inactive
   monitors return `{ skipped: true, check: null, monitor }` without writes.
2. Validate the interval and call `checkOnce(targetKey, timeoutMs)`. Unknown
   targets and invalid timeouts throw before a request. HTTP errors, timeouts
   and network failures are observations and belong in the history.
3. Calculate the new summary in memory. Failure counts 1 and 2 are degraded,
   3 or more are down. A success resets the count to zero and marks the
   monitor up. Both timestamps use the HTTP request start time. The next
   check is due one interval later, independent of database latency.
4. Insert a Check with the monitor's ID, then save the Monitor's changed
   fields. Return `{ skipped: false, check, monitor }`. Keeping the current
   summary on Monitor avoids scanning history to display current health.

## Consistency limits

Each document write is atomic individually. The pair is not atomic.
If the insert throws, the service stops before updating the monitor. If
the insert succeeds and the update throws, the error includes the Check ID
and retains the original cause. History remains available, but the summary
may be stale. A lost acknowledgement can also mean a write succeeded
without confirmation. Inspect both records before retrying. Rerunning the
function sends a new HTTP request and can duplicate observations.

Two workers can read the same failure count and both change it from 1 to 2.
A slower request can overwrite newer health, and pausing during a request
does not cancel it. Before scheduling, address per-monitor coordination,
idempotent run IDs and atomic writes on a transaction-capable MongoDB setup.

## Local verification

With local MongoDB running on port 27017, run `npm run test:monitor` from
`backend`. The script uses an ephemeral loopback HTTP port and a fresh
`sentinel_test_<ObjectId>` database each time. It retains all records and
never drops databases or deletes documents.

In Compass connect to `mongodb://127.0.0.1:27017/?directConnection=true`.
Open the exact database printed by the script. In `monitors`, find
`TEST - Phase 4 recovery`. Copy its ObjectId into the following filter in
`checks` and sort by `{ checkedAt: 1, _id: 1 }`.

```js
{ monitorId: ObjectId("replace-with-monitor-id") }
```

Expect 200, 503, 503, 503, 200 and a final status of up with zero failures.
The simulated write errors monitor intentionally remains unknown with one
503 Check. The write exceptions are simulated in Node, while the persisted
records and subsequent reads use real MongoDB.
