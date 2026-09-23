# Feature: Ambient Soundscape

## What

The player can lay a looping background sound, such as rain, under the spoken meditation.
A lesson may name its own soundscape and label; otherwise the app's default rain loop is
offered. The person turns it on or off with a pill in the player, and it fades out rather
than cutting off when turned off.

## Why

Silence between spoken passages can feel empty or make people wonder whether the audio has
stopped. A soft, continuous background sound fills those gaps, masks the room around the
listener and makes the session feel held from start to finish.

## Acceptance Criteria

- [x] The soundscape toggle appears only when the lesson's soundscape, or the default one,
      is actually available; if it cannot be found the toggle stays hidden.
- [x] A lesson's own soundscape and label replace the default rain loop.
- [x] The soundscape starts off and plays only after the person turns it on.
- [x] The soundscape loops for as long as it is on and plays beneath the spoken audio at a
      lower volume.
- [x] Turning it off fades the sound out instead of stopping it abruptly.
- [x] Ending the session turns the soundscape off; switching to another lesson stops the
      previous lesson's soundscape.
- [x] Rapid repeated taps on the toggle cannot leave the soundscape playing when the pill
      says it is off.

## Related

- [Project Intent](project-intent.md)
- [Feature: Guided Session Playback](feature-guided-session-playback.md)
- [Decision: Composed Chunk Playback in the Native Engine](../decisions/006-composed-chunk-playback.md)
- [Decision: Playback Manager Singleton and Persisted Resume State](../decisions/007-playback-manager-singleton.md)
- [Pattern: Playback Manager Outside the React Tree](../knowledge/patterns/out-of-tree-playback-manager.md)
- [Pattern: Generation Counter for Superseded Async Work](../knowledge/patterns/generation-counter.md)

## Status

- **Created**: 2026-09-23 (Phase: Intent)
- **Status**: Active
- **Note**: Documented from existing implementation
