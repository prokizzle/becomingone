// One listener setting kept on this phone (the closing bell, the default session length), read
// once and saved on each change. Settings are conveniences: the screen shows the fallback until
// the stored value loads, and a failed save goes back to the value before and is reported.
import { useCallback, useEffect, useRef, useState } from 'react';

export interface DeviceSettingStore<T> {
  load(): Promise<T>;
  save(value: T): Promise<void>;
}

export interface DeviceSetting<T> {
  value: T;
  /** False until the stored value has loaded. */
  ready: boolean;
  set(value: T): void;
}

/** `store` must keep its identity across renders: build it once, outside the component. */
export function useDeviceSetting<T>(
  store: DeviceSettingStore<T>,
  fallback: T,
  onSaveFailed: (error: unknown) => void,
): DeviceSetting<T> {
  const [value, setValue] = useState<T>(fallback);
  const [ready, setReady] = useState(false);
  const changed = useRef(false);
  const current = useRef<T>(fallback);

  useEffect(() => {
    let live = true;
    store
      .load()
      .then((stored) => {
        // A choice made while the stored value loaded is newer than it.
        if (!live || changed.current) return;
        current.current = stored;
        setValue(stored);
      })
      // The kit's stores load an unreadable value as the default; any other failure keeps the fallback.
      .catch(() => undefined)
      .finally(() => {
        if (live) setReady(true);
      });
    return () => {
      live = false;
    };
  }, [store]);

  const set = useCallback(
    (next: T) => {
      const before = current.current;
      changed.current = true;
      current.current = next;
      setValue(next);
      store.save(next).catch((error: unknown) => {
        if (current.current === next) {
          current.current = before;
          setValue(before);
        }
        onSaveFailed(error);
      });
    },
    [store, onSaveFailed],
  );

  return { value, ready, set };
}
