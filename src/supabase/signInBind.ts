import { BUILD_BIND_APP, bindAppSignIn } from './appSessionBind';
import type { SignInBinder } from './catalogBind';

/** The app this build's sign-ins bind to, or null when it binds nothing. */
export const SIGN_IN_BIND_APP = BUILD_BIND_APP;

/**
 * The bind every Apple/Google sign-in calls on the session it minted (BOI-24, BOI-33): app=shanks in
 * the Shanks catalog, app=becomingone in BecomingOne's (see catalogBind.ts). Never throws.
 */
export const bindSignIn: SignInBinder = (session, evidence, site) => bindAppSignIn(session, evidence, site);
