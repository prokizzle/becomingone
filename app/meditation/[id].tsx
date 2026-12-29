import type { Meditation } from '@prokizzle/meditation-catalog';
import {
  selectNowPlaying,
  selectPlaybackState,
  sessionLengthOptions,
  sessionMinutesOnOpen,
} from '@prokizzle/meditation-playback';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { useMeditationDetail } from '../../src/data/catalogHooks';
import { beginSession } from '../../src/player/beginSession';
import { selectMiniPlayerVisible } from '../../src/player/miniPlayer';
import { playerSettings } from '../../src/player/playerSettings';
import { openingSessionMinutes } from '../../src/player/sessionLength';
import { SESSION_LENGTH_LABELS } from '../../src/player/sessionLengthCopy';
import { MeditationDetail, type MeditationDetailData } from '../../src/screens/MeditationDetail';
import { reportSettingSaveFailed, sessionLengthSetting } from '../../src/settings/listenerSettings';
import { useDeviceSetting } from '../../src/settings/useDeviceSetting';
import { coverKeyForTheme, themeLabelFor } from '../../src/theme/themes';
import { playbackStore } from '../../src/wiring';

function toDetail(m: Meditation): MeditationDetailData {
  return {
    title: m.title,
    eyebrow: m.theme ? themeLabelFor(m.theme) : 'Meditation',
    durationLabel: `${Math.max(1, Math.round(m.duration / 60))} min`,
    mantra: m.mantra,
    coverKind: coverKeyForTheme(m.theme),
  };
}

/**
 * A meditation's page before it plays. The length opens at the session's own when it is in
 * progress (locked: a reopen keeps it), else the saved session's, else the listener's default; a
 * choice here becomes the new default.
 */
export default function MeditationRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const detail = useMeditationDetail(id);
  const meditation = detail.status === 'ready' && detail.data.meditation.id === id ? detail.data.meditation : null;
  const nowPlaying = playbackStore(selectNowPlaying);
  const playbackState = playbackStore(selectPlaybackState);
  const miniPlayerVisible = playbackStore(selectMiniPlayerVisible);
  const stored = useDeviceSetting(sessionLengthSetting, null, reportSettingSaveFailed);
  const [picked, setPicked] = useState<number | null | undefined>(undefined);

  const recordedMinutes = meditation ? meditation.duration / 60 : 0;
  const state = { nowPlaying, playbackState };
  const opening = openingSessionMinutes(state, id, stored.value, recordedMinutes);
  const inProgress = sessionMinutesOnOpen(state, id) !== undefined;
  const selected = picked !== undefined && !inProgress ? picked : opening;

  const options = useMemo(
    () => (meditation ? sessionLengthOptions(recordedMinutes, playerSettings.sessionMinutes, SESSION_LENGTH_LABELS) : []),
    [meditation, recordedMinutes],
  );

  const choose = (minutes: number | null) => {
    setPicked(minutes);
    stored.set(minutes);
  };

  return (
    <MeditationDetail
      meditation={meditation ? toDetail(meditation) : undefined}
      lengths={{ options, selected, onSelect: choose, disabled: inProgress || !stored.ready }}
      onBack={() => router.back()}
      miniPlayerVisible={miniPlayerVisible}
      // Begin waits for the stored default, so a quick tap never starts at the wrong length.
      onBegin={stored.ready ? () => void beginSession(id, { sessionMinutes: selected }) : undefined}
    />
  );
}
