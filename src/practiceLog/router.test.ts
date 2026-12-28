// The session record goes to the registered device store, and nowhere else.
import { recordSession } from './router';
import { setPracticeLogStore } from './store';

const session = { lessonId: 'lesson-1', durationSeconds: 600, completed: true, clientSessionId: 'client-session-1' };

afterEach(() => setPracticeLogStore(null));

describe('recordSession', () => {
  it('sends the session to the registered store', async () => {
    const store = { recordSession: jest.fn(async () => undefined) };
    setPracticeLogStore(store);
    await recordSession(session);
    expect(store.recordSession).toHaveBeenCalledWith(session);
  });

  it('rejects when no store is registered', async () => {
    await expect(recordSession(session)).rejects.toThrow('No practice log store is registered');
  });
});
