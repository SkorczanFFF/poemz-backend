# Poemz Backend

A GraphQL-powered backend service for the Poemz application built with Node.js, Express, and MongoDB.

## Repository History

**Note**: On 23.07.2025, this backend was split from the original `poemz-mern-graphql` repository into a separate dedicated backend repository for better maintainability and deployment flexibility.

## Tech Stack

- **Runtime**: Node.js
- **Framework**: Express.js v4.18
- **API**: GraphQL with express-graphql
- **Database**: MongoDB Atlas with Mongoose v8
- **Language**: TypeScript v5.2
- **Password Hashing**: bcryptjs
- **Development**: Nodemon, ts-node, concurrently

## Features

### API Features

- GraphQL API with queries and mutations
- GraphiQL enabled in non-production environments
- Basic error handling for common failure cases

### Database Features

- MongoDB Atlas integration via Mongoose
- Relationship handling between Users, Poems, and Comments
- Transactional writes for multi-document operations (requires replica set)

### Development Features

- TypeScript compilation with hot reload
- Environment configuration with dotenv
- Database seeding with sample data
- Concurrent development workflow

## Project Structure

```
src/
├── app.ts              # Application entry point and Express setup
├── models/             # MongoDB models
│   ├── User.ts         # User model with poems and comments references
│   ├── Poem.ts         # Poem model with user and comments references
│   └── Comment.ts      # Comment model linking users and poems
├── schema/             # GraphQL type definitions
│   └── schema.ts       # GraphQL object types (UserType, PoemType, CommentType)
├── handlers/           # GraphQL schema and resolvers
│   └── handlers.ts     # Complete GraphQL schema with queries and mutations
├── types/              # TypeScript type definitions
│   └── index.ts        # Interface definitions for models and resolvers
├── utils/              # Utility functions
│   ├── connection.ts   # MongoDB Atlas connection setup
│   └── seedData.ts     # Sample data for database seeding
└── scripts/            # Utility scripts
    └── seed.ts         # Database seeding script
```

## API Documentation

### GraphQL Schema

#### Types

```graphql
type User {
  id: ID!
  name: String!
  email: String!
  poems: [Poem!]!
  comments: [Comment!]!
}

type Poem {
  id: ID!
  title: String!
  content: String!
  date: String!
  user: User!
  comments: [Comment!]!
}

type Comment {
  id: ID!
  text: String!
  date: String!
  user: User!
  poem: Poem!
}
```

#### Queries

```graphql
type Query {
  users: [User!]! # Get all users
  user(id: ID!): User # Get user by ID
  poems: [Poem!]! # Get all poems
  comments: [Comment!]! # Get all comments
  randomPoem: Poem # Get a random poem
}
```

#### Mutations

```graphql
type Mutation {
  # User operations
  signup(name: String!, email: String!, password: String!): User!
  signin(email: String!, password: String!): User!
  deleteUser(id: ID!): User!

  # Poem operations
  addPoem(title: String!, content: String!, date: String!, user: ID!): Poem!
  updatePoem(id: ID!, title: String!, content: String!): Poem!
  deletePoem(id: ID!): Poem!

  # Comment operations
  addCommentToPoem(poem: ID!, user: ID!, text: String!, date: String!): Comment!
  deleteComment(id: ID!): Comment!
}
```

## Getting Started

### Prerequisites

- Node.js (v14 or higher)
- MongoDB Atlas account
- npm or yarn package manager

### Installation

1. Clone the repository
2. Install dependencies:

```bash
npm install
```

3. Create a `.env` file with either a full connection string or the
   individual MongoDB parts:

```
MONGODB_URI=mongodb+srv://user:pass@cluster.mongodb.net/?retryWrites=true&w=majority
PORT=4000
```

Or:

```
MONGODB_USER=your_mongodb_username
MONGODB_PASSWORD=your_mongodb_password
MONGODB_DATABASE=your_database_name
PORT=4000
```

Optional:

```
NODE_ENV=development
CORS_ORIGIN=http://localhost:3000
BCRYPT_SALT_ROUNDS=12
```

### Database Setup

To populate the database with sample data:

```bash
npm run seed
```

This will create:

- 3 sample users (John Doe, Jane Smith, Robert Frost) with password: "password123"
- Sample poems with classic poetry content
- Sample comments linking users and poems

### Development

Run the development server with hot reload:

```bash
npm run dev
```

The server will start on `http://localhost:4000`. GraphiQL is enabled when
`NODE_ENV` is not set to `production`.

### Production

Build the TypeScript code:

```bash
npm run build
```

Start the production server:

```bash
npm start
```

### Testing

Run the test suite (uses an in-memory MongoDB replica set):

```bash
npm test
```

## Available Scripts

- `npm run dev` - Start development server with TypeScript watch mode and nodemon
- `npm run build` - Compile TypeScript to JavaScript in `dist/` directory
- `npm start` - Start production server from compiled JavaScript
- `npm test` - Run Jest test suite (uses in-memory MongoDB)
- `npm run seed` - Populate database with sample data using ts-node

## Implementation Status

### ✅ Completed Features

- GraphQL API with express-graphql
- User registration and authentication (basic)
- CRUD operations for poems and comments
- MongoDB integration with Mongoose
- Database relationships and referential integrity cleanup
- Transactional multi-document writes
- TypeScript implementation
- Database seeding functionality
- Jest tests for core GraphQL flows

### 🚧 In Progress / TODO

- JWT token authentication implementation
- Input validation and sanitization
- Rate limiting
- Error handling improvements
- API documentation with GraphQL schema introspection
- Docker containerization

### 📝 Notes

- Authentication is basic (password hashing only) - JWT implementation pending
- Environment variables support full `MONGODB_URI` or Atlas component format
- CORS is environment-aware (configure `CORS_ORIGIN` for production)

## Error Handling

The backend implements basic error handling:

- User registration validation (duplicate email check)
- Password verification for signin
- Existence checks for users, poems, and comments
- Database transaction rollback on failures
- Mongoose validation errors

## Security

Current security measures:

- Password hashing with bcryptjs
- Password fields are not exposed via the GraphQL schema
- Input existence validation
- Transaction-based data integrity
- Environment-aware CORS configuration

**Note**: JWT authentication, input sanitization, and rate limiting are planned but not yet implemented.

## Contributing

1. Fork the repository
2. Create your feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add some amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## License

This project is licensed under the ISC License.
