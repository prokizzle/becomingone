// The greeting names today's weekday, and Home stays mounted across midnight.
import { act } from 'react-test-renderer';
import { render } from '../../testing/render.testutil';
import { HomeGreeting } from './HomeGreeting';

function text(node: { children: unknown[] } | string): string {
  if (typeof node === 'string') return node;
  return node.children.map((child) => text(child as { children: unknown[] } | string)).join('');
}

describe('HomeGreeting', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('moves to the next weekday at local midnight without remounting', async () => {
    // Wednesday 10 June 2026, a minute before midnight.
    jest.setSystemTime(new Date(2026, 5, 10, 23, 59));
    const screen = await render(<HomeGreeting dayNumber={3} />);
    const shown = () => text(screen.toJSON() as unknown as { children: unknown[] });
    expect(shown()).toContain('WEDNESDAY');
    await act(async () => {
      jest.advanceTimersByTime(60_000);
    });
    expect(shown()).toContain('THURSDAY');
    await act(async () => screen.unmount());
  });
});
