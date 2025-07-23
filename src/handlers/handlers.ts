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
import { compareSync, hashSync } from "bcryptjs";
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
type CachedPoem = {
  id: string;
  title: string;
  content: string;
  date: string;
  user: string;
};

let cachedRandomPoem: CachedPoem | null = null;
let cachedTime: number | null = null;

const RootQuery = new GraphQLObjectType({
  name: "RootQuery",
  fields: {
    //get all users
    users: {
      type: GraphQLList(UserType),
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
      type: GraphQLList(PoemType),
      async resolve() {
        return await Poem.find();
      },
    },
    //get all comments
    comments: {
      type: GraphQLList(CommentType),
      async resolve() {
        return await Comment.find();
      },
    },
    randomPoem: {
      type: PoemType,
      async resolve() {
        // Implement logic to fetch a random poem
        const randomPoem = await Poem.aggregate([{ $sample: { size: 1 } }]);

        // Return the randomly selected poem or null if no poem is found
        return randomPoem.length > 0 ? randomPoem[0] : null;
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
          const encryptedPass = hashSync(password);
          const user = new User({ name, email, password: encryptedPass });
          return await user.save();
        } catch (err) {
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
          const existingUser = await User.findOne({ email });
          if (!existingUser) {
            throw new Error(
              "Error! There is no registered user with this email account."
            );
          }
          const decryptedPass = compareSync(password, existingUser.password);
          if (!decryptedPass) {
            throw new Error("Incorrect password");
          }
          return existingUser;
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
        let existingUser;
        const session = await startSession();
        try {
          session.startTransaction({ session });
          existingUser = await User.findById(id).populate([
            "poems",
            "comments",
          ]);

          if (!existingUser) {
            throw new Error("User not found.");
          }

          const userPoems = existingUser.poems;
          const userComments = existingUser.comments;

          await Comment.deleteMany({
            _id: { $in: userComments.map((comment) => comment._id) },
          });

          await Poem.deleteMany({
            _id: { $in: userPoems.map((poem) => poem._id) },
          });

          for (const poem of userPoems) {
            const poemOwner = await User.findById(poem.user);
            if (poemOwner) {
              poemOwner.poems.pull(poem);
              await poemOwner.save({ session });
            }
          }

          for (const comment of userComments) {
            const commentOwner = await User.findById(comment.user);
            const commentPoem = await Poem.findById(comment.poem);

            if (commentOwner && commentPoem) {
              commentOwner.comments.pull(comment);
              commentPoem.comments.pull(comment);

              await commentOwner.save({ session });
              await commentPoem.save({ session });
            }
          }
          return await existingUser.deleteOne();
        } catch (err) {
          throw new Error(err);
        } finally {
          await session.commitTransaction();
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
          session.startTransaction({ session });
          const poem = new Poem({ title, content, date, user });
          const existingUser = await User.findById(user);
          if (!existingUser) {
            throw new Error("User not found!");
          }
          existingUser.poems.push(poem._id);
          await existingUser.save({ session });

          const savedPoem = await poem.save();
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
          session.startTransaction({ session });
          const existingPoem = await Poem.findById(id).populate("user");
          if (!existingPoem) {
            throw new Error("Poem not found.");
          }

          const existingUser = await User.findById(existingPoem.user);
          if (existingUser) {
            existingUser.poems = existingUser.poems.filter(
              (poemId) => poemId.toString() !== id
            );
            await existingUser.save({ session });
          }

          await session.commitTransaction();
          return await Poem.findByIdAndDelete(id);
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
          session.startTransaction({ session });
          const existingUser = await User.findById(user);
          const existingPoem = await Poem.findById(poem);
          if (!existingPoem || !existingUser) {
            throw new Error("User or poem does not exist!");
          }
          const comment = new Comment({
            poem,
            user,
            text,
            date,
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
          session.startTransaction({ session });
          const comment = await Comment.findById(id);
          if (!comment) {
            throw new Error("Comment not found!");
          }

          const existingUser = await User.findById(comment.user);
          const existingPoem = await Poem.findById(comment.poem);

          if (existingUser) {
            existingUser.comments = existingUser.comments.filter(
              (commentId) => commentId.toString() !== id
            );
            await existingUser.save({ session });
          }

          if (existingPoem) {
            existingPoem.comments = existingPoem.comments.filter(
              (commentId) => commentId.toString() !== id
            );
            await existingPoem.save({ session });
          }

          await session.commitTransaction();
          return await Comment.findByIdAndDelete(id);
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
