# Feature: Parts Explorer Preview

## What

The Parts tab shows what a person's inner system could look like: a summary card and a
list of named parts, each with its IFS role (Manager, Exile, Firefighter or Self), what it
cares about and when it last spoke up. Tapping a part opens a guided dialogue screen in
the style of a conversation, with spoken prompts, quick replies for where a part is felt in
the body, and a voice input bar. Both screens currently show the same fixed example
content for every person; nothing on them is saved or personalised yet.

## Why

Naming parts and talking with them is the heart of IFS work. Showing the intended shape of
that experience inside the app sets expectations for where the practice is heading and
lets the design be tried on real devices before the parts and dialogue services exist.

## Acceptance Criteria

- [x] The Parts tab lists four example parts, each with a name, a colour-coded role, what
      it cares about and when it last spoke.
- [x] Every person sees the same example parts; none are created from their own sessions.
- [x] Tapping a part opens the dialogue screen as a sheet, which closes with its close
      button.
- [x] The dialogue screen shows a fixed example conversation and body-location quick
      replies.
- [x] The system summary card shows fixed example counts.
- [x] The quick replies, the microphone button and the pause button do nothing yet.
- [x] The dialogue title and elapsed time are fixed and do not change with the part that
      was tapped.

## Related

- [Project Intent](project-intent.md)
- [Decision: Thin Routes and Presentational Screens](../decisions/016-thin-routes-presentational-screens.md)
- [Decision: In-House Design Tokens and Primitives](../decisions/017-design-tokens-primitives.md)
- [Pattern: Route Container and Presentational Screen](../knowledge/patterns/route-container-presentational-screen.md)

## Status

- **Created**: 2026-09-23 (Phase: Intent)
- **Status**: Active
- **Note**: Documented from existing implementation
