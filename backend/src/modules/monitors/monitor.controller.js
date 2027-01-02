import * as service from "./monitor.service.js";
import { HttpError } from "../../http.js";

export async function create(req, res) {
    const monitor = await service.createMonitor(req.body);
    res.status(201).json({ data: { monitor } });
}

export async function list(req, res) {
    res.json(await service.listMonitors(req.pagination));
}

export async function get(req, res) {
    const monitor = await service.getMonitor(req.params.id);
    res.json({ data: { monitor } });
}

export async function update(req, res) {
    const monitor = await service.updateMonitor(req.params.id, req.body);
    res.json({ data: { monitor } });
}

export async function archive(req, res) {
    const monitor = await service.archiveMonitor(req.params.id);
    res.json({ data: { monitor } });
}

export async function check(req, res) {
    const { skipped, check, monitor } = await service.runMonitorCheck(req.params.id);
    if (skipped) throw new HttpError(409, "Monitor is paused");
    res.json({ data: { check, monitor } });
}

export async function history(req, res) {
    res.json(await service.listChecks(req.params.id, req.pagination));
}
