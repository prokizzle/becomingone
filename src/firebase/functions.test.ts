import { getFunctions, httpsCallable } from '@react-native-firebase/functions';
import { getStorage, ref, getDownloadURL as firebaseDownloadURL } from '@react-native-firebase/storage';
import { addDoc, collection, getFirestore } from '@react-native-firebase/firestore';
import { callable } from './functions';
import { getDownloadURL } from './storage';
import { saveReflection } from './reflections';

// Modular-only mocks deliberately expose no legacy default export or methods.
jest.mock('@react-native-firebase/functions', () => ({
  getFunctions: jest.fn(() => ({ app: 'default' })),
  httpsCallable: jest.fn(() => jest.fn(async (data) => ({ data: { echoed: data } }))),
}));
jest.mock('@react-native-firebase/storage', () => ({
  getStorage: jest.fn(() => ({ bucket: 'default' })),
  ref: jest.fn((_storage, path) => ({ path })),
  getDownloadURL: jest.fn(async () => 'https://x.com/file'),
}));
jest.mock('@react-native-firebase/firestore', () => ({
  getFirestore: jest.fn(() => ({ app: 'default' })),
  collection: jest.fn((_db, ...path) => ({ path })),
  addDoc: jest.fn(async () => ({ id: 'reflection-id' })),
  Timestamp: { now: () => 'local-time' },
  serverTimestamp: () => 'server-time',
}));
jest.mock('./auth', () => ({ ensureAnonymousAuth: async () => ({ uid: 'test-uid' }) }));
jest.mock('../supabase/config', () => ({ USE_SUPABASE: false }));
jest.mock('../supabase/reflections', () => ({ saveReflection: jest.fn() }));

it('passes callable name and payload and unwraps response data', async () => {
  const fn = callable<{ name: string }, { echoed: { name: string } }>('testFunction');
  expect(await fn({ name: 'test' })).toEqual({ echoed: { name: 'test' } });
  expect(httpsCallable).toHaveBeenCalledWith(getFunctions(), 'testFunction');
});

it('resolves the requested storage path using the default bucket', async () => {
  expect(await getDownloadURL('audio/lesson.mp3')).toBe('https://x.com/file');
  expect(ref).toHaveBeenCalledWith(getStorage(), 'audio/lesson.mp3');
  expect(firebaseDownloadURL).toHaveBeenCalledWith({ path: 'audio/lesson.mp3' });
});

it('writes a reflection to the authenticated user with local and server timestamps', async () => {
  const input = { lessonId: 'lesson', body: 'journal', moods: ['calm'] };
  expect(await saveReflection(input)).toBe('reflection-id');
  expect(collection).toHaveBeenCalledWith(getFirestore(), 'users', 'test-uid', 'reflections');
  expect(addDoc).toHaveBeenCalledWith({ path: ['users', 'test-uid', 'reflections'] }, {
    ...input, createdAt: 'local-time', serverCreatedAt: 'server-time',
  });
});
