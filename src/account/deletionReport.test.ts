const mockCaptureException = jest.fn();
jest.mock('@sentry/react-native', () => ({ captureException: (...args: unknown[]) => mockCaptureException(...args) }));

import { reportDeletionFailure } from './deletionReport';

test('a failed deletion step is reported with its event as a tag and nothing else', () => {
  const error = new Error('storage');
  reportDeletionFailure('clear_device_data_failed', error);
  expect(mockCaptureException).toHaveBeenCalledWith(error, { tags: { area: 'deletion', event: 'clear_device_data_failed' } });
});
