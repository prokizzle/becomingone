/// <reference types="node" />
import { readFileSync } from 'node:fs';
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

describe('Sentry privacy wiring', () => {
  const layout = readFileSync(LAYOUT, 'utf8');
  const service = readFileSync(SENTRY_SERVICE, 'utf8');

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

  it('initialises Sentry exactly once', () => {
    expect(layout.match(/Sentry\.init\(/g)).toHaveLength(1);
  });
});
