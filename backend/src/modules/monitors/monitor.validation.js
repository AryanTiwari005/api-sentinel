import mongoose from "mongoose";
import { isApprovedTarget } from "../../config/targets.js";
import { HttpError } from "../../http.js";
import Monitor from "./monitor.model.js";

function invalid(message) {
    throw new HttpError(400, message);
}

export function validateId(req, res, next, id) {
    if (!mongoose.isObjectIdOrHexString(id)) invalid("Invalid monitor ID");
    next();
}

const editable = ["name", "intervalSeconds", "timeoutMs", "isActive"];

function validateBody(body, creating) {
    if (!body || typeof body !== "object" || Array.isArray(body) || !Object.keys(body).length) {
        invalid("Expected a non-empty JSON object");
    }
    const allowed = creating ? [...editable, "targetKey"] : editable;
    if (Object.keys(body).some(key => !allowed.includes(key))) {
        invalid("Unknown or protected field");
    }
    if (creating && !isApprovedTarget(body.targetKey)) invalid("Unknown monitoring target");
    if (creating || Object.hasOwn(body, "name")) {
        if (typeof body.name !== "string" || !body.name.trim() || body.name.trim().length > 100) {
            invalid("Name must contain 1 to 100 characters after trimming");
        }
    }
    if ("isActive" in body && typeof body.isActive !== "boolean") invalid("Expected boolean isActive");
    for (const key of ["intervalSeconds", "timeoutMs"]) {
        if (!(key in body)) continue;
        const { min, max } = Monitor.schema.path(key).options;
        const value = body[key];
        if (!Number.isSafeInteger(value) || value < min || value > max) {
            invalid(key + " must be an integer from " + min + " to " + max);
        }
    }
}

export function validateCreate(req, res, next) {
    validateBody(req.body, true);
    next();
}

export function validatePatch(req, res, next) {
    validateBody(req.body, false);
    next();
}

export function noBody(req, res, next) {
    if (req.headers["transfer-encoding"] || Number(req.headers["content-length"]) > 0) {
        invalid("This operation takes no request body");
    }
    next();
}

function positiveInteger(value, max) {
    if (typeof value !== "string" || !/^[1-9]\d*$/.test(value) || Number(value) > max) {
        invalid("Expected a positive integer up to " + max);
    }
    return Number(value);
}

export function paginate(req, res, next) {
    const query = req.query;
    if (Object.keys(query).some(key => !["page", "limit"].includes(key))) {
        invalid("Unknown query parameter");
    }
    req.pagination = {
        page: positiveInteger(query.page ?? "1", 10000),
        limit: positiveInteger(query.limit ?? "20", 100)
    };
    next();
}
