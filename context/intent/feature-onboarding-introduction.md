# Feature: Onboarding Introduction

## What

A short introduction flow for new listeners. A welcome screen offers "Begin", which leads
through four steps: the premise that a person is made of
many parts, a primer on the roles those parts play around a calm centre, a choice of
intentions for the practice, and a daily rhythm (time of day, reminder time and minutes per
day). The last step says the practice is ready, with nothing to sign up for (BOI-42).

## Why

IFS language is unfamiliar to most people. A few calm screens explain the idea of parts
and Self, so the practices that follow make sense. Asking about intentions and rhythm
invites the person to commit to a small, regular practice.

## Acceptance Criteria

- [x] The welcome screen offers a way to begin. (Its "I already have an account" link went
      with BOI-42.)
- [x] The premise and primer screens explain parts and the roles they play, and each can
      be skipped.
- [x] The intentions step offers six intentions; a person can select several or skip.
- [x] On a first visit the intentions step starts with two example intentions selected;
      once the person has changed or cleared the selection, their choice is kept when they
      come back to the step.
- [x] Skipping the intentions or rhythm step keeps whatever the person had selected on
      screen instead of reverting it.
- [x] The rhythm step offers morning, midday or evening and 5, 10, 15 or 20 minutes a day.
- [x] The rhythm step shows a fixed reminder time; it cannot be changed yet, and no
      reminder is scheduled.
- [x] Intentions and rhythm are kept only while the app is open; they are not saved to the
      person's account.
- [x] Every step ends at "Your practice is ready", which says there is nothing to sign up
      for and that reflections and progress stay on this phone, shows the 12-month note and
      the Terms line, and offers one "Begin" (BOI-42).
- [x] A fresh install opens the introduction before the main app. Finishing it is recorded
      on the device, so later launches open the main tabs. A permanent account from an earlier
      test build still goes straight to the tabs (BOI-33). Delete my data clears the record,
      so the introduction runs again.

## Related

- [Project Intent](project-intent.md)
- [Feature: Account](feature-account-sign-in.md)
- [Decision: Anonymous-Only, With Practice Data on the Phone](../decisions/020-anonymous-only-practice-on-device.md)
- [Decision: Thin Routes and Presentational Screens](../decisions/016-thin-routes-presentational-screens.md)
- [Decision: In-House Design Tokens and Primitives](../decisions/017-design-tokens-primitives.md)
- [Pattern: Route Container and Presentational Screen](../knowledge/patterns/route-container-presentational-screen.md)

## Status

- **Created**: 2026-09-23 (Phase: Intent)
- **Status**: Active
- **Note**: Documented from existing implementation
