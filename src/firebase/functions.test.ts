import { getFunctions, httpsCallable } from '@react-native-firebase/functions';
import { getStorage, ref, getDownloadURL as firebaseDownloadURL } from '@react-native-firebase/storage';
import { callable } from './functions';
import { getDownloadURL } from './storage';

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
