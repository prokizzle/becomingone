import { createSerialQueue } from './serialQueue';

describe('createSerialQueue', () => {
  it('runs each piece of work alone, in the order it was queued', async () => {
    const run = createSerialQueue();
    const order: string[] = [];
    let finishFirst: () => void = () => undefined;
    const first = run(async () => {
      order.push('first:start');
      await new Promise<void>((resolve) => (finishFirst = resolve));
      order.push('first:end');
      return 1;
    });
    const second = run(async () => {
      order.push('second');
      return 2;
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(order).toEqual(['first:start']);
    finishFirst();
    await expect(first).resolves.toBe(1);
    await expect(second).resolves.toBe(2);
    expect(order).toEqual(['first:start', 'first:end', 'second']);
  });

  it('hands a failure to its own caller and keeps running the rest', async () => {
    const run = createSerialQueue();
    const failure = new Error('disk');
    const failing = run(async () => {
      throw failure;
    });
    const next = run(async () => 'ok');
    await expect(failing).rejects.toBe(failure);
    await expect(next).resolves.toBe('ok');
  });
});
