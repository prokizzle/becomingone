import { accessTokenClaims } from './jwtClaims';

/**
 * Binds a session that was just minted to the app this build is: Shanks Awareness Training
 * (GOO-1009; a port of GoodParts' GOO-855 sessionBind, #902) or BecomingOne (BOI-24). Pure: the app,
 * the platform, the Supabase client, Sentry and the sign-in predicate are injected (wiring in
 * appSessionBind.ts), so this module imports neither config.ts, auth.ts nor react-native.
 *
 * Contract (backend/supabase/functions/bind-session/handler.ts and verify.ts):
 *   POST functions/v1/bind-session, Authorization: Bearer <the MINTED session's access token>.
 *   Body: {app} for an anonymous session (asserted evidence), or
 *         {app, provider, id_token, nonce?} after a sign-in. `nonce` is the RAW nonce the sign-in
 *         hashed into an Apple token: Apple tokens carry a nonce claim, and bind-session refuses one
 *         without the raw value that hashes to it (D3). Google's nonce is ignored, so none is sent.
 *   Which tokens can bind, by app (verify.ts reads the app from the token, and refuses any that
 *   names another app as app_mismatch):
 *     shanks       Apple only (aud com.feelingmindful.awareness). Shanks has no Google client.
 *     becomingone  Apple (aud com.feelingmindful.becomingone), and Google on iOS only: the azp must
 *                  be BecomingOne's iOS client id. BecomingOne's google-services.json lists no
 *                  Android client, so an Android Google token is refused as 403 token_wrong_azp.
 *   A token that could only be refused is never posted: the bind is skipped with a breadcrumb.
 *
 * The token is the minted session's, passed in, never a re-read of global auth state: a re-read could
 * name whichever account is live by the time this runs.
 *
 * Failure policy. Nothing here throws and nothing fails a sign-in; only status, a fixed-vocabulary
 * error code, the call site and the provider are ever reported. Never a token, an id_token, a nonce,
 * an email or a response body.
 *   200          'done'. bindAndRefresh then starts one refresh so the hook stamps the app claim.
 *   409          the session's first app was another one: settled as 'done', warning breadcrumb.
 *   404          the function is not deployed: breadcrumb, 'absent'. Not an exception.
 *   401, 403 not_anonymous   the session ended or was upgraded since the mint: breadcrumb, 'skipped'.
 *   other 4xx    'refused': a refusal message (error level for 400/405, a contract bug; warning
 *                otherwise, e.g. 403 token_wrong_azp or app_mismatch). No retry: the id_token is
 *                single-use and would be refused as replayed or too old. The launch bind stores no
 *                marker for it, so the next launch tries again.
 *   5xx, network one retry after `retryDelayMs`; then one exception tagged with the last answer.
 *                bind-session answers 503 provider_keys_unavailable / auth_unavailable for outages
 *                that clear on their own, and the id_token was never consumed.
 *   timeout      one exception (with the outage it cut short, if any). The abandoned run goes quiet.
 *
 * The refresh is never awaited and never runs inside an onAuthStateChange callback: auth-js holds
 * its session lock while it awaits subscribers, and both the invoke's token read and refreshSession
 * need that lock. Call bindMintedSession/bindAndRefresh only from sign-in code or the launch path.
 */

/** The minimal Session shape the bind reads. supabase-js' Session satisfies it. */
export interface BindableSession {
  access_token: string;
}

export type BindProvider = 'apple' | 'google';

/** The provider id_token of the sign-in that minted the session. Null for an anonymous session. */
export interface BindEvidence {
  provider: BindProvider;
  idToken: string;
  /** The raw nonce the sign-in hashed into an Apple token; omitted when there was none. */
  nonce?: string;
}

export type BindSite = 'anonymousSignIn' | 'linkIdentity' | 'signInWithIdToken' | 'launch';

/** The apps this client binds to; the strings are bind-session's `app` values. */
export type BindApp = 'shanks' | 'becomingone';

/** 'done' (200 or 409) is the only settled outcome, and the only one that owes a refresh. */
export type BindOutcome = 'done' | 'absent' | 'skipped' | 'refused' | 'failed';

export interface BindClient {
  invoke(
    name: string,
    options: { body: Record<string, string>; headers: Record<string, string>; signal: AbortSignal },
  ): Promise<{ error: unknown }>;
  /** The live session, or null. May throw. */
  getSession(): Promise<BindableSession | null>;
  refreshSession(): Promise<{ error: unknown }>;
}

export type ReportData = Record<string, string | number>;

