import {
  GraphQLID,
  GraphQLList,
  GraphQLNonNull,
  GraphQLObjectType,
  GraphQLSchema,
  GraphQLString,
} from "graphql";
import { CommentType, PoemType, UserType } from "../schema/schema";
import User from "../models/User";
import Poem from "../models/Poem";
import Comment from "../models/Comment";
import { startSession } from "mongoose";
import { compare, hash } from "bcryptjs";
import {
  IUserDocument,
  IPoemDocument,
  ICommentDocument,
  SignupArgs,
  SigninArgs,
  PoemArgs,
  UpdatePoemArgs,
  CommentArgs,
  IdArgs,
} from "../types";

const DEFAULT_SALT_ROUNDS = 12;

const getSaltRounds = () => {
  const parsed = Number.parseInt(process.env.BCRYPT_SALT_ROUNDS ?? "", 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_SALT_ROUNDS;
};

const parseDateOrThrow = (value: string, label: string) => {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    throw new Error(`${label} must be a valid date.`);
  }
  return parsed;
};

const RootQuery = new GraphQLObjectType({
  name: "RootQuery",
  fields: {
    //get all users
    users: {
      type: new GraphQLList(UserType),
      async resolve() {
        return await User.find();
      },
    },
    //get use by id
    user: {
      type: UserType,
      args: { id: { type: GraphQLNonNull(GraphQLID) } },
      async resolve(parent, { id }) {
        return User.findById(id).populate("poems");
      },
    },
    //get all poems
    poems: {
      type: new GraphQLList(PoemType),
      async resolve() {
        return await Poem.find();
      },
    },
    //get all comments
    comments: {
      type: new GraphQLList(CommentType),
      async resolve() {
        return await Comment.find();
      },
    },
    randomPoem: {
      type: PoemType,
      async resolve() {
        const count = await Poem.countDocuments();
        if (count === 0) {
          return null;
        }
        const randomOffset = Math.floor(Math.random() * count);
        return await Poem.findOne().skip(randomOffset);
      },
    },
  },
});

