// Playback debug logger — emits to the console in dev builds only, so every catch site logs
// through one call and instrumentation can't drift.

type Level = 'debug' | 'info' | 'error';

export function playbackLog(
  level: Level,
  message: string,
  data?: Record<string, unknown>,
): void {
  if (__DEV__) {
    const prefix = `[playback] ${message}`;
    if (level === 'error') console.error(prefix, data ?? '');
    else console.log(prefix, data ?? '');
  }
}
