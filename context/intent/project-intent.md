# Project Intent: BecomingOne

## What

BecomingOne is a guided meditation app built around Internal Family Systems (IFS) ideas:
the mind as a system of parts, met from a calm centre called Self. People browse a library
of courses and single meditations, listen to a session that keeps playing while they move
around the app, and write a short reflection when a session ends. The next lesson, course
locks and completion marks all follow from those reflections.

The app is iOS first and also builds for Android. It includes a short introduction, runs on
an anonymous account with no sign-in, keeps reflections and session history on the phone
(BOI-42, decision 020), and logs
completed sessions as mindful minutes in the phone's health app when they allow it.

## Why

A practice sticks when there is always an obvious next step and a record of what came up.
BecomingOne gives each person one suggested practice for today, a course path that opens
in order, and a private journal of reflections tied to the lessons that prompted them.
Listening needs nothing from the person beyond pressing play, so the app is a low-effort
way to keep up inner work.

The same engine also powers a second product. Shanks Awareness Training reuses
BecomingOne's playback, anonymous account, catalog and practice-log services with its own content and
screens, so improvements to the shared engine reach both apps.

## Current State

- Configured to build with EAS Build and submit through EAS Submit to App Store Connect
  app `6761143468`, bundle `com.feelingmindful.becomingone`, under the `inner-loop-studios`
  Expo owner. Store listing text is kept in the repo and uploaded with fastlane.
- The catalog and the anonymous account run on Firebase by default. A build flag, or the
  Shanks catalog, switches them to the shared Supabase project instead. Practice data stays
  on the phone either way. The production EAS
  profile does not set the flag, so production builds use Firebase.
- The Today, Library, Course, Player, Reflection and mini player surfaces use live data.
  The Player shows a fixed example lesson while a lesson loads or when it cannot be loaded.
  The Parts tab, the part dialogue, the You tab's profile, stats and calendar, and the
  Home note card still show fixed example content from the design handoff.
- Two native modules live in this app's `packages/` folder. The Shanks app installs them
  from here, installs this app as a local package, and imports its source directly: the
  playback manager and store, the shared player route, the session lifecycle hook, the
  device practice log, Delete my data, the catalog and reflection hooks, and the Supabase
  client. BecomingOne's own
  names and behaviour stay the default. See
  [Shanks Awareness Training](../../../shanks-awareness/context/intent/project-intent.md)
  for the app that consumes them.
- CI runs typecheck, tests and native-bundle license checks for this app and Shanks in one
  optional workflow.

## Current Features

- [Onboarding Introduction](feature-onboarding-introduction.md) — a short introductory tour
  of the IFS premise, intentions and a practice rhythm.
- [Account](feature-account-sign-in.md) — an anonymous account with no sign-in, and Delete my
  data.
- [Today's Practice](feature-todays-practice.md) — one suggested next lesson and a
  continue card on the home screen.
- [Meditation Library](feature-meditation-library.md) — courses in order, single
  meditations, theme filters and course locks.
- [Course Progression](feature-course-progression.md) — a course's lessons marked done,
  current or locked.
- [Guided Session Playback](feature-guided-session-playback.md) — play, pause, seek,
  resume and end a session that survives navigation.
- [Ambient Soundscape](feature-ambient-soundscape.md) — an optional looping background
  sound under the spoken session.
- [Persistent Mini Player](feature-mini-player.md) — a compact player above the tab bar
  while a session is unfinished.
- [Post-Session Reflection](feature-session-reflection.md) — a note and mood tags after a
  session ends.
- [Reflection History](feature-reflection-history.md) — the most recent reflections on
  the You tab.
- [Mindful Minutes in Health](feature-mindful-minutes.md) — completed sessions logged to
  Apple Health or Health Connect.
- [Parts Explorer Preview](feature-parts-preview.md) — the Parts tab and part dialogue,
  shown with example content.
- [Open-Source Licenses](feature-open-source-licenses.md) — the bundled license list in
  Settings.

## Related

- [Decision: Technology Stack](../decisions/001-tech-stack.md)
- [Decision: BecomingOne Source as the Shared Engine for Shanks](../decisions/018-shared-engine-for-shanks.md)
- [Project Intent: Shanks Awareness Training](../../../shanks-awareness/context/intent/project-intent.md)
  — Shanks mesh: the second app built on this engine.
- [Feature: Guided Meditations](../../../../backend/context/intent/feature-guided-meditations.md)
  — backend mesh: the shared content and history tables this app reads and writes.
- [Project Intent: GoodParts Monorepo](../../../../context/intent/project-intent.md)
  — root mesh.
- [Feature: BecomingOne Meditation](../../../../context/intent/feature-becomingone.md)
  — root mesh.
- [Feature: Shanks Awareness Training](../../../../context/intent/feature-shanks-awareness.md)
  — root mesh.
- [Changelog](../evolution/changelog.md)
- [Context Mesh framework](../.context-mesh-framework.md)

## Status

- **Created**: 2026-09-23 (Phase: Intent)
- **Status**: Active
- **Note**: Generated from existing codebase analysis
