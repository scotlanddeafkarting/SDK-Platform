import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createMongoSessionStore, hashToken, SessionModel } from '../../src/auth/sessionStore.js';

let server: MongoMemoryServer | undefined;

beforeAll(async () => {
  server = await MongoMemoryServer.create();
  await mongoose.connect(server.getUri('sdk-api-test'));
  await mongoose.connection.syncIndexes();
});

afterAll(async () => {
  await mongoose.disconnect();
  await server?.stop();
});

const base = {
  userId: '200000000000000001',
  username: 'jamie',
  displayName: 'Jamie',
  avatar: null,
  roleIds: ['200000000000000002'],
  isServerOwner: false,
  rolesCheckedAt: new Date(),
};

describe('MongoDB session store', () => {
  it('saves only a hash of the token and finds the session by token', async () => {
    const store = createMongoSessionStore();
    const { token, session } = await store.create({
      ...base,
      expiresAt: new Date(Date.now() + 60_000),
    });
    expect(await SessionModel.exists({ tokenHash: token })).toBeNull();
    expect(await SessionModel.exists({ tokenHash: hashToken(token) })).not.toBeNull();
    expect((await store.findByToken(token))?.id).toBe(session.id);
  });

  it('ignores expired sessions', async () => {
    const store = createMongoSessionStore();
    const { token } = await store.create({ ...base, expiresAt: new Date(Date.now() - 1000) });
    expect(await store.findByToken(token)).toBeNull();
  });

  it('updates roles and deletes sessions', async () => {
    const store = createMongoSessionStore();
    const { token, session } = await store.create({
      ...base,
      expiresAt: new Date(Date.now() + 60_000),
    });
    await store.updateRoles(session.id, ['200000000000000009'], true, new Date());
    expect((await store.findByToken(token))?.roleIds).toEqual(['200000000000000009']);
    await store.delete(session.id);
    expect(await store.findByToken(token)).toBeNull();
  });
});
