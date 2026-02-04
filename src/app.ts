import express from "express";
import { config } from "dotenv";
import { connectToDatabase } from "./utils/connection";
import { graphqlHTTP } from "express-graphql";
import schema from "./handlers/handlers";
import cors from "cors";

//dotenv config
config();

const app = express();
const isProd = process.env.NODE_ENV === "production";
const portValue = Number.parseInt(process.env.PORT ?? "", 10);
const port = Number.isFinite(portValue) && portValue > 0 ? portValue : 4000;

const allowedOrigins = (process.env.CORS_ORIGIN ?? "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: isProd ? (allowedOrigins.length ? allowedOrigins : false) : true,
  })
);

app.use(
  "/graphql",
  graphqlHTTP({
    schema: schema,
    graphiql: !isProd,
  })
);

connectToDatabase()
  .then(() => {
    app.listen(port, () =>
      console.log(`Server started on port ${port}!`)
    );
  })
  .catch((err) => {
    console.error("Failed to connect to database.", err);
    process.exit(1);
  });