const mutations = new GraphQLObjectType({
  name: "mutations",
  fields: {
    //user signup
    signup: {
      type: UserType,
      args: {
        name: { type: GraphQLNonNull(GraphQLString) },
        email: { type: GraphQLNonNull(GraphQLString) },
        password: { type: GraphQLNonNull(GraphQLString) },
      },
      async resolve(
        parent: any,
        { name, email, password }: SignupArgs
      ): Promise<IUserDocument> {
        try {
          let existingUser = await User.findOne({ email });
          if (existingUser) {
            throw new Error("User with this email already exists!");
          }
          const encryptedPass = await hash(password, getSaltRounds());
          const user = new User({ name, email, password: encryptedPass });
          return await user.save();
        } catch (err) {
          if (
            err &&
            typeof err === "object" &&
            "code" in err &&
            (err as { code?: number }).code === 11000
          ) {
            throw new Error("User with this email already exists!");
          }
          throw new Error("User signup failed. Please try again later.");
        }
      },
    },

    // user signin
    signin: {
      type: UserType,
      args: {
        email: { type: GraphQLNonNull(GraphQLString) },
        password: { type: GraphQLNonNull(GraphQLString) },
      },
      async resolve(
        parent: any,
        { email, password }: SigninArgs
      ): Promise<IUserDocument> {
        try {
          const existingUser = await User.findOne({ email }).select("+password");
          if (!existingUser || !existingUser.password) {
            throw new Error(
              "Error! There is no registered user with this email account."
            );
          }
          const passwordMatches = await compare(password, existingUser.password);
          if (!passwordMatches) {
            throw new Error("Incorrect password");
          }
          const safeUser = await User.findById(existingUser._id);
          if (!safeUser) {
            throw new Error("User not found.");
          }
          return safeUser;
        } catch (err) {
          throw new Error(
            err instanceof Error ? err.message : "Authentication failed"
          );
        }
      },
    },
    //user delete
    deleteUser: {
      type: UserType,
      args: {
        id: { type: GraphQLNonNull(GraphQLID) },
      },
      async resolve(parent, { id }) {
        const session = await startSession();
        try {
          session.startTransaction();
          const existingUser = await User.findById(id).session(session);
          if (!existingUser) {
            throw new Error("User not found.");
          }

          const poemIds = existingUser.poems ?? [];
          const commentDocs = await Comment.find(
            {
              $or: [{ user: existingUser._id }, { poem: { $in: poemIds } }],
            },
            "_id"
          ).session(session);
          const commentIds = commentDocs.map((comment) => comment._id);

          if (commentIds.length > 0) {
            await User.updateMany(
              { comments: { $in: commentIds } },
              { $pull: { comments: { $in: commentIds } } },
              { session }
            );
            await Poem.updateMany(
              { comments: { $in: commentIds } },
              { $pull: { comments: { $in: commentIds } } },
              { session }
            );
            await Comment.deleteMany(
              { _id: { $in: commentIds } },
              { session }
            );
          }

          if (poemIds.length > 0) {
            await Poem.deleteMany({ _id: { $in: poemIds } }, { session });
          }

          await existingUser.deleteOne({ session });
          await session.commitTransaction();
          return existingUser;
        } catch (err) {
          await session.abortTransaction();
          throw new Error(
            err instanceof Error ? err.message : "Failed to delete user"
          );
        } finally {
          await session.endSession();
        }
      },
    },

    //add new poem
    addPoem: {
      type: PoemType,
      args: {
        title: { type: GraphQLNonNull(GraphQLString) },
        content: { type: GraphQLNonNull(GraphQLString) },
        date: { type: GraphQLNonNull(GraphQLString) },
        user: { type: GraphQLNonNull(GraphQLID) },
      },
      async resolve(
        parent: any,
        { title, content, date, user }: PoemArgs
      ): Promise<IPoemDocument> {
        const session = await startSession();
        try {
          session.startTransaction();
          const parsedDate = parseDateOrThrow(date, "date");
          const existingUser = await User.findById(user).session(session);
          if (!existingUser) {
            throw new Error("User not found!");
          }
          const poem = new Poem({
            title,
            content,
            date: parsedDate,
            user: existingUser._id,
          });
          existingUser.poems.push(poem._id);
          await existingUser.save({ session });

          const savedPoem = await poem.save({ session });
          await session.commitTransaction();
          return savedPoem;
        } catch (err) {
          await session.abortTransaction();
          throw new Error(
            err instanceof Error ? err.message : "Failed to create poem"
          );
        } finally {
          await session.endSession();
        }
      },
    },
    //update poem
    updatePoem: {
      type: PoemType,
      args: {
        id: { type: GraphQLNonNull(GraphQLID) },
        title: { type: GraphQLNonNull(GraphQLString) },
        content: { type: GraphQLNonNull(GraphQLString) },
      },
      async resolve(
        parent: any,
        { id, title, content }: UpdatePoemArgs
      ): Promise<IPoemDocument | null> {
        try {
          const existingPoem = await Poem.findById(id);
          if (!existingPoem) {
            throw new Error("Poem does not exist.");
          }
          return await Poem.findByIdAndUpdate(
            id,
            { title, content },
            { new: true }
          );
        } catch (err) {
          throw new Error(
            err instanceof Error ? err.message : "Failed to update poem"
          );
        }
      },
    },
    //delete poem
    deletePoem: {
      type: PoemType,
      args: {
        id: { type: GraphQLNonNull(GraphQLID) },
      },
      async resolve(parent: any, { id }: IdArgs): Promise<IPoemDocument> {
        const session = await startSession();
        try {
          session.startTransaction();
          const existingPoem = await Poem.findById(id).session(session);
          if (!existingPoem) {
            throw new Error("Poem not found.");
          }

          const commentDocs = await Comment.find(
            { poem: existingPoem._id },
            "_id"
          ).session(session);
          const commentIds = commentDocs.map((comment) => comment._id);

          if (commentIds.length > 0) {
            await User.updateMany(
              { comments: { $in: commentIds } },
              { $pull: { comments: { $in: commentIds } } },
              { session }
            );
            await Comment.deleteMany(
              { _id: { $in: commentIds } },
              { session }
            );
          }

          await User.updateOne(
            { _id: existingPoem.user },
            { $pull: { poems: existingPoem._id } },
            { session }
          );
          await existingPoem.deleteOne({ session });
          await session.commitTransaction();
          return existingPoem;
        } catch (err) {
          await session.abortTransaction();
          throw new Error(
            err instanceof Error ? err.message : "Failed to delete poem"
          );
        } finally {
          await session.endSession();
        }
      },
    },
    //add comment to poem
    addCommentToPoem: {
      type: CommentType,
      args: {
        poem: { type: GraphQLNonNull(GraphQLID) },
        user: { type: GraphQLNonNull(GraphQLID) },
        text: { type: GraphQLNonNull(GraphQLString) },
        date: { type: GraphQLNonNull(GraphQLString) },
      },
      async resolve(
        parent: any,
        { user, poem, text, date }: CommentArgs
      ): Promise<ICommentDocument> {
        const session = await startSession();
        try {
          session.startTransaction();
          const parsedDate = parseDateOrThrow(date, "date");
          const existingUser = await User.findById(user).session(session);
          const existingPoem = await Poem.findById(poem).session(session);
          if (!existingPoem || !existingUser) {
            throw new Error("User or poem does not exist!");
          }
          const comment = new Comment({
            poem,
            user,
            text,
            date: parsedDate,
          });
          existingUser.comments.push(comment._id);
          existingPoem.comments.push(comment._id);
          await existingPoem.save({ session });
          await existingUser.save({ session });
          const savedComment = await comment.save({ session });
          await session.commitTransaction();
          return savedComment;
        } catch (err) {
          await session.abortTransaction();
          throw new Error(
            err instanceof Error ? err.message : "Failed to create comment"
          );
        } finally {
          await session.endSession();
        }
      },
    },
    // delete comment from poem
    deleteComment: {
      type: CommentType,
      args: {
        id: { type: GraphQLNonNull(GraphQLID) },
      },
      async resolve(parent: any, { id }: IdArgs): Promise<ICommentDocument> {
        const session = await startSession();
        try {
          session.startTransaction();
          const comment = await Comment.findById(id).session(session);
          if (!comment) {
            throw new Error("Comment not found!");
          }

          await User.updateOne(
            { _id: comment.user },
            { $pull: { comments: comment._id } },
            { session }
          );
          await Poem.updateOne(
            { _id: comment.poem },
            { $pull: { comments: comment._id } },
            { session }
          );

          await comment.deleteOne({ session });
          await session.commitTransaction();
          return comment;
        } catch (err) {
          await session.abortTransaction();
          throw new Error(
            err instanceof Error ? err.message : "Failed to delete comment"
          );
        } finally {
          await session.endSession();
        }
      },
    },
  },
});

export default new GraphQLSchema({ query: RootQuery, mutation: mutations });
