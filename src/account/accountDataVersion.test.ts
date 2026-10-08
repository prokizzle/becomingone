import { bumpAccountDataVersion, getAccountDataVersion, subscribeAccountDataVersion } from './accountDataVersion';

describe('account data version (BOI-33)', () => {
  it('counts merges and tells each subscriber until it unsubscribes', () => {
    const listener = jest.fn();
    const before = getAccountDataVersion();
    const unsubscribe = subscribeAccountDataVersion(listener);
    bumpAccountDataVersion();
    expect(getAccountDataVersion()).toBe(before + 1);
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
    bumpAccountDataVersion();
    expect(listener).toHaveBeenCalledTimes(1);
    expect(getAccountDataVersion()).toBe(before + 2);
  });
});
