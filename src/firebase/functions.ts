// Cloud Functions callable helpers.
//
// Functions are deployed to the `goodparts-prod` project — same project
// id Auth + Firestore + Storage target. Default region is us-central1.

import { getFunctions, httpsCallable } from '@react-native-firebase/functions';

export function callable<Req = unknown, Resp = unknown>(name: string) {
  const handler = httpsCallable<Req, Resp>(getFunctions(), name);
  return (data: Req): Promise<Resp> => handler(data).then((result) => result.data);
}
