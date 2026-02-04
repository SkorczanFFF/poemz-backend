import { Schema, model } from "mongoose";
import { ICommentDocument } from "../types";

const commentSchema = new Schema<ICommentDocument>({
  text: {
    type: String,
    required: true,
  },
  date: {
    type: Date,
    required: true,
  },
  poem: {
    type: Schema.Types.ObjectId,
    ref: "Poem",
    required: true,
  },
  user: {
    type: Schema.Types.ObjectId,
    ref: "User",
    required: true,
  },
});

export default model<ICommentDocument>("Comment", commentSchema);
