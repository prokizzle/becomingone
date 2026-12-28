/**
 * Where playback reports a failure it cannot surface as a rejected call. The template ships no
 * crash reporter, so failures go to the console; wire a reporter of your own here. Context holds
 * only fixed tags and redacted values, never a signed URL or user content.
 */
export interface PlaybackErrorContext {
  tags: { area: string; stage: string };
  extra?: Record<string, unknown>;
}

export function reportError(error: unknown, context: PlaybackErrorContext): void {
  console.warn(`[${context.tags.area}] ${context.tags.stage} failed`, error, context.extra ?? {});
}
