# Decision: Fingerprint Runtime Version with License Notices

## Context

The app ships JS updates over the air through EAS Update (`updates.url` in `app.json`, with
one channel per EAS build profile). An update may only run on a binary whose native code it
matches. Since the license-notices work, the native binary also embeds the list of
open-source notices, so a dependency change delivered as JS alone would leave that list
stale.

## Decision

`app.json` sets `"runtimeVersion": { "policy": "fingerprint" }`. `fingerprint.config.cjs`
adds the collected notices and `../../scripts/mobile-notices.gradle` as extra sources. The
file is identical in GoodParts and Shanks; see
[Pattern: Fingerprint Extra Source for Root-Generated Native Content](../../../../context/knowledge/patterns/fingerprint-extra-source.md)
(root mesh).

- The first source hashes the npm and font notices collected by
  `scripts/mobile-notices.mjs` for this app, plus the Android license list in
  `scripts/mobile-license-sources.json`.
- The second source is the Gradle script that collects notices from Android archives.
- Any change to either moves the runtime version, so the update needs a new store build.

## Rationale

`AGENTS.md` records the reason: "The fingerprint includes emitted license notices so an OTA
cannot change dependencies while leaving stale native attribution." The comment at the top of
`fingerprint.config.cjs` says the same: "The native license list must match the dependencies
in an OTA bundle."

The switch from `appVersion` to `fingerprint` came with the license-notices change (commit
`89d3dfff`, GOO-578). The GoodParts decision for that change says "Move BecomingOne from
appVersion to fingerprint", so that all three mobile apps include the notices in their
fingerprint. Before it, commit `8cde1318` described BecomingOne as "appVersion policy with no
fingerprint to move".

Why the monorepo uses fingerprints for OTA at all is recorded in the GoodParts and Simple
Rituals meshes, linked below, and is not repeated here.

## Alternatives Considered

The previous policy, `appVersion`, is the alternative on record. Under it the runtime
version changes only when the app version does, so a dependency change could ship over the
air without a new binary and leave the embedded notices behind.

## Outcomes

No workflow in this app publishes updates: there is no `.eas/workflows/` directory under
`apps/becomingone/`. Keeping the lockfile separate from the other surfaces keeps their
dependency bumps out of this fingerprint (root [CLAUDE.md](../../../../CLAUDE.md),
"Dependencies are NOT hoisted").

## Related

- [Project Intent](../intent/project-intent.md)
- [Feature: Open-Source Licenses](../intent/feature-open-source-licenses.md)
- [Decision: Technology Stack](001-tech-stack.md)
- [Decision: EAS Build and Submit, Fastlane for Metadata Only](013-release-tooling.md)
- [Decision: Bundled License Notices](019-bundled-license-notices.md)
- [Decision: runtimeVersion policy `fingerprint`, not `appVersion`](../../../goodparts/context/decisions/008-ota-runtime-version.md)
  — GoodParts mesh: the incident and the policy behind fingerprint runtime versions.
- [Decision: EAS Update, gated by a fingerprint runtime version](../../../simplerituals/context/decisions/025-eas-update-fingerprint-runtime.md)
  — Simple Rituals mesh: the same policy for that app.
- [Decision: Bundle license notices in the native apps](../../../goodparts/context/decisions/027-bundled-license-notices.md)
  — GoodParts mesh: GOO-578, which moved BecomingOne to `fingerprint`.
- [Decision: Fingerprint Runtime Version](../../../shanks-awareness/context/decisions/006-fingerprint-runtime-version.md)
  — Shanks mesh: the same configuration in the sibling app.
- [Decision: Per-App EAS Projects Rooted at the App Directory](../../../../context/decisions/013-per-app-eas-projects.md)
  — root mesh.
- [Pattern: Fingerprint Extra Source for Root-Generated Native Content](../../../../context/knowledge/patterns/fingerprint-extra-source.md)
  — root mesh.

## Status

- **Created**: 2026-09-23 (Phase: Intent)
- **Status**: Accepted
- **Note**: Documented from existing implementation
