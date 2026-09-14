import { getDocs, getDoc, query } from '@react-native-firebase/firestore';
import { getCourse, getMeditation, getChunksForMeditation } from './firestore';

jest.mock('@react-native-firebase/firestore', () => ({
  getFirestore: () => ({}),
  collection: (_db: unknown, path: string) => ({ path }),
  doc: (ref: { path: string }, id: string) => ({ path: `${ref.path}/${id}` }),
  getDoc: jest.fn(),
  getDocs: jest.fn(),
  where: (...args: unknown[]) => ({ where: args }),
  orderBy: (...args: unknown[]) => ({ orderBy: args }),
  query: jest.fn((...args) => ({ query: args })),
}));

it.each([getCourse, getMeditation])('reads documents and retains the document id', async (read) => {
  jest.mocked(getDoc).mockResolvedValueOnce({ exists: () => true, id: 'real-id', data: () => ({ id: 'stale', title: 'Title' }) } as never);
  expect(await read('requested-id')).toEqual({ id: 'real-id', title: 'Title' });
  jest.mocked(getDoc).mockResolvedValueOnce({ exists: () => false } as never);
  expect(await read('missing')).toBeNull();
});

it('filters chunks by meditation and requests playback order', async () => {
  jest.mocked(getDocs).mockResolvedValueOnce({ docs: [{ id: 'chunk-id', data: () => ({ order: 1 }) }] } as never);
  expect(await getChunksForMeditation('meditation')).toEqual([{ id: 'chunk-id', order: 1 }]);
  expect(query).toHaveBeenCalledWith({ path: 'chunks' },
    { where: ['meditationId', '==', 'meditation'] }, { orderBy: ['order', 'asc'] });
});
