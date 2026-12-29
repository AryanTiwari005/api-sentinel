import config from "./config/env.js";
import app from "./app.js";
import connectDB from "./config/db.js";

const startServer = async () => {
    try {
        await connectDB();

        app.listen(config.port, () => {
            console.log(
                `API Sentinel running on port ${config.port}`
            );
        });

    } catch (error) {
        console.error("Application startup failed:", error.message);

        process.exit(1);
    }
};

startServer();