// One setting kept on this phone: it shows its fallback until the stored value loads, saves each
// change, and goes back (and says so) when a save fails.
import React from 'react';
import { act } from 'react-test-renderer';

import { render, settle } from '../testing/render.testutil';
import { type DeviceSetting, type DeviceSettingStore, useDeviceSetting } from './useDeviceSetting';

function harness<T>(store: DeviceSettingStore<T>, fallback: T, onSaveFailed = jest.fn()) {
  const seen: { current?: DeviceSetting<T> } = {};
  function Probe() {
    seen.current = useDeviceSetting(store, fallback, onSaveFailed);
    return null;
  }
  return { seen, onSaveFailed, element: <Probe /> };
}

describe('useDeviceSetting', () => {
  it('shows the fallback until the stored value loads, then the stored value', async () => {
    let resolveLoad: (v: boolean) => void = () => undefined;
    const store = { load: () => new Promise<boolean>((r) => (resolveLoad = r)), save: jest.fn(async () => undefined) };
    const { seen, element } = harness(store, true);
    await render(element);
    expect(seen.current).toMatchObject({ value: true, ready: false });
    await act(async () => resolveLoad(false));
    expect(seen.current).toMatchObject({ value: false, ready: true });
  });

  it('saves a change and shows it at once', async () => {
    const store = { load: async () => true, save: jest.fn(async (_v: boolean) => undefined) };
    const { seen, element } = harness(store, true);
    await render(element);
    await act(async () => seen.current?.set(false));
    expect(store.save).toHaveBeenCalledWith(false);
    expect(seen.current?.value).toBe(false);
  });

  it('a failed save goes back to the value before and reports it', async () => {
    const error = new Error('disk full');
    const store = { load: async () => 10 as number | null, save: jest.fn(async () => Promise.reject(error)) };
    const { seen, element, onSaveFailed } = harness<number | null>(store, null);
    await render(element);
    await act(async () => seen.current?.set(20));
    await settle();
    expect(seen.current?.value).toBe(10);
    expect(onSaveFailed).toHaveBeenCalledWith(error);
  });

  it('a change made before the stored value loads wins over it', async () => {
    let resolveLoad: (v: boolean) => void = () => undefined;
    const store = { load: () => new Promise<boolean>((r) => (resolveLoad = r)), save: jest.fn(async () => undefined) };
    const { seen, element } = harness(store, true);
    await render(element);
    await act(async () => seen.current?.set(false));
    await act(async () => resolveLoad(true));
    expect(seen.current).toMatchObject({ value: false, ready: true });
  });

  it('a load that fails keeps the fallback and is ready', async () => {
    const store = { load: async () => Promise.reject(new Error('disk')), save: jest.fn(async () => undefined) };
    const { seen, element } = harness<boolean>(store, true);
    await render(element);
    await settle();
    expect(seen.current).toMatchObject({ value: true, ready: true });
  });
});
