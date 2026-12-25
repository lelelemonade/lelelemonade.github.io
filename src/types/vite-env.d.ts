/// <reference types="vite/client" />

declare const __APP_VERSION__: string

interface ImportMetaEnv {
    readonly VITE_GA_MEASUREMENT_ID: string;
}

/** Safari / older WebKit expose AudioContext under this name. */
interface Window {
    webkitAudioContext?: typeof AudioContext;
}
