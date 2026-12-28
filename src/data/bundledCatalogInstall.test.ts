// The install half of the bundled catalog: it copies the sample into the app's documents and
// answers catalog.json's URL. expo-file-system's File.write is asynchronous, so the URL must not
// be answered before the write lands, or the first read finds no file (seen on Android as a
// first launch whose Today card never fills).

const mockPendingWrites: Array<() => void> = [];
const mockWritten = new Set<string>();

jest.mock('expo-file-system', () => {
  class Directory {
    uri: string;
    constructor(parent: unknown, name: string) {
      this.uri = `${String((parent as { uri?: string }).uri ?? parent)}/${name}`;
    }
    create() {}
  }
  class File {
    uri: string;
    constructor(parent: unknown, name: string) {
      this.uri = `${(parent as { uri: string }).uri}/${name}`;
    }
    get exists() {
      return mockWritten.has(this.uri);
    }
    write() {
      return new Promise<void>((resolve) => {
        mockPendingWrites.push(() => {
          mockWritten.add(this.uri);
          resolve();
        });
      });
    }
  }
  return { Directory, File, Paths: { document: 'file:///documents' } };
});

jest.mock('./catalogAssets.generated', () => ({ catalogDocument: { catalog: 'sample' }, catalogFiles: {} }));

import { bundledCatalogUrl } from './bundledCatalog';

describe('bundledCatalogUrl', () => {
  test('answers only after catalog.json is written', async () => {
    let answered: string | null = null;
    const url = bundledCatalogUrl().then((u) => {
      answered = u;
      return u;
    });
    // Let every step before the write run.
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(answered).toBeNull();

    for (const finish of mockPendingWrites.splice(0)) finish();
    await expect(url).resolves.toBe('file:///documents/catalog/catalog.json');
    expect(mockWritten.has('file:///documents/catalog/catalog.json')).toBe(true);
  });
});
