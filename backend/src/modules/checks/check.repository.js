import Check from "./check.model.js";

export const insert = fields => Check.create(fields);

export async function history(monitorId, skip, limit) {
    const filter = { monitorId };
    const [checks, total] = await Promise.all([
        Check.find(filter).sort({ checkedAt: -1, _id: -1 }).skip(skip).limit(limit).lean(),
        Check.countDocuments(filter)
    ]);
    return { checks, total };
}
