// The bundled closing bell (assets/sounds/bell.mp3, made by scripts/gen-bell.mjs) as a file URL
// the native players can open. expo-asset copies it out of the app bundle on first use.
import { Asset } from 'expo-asset';

export async function bundledBellUri(): Promise<string | null> {
  // Required here, not at the top: Metro bundles it either way, and a test that never rings the
  // bell never loads the sound file.
  const asset = await Asset.fromModule(require('../../assets/sounds/bell.mp3')).downloadAsync();
  return asset.localUri ?? null;
}
