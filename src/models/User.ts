import { Schema, model } from "mongoose";
import { IUserDocument } from "../types";

const userSchema = new Schema<IUserDocument>({
  name: {
    type: String,
    required: true,
  },
  email: {
    type: String,
    required: true,
    unique: true,
  },
  password: {
    type: String,
    required: true,
    minLength: 6,
  },
  poems: [{ type: Schema.Types.ObjectId, ref: "Poem" }],
  comments: [{ type: Schema.Types.ObjectId, ref: "Comment" }],
});

export default model<IUserDocument>("User", userSchema);
