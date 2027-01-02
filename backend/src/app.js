import express from "express";
import monitors from "./modules/monitors/monitor.routes.js";
import { HttpError, handleError } from "./http.js";

const app = express();

app.use(express.json());

app.get("/health", (req, res) => {
    res.status(200).json({
        status: "ok",
        service: "api-sentinel"
    });
});

app.use("/api/v1/monitors", monitors);
app.use((req, res, next) => next(new HttpError(404, "Route not found")));
app.use(handleError);

export default app;
