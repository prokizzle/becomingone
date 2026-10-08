import { AnonymousHistoryAtRiskError } from '../supabase/accountLink';
import { attemptSignIn, isSignInCancel, type SignInFeedback } from './signInErrors';

function feedback(): SignInFeedback {
  return { report: jest.fn(), alert: jest.fn() };
}

describe('isSignInCancel', () => {
  it.each(['ERR_REQUEST_CANCELED', 'SIGN_IN_CANCELLED', '-5', '1001', -5, 1001])('treats %p as the user backing out', (code) => {
    expect(isSignInCancel({ code })).toBe(true);
  });

  it.each([{ code: 'auth/network-request-failed' }, {}, null, 'boom'])('treats %p as a failure', (err) => {
    expect(isSignInCancel(err)).toBe(false);
  });
});

describe('attemptSignIn (BOI-33)', () => {
  it('resolves signed-in and says nothing when the sign-in succeeds', async () => {
    const f = feedback();
    await expect(attemptSignIn(async () => undefined, 'apple', f)).resolves.toBe('signed-in');
    expect(f.report).not.toHaveBeenCalled();
    expect(f.alert).not.toHaveBeenCalled();
  });

  it('resolves cancelled, unreported and silent, when the user backs out', async () => {
    const f = feedback();
    const cancel = Object.assign(new Error('cancel'), { code: 'ERR_REQUEST_CANCELED' });
    await expect(attemptSignIn(async () => {
      throw cancel;
    }, 'apple', f)).resolves.toBe('cancelled');
    expect(f.report).not.toHaveBeenCalled();
    expect(f.alert).not.toHaveBeenCalled();
  });

  it('reports any other failure and tells the user to try again', async () => {
    const f = feedback();
    const failure = new Error('offline');
    await expect(attemptSignIn(async () => {
      throw failure;
    }, 'google', f)).resolves.toBe('failed');
    expect(f.report).toHaveBeenCalledWith(failure, 'google');
    expect(f.alert).toHaveBeenCalledWith('Sign-in failed', 'Something went wrong signing you in. Please try again.');
  });

  it('explains a sign-in refused to protect this device’s history', async () => {
    const f = feedback();
    const failure = new AnonymousHistoryAtRiskError();
    await expect(attemptSignIn(async () => {
      throw failure;
    }, 'apple', f)).resolves.toBe('failed');
    expect(f.report).toHaveBeenCalledWith(failure, 'apple');
    expect(f.alert).toHaveBeenCalledWith(
      'Sign-in paused',
      'We couldn’t safely move your reflections from this device yet. Check your connection and try again.',
    );
  });
});
