// The root played set: one subscription to the finished lessons, shared with the tree.
import React from 'react';
import { Text } from 'react-native';
import { act } from 'react-test-renderer';

import { PlayedLessonsProvider, usePlayedLessonIds } from './PlayedLessonsProvider';
import { allText, render } from '../testing/render.testutil';

jest.mock('./appLog', () => ({ appPracticeLog: { subscribeFinishedLessons: () => () => undefined } }));

function Probe() {
  return <Text>{[...usePlayedLessonIds()].join(',') || 'none'}</Text>;
}

describe('PlayedLessonsProvider', () => {
  it('starts empty, follows the log and unsubscribes on unmount', async () => {
    let emit: (ids: ReadonlySet<string>) => void = () => undefined;
    const unsubscribe = jest.fn();
    const log = {
      subscribeFinishedLessons: jest.fn((cb: (ids: ReadonlySet<string>) => void) => {
        emit = cb;
        return unsubscribe;
      }),
    };
    const screen = await render(
      <PlayedLessonsProvider log={log}>
        <Probe />
      </PlayedLessonsProvider>,
    );
    expect(allText(screen)).toBe('none');
    await act(async () => emit(new Set(['lesson-a', 'lesson-b'])));
    expect(allText(screen)).toBe('lesson-a,lesson-b');
    expect(log.subscribeFinishedLessons).toHaveBeenCalledTimes(1);
    await act(async () => screen.unmount());
    expect(unsubscribe).toHaveBeenCalledTimes(1);
  });

  it('reads the app practice log when no log is passed', async () => {
    const screen = await render(
      <PlayedLessonsProvider>
        <Probe />
      </PlayedLessonsProvider>,
    );
    expect(allText(screen)).toBe('none');
  });

  it('throws when used outside the provider', async () => {
    const error = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    await expect(render(<Probe />)).rejects.toThrow('inside <PlayedLessonsProvider>');
    error.mockRestore();
  });
});
