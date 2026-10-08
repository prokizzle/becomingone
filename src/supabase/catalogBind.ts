import type { BindableSession, BindApp, BindEvidence, BindOutcome } from './sessionBind';

/**
 * Which app this build binds its sessions to (BOI-24, BOI-33). Pure, so the choice is tested
 * without supabase-js; appSessionBind.ts wires it.
 *
 * - shanks: app=shanks (GOO-1009), always: the Shanks catalog is always on Supabase.
 * - becomingone: app=becomingone (BOI-24), while BECOMINGONE_BIND_ENABLED is on. bind-session v4
 *   (#931) accepts it: asserted for an anonymous session, Apple by aud com.feelingmindful.becomingone,
 *   Google by BecomingOne's iOS azp.
 * - the Firebase path (USE_SUPABASE off): nothing. There is no Supabase session to bind.
 */

/**
 * The one-line switch for BecomingOne's bind. Set it to false if bind-session is rolled back to a
 * version that does not accept app=becomingone: every request would then be refused (400
 * invalid_body). Off, BecomingOne sends nothing, and its sessions carry no `app` claim, which every
 * definer function and policy still admits until GOO-857 enforces (GOO-856).
 */
export const BECOMINGONE_BIND_ENABLED = true;

export type MeditationCatalog = 'becomingone' | 'shanks';
export type SignInBindSite = 'linkIdentity' | 'signInWithIdToken';
/** 'not-bound': this build binds nothing (switch off, or the Firebase path). */
export type SignInBindResult = BindOutcome | 'not-bound';
export type SignInBinder = (
  session: BindableSession | null | undefined,
  evidence: BindEvidence,
  site: SignInBindSite,
) => Promise<SignInBindResult>;

export function catalogOf(isShanksCatalog: boolean): MeditationCatalog {
  return isShanksCatalog ? 'shanks' : 'becomingone';
}

export interface BindAppOptions {
  useSupabase: boolean;
  becomingOneEnabled: boolean;
}

/** The app this build binds to, or null when it binds nothing. */
export function bindAppFor(catalog: MeditationCatalog, options: BindAppOptions): BindApp | null {
  if (!options.useSupabase) return null;
  if (catalog === 'shanks') return 'shanks';
  return options.becomingOneEnabled ? 'becomingone' : null;
}
