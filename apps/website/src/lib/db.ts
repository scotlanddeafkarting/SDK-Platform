import 'server-only';
import mongoose from 'mongoose';
import { env } from './env';

const globalForDb = globalThis as unknown as { sdkDb?: Promise<typeof mongoose> };

/** One shared connection, reused across hot reloads in development. */
export function connectDb(): Promise<typeof mongoose> {
  if (!globalForDb.sdkDb) {
    mongoose.set('strictQuery', true);
    globalForDb.sdkDb = mongoose
      .connect(env().MONGODB_URI, { dbName: env().MONGODB_DB_NAME, serverSelectionTimeoutMS: 8000 })
      .catch((err: unknown) => {
        globalForDb.sdkDb = undefined;
        throw err;
      });
  }
  return globalForDb.sdkDb;
}