export interface BindReporter {
  breadcrumb(message: string, data: ReportData, level: 'info' | 'warning'): void;
  message(message: string, level: 'warning' | 'error', tags: Record<string, string>): void;
  exception(message: string, tags: Record<string, string>): void;
}

export interface SessionBinderDeps {
  /** The app every request names. */
  app: BindApp;
  /** react-native's Platform.OS: which Google client minted a Google token. */
  platform: string;
  client: BindClient;
  reporter: BindReporter;
  isSignInActive: () => boolean;
  timeoutMs?: number;
  retryDelayMs?: number;
}

export interface SessionBinder {
  bindMintedSession(
    session: BindableSession | null | undefined,
    evidence: BindEvidence | null,
    site: BindSite,
  ): Promise<BindOutcome>;
  /** bindMintedSession, then (after 'done') one refresh started without awaiting it. */
  bindAndRefresh(
    session: BindableSession | null | undefined,
    evidence: BindEvidence | null,
    site: BindSite,
  ): Promise<BindOutcome>;
}

export const BIND_SESSION_FUNCTION = 'bind-session';
/** Bound on the POST and its retry. Sign-ins await it, so it stays well under a user's patience. */
export const BIND_TIMEOUT_MS = 10_000;
export const BIND_RETRY_DELAY_MS = 1000;

/**
 * Whether bind-session can accept this provider's token for this app on this platform (verify.ts):
 * Apple for both apps; Google only for BecomingOne on iOS, the one Google client id it maps.
 */
export function isBindableProvider(app: BindApp, provider: BindProvider, platform: string): boolean {
  if (provider === 'apple') return true;
  return app === 'becomingone' && platform === 'ios';
}
/**
 * The sites that ARE the sign-in: their refresh runs although that sign-in still counts as active.
 * Launch and anonymous binds defer to any sign-in, which mints and binds its own session.
 */
const SIGN_IN_SITES: ReadonlySet<BindSite> = new Set(['linkIdentity', 'signInWithIdToken']);

const FLOW = 'bindSession';
/** The error codes bind-session can answer with. Anything else is reported as 'other'. */
const KNOWN_CODES = new Set([
  'conflict',
  'not_authenticated',
  'session_gone',
  'invalid_body',
  'method_not_allowed',
  'not_anonymous',
  'identity_mismatch',
  'replayed',
  'session_older_than_token',
  'token_invalid',
  'token_expired',
  'token_too_old',
  'token_wrong_issuer',
  'token_wrong_audience',
  'token_wrong_azp',
  'nonce_mismatch',
  'app_mismatch',
  'internal',
  'server_misconfigured',
  'auth_unavailable',
  'provider_keys_unavailable',
]);
const TRANSPORT_FAILURES = new Set(['FunctionsFetchError', 'FunctionsRelayError']);
const CONTRACT_BUG_STATUSES = new Set([400, 405]);
const HTTP_CONFLICT = 409;
const HTTP_NOT_FOUND = 404;
const HTTP_UNAUTHORIZED = 401;
const HTTP_FORBIDDEN = 403;
const HTTP_SERVER_ERROR = 500;

type Outage = { kind: 'http'; status: number; code: string } | { kind: 'transport'; failure: string };
type Answer = { kind: 'ok' } | Outage;

const TIMED_OUT = Symbol('timed out');

/** What every step of a bind reads: the injected client and reporter, and the retry delay. */
interface BindContext {
  readonly app: BindApp;
  readonly client: BindClient;
  readonly report: BindReporter;
  readonly isSignInActive: () => boolean;
  readonly retryDelayMs: number;
}

/**
 * One bind's attempt: the abort signal the deadline fires, and a callback recording the outage
 * being retried, for the deadline's report.
 */
interface BindAttempt {
  readonly signal: AbortSignal;
  readonly onOutage: (outage: Outage) => void;
}

