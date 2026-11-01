# Decision: Bundled License Notices

## Context

The app ships many open-source npm packages, CocoaPods and Gradle libraries, and three font
families sit in `assets/fonts/`: Inter, Lora and SpaceMono. Their licenses require their notices to reach the people who use the app. The
monorepo made one decision for all three mobile apps (GOO-578); this file records how
BecomingOne applies it.

## Decision

BecomingOne embeds a native, offline license list and opens it from Settings.

- `react-native-legal` provides the native license screens. `app/settings.tsx` opens them
  with `ReactNativeLegal.launchLicenseListScreen('Open-source licenses')`; the You tab's
  settings button routes to `/settings`.
- `app.json` adds the shared config plugin `../../scripts/withMobileNotices.cjs`, which feeds
  the notices collected from this app's own lockfile and fonts into the native lists at
  prebuild.
- The monorepo's `../../scripts/mobile-notices.mjs` reads every `.ttf` and `.otf` file in
  `assets/fonts/`, adds one notice per family from `../../scripts/mobile-license-sources.json`,
  and fails when a font file changes without its license text being rechecked. That gives
  three font notices: Inter, Lora and SpaceMono. The app loads only Lora and Inter at runtime
  ([Decision: In-House Design Tokens and Primitives](017-design-tokens-primitives.md)).
- `./plugins/withFirebaseAuthLicenses.js`, listed before the shared plugin, adds the captured
  texts for three Android license ids Firebase Auth's dependencies name without any text:
  `play:integrity`, `play:core-common` and `re2j` (SAT-154). They stay out of the shared
  `androidLicenses` captures, which are a GoodParts fingerprint input.
- CI exports iOS and Android bundles with source maps and runs
  `node ../../scripts/mobile-notices.mjs . <export dir>` against them
  (`.github/workflows/becomingone.yml`).
- The emitted notices are part of the fingerprint
  ([Decision: Fingerprint Runtime Version with License Notices](012-fingerprint-runtime-version.md)).

## Rationale

The rationale is recorded once for all three mobile apps in the GoodParts mesh
([Decision: Bundle license notices in the native apps](../../../goodparts/context/decisions/027-bundled-license-notices.md)).
Commit `8cde1318` (GOO-637) fixed the two local native
modules' `package.json` and lockfile license fields to match their proprietary `LICENSE`
files before the notices work read those lockfiles, so the generated screen would not
publish an unintended MIT grant.

## Alternatives Considered

Alternatives not documented in existing codebase.

## Outcomes

Outcomes to be documented as project evolves.

## Related

- [Project Intent](../intent/project-intent.md)
- [Feature: Open-Source Licenses](../intent/feature-open-source-licenses.md)
- [Decision: Fingerprint Runtime Version with License Notices](012-fingerprint-runtime-version.md)
- [Decision: In-House Design Tokens and Primitives](017-design-tokens-primitives.md)
- [Decision: Bundle license notices in the native apps](../../../goodparts/context/decisions/027-bundled-license-notices.md)
  — GoodParts mesh: the cross-app decision (GOO-578).
- [Decision: Bundled License Notices](../../../shanks-awareness/context/decisions/007-bundled-license-notices.md)
  — Shanks mesh: the same setup in the sibling app.
- [CLAUDE.md](../../../../CLAUDE.md) — "CI": the dependency license allowlist gate.
- [Feature: Open-Source Attribution and License Compliance](../../../../context/intent/feature-open-source-attribution.md)
  — root mesh.
- [Decision: Root-Owned Mobile Notice Tooling](../../../../context/decisions/006-root-mobile-notice-tooling.md)
  — root mesh.
- [Decision: Repository-Wide License Allowlist Gate](../../../../context/decisions/010-license-allowlist-gate.md)
  — root mesh.

## Status

- **Created**: 2026-09-23 (Phase: Intent)
- **Status**: Accepted
- **Note**: Documented from existing implementation
