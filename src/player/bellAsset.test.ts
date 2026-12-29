import { Asset } from 'expo-asset';
import { bundledBellUri } from './bellAsset';

jest.mock('../../assets/sounds/bell.mp3', () => 42);

const fromModule = jest.mocked(Asset.fromModule);

function assetWith(localUri: string | null) {
  return { downloadAsync: jest.fn(async () => ({ localUri })) } as unknown as Asset;
}

describe('bundledBellUri', () => {
  it('answers the bundled bell’s local file URL', async () => {
    fromModule.mockReturnValue(assetWith('file:///cache/bell.mp3'));
    await expect(bundledBellUri()).resolves.toBe('file:///cache/bell.mp3');
    expect(fromModule).toHaveBeenCalledWith(42);
  });

  it('answers null when the asset has no local file', async () => {
    fromModule.mockReturnValue(assetWith(null));
    await expect(bundledBellUri()).resolves.toBeNull();
  });
});
