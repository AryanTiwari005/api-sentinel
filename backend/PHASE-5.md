# Phase 5 | Monitor REST API

## Try it locally

Use a development MongoDB database and NODE_ENV=development. From backend run
`npm start`. The server listens on 127.0.0.1 only. Keep it off public networks
and reverse proxies until authentication and authorization exist. Anyone with
local access can change any monitor. The original GET /health is unchanged.

Import Phase-5.postman_collection.json in Postman and adjust the collection's
baseUrl if PORT differs from 5000. Run Create first. Its test saves the new
monitorId for the other requests. Running the entire collection archives that
new monitor at the end. Use a disposable local database for this exercise.

Base URL is `http://127.0.0.1:5000/api/v1/monitors`. Append the suffix below.
Use Body > raw > JSON for POST creation and PATCH. Leave Body set to none
for all other operations. Replace :id with the returned monitor._id.

| Method | Suffix | Example JSON body | Success and response within data |
|---|---|---|---|
| POST | empty | {"name":"Health","targetKey":"local-health"} | 201 monitor |
| GET | ?page=1&limit=20 | none | 200 monitors array |
| GET | /:id | none | 200 monitor |
| PATCH | /:id | {"name":"Local health","intervalSeconds":60,"timeoutMs":2000} | 200 monitor |
| PATCH | /:id | {"isActive":false} | 200 paused monitor |
| PATCH | /:id | {"isActive":true} | 200 resumed monitor |
| POST | /:id/check | none | 200 check and updated monitor |
| GET | /:id/checks?page=1&limit=10 | none | 200 checks array |
| DELETE | /:id | none | 200 monitor with deletedAt set and isActive false |

### Input rules

- Creation requires a name (1 to 100 characters after trimming) and an exact
  approved targetKey. Development provides local-health (/health) and
  local-missing (/missing, expected 404). Clients cannot choose a URL or
  change a target later. This keeps all history for an ID about the same target.
- Optional fields are isActive (boolean, default true), intervalSeconds
  (integer 30 to 2147483647, default 300) and timeoutMs (integer 1000 to
  30000, default 5000). The interval cap keeps date arithmetic in range.
  Timeout must be strictly below intervalSeconds * 1000. For example, 30000
  ms equals 30 seconds and fails for that interval. PATCH validates the
  combined settings, including unchanged fields already in MongoDB.
- PATCH accepts one or more optional fields above or name. Other fields,
  including status, failure count, IDs and timestamps, are server controlled.
- Active creation and resume are due immediately. Changing the interval
  while active schedules one new interval from the edit. Resume takes
  priority when both change together. Paused and archived records have
  nextCheckAt null. A manual check ignores the due time and sets the next
  date from request start, as in Phase 4. Nothing runs automatically.
- Both lists use page 1 to 10000 and limit 1 to 100 (defaults 1 and 20).
  Pages beyond the results return empty arrays within those bounds. Monitors
  use descending _id. History sorts newest first by checkedAt then _id
  descending to break ties. A paused monitor's history remains readable.
  Archive hides both the monitor and its history from the API but retains
  both in MongoDB. Missing deletedAt on older documents matches null.

### Example responses

These examples show selected fields. Actual documents also include Mongoose
timestamps and version fields. Dates are ISO strings and IDs are hex strings.

Create, retrieve, edit and archive all use this shape.

```json
{"data":{"monitor":{"_id":"65ab12345678901234567890","name":"Health","targetKey":"local-health","intervalSeconds":300,"timeoutMs":5000,"isActive":true,"status":"unknown","consecutiveFailures":0,"lastCheckedAt":null,"nextCheckAt":"2026-12-30T12:00:00.000Z","deletedAt":null}}}
```

A manual check has two outcomes to distinguish. HTTP 200 means Sentinel
completed the operation. The check's statusCode describes the target.
Try creating a second monitor with local-missing for a reproducible 404.
The test server can also produce a 503 as shown here.

