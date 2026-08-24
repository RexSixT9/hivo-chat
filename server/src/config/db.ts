import mongoose from "mongoose";

// export const connectDB = async () => {
//   mongoose.connection.on("connected", async () =>
//     console.log("MongoDB connected"),
//   );

//   if (!process.env.MONGODB_URI)
//     throw new Error("MONGODB_URI is not defined in the environment variables");
//   await mongoose.connect(process.env.MONGODB_URI);
// };

export const connectDB = async (): Promise<void> => {
  const mongoURI = process.env.MONGODB_URI;

  if (!mongoURI) {
    throw new Error("MONGODB_URI is not defined in the environment variables");
  }

  await mongoose.connect(mongoURI);

  console.log("MongoDB connected");
};
