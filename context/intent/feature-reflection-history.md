# Feature: Reflection History

## What

The You tab lists the person's five most recent reflections, newest first. Each entry
shows the weekday it was written and its text, or its moods when no text was written. The
list updates by itself when a new reflection is saved. The same tab also holds a profile
row, practice stats and a five-week calendar, which currently show fixed example content,
and a settings button.

## Why

Seeing what came up in recent sessions, next to when it happened, shows a person that
their practice is accumulating into something. It also gives them a quick way back into
their own words without searching.

## Acceptance Criteria

- [x] The list shows at most the five most recent reflections, newest first.
- [x] Each entry shows the weekday it was written.
- [x] An entry with text shows the text; an entry with only moods shows the moods; an
      entry with neither shows a dash.
- [x] Older or incomplete entries without text or moods display instead of breaking the
      screen.
- [x] A newly saved reflection appears in the list without leaving the tab.
- [x] A person with no reflections sees no reflections section.
- [x] While the reflections load, or if they cannot be loaded, the section shows fixed
      example entries.
- [x] Entries are only visible to the person who wrote them.
- [x] The display name, joined month, stats and calendar are fixed example values, not
      the person's own data.
- [x] Tapping an entry and the add button do nothing yet; the settings button opens
      Settings.

## Related

- [Project Intent](project-intent.md)
- [Feature: Post-Session Reflection](feature-session-reflection.md)
- [Feature: Open-Source Licenses](feature-open-source-licenses.md)
- [Decision: Firebase by Default, Supabase Behind a Flag](../decisions/002-firebase-default-supabase-flag.md)
- [Decision: Reflections as the Completion Signal](../decisions/009-reflection-as-completion.md)
- [Pattern: Async Result Hook](../knowledge/patterns/async-result-hook.md)
- [Pattern: Shape-Preserving Row Mapper](../knowledge/patterns/shape-preserving-row-mapper.md)
- [Pattern: Subscribe-Then-Seed Realtime Feed](../knowledge/patterns/subscribe-then-seed-realtime.md)

## Status

- **Created**: 2026-09-23 (Phase: Intent)
- **Status**: Active
- **Note**: Documented from existing implementation