```json
{
  "data": {
    "check": {
      "_id": "65ab12345678901234567891",
      "monitorId": "65ab12345678901234567890",
      "checkedAt": "2026-12-30T12:01:00.000Z",
      "success": false, "statusCode": 503, "responseTimeMs": 12.4, "errorMessage": "HTTP 503"
    },
    "monitor": {
      "_id": "65ab12345678901234567890",
      "status": "degraded", "consecutiveFailures": 1,
      "nextCheckAt": "2026-12-30T12:06:00.000Z"
    }
  }
}
```

A 2xx target yields success true, errorMessage null, status up and zero
failures. Timeouts and network failures have statusCode null. Three
consecutive failures mark the monitor down.

```json
{"data":{"monitors":[{"name":"Health","status":"unknown"}]},"pagination":{"page":1,"limit":20,"total":1,"totalPages":1}}
```

```json
{"data":{"checks":[{"success":false,"statusCode":503}]},"pagination":{"page":1,"limit":10,"total":1,"totalPages":1}}
```

Errors use one envelope, for example HTTP 409
`{"error":{"message":"Monitor is paused"}}`.

| Status | Meaning |
|---|---|
| 400 | Malformed JSON, invalid 24-hex ID, invalid fields or pagination |
| 404 | Missing or archived monitor, including repeat DELETE, or unknown route |
| 409 | Check on a paused monitor or conflicting mutation for that ID |
| 413 / 415 | JSON too large or unsupported encoding |
| 500 | Unexpected failure including database errors. Message is Internal server error |

## How the files fit together

Paths below are relative to backend. Under src/modules/monitors the request
flows through these files in order.

1. monitor.routes.js maps methods and paths to middleware and controllers.
2. monitor.validation.js checks IDs, JSON types, allowed keys and pagination
   before Mongoose can convert strings to numbers. monitor.model.js adds
   deletedAt and an upper interval bound. Target immutability is enforced at
   the HTTP boundary. Direct database writes bypass these API rules.
3. monitor.controller.js translates requests and service results into HTTP,
   including mapping Phase 4's skipped result to 409.
4. monitor.service.js owns lifecycle decisions, timing checks, pagination
   metadata and per-ID locking. runMonitorCheck still calls the existing
   checkOnce and calculates health once. Keeping the lock through the final
   awaited save prevents a pause from being overwritten by a slow check.
5. monitor.repository.js centralizes database reads, builds and saves.
   src/modules/checks/check.repository.js inserts and pages checks.
   src/modules/checks/check.model.js extends the monitorId/checkedAt index
   with _id for tied timestamps. Existing databases may retain the old
   shorter index as well. No indexes or records are explicitly dropped.

src/config/targets.js exposes membership in the same registry used by fetch.
src/app.js mounts the router and forwards unmatched routes to src/http.js,
which returns safe errors. Express 5 forwards rejected controller promises
automatically. src/server.js restricts listening to loopback and avoids
printing raw startup failures. package.json exposes the verification scripts.

## Verification and limits

Run `npm run test:check`, `npm run test:monitor` and `npm run test:api`
with local MongoDB on port 27017. Stop the development listener first so
Phase 3 can bind its configured port. The two database suites create and
retain separate sentinel_test_<ObjectId> databases. scripts/test-api.js uses
two temporary loopback listeners, holds a response to force overlap, creates
a timestamp tie and simulates a failed insert to check redaction and unlock.
Phase-5.postman_collection.json supplies the interactive examples and
status assertions. The collection uses your running server's database.

The in-memory Set acts like a busy sign for one monitor. A second operation
gets 409 immediately. finally removes the sign even on failure. Other IDs
can proceed. This only coordinates callers in one Node process. Multiple
processes or direct database writes can still race. Reads are unlocked.
Counts and rows can disagree under concurrent writes, and offset pagination
can shift between requests. Deep pages and exact counts can be expensive.

The Check insert and Monitor save remain separate writes. A 500 can occur
after history was saved. Inspect history and summary before retrying because
a new POST sends a new probe. See PHASE-4.md for the failure scenarios.
No distributed lock, transaction, automatic scheduling, authentication,
notification system or frontend is included.
