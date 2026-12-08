import mongoose from 'mongoose';
import { env } from './env';

export type DbConnectionState = 'connected' | 'connecting' | 'disconnecting' | 'disconnected';

const READY_STATE_MAP: Record<number, DbConnectionState> = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

export function getDatabaseStatus(): DbConnectionState {
  return READY_STATE_MAP[mongoose.connection.readyState] ?? 'disconnected';
}

export async function connectDatabase(): Promise<void> {
  mongoose.set('strictQuery', true);

  try {
    await mongoose.connect(env.MONGODB_URI, {
      serverSelectionTimeoutMS: 10000,
      connectTimeoutMS: 10000,
    });
    console.log(`[db] Connected to MongoDB (${getDatabaseStatus()})`);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown MongoDB connection error';
    console.error(`[db] Initial MongoDB connection failed: ${message}`);
    // Do not crash on startup in development so /api/v1/health can report degraded status
    if (env.NODE_ENV === 'production') {
      throw error;
    }
  }
}

export async function disconnectDatabase(): Promise<void> {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}
