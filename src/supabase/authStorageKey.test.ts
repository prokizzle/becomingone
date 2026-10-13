import { createClient } from '@supabase/supabase-js';

import { authStorageKeyFor } from './authStorageKey';

describe('authStorageKeyFor (SAT-139)', () => {
  it.each(['https://abcdefghijklmnop.supabase.co', 'https://placeholder.supabase.co'])(
    'is the key supabase-js itself would use for %s, so passing it explicitly moves no stored session',
    (url) => {
      const client = createClient(url, 'anon-key', { auth: { persistSession: false, autoRefreshToken: false } });
      expect(authStorageKeyFor(url)).toBe((client as unknown as { storageKey: string }).storageKey);
      expect(authStorageKeyFor(url)).toBe(`sb-${new URL(url).hostname.split('.')[0]}-auth-token`);
    },
  );
});
