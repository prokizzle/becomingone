import type { Meditation, Talk } from './firestore';

/**
 * A talk shaped as the whole-audio meditation the shared player already plays (SAT-130): no chunks,
 * one recording in audioUrl, so sessionChunks builds a single body chunk from it.
 */
export function talkAsMeditation(talk: Talk): Meditation {
  return {
    id: talk.id,
    title: talk.title,
    theme: '',
    hasChunks: false,
    duration: talk.duration,
    audioUrl: talk.audioUrl,
    ...(talk.author ? { author: talk.author } : {}),
    ...(talk.coverAsset ? { coverAsset: talk.coverAsset } : {}),
    ...(talk.isDraft ? { isDraft: true } : {}),
  };
}
