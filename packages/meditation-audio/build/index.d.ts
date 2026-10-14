import type { ChunkSpec, SessionMetadata, Subscription, ProgressHandler, NativePlaybackState, StateHandler, FinishedHandler } from './types';
export declare const MeditationAudio: {
    prepare: (chunks: ChunkSpec[], targetDurationMs: number, metadata: SessionMetadata) => Promise<void>;
    play: () => Promise<void>;
    pause: () => void;
    stop: () => Promise<void>;
    seek: (progress: number) => void;
    requestHealthKitAuthorization: () => Promise<boolean>;
    startAmbient: (url: string, volume: number) => Promise<void>;
    stopAmbient: () => Promise<void>;
    setAmbientVolume: (volume: number) => void;
    addProgressListener: (cb: ProgressHandler) => Subscription;
    addStateListener: (cb: StateHandler) => Subscription;
    addFinishedListener: (cb: FinishedHandler) => Subscription;
};
export type { ChunkSpec, SessionMetadata, Subscription, ProgressHandler, NativePlaybackState, StateHandler, FinishedHandler, };
//# sourceMappingURL=index.d.ts.map