// The native player's bar and full view are separate React roots it mounts by name, so they are
// registered before the router starts.
import './src/player/registerPlayerViews';
import 'expo-router/entry';
