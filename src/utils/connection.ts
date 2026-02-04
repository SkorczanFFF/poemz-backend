import { connect } from "mongoose";

const buildMongoUri = () => {
  if (process.env.MONGODB_URI) {
    return process.env.MONGODB_URI;
  }

  const { MONGODB_USER, MONGODB_PASSWORD, MONGODB_DATABASE } = process.env;
  if (!MONGODB_USER || !MONGODB_PASSWORD || !MONGODB_DATABASE) {
    throw new Error(
      "Missing MongoDB environment variables. Set MONGODB_URI or MONGODB_USER, MONGODB_PASSWORD, and MONGODB_DATABASE."
    );
  }

  const encodedUser = encodeURIComponent(MONGODB_USER);
  const encodedPassword = encodeURIComponent(MONGODB_PASSWORD);

  return `mongodb+srv://${encodedUser}:${encodedPassword}@${MONGODB_DATABASE}.mongodb.net/?retryWrites=true&w=majority`;
};

export const connectToDatabase = async () => {
  const uri = buildMongoUri();
  await connect(uri);
};
