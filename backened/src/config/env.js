import dotenv from "dotenv";
import { fileURLToPath } from "node:url";

dotenv.config({
    path: fileURLToPath(new URL("../../../.env", import.meta.url))
});

const config = {
    port: Number(process.env.PORT || 5000),
    nodeEnv: process.env.NODE_ENV || "development",

    database: {
        mongoUri: process.env.MONGO_URI
    }
};

if (!Number.isInteger(config.port) ||
    config.port < 1 ||
    config.port > 65535) {
    throw new Error("Invalid PORT configuration");
}

if (!config.database.mongoUri) {
    throw new Error("MONGO_URI is required");
}

export default config;