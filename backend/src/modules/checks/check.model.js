import mongoose from "mongoose";

const checkSchema = new mongoose.Schema(
    {
        monitorId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Monitor",
            required: true
        },

        statusCode: {
            type: Number,
            default: null,
            min: 100,
            max: 599
        },

        responseTimeMs: {
            type: Number,
            required: true,
            min: 0
        },

        success: {
            type: Boolean,
            required: true
        },

        errorMessage: {
            type: String,
            default: null
        },

        checkedAt: {
            type: Date,
            default: Date.now
        }
    },
    {
        timestamps: true
    }
);

checkSchema.index({
    monitorId: 1,
    checkedAt: -1,
    _id: -1
});

export default mongoose.model("Check", checkSchema);