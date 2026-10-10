import { ensureSupabaseAuth, supabase } from './config';
import { createCatalogAudioSigner } from './catalogAudio';

/** The app's one signer: Storage signs as the signed-in reader, under the bucket's read policy. */
export const catalogAudio = createCatalogAudioSigner(async (bucket, keys, ttlSeconds) => {
  await ensureSupabaseAuth();
  const { data, error } = await supabase.storage.from(bucket).createSignedUrls([...keys], ttlSeconds);
  if (error) throw error;
  return data.map(item => ({ path: item.path, signedUrl: item.signedUrl, error: item.error }));
});
