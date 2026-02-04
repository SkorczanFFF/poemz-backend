import { Schema, model } from "mongoose";
import { IPoemDocument } from "../types";

const poemSchema = new Schema<IPoemDocument>({
  title: {
    type: String,
    required: true,
  },
  content: {
    type: String,
    required: true,
  },
  date: {
    type: Date,
    required: true,
  },
  user: {
    type: Schema.Types.ObjectId,
    ref: "User",
    required: true,
  },
  comments: {
    type: [{ type: Schema.Types.ObjectId, ref: "Comment" }],
    default: [],
  },
});

export default model<IPoemDocument>("Poem", poemSchema);
