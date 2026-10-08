# Feature: Onboarding Introduction

## What

A short introduction flow for new listeners. A welcome screen offers "Begin" or "I already
have an account". "Begin" leads through four steps: the premise that a person is made of
many parts, a primer on the roles those parts play around a calm centre, a choice of
intentions for the practice, and a daily rhythm (time of day, reminder time and minutes per
day). The last step is sign-in, where the person can also choose to explore without an
account.

## Why

IFS language is unfamiliar to most people. A few calm screens explain the idea of parts
and Self, so the practices that follow make sense. Asking about intentions and rhythm
invites the person to commit to a small, regular practice.

## Acceptance Criteria

- [x] The welcome screen offers a way to begin and a way to go straight to sign-in for
      people who already have an account.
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
- [x] Every step ends at the sign-in screen, which can be left for the main app without
      signing in.
- [x] A fresh install opens the introduction before the main app. Finishing it, by signing
      in or exploring first, is recorded on the device, so later launches open the main tabs.
      A person already signed in with Apple or Google goes straight to the tabs (BOI-33).

## Related

- [Project Intent](project-intent.md)
- [Feature: Account Sign-In](feature-account-sign-in.md)
- [Decision: Thin Routes and Presentational Screens](../decisions/016-thin-routes-presentational-screens.md)
- [Decision: In-House Design Tokens and Primitives](../decisions/017-design-tokens-primitives.md)
- [Pattern: Route Container and Presentational Screen](../knowledge/patterns/route-container-presentational-screen.md)

## Status

- **Created**: 2026-09-23 (Phase: Intent)
- **Status**: Active
- **Note**: Documented from existing implementation
