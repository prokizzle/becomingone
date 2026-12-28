import { reportError } from './reportError';

describe('reportError', () => {
  it('logs the failure with its stage and extras', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    const error = new Error('boom');
    reportError(error, { tags: { area: 'playback', stage: 'prepare' }, extra: { lessonId: 'l1' } });
    expect(warn).toHaveBeenCalledWith('[playback] prepare failed', error, { lessonId: 'l1' });
    reportError(error, { tags: { area: 'playback', stage: 'native' } });
    expect(warn).toHaveBeenLastCalledWith('[playback] native failed', error, {});
    warn.mockRestore();
  });
});
