import mongoose from "mongoose";
import config from "./env.js";

const connectDB = async () => {
    await mongoose.connect(config.database.mongoUri);

    console.log("MongoDB connected successfully");
};

export default connectDB;