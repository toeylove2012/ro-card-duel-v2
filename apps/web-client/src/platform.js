// Safari and every browser on iPhone / iPad (all of them are WebKit). WebKit kills and reloads the page when its GPU or memory limit is hit,
// so these devices get the light path: no OffscreenCanvas hand-over, small effect canvases, no background download of the whole art set.
const ua = typeof navigator === 'undefined' ? '' : navigator.userAgent;
export const IS_IOS = /iphone|ipad|ipod/i.test(ua) || (typeof navigator !== 'undefined' && navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); // an iPad says it is a Mac
export const IS_WEBKIT = IS_IOS || /^((?!chrome|android).)*safari/i.test(ua);
