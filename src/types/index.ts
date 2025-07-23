import { Document, Types } from "mongoose";

// User interfaces
export interface IUser {
  name: string;
  email: string;
  password: string;
  poems: Types.ObjectId[];
  comments: Types.ObjectId[];
}

export interface IUserDocument extends IUser, Document {}

// Poem interfaces
export interface IPoem {
  title: string;
  content: string;
  date: Date;
  user: Types.ObjectId;
  comments: Types.ObjectId[];
}

export interface IPoemDocument extends IPoem, Document {}

// Comment interfaces
export interface IComment {
  text: string;
  date: Date;
  poem: Types.ObjectId;
  user: Types.ObjectId;
}

export interface ICommentDocument extends IComment, Document {}

// GraphQL Context type
export interface GraphQLContext {
  // Add context properties here when authentication is implemented
}

// Common resolver argument types
export interface ResolverArgs {
  [key: string]: any;
}

export interface IdArgs {
  id: string;
}

export interface SignupArgs {
  name: string;
  email: string;
  password: string;
}

export interface SigninArgs {
  email: string;
  password: string;
}

export interface PoemArgs {
  title: string;
  content: string;
  date: string;
  user: string;
}

export interface UpdatePoemArgs {
  id: string;
  title: string;
  content: string;
}

export interface CommentArgs {
  poem: string;
  user: string;
  text: string;
  date: string;
}
