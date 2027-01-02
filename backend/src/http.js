export class HttpError extends Error {
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}

export function handleError(error, req, res, next) {
    if (res.headersSent) return next(error);

    if (error instanceof HttpError) {
        return res.status(error.status).json({ error: { message: error.message } });
    }
    if (error.type === "entity.too.large") {
        return res.status(413).json({ error: { message: "Request too large" } });
    }
    if (error.type === "entity.parse.failed" || error instanceof URIError ||
        error.type === "request.aborted" || error.type === "request.size.invalid") {
        return res.status(400).json({ error: { message: "Malformed request" } });
    }
    if (["encoding.unsupported", "charset.unsupported"].includes(error.type)) {
        return res.status(415).json({ error: { message: "Unsupported encoding" } });
    }
    res.status(500).json({ error: { message: "Internal server error" } });
}
