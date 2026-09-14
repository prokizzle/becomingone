/** Explicit table mapping also keeps older BecomingOne clients on their original catalog. */
export function catalogTables(catalog: unknown) {
  if (catalog !== undefined && catalog !== 'becomingone' && catalog !== 'shanks') {
    throw new Error('Unknown meditation catalog');
  }
  const prefix = catalog === 'shanks' ? 'shanks_' : '';
  return {
    meditations: `${prefix}meditations`,
    chunks: `${prefix}chunks`,
    courses: `${prefix}courses`,
    reflections: `${prefix}reflections`,
    sessions: `${prefix}meditation_sessions`,
  };
}
