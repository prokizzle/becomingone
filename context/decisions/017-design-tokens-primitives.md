# Decision: In-House Design Tokens and Primitives

## Context

The visual design came as a Claude Design handoff (`becomingone/project/bo-kit.jsx`, cited in
the source comments but not stored in this repository): a warm earth palette, colours for the
IFS part roles, Lora and Inter type, painterly cover gradients and an SF-Symbol-style icon
set.

## Decision

The app carries its own small design system in `src/theme/` and uses no third-party UI kit.

- `tokens.ts` exports `BO` (palette, part-role colours, font family names) and
  `COVER_PALETTES` (three-stop radial gradients keyed by `CoverKind`), ported from the
  handoff.
- `primitives.tsx` is a barrel over one file per primitive in `primitives/`: `Cover`,
  `Eyebrow`, `Serif`, `Sans`, `Dots`, `SkipRow`, `PrimaryButton`, `OutlineButton`, `Chip`,
  `NavBtn`, `ProgressBar`, `MiniPlayer`, `Screen`, plus `GlassButton`.
- `Icon.tsx` draws the icon set with `react-native-svg`; `iconNames.ts` is the typed name list.
- `GlassButton.ios.tsx` renders a native SwiftUI button with an SF Symbol through
  `@expo/ui/swift-ui`; `GlassButton.tsx` is the fallback for other platforms.
- Fonts (Lora regular and italic, Inter in four weights) are bundled in `assets/fonts/` and
  loaded with `useFonts` in `app/_layout.tsx`; the splash screen stays up until they load.
  `SpaceMono-Regular.ttf` also sits in `assets/fonts/` but is not loaded. Only the Expo
  template's `MonoText` in `components/StyledText.tsx` names it, and the license notice
  script still emits a notice for it
  ([Decision: Bundled License Notices](019-bundled-license-notices.md)).
  The root layout forces a warm navigation theme so screens never flash white.
- `app.json` fixes the app to light mode and portrait, iPhone only.

## Rationale

Rationale not documented in existing codebase, inferred from implementation.

The comments say the tokens and icons were "lifted" and "ported" from the handoff file, so
the app reproduces a specific design rather than adapting a library's look. The root layout
comment records the theme override: it keeps "the background … cream instead of flashing to
white between screens". The `GlassButton.ios.tsx` header records why the background stays
semi-opaque: true material blur was not exposed through `@expo/ui` SDK 56 at the time it
was written.

## Alternatives Considered

Alternatives not documented in existing codebase.

## Outcomes

`src/theme/tokens.test.ts`, `iconNames.test.ts`, `interFace.test.ts` and
`plainText.test.ts` cover the pure parts. Shanks Awareness Training reuses `Icon` and
`iconNames` but has its own design kit.

## Related

- [Project Intent](../intent/project-intent.md)
- [Feature: Onboarding Introduction](../intent/feature-onboarding-introduction.md)
- [Feature: Parts Explorer Preview](../intent/feature-parts-preview.md)
- [Decision: Technology Stack](001-tech-stack.md)
- [Decision: Thin Routes and Presentational Screens](016-thin-routes-presentational-screens.md)
- [Decision: Bundled License Notices](019-bundled-license-notices.md)
- [Decision: Awareness Design Kit](../../../shanks-awareness/context/decisions/011-awareness-design-kit.md)
  — Shanks mesh: the separate kit that app uses.

## Status

- **Created**: 2026-09-23 (Phase: Intent)
- **Status**: Accepted
- **Note**: Documented from existing implementation
