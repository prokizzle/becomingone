// The words for session lengths: the picker on a meditation's page and the default in Settings.
import type { SessionLengthLabels } from '@prokizzle/meditation-playback';

const minutesSpoken = (minutes: number): string => `${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`;

export const SESSION_LENGTH_LABELS: SessionLengthLabels = {
  asRecorded: (minutes) => `${minutes} min, as recorded`,
  asRecordedSpoken: (minutes) => `As recorded, ${minutesSpoken(minutes)}`,
  option: (minutes) => `${minutes} min`,
  optionSpoken: minutesSpoken,
};

/** The default length as Settings shows it; null plays each recording as it is. */
export function defaultLengthLabel(minutes: number | null): string {
  return minutes === null ? 'As recorded' : `${minutes} min`;
}

export function defaultLengthSpoken(minutes: number | null): string {
  return minutes === null ? 'As recorded' : minutesSpoken(minutes);
}

export const SESSION_LENGTH_HEADING = 'Session length';
export const SESSION_LENGTH_HINT = 'Silence between the parts fills a longer session.';
export const DEFAULT_LENGTH_LABEL = 'Default session length';
export const DEFAULT_LENGTH_HINT = 'Where the length starts when a recording is shorter.';
