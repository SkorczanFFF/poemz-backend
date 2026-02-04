import mongoose from "mongoose";
import dotenv from "dotenv";
import seedData from "../utils/seedData";
import { connectToDatabase } from "../utils/connection";

dotenv.config();

const runSeed = async () => {
  try {
    await connectToDatabase();
    console.log("📦 Connected to MongoDB Atlas");

    await seedData();
    console.log("🌱 Database seeded successfully!");
    process.exitCode = 0;
  } catch (error) {
    console.error("Error seeding database:", error);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
};

runSeed();
