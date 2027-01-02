import mongoose from "mongoose";

const monitorSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: true,
            trim: true,
            maxlength: 100
        },

        targetKey: {
            type: String,
            required: true,
            trim: true
        },

        intervalSeconds: {
            type: Number,
            default: 300,
            min: 30,
            max: 2147483647
        },

        timeoutMs: {
            type: Number,
            default: 5000,
            min: 1000,
            max: 30000
        },

        deletedAt: { type: Date, default: null },

        isActive: {
            type: Boolean,
            default: true
        },

        status: {
            type: String,
            enum: ["unknown", "up", "degraded", "down"],
            default: "unknown"
        },

        consecutiveFailures: {
            type: Number,
            default: 0,
            min: 0
        },

        lastCheckedAt: {
            type: Date,
            default: null
        },

        nextCheckAt: {
            type: Date,
            default: Date.now
        }
    },
    {
        timestamps: true
    }
);
monitorSchema.index({
    isActive: 1,
    nextCheckAt: 1
});

export default mongoose.model("Monitor", monitorSchema);