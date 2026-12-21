// Build identity, injected by vite.config.js (define). Dev/test bundles without it show 'dev'.
/* global __APP_VERSION__, __APP_COMMIT__, __APP_BUILT__ */
export const APP_VERSION = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : 'dev';
export const APP_COMMIT = typeof __APP_COMMIT__ !== 'undefined' ? __APP_COMMIT__ : '';
export const APP_BUILT = typeof __APP_BUILT__ !== 'undefined' ? __APP_BUILT__ : '';
export const versionLabel = (long = false) => `v${APP_VERSION}${long && APP_COMMIT ? ` · ${APP_COMMIT}` : ''}`;
