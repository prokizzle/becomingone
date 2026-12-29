import { failed, loading, ready } from './asyncResult';

describe('asyncResult', () => {
  test('loading() is the loading state', () => {
    expect(loading()).toEqual({ status: 'loading' });
  });

  test('ready() keeps the payload by reference', () => {
    const payload = { id: 'a' };
    const result = ready(payload);
    expect(result).toEqual({ status: 'ready', data: payload });
    expect(result.data).toBe(payload);
  });

  test('failed() keeps an Error as it is', () => {
    const err = new Error('boom');
    expect(failed(err)).toEqual({ status: 'error', error: err });
    expect(failed(err).error).toBe(err);
  });

  test('failed() wraps anything else in an Error', () => {
    expect(failed('boom').error).toEqual(new Error('boom'));
    expect(failed(undefined).error).toBeInstanceOf(Error);
  });
});
