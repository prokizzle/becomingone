/**
 * The header assert_expected_caller() reads (20260913000001): an RPC sent with it refuses with
 * session_mismatch if the request would run for a different account than the one named. "Delete my
 * data" pins delete_account() to the account the person confirmed with it.
 */
export const EXPECTED_CALLER_HEADER = 'x-goodparts-expected-uid';
