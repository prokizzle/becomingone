// A zone with daylight-saving time, so the 23-hour day is real.
process.env.TZ = 'America/New_York';

import { act } from 'react-test-renderer';
import { AppState, type AppStateStatus, Text } from 'react-native';
import { render } from '../testing/render.testutil';
import { useLocalDay } from './useLocalDay';

type Listener = (state: AppStateStatus) => void;

let listeners: Listener[] = [];
const remove = jest.fn();

function Probe({ onRender }: { onRender: () => void }) {
  const day = useLocalDay();
  onRender();
  return <Text>{day}</Text>;
}

async function mount() {
  const onRender = jest.fn();
  const renderer = await render(<Probe onRender={onRender} />);
  const day = () => renderer.root.findAll((node) => node.type === Text)[0].props.children as string;
  return { renderer, day, onRender };
}

async function advance(ms: number) {
  await act(async () => {
    jest.advanceTimersByTime(ms);
  });
}

async function foreground(state: AppStateStatus = 'active') {
  await act(async () => {
    for (const listener of listeners) listener(state);
  });
}

beforeEach(() => {
  jest.useFakeTimers();
  listeners = [];
  remove.mockClear();
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
    listeners.push(listener as Listener);
    return { remove } as unknown as ReturnType<typeof AppState.addEventListener>;
  });
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('useLocalDay', () => {
  it('starts on the local day', async () => {
    jest.setSystemTime(new Date(2026, 5, 10, 9));
    const { day } = await mount();
    expect(day()).toBe('2026-06-10');
  });

  it('turns over at local midnight while the screen stays mounted', async () => {
    jest.setSystemTime(new Date(2026, 5, 10, 23, 59));
    const { day } = await mount();
    await advance(59_000);
    expect(day()).toBe('2026-06-10');
    await advance(1_000);
    expect(day()).toBe('2026-06-11');
  });

  it('keeps turning over on the following nights', async () => {
    jest.setSystemTime(new Date(2026, 5, 10, 12));
    const { day } = await mount();
    await advance(12 * 3_600_000);
    expect(day()).toBe('2026-06-11');
    await advance(24 * 3_600_000);
    expect(day()).toBe('2026-06-12');
  });

  it('turns over after the 23-hour spring-forward day, not an hour late', async () => {
    jest.setSystemTime(new Date(2026, 2, 8));
    const { day } = await mount();
    await advance(23 * 3_600_000 - 1);
    expect(day()).toBe('2026-03-08');
    await advance(1);
    expect(day()).toBe('2026-03-09');
  });

  it('catches up when the app comes back to the foreground on a new day', async () => {
    jest.setSystemTime(new Date(2026, 5, 10, 22));
    const { day } = await mount();
    // Suspended apps run no timers: move the clock without firing them.
    jest.setSystemTime(new Date(2026, 5, 12, 8));
    await foreground('background');
    expect(day()).toBe('2026-06-10');
    await foreground('active');
    expect(day()).toBe('2026-06-12');
  });

  it('re-renders on foreground only when the day changed', async () => {
    jest.setSystemTime(new Date(2026, 5, 10, 9));
    const { onRender } = await mount();
    const renders = onRender.mock.calls.length;
    jest.setSystemTime(new Date(2026, 5, 10, 15));
    await foreground('active');
    expect(onRender.mock.calls.length).toBe(renders);
  });

  it('stops its timer and listener on unmount', async () => {
    jest.setSystemTime(new Date(2026, 5, 10, 9));
    const setTimeoutSpy = jest.spyOn(global, 'setTimeout');
    const clearTimeoutSpy = jest.spyOn(global, 'clearTimeout');
    const { renderer } = await mount();
    // The midnight timer: 15 hours from 09:00.
    const index = setTimeoutSpy.mock.calls.findIndex(([, ms]) => ms === 15 * 3_600_000);
    expect(index).toBeGreaterThanOrEqual(0);
    const midnightTimer = setTimeoutSpy.mock.results[index].value;
    await act(async () => renderer.unmount());
    expect(remove).toHaveBeenCalledTimes(1);
    expect(clearTimeoutSpy).toHaveBeenCalledWith(midnightTimer);
  });
});
