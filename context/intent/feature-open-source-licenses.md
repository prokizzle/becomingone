# Feature: Open-Source Licenses

## What

Settings, opened from the You tab, holds one entry: "Open-source licenses". It opens a
list of the open-source components built into the app, with each component's license
text, including the copyright and notice text their authors require to travel with the
software. The list is part of the installed app and works without a network connection.

## Why

The app is built on many open-source components, and their licenses require the app to
show their notices to the people who use it. Keeping the list inside the app, and keeping
it matched to the components actually shipped, meets that obligation for every build,
including builds updated after installation.

## Acceptance Criteria

- [x] Settings is reachable from the You tab and has a back button.
- [x] Settings offers an "Open-source licenses" entry that opens the full license list.
- [x] The list covers the components shipped in the app on both iPhone and Android,
      including bundled fonts.
- [x] The list opens without a network connection.
- [x] An update delivered after installation cannot change the app's components without
      the matching license list shipping in a new store build.

## Related

- [Project Intent](project-intent.md)
- [Feature: Reflection History](feature-reflection-history.md)
- [Decision: Fingerprint Runtime Version with License Notices](../decisions/012-fingerprint-runtime-version.md)
- [Decision: Bundled License Notices](../decisions/019-bundled-license-notices.md)

## Status

- **Created**: 2026-09-23 (Phase: Intent)
- **Status**: Active
- **Note**: Documented from existing implementation
