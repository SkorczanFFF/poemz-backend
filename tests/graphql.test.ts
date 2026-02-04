import { graphql, type GraphQLError } from "graphql";
import mongoose from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import schema from "../src/handlers/handlers";
import { connectToDatabase } from "../src/utils/connection";
import User from "../src/models/User";
import Poem from "../src/models/Poem";
import Comment from "../src/models/Comment";

let replSet: MongoMemoryReplSet;

type GraphQLResult<T> = {
  data?: T | null;
  errors?: readonly GraphQLError[];
};

const executeGraphQL = async <T>(
  source: string,
  variables?: Record<string, unknown>
): Promise<GraphQLResult<T>> => {
  return (await graphql({
    schema,
    source,
    variableValues: variables,
  })) as GraphQLResult<T>;
};

type SignupResponse = {
  signup: { id: string; name: string; email: string };
};

type SigninResponse = {
  signin: { id: string; name: string; email: string };
};

type AddPoemResponse = {
  addPoem: { id: string; title: string };
};

type AddCommentResponse = {
  addCommentToPoem: { id: string; text: string };
};

const signupMutation = `
  mutation Signup($name: String!, $email: String!, $password: String!) {
    signup(name: $name, email: $email, password: $password) {
      id
      name
      email
    }
  }
`;

const signinMutation = `
  mutation Signin($email: String!, $password: String!) {
    signin(email: $email, password: $password) {
      id
      name
      email
    }
  }
`;

const addPoemMutation = `
  mutation AddPoem($title: String!, $content: String!, $date: String!, $user: ID!) {
    addPoem(title: $title, content: $content, date: $date, user: $user) {
      id
      title
    }
  }
`;

const addCommentMutation = `
  mutation AddComment($poem: ID!, $user: ID!, $text: String!, $date: String!) {
    addCommentToPoem(poem: $poem, user: $user, text: $text, date: $date) {
      id
      text
    }
  }
`;

beforeAll(async () => {
  replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1 },
  });
  process.env.MONGODB_URI = replSet.getUri();
  await connectToDatabase();
});

afterEach(async () => {
  if (mongoose.connection.readyState === 1 && mongoose.connection.db) {
    await mongoose.connection.db.dropDatabase();
  }
});

afterAll(async () => {
  await mongoose.disconnect();
  await replSet.stop();
});

it("signs up and signs in users without exposing passwords", async () => {
  const signupResult = await executeGraphQL<SignupResponse>(signupMutation, {
    name: "Test User",
    email: "test@example.com",
    password: "password123",
  });

  expect(signupResult.errors).toBeUndefined();
  expect(signupResult.data?.signup.email).toBe("test@example.com");

  const passwordQuery = await executeGraphQL<{ users: { password: string }[] }>(
    `query { users { password } }`
  );
  expect(passwordQuery.errors?.[0].message).toContain(
    "Cannot query field"
  );

  const signinResult = await executeGraphQL<SigninResponse>(signinMutation, {
    email: "test@example.com",
    password: "password123",
  });
  expect(signinResult.errors).toBeUndefined();
  expect(signinResult.data?.signin.email).toBe("test@example.com");

  const badSignin = await executeGraphQL<SigninResponse>(signinMutation, {
    email: "test@example.com",
    password: "wrong-password",
  });
  expect(badSignin.errors?.[0].message).toBe("Incorrect password");
});

it("deletes poem cleanup removes comments and references", async () => {
  const userOne = await executeGraphQL<SignupResponse>(signupMutation, {
    name: "Author",
    email: "author@example.com",
    password: "password123",
  });
  const userTwo = await executeGraphQL<SignupResponse>(signupMutation, {
    name: "Commenter",
    email: "commenter@example.com",
    password: "password123",
  });

  const poemResult = await executeGraphQL<AddPoemResponse>(addPoemMutation, {
    title: "Test Poem",
    content: "A poem.",
    date: new Date().toISOString(),
    user: userOne.data?.signup.id,
  });

  const commentResult = await executeGraphQL<AddCommentResponse>(
    addCommentMutation,
    {
    poem: poemResult.data?.addPoem.id,
    user: userTwo.data?.signup.id,
    text: "Nice!",
    date: new Date().toISOString(),
    }
  );

  const deletePoemResult = await executeGraphQL<{ deletePoem: { id: string } }>(
    `mutation DeletePoem($id: ID!) { deletePoem(id: $id) { id } }`,
    { id: poemResult.data?.addPoem.id }
  );
  expect(deletePoemResult.errors).toBeUndefined();

  const deletedPoem = await Poem.findById(poemResult.data?.addPoem.id);
  const deletedComment = await Comment.findById(
    commentResult.data?.addCommentToPoem.id
  );
  const author = await User.findById(userOne.data?.signup.id);
  const commenter = await User.findById(userTwo.data?.signup.id);

  expect(deletedPoem).toBeNull();
  expect(deletedComment).toBeNull();
  expect(author?.poems).toHaveLength(0);
  expect(commenter?.comments).toHaveLength(0);
});

it("deletes user and removes related data across users", async () => {
  const userOne = await executeGraphQL<SignupResponse>(signupMutation, {
    name: "Owner",
    email: "owner@example.com",
    password: "password123",
  });
  const userTwo = await executeGraphQL<SignupResponse>(signupMutation, {
    name: "Visitor",
    email: "visitor@example.com",
    password: "password123",
  });

  const poemResult = await executeGraphQL<AddPoemResponse>(addPoemMutation, {
    title: "Owner Poem",
    content: "Owner's poem.",
    date: new Date().toISOString(),
    user: userOne.data?.signup.id,
  });

  const commentResult = await executeGraphQL<AddCommentResponse>(
    addCommentMutation,
    {
    poem: poemResult.data?.addPoem.id,
    user: userTwo.data?.signup.id,
    text: "Great!",
    date: new Date().toISOString(),
    }
  );

  const deleteUserResult = await executeGraphQL<{ deleteUser: { id: string } }>(
    `mutation DeleteUser($id: ID!) { deleteUser(id: $id) { id } }`,
    { id: userOne.data?.signup.id }
  );
  expect(deleteUserResult.errors).toBeUndefined();

  const deletedUser = await User.findById(userOne.data?.signup.id);
  const deletedPoem = await Poem.findById(poemResult.data?.addPoem.id);
  const deletedComment = await Comment.findById(
    commentResult.data?.addCommentToPoem.id
  );
  const remainingUser = await User.findById(userTwo.data?.signup.id);

  expect(deletedUser).toBeNull();
  expect(deletedPoem).toBeNull();
  expect(deletedComment).toBeNull();
  expect(remainingUser?.comments).toHaveLength(0);
});

it("returns null for randomPoem when empty and a poem when present", async () => {
  const emptyResult = await executeGraphQL<{ randomPoem: { id: string } | null }>(
    `query { randomPoem { id } }`
  );
  expect(emptyResult.errors).toBeUndefined();
  expect(emptyResult.data?.randomPoem).toBeNull();

  const user = await executeGraphQL<SignupResponse>(signupMutation, {
    name: "Random",
    email: "random@example.com",
    password: "password123",
  });

  await executeGraphQL<AddPoemResponse>(addPoemMutation, {
    title: "Random Poem",
    content: "Random content.",
    date: new Date().toISOString(),
    user: user.data?.signup.id,
  });

  const randomResult = await executeGraphQL<{
    randomPoem: { id: string; title: string } | null;
  }>(`query { randomPoem { id title } }`);
  expect(randomResult.errors).toBeUndefined();
  expect(randomResult.data?.randomPoem).toBeTruthy();
});
