import * as Sentry from '@sentry/react-native';
import type { Breadcrumb, Event, Integration } from '@sentry/core';
import {
  SENTRY_SAMPLE_RATES,
  beforeBreadcrumb,
  beforeSendEvent,
  beforeSendTransactionEvent,
  buildSentryIntegrations,
  filterAppBreadcrumb,
  sanitizeBreadcrumbUrl,
} from './sentry';
import { FILTERED } from './sentryScrub';

jest.mock('@sentry/react-native', () => ({
  breadcrumbsIntegration: jest.fn(() => ({ name: 'Breadcrumbs' })),
}));

const REFLECTION = 'I finally let the angry part speak and it was about my father';
const globals = globalThis as { __DEV__?: boolean };
const originalDev = globals.__DEV__;

afterEach(() => {
  globals.__DEV__ = originalDev;
  jest.clearAllMocks();
});

describe('sanitizeBreadcrumbUrl', () => {
  it('filters tokens and signatures a signed audio or storage URL carries, and keeps the rest', () => {
    const sanitized = sanitizeBreadcrumbUrl(
      'https://storage.example.com/a.m4a?token=t0k&X-Goog-Signature=abc&X-Goog-Credential=cred&alt=media',
    );

    expect(sanitized).not.toContain('t0k');
    expect(sanitized).not.toContain('abc');
    expect(sanitized).not.toContain('cred');
    expect(sanitized).toContain('token=%5Bfiltered%5D');
    expect(sanitized).toContain('alt=media');
  });

  it('returns a URL with nothing sensitive in its query as it was given', () => {
    const url = 'https://x.supabase.co/rest/v1/reflections?select=id';

    expect(sanitizeBreadcrumbUrl(url)).toBe(url);
  });

  it('returns a string it cannot parse as it is', () => {
    expect(sanitizeBreadcrumbUrl('not-a-url')).toBe('not-a-url');
  });
});

describe('filterAppBreadcrumb', () => {
  it('drops console breadcrumbs from a release build', () => {
    globals.__DEV__ = false;

    expect(filterAppBreadcrumb({ category: 'console', message: REFLECTION })).toBeNull();
  });

  it('keeps console breadcrumbs in development', () => {
    globals.__DEV__ = true;
    const crumb: Breadcrumb = { category: 'console', message: 'x' };

    expect(filterAppBreadcrumb(crumb)).toBe(crumb);
  });

  it('sanitizes the URL of an xhr or http breadcrumb', () => {
    const xhr = filterAppBreadcrumb({ category: 'xhr', data: { url: 'https://a.test/?token=s', method: 'GET' } });
    const http = filterAppBreadcrumb({ type: 'http', data: { url: 'https://a.test/?token=s' } });

    expect(xhr?.data).toEqual({ url: 'https://a.test/?token=%5Bfiltered%5D', method: 'GET' });
    expect(http?.data?.url).toBe('https://a.test/?token=%5Bfiltered%5D');
  });

  it('leaves other breadcrumbs, and an xhr one without a string URL, as they are', () => {
    const playback: Breadcrumb = { category: 'playback', data: { url: 'https://a.test/?token=s' } };
    const xhr: Breadcrumb = { category: 'xhr', data: { status_code: 500 } };

    expect(filterAppBreadcrumb(playback)).toBe(playback);
    expect(filterAppBreadcrumb(xhr)).toBe(xhr);
  });
});

describe('beforeBreadcrumb', () => {
  it('scrubs content from a breadcrumb the app filter keeps', () => {
    const crumb = beforeBreadcrumb({ category: 'playback', message: 'prepare:FAILED', data: { body: REFLECTION } });

    expect(crumb?.data).toEqual({ body: FILTERED });
  });

  it('returns null for a breadcrumb the app filter drops', () => {
    globals.__DEV__ = false;

    expect(beforeBreadcrumb({ category: 'console', message: REFLECTION })).toBeNull();
  });

  it('drops a breadcrumb it cannot scrub instead of throwing at the caller', () => {
    const data = {
      get detail(): string {
        throw new Error('unreadable');
      },
    };
    // A throwing getter is filtered; a Proxy that throws on enumeration cannot be walked at all.
    const hostile = new Proxy(data, {
      ownKeys() {
        throw new Error('unreadable');
      },
    });

    expect(beforeBreadcrumb({ category: 'x', data: hostile })).toBeNull();
  });
});

describe('beforeSendEvent and beforeSendTransactionEvent', () => {
  it('scrub content from an event', () => {
    const event: Event = { extra: { lessonId: 'l', reflection: REFLECTION } };

    expect(beforeSendEvent(event)).toEqual({ extra: { lessonId: 'l', reflection: FILTERED } });
    expect(beforeSendTransactionEvent(event)).toEqual({ extra: { lessonId: 'l', reflection: FILTERED } });
  });

  it('sanitizes the span URLs and data of a transaction (GOO-877)', () => {
    const transaction: Event = {
      type: 'transaction',
      spans: [
        {
          span_id: 's',
          trace_id: 't',
          start_timestamp: 1,
          description: 'GET https://h.co/rest/v1/x?user_id=eq.1&select=id',
          data: { 'http.url': 'https://h.co/a?token=t&page=1', 'http.query': '?apikey=k', email: 'me@example.com' },
        },
      ],
    };

    expect(beforeSendTransactionEvent(transaction)?.spans).toEqual([
      {
        span_id: 's',
        trace_id: 't',
        start_timestamp: 1,
        description: `GET https://h.co/rest/v1/x?user_id=${FILTERED}&select=id`,
        data: { 'http.url': `https://h.co/a?token=${FILTERED}&page=1`, 'http.query': `?apikey=${FILTERED}`, email: FILTERED },
      },
    ]);
  });

  it('send an event with nothing to scrub as it is', () => {
    const event: Event = { extra: { lessonId: 'l' } };

    expect(beforeSendEvent(event)).toBe(event);
  });
});

describe('buildSentryIntegrations', () => {
  const named = (name: string): Integration => ({ name }) as Integration;

  it('refuses session replay and replaces the default breadcrumbs integration', () => {
    globals.__DEV__ = false;
    const defaults = [named('Breadcrumbs'), named('MobileReplay'), named('ReactNativeErrorHandlers')];

    const names = buildSentryIntegrations(defaults).map((integration) => integration.name);

    expect(names).toEqual(['ReactNativeErrorHandlers', 'Breadcrumbs']);
    expect(Sentry.breadcrumbsIntegration).toHaveBeenCalledWith({ console: false, xhr: true, sentry: true });
  });

  it('records console breadcrumbs only in development', () => {
    globals.__DEV__ = true;

    buildSentryIntegrations([]);

    expect(Sentry.breadcrumbsIntegration).toHaveBeenCalledWith({ console: true, xhr: true, sentry: true });
  });
});

describe('SENTRY_SAMPLE_RATES', () => {
  it('turns replay off and samples few traces', () => {
    expect(SENTRY_SAMPLE_RATES).toEqual({
      tracesSampleRate: 0.05,
      replaysSessionSampleRate: 0,
      replaysOnErrorSampleRate: 0,
    });
  });

  it('sets no profiling rate, since any number, 0 included, makes the SDK add its Hermes profiler', () => {
    expect(SENTRY_SAMPLE_RATES).not.toHaveProperty('profilesSampleRate');
  });
});
