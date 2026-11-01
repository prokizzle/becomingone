# Decision: Biome Instead of ESLint, for BecomingOne and Shanks

## Context

BecomingOne, Shanks Awareness and BecomingOne's two native packages linted with ESLint 9
(eslint-config-expo, typescript-eslint, eslint-plugin-unicorn, eslint-config-universe). ESLint 9
reached end-of-life on 2026-08-06, and ESLint 10 is not reachable: eslint-config-expo's
eslint-plugin-react and eslint-plugin-import cap their peers at ESLint 9, and every unicorn release
from 66 up needs ESLint 10.4. Neither app ran lint in CI. Simple Rituals made the same move in
GOO-821 (BOI-40).

## Decision

- Both apps' `src/**` and `app/**`, and `packages/*/src/**`, join the root `biome.json`, linted by
  the pinned binary in `tools/biome` (its own lockfile) and by the optional `biome` workflow, whose
  path filters now cover them. `npm run lint` in each app and package runs Biome from the root.
- ESLint, its plugins and every `eslint.config.*` leave both apps and both packages. Neither app's
  lockfile names ESLint any more.
- Shanks used only eslint-config-expo, so it gets Biome's `react` and `reactNative` domains.
  BecomingOne's own rules map as follows:

| ESLint rule | Biome |
|---|---|
| `no-console` (warn, allow warn/error) | `suspicious/noConsole` (same) |
| `max-lines` 800 / `max-lines-per-function` 100 | `style/noExcessiveLinesPerFile` 800 / `complexity/noExcessiveLinesPerFunction` 100 (warn) |
| `complexity` 12, `max-depth` 4 | `complexity/noExcessiveCognitiveComplexity` (warn; a different measure, Biome's default) |
| `no-param-reassign`, `prefer-const`, `no-var` | `style/noParameterAssign`, `style/useConst`, `suspicious/noVar` (error) |
| `@typescript-eslint/no-explicit-any`, `no-non-null-assertion`, `no-unused-vars` | `suspicious/noExplicitAny`, `style/noNonNullAssertion`, `correctness/noUnusedVariables` (warn) |
| `@typescript-eslint/consistent-type-imports` | `style/useImportType` (error) |
| `unicorn/filename-case` | `style/useFilenamingConvention` (PascalCase, camelCase, kebab-case) |
| `unicorn/prefer-node-protocol`, `throw-new-error`, `error-message`, `no-instanceof-array`, `no-thenable`, `prefer-number-properties`, `prefer-at` | `style/useNodejsImportProtocol`, `style/useThrowNewError`, `suspicious/useErrorMessage`, `suspicious/useIsArray`, `suspicious/noThenProperty`, `style/useNumberNamespace`, `style/useAtIndex` (error) |
| `unicorn/explicit-length-check`, `no-lonely-if` | `style/useExplicitLengthCheck`, `style/useCollapsedIf` (warn) |
| `react-hooks/*` | `correctness/useExhaustiveDependencies`, `correctness/useHookAtTopLevel` (react domain) |

- Dropped, with no Biome equivalent: the inline Zustand selector check (`no-restricted-syntax`;
  six warnings, a style preference), `unicorn/numeric-separators-style`,
  `prefer-string-replace-all`, `catch-error-name`, `text-encoding-identifier-case`,
  `prefer-https`, `no-useless-spread` and `prefer-spread`, and `import/first`/`no-duplicates`
  (Biome's import sorting is off repo-wide). None was ever an error that guarded behaviour.
- **React Compiler lint: dropped.** Biome has no equivalent, and neither app enables the React
  Compiler (`experiments.reactCompiler` is unset in both `app.json`s). The ESLint setup the apps ran,
  eslint-config-expo 9.2, has no React Compiler rule, so no check that ever ran is lost. GOO-825
  (adopt eslint-config-expo 56 and fix its React Compiler findings in PracticeProvider) has no
  ESLint left to adopt it in; its findings stay open for when the compiler is turned on. Exit condition: if either app turns the compiler on, add its lint back first (a
  minimal ESLint config with only that plugin, or Biome's, if it has one by then).
- `sentryScrub.ts` keeps `Infinity` (`useNumberNamespace` off for that file): a test holds it
  identical to GoodParts' copy.
- The ratchet: Biome's other new findings are warnings (mostly unused `React` default imports under
  the automatic JSX runtime). Tighten a rule once its warnings are fixed.

## Outcomes

- `npm run lint` passes in both apps with warnings only; typecheck and coverage pass.
- Fingerprints move for both apps: the lockfiles and `package.json` scripts are fingerprint inputs
  (bundled licence notices). This ships with the store-build batch, after the JS-only OTA.

## Related

- [Decision: Bundled License Notices](019-bundled-license-notices.md)
- Simple Rituals, GOO-821: `apps/simplerituals/context/decisions/019-eslint-size-limits-and-extraction.md`