export function createSessionBinder(deps: SessionBinderDeps): SessionBinder {
  const timeoutMs = deps.timeoutMs ?? BIND_TIMEOUT_MS;
  const context: BindContext = {
    app: deps.app,
    client: deps.client,
    report: safeReporter(deps.reporter),
    isSignInActive: deps.isSignInActive,
    retryDelayMs: deps.retryDelayMs ?? BIND_RETRY_DELAY_MS,
  };

  const bindMintedSession: SessionBinder['bindMintedSession'] = async (session, evidence, site) => {
    const { report } = context;
    if (!session?.access_token) {
      report.breadcrumb('bind-session skipped: no session', { site }, 'info');
      return 'skipped';
    }
    if (evidence && !isBindableProvider(deps.app, evidence.provider, deps.platform)) {
      report.breadcrumb('bind-session skipped: provider not bindable', { site, provider: evidence.provider }, 'info');
      return 'skipped';
    }
    const controller = new AbortController();
    let lastOutage: Outage | undefined;
    const attempt: BindAttempt = {
      signal: controller.signal,
      onOutage: (outage) => {
        lastOutage = outage;
      },
    };
    let timer: ReturnType<typeof setTimeout> | undefined;
    const deadline = new Promise<typeof TIMED_OUT>((resolve) => {
      timer = setTimeout(() => resolve(TIMED_OUT), timeoutMs);
    });
    try {
      const run = postAndSettle(context, session.access_token, evidence, site, attempt);
      const result = await Promise.race([run, deadline]);
      if (result !== TIMED_OUT) return result;
      controller.abort();
      return reportFailure(report, site, evidence, timeoutTags(lastOutage));
    } finally {
      clearTimeout(timer);
    }
  };

  const bindAndRefresh: SessionBinder['bindAndRefresh'] = async (session, evidence, site) => {
    const outcome = await bindMintedSession(session, evidence, site);
    if (outcome === 'done' && session) void refreshIfStillLive(context, session, site);
    return outcome;
  };

  return { bindMintedSession, bindAndRefresh };
}

async function postAndSettle(
  context: BindContext,
  accessToken: string,
  evidence: BindEvidence | null,
  site: BindSite,
  attempt: BindAttempt,
): Promise<BindOutcome> {
  const answer = await postWithRetry(context, accessToken, evidence, site, attempt);
  // The deadline already settled and reported this bind; whatever came back is not counted again.
  if (attempt.signal.aborted) return 'failed';
  if (answer.kind === 'ok') return 'done';
  if (isOutage(answer)) return reportFailure(context.report, site, evidence, outageTags(answer));
  return settleHttp(context.report, answer, evidence, site);
}

/** The first answer, or the retry's answer when the first was an outage. Stops at the deadline. */
async function postWithRetry(
  context: BindContext,
  accessToken: string,
  evidence: BindEvidence | null,
  site: BindSite,
  attempt: BindAttempt,
): Promise<Answer> {
  const { signal } = attempt;
  const first = await post(context, accessToken, evidence, signal);
  if (signal.aborted || !isOutage(first)) return first;
  attempt.onOutage(first);
  context.report.breadcrumb('bind-session retry', { site, ...outageData(first) }, 'warning');
  await abortableDelay(context.retryDelayMs, signal);
  if (signal.aborted) return first;
  return post(context, accessToken, evidence, signal);
}

async function post(
  context: BindContext,
  accessToken: string,
  evidence: BindEvidence | null,
  signal: AbortSignal,
): Promise<Answer> {
  try {
    const { error } = await context.client.invoke(BIND_SESSION_FUNCTION, {
      body: requestBody(context.app, evidence),
      headers: { Authorization: `Bearer ${accessToken}` },
      signal,
    });
    return error ? await answerFrom(error) : { kind: 'ok' };
  } catch (err) {
    return answerFrom(err);
  }
}

function settleHttp(
  report: BindReporter,
  answer: { status: number; code: string },
  evidence: BindEvidence | null,
  site: BindSite,
): BindOutcome {
  const { status, code } = answer;
  if (status === HTTP_CONFLICT) {
    // Another app claimed this session first. Settled: a retry or refresh cannot change it.
    report.breadcrumb('bind-session conflict', { site, status, code }, 'warning');
    return 'done';
  }
  if (status === HTTP_NOT_FOUND) {
    report.breadcrumb('bind-session absent', { site, status }, 'info');
    return 'absent';
  }
  if (status === HTTP_UNAUTHORIZED || (status === HTTP_FORBIDDEN && code === 'not_anonymous')) {
    report.breadcrumb('bind-session skipped', { site, status, code }, 'info');
    return 'skipped';
  }
  report.message('bind-session refused', CONTRACT_BUG_STATUSES.has(status) ? 'error' : 'warning', {
    flow: FLOW,
    site,
    provider: providerTag(evidence),
    status: String(status),
    code,
  });
  return 'refused';
}

function reportFailure(
  report: BindReporter,
  site: BindSite,
  evidence: BindEvidence | null,
  detail: Record<string, string>,
): BindOutcome {
  report.exception('bind-session failed', { flow: FLOW, site, provider: providerTag(evidence), ...detail });
  return 'failed';
}

