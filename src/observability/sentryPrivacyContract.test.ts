/// <reference types="node" />
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

/**
 * The wiring that keeps content out of Sentry (BOI-25).
 *
 * The scrubber and the sample rates are pure and tested beside this file, but they only take
 * effect where `Sentry.init` reads them, in app/_layout.tsx, which is outside the coverage gate.
 * Asserted statically, as GoodParts does, rather than by importing the layout.
 */
const LAYOUT = path.join(__dirname, '../../app/_layout.tsx');
const SENTRY_SERVICE = path.join(__dirname, 'sentry.ts');

/** Every .ts/.tsx file under `dir`, tests excluded. */
function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === 'node_modules' || entry.name === '__tests__' ? [] : sourceFiles(full);
    return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [full] : [];
  });
}

describe('Sentry privacy wiring', () => {
  const layout = readFileSync(LAYOUT, 'utf8');
  const service = readFileSync(SENTRY_SERVICE, 'utf8');

  // BOI-36: the one-shot "app-launch" wiring check sent an event on every launch. The privacy
  // policies disclose Sentry's default session record; no app-start event of our own may return.
  it('sends no event of its own at startup', () => {
    expect(layout).not.toMatch(/Sentry\.capture[A-Za-z]*\(/);
  });

  it('scrubs every event through beforeSendEvent', () => {
    expect(layout).toMatch(/beforeSend\(event\) \{\s*return beforeSendEvent\(event\);/);
  });

  it('scrubs every transaction through beforeSendTransactionEvent', () => {
    expect(layout).toMatch(/beforeSendTransaction\(event\) \{\s*return beforeSendTransactionEvent\(event\);/);
  });

  it('scrubs breadcrumbs through the service beforeBreadcrumb', () => {
    expect(layout).toMatch(/^\s*beforeBreadcrumb,$/m);
  });

  it('builds its integrations through buildSentryIntegrations', () => {
    expect(layout).toContain('integrations: (defaults) => buildSentryIntegrations(defaults),');
  });

  it('takes its sample rates from SENTRY_SAMPLE_RATES and sets none of its own', () => {
    expect(layout).toContain('...SENTRY_SAMPLE_RATES,');
    expect(layout).not.toMatch(/(traces|profiles|replaysSession|replaysOnError)SampleRate:/);
    expect(layout).not.toContain('_experiments');
  });

  it('registers no session replay integration, and filters out the SDK default one', () => {
    expect(layout).not.toContain('mobileReplayIntegration(');
    expect(service).not.toContain('mobileReplayIntegration(');
    expect(service).toMatch(/REMOVED_DEFAULT_INTEGRATIONS[^\n]*'MobileReplay'/);
  });

  it('never attaches screenshots or the view hierarchy, and sends no default PII', () => {
    expect(layout).toContain('attachScreenshot: false');
    expect(layout).toContain('attachViewHierarchy: false');
    expect(layout).toContain('sendDefaultPii: false');
  });

  it('never sets a Sentry user anywhere in the app, so no account id is attached (GOO-1016)', () => {
    // Every app shares one sign-in, so a uid on Sentry events would join one person's reports
    // across apps. BecomingOne sets no user at all; beforeSendEvent drops any that appears.
    const roots = [path.join(__dirname, '..'), path.join(__dirname, '../../app')];
    // Sentry's own forms only (a React state setter named setUser is fine): Sentry.setUser, a
    // scope's setUser (getCurrentScope(), withScope's scope, ...), or setUser imported from Sentry.
    const sentryUser = [
      /\bSentry\.setUser\s*\(/,
      /(?:\bscope|Scope\(\))\s*\.\s*setUser\s*\(/,
      /import\s*\{[^}]*\bsetUser\b[^}]*\}\s*from\s*['"]@sentry\//,
    ];
    const offenders = roots
      .flatMap((root) => sourceFiles(root))
      .filter((file) => sentryUser.some((pattern) => pattern.test(readFileSync(file, 'utf8'))));
    expect(offenders).toEqual([]);
    // The patterns bite: each form below would be refused.
    for (const sample of [
      'Sentry.setUser({ id })',
      'Sentry.getCurrentScope().setUser({ id })',
      "Sentry.withScope((scope) => scope.setUser({ id }))",
      "import { captureException, setUser } from '@sentry/react-native';",
    ]) {
      expect(sentryUser.some((pattern) => pattern.test(sample))).toBe(true);
    }
    expect(sentryUser.some((pattern) => pattern.test('if (!cancelled) setUser(next);'))).toBe(false);
  });

  it('initialises Sentry exactly once', () => {
    expect(layout.match(/Sentry\.init\(/g)).toHaveLength(1);
  });
});
