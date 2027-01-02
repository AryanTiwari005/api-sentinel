import Monitor from "./monitor.model.js";

export const build = fields => new Monitor(fields);
export const find = _id => Monitor.findOne({ _id, deletedAt: null });
export const save = monitor => monitor.save();

export async function list(skip, limit) {
    const filter = { deletedAt: null };
    const [monitors, total] = await Promise.all([
        Monitor.find(filter).sort({ _id: -1 }).skip(skip).limit(limit).lean(),
        Monitor.countDocuments(filter)
    ]);
    return { monitors, total };
}