/** Refresh so the hook stamps the claim, only while the live session is still the minted one. */
async function refreshIfStillLive(context: BindContext, minted: BindableSession, site: BindSite): Promise<void> {
  const { client, report } = context;
  try {
    const live = await client.getSession();
    if (!live || !isSameSession(live, minted)) {
      report.breadcrumb('bind-session refresh skipped: session changed', { site }, 'info');
      return;
    }
    if (!SIGN_IN_SITES.has(site) && signInRuns(context.isSignInActive)) {
      // The sign-in mints and binds its own session; an auto-refresh stamps this one otherwise.
      report.breadcrumb('bind-session refresh skipped: sign-in active', { site }, 'info');
      return;
    }
    const { error } = await client.refreshSession();
    if (error) report.breadcrumb('bind-session refresh failed', { site }, 'warning');
  } catch {
    report.breadcrumb('bind-session refresh failed', { site }, 'warning');
  }
}

function requestBody(app: BindApp, evidence: BindEvidence | null): Record<string, string> {
  if (!evidence) return { app };
  const body: Record<string, string> = { app, provider: evidence.provider, id_token: evidence.idToken };
  return evidence.nonce ? { ...body, nonce: evidence.nonce } : body;
}

function isOutage(answer: Answer): answer is Outage {
  return answer.kind === 'transport' || (answer.kind === 'http' && answer.status >= HTTP_SERVER_ERROR);
}

function outageData(outage: Outage): ReportData {
  return outage.kind === 'http' ? { status: outage.status, code: outage.code } : { failure: outage.failure };
}

function outageTags(outage: Outage): Record<string, string> {
  return outage.kind === 'http' ? { status: String(outage.status), code: outage.code } : { failure: outage.failure };
}

/** A transport failure goes under `last_failure` so it cannot overwrite `failure: 'timeout'`. */
function timeoutTags(lastOutage: Outage | undefined): Record<string, string> {
  if (!lastOutage) return { failure: 'timeout' };
  return lastOutage.kind === 'http'
    ? { failure: 'timeout', status: String(lastOutage.status), code: lastOutage.code }
    : { failure: 'timeout', last_failure: lastOutage.failure };
}

/** Resolves after `ms`, or as soon as `signal` aborts, whichever is first. */
function abortableDelay(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      signal.removeEventListener('abort', done);
      resolve();
    };
    const timer = setTimeout(done, ms);
    signal.addEventListener('abort', done);
  });
}

/** A FunctionsHttpError's status and code, or the kind of transport failure. Duck-typed. */
async function answerFrom(error: unknown): Promise<Answer> {
  const context = error instanceof Error && error.name === 'FunctionsHttpError'
    ? (error as Error & { context?: { status?: unknown; json?: () => Promise<unknown> } }).context
    : undefined;
  if (typeof context?.status === 'number') {
    return { kind: 'http', status: context.status, code: await errorCode(context) };
  }
  const name = error instanceof Error ? error.name : '';
  return { kind: 'transport', failure: TRANSPORT_FAILURES.has(name) ? name : 'other' };
}

/** The `error` field of the function's JSON body, from a fixed vocabulary; never echoed raw. */
async function errorCode(response: { json?: () => Promise<unknown> }): Promise<string> {
  let body: unknown;
  try {
    body = await response.json?.();
  } catch {
    return 'unreadable';
  }
  const code = typeof body === 'object' && body !== null ? (body as { error?: unknown }).error : undefined;
  return typeof code === 'string' && KNOWN_CODES.has(code) ? code : 'other';
}

function providerTag(evidence: BindEvidence | null): string {
  return evidence?.provider ?? 'none';
}

function signInRuns(isSignInActive: () => boolean): boolean {
  try {
    return isSignInActive();
  } catch {
    return true;
  }
}

/** Same auth session: by session_id (an auto-refresh rotates the token), else the token itself. */
function isSameSession(a: BindableSession, b: BindableSession): boolean {
  const sessionId = accessTokenClaims(a.access_token)?.sessionId ?? null;
  if (sessionId !== null && sessionId === accessTokenClaims(b.access_token)?.sessionId) return true;
  return a.access_token === b.access_token;
}

/** A reporter whose calls cannot throw: a failing Sentry must not fail a bind or a sign-in. */
function safeReporter(reporter: BindReporter): BindReporter {
  const guard = <A extends unknown[]>(fn: (...args: A) => void) => (...args: A): void => {
    try {
      fn(...args);
    } catch {
      // Reporting is best effort; there is nowhere further to report to.
    }
  };
  return {
    breadcrumb: guard(reporter.breadcrumb.bind(reporter)),
    message: guard(reporter.message.bind(reporter)),
    exception: guard(reporter.exception.bind(reporter)),
  };
}
