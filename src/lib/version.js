// Single source of truth for the release shown in the UI.
// Must match package.json "version". Bump per docs/versioning.md:
// every shipped change is a PATCH; MINOR only for an explicitly designated
// milestone; MAJOR for redesign/breaking changes/hand-over
// (always reset every number to the right of the bumped one to 0).
export const APP_VERSION = '1.4.0';
