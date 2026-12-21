/**
 * The hook for the web app's fake-data test copy (web-build/PLAN.md, E4).
 *
 * Empty in every real build, web included. scripts/build-web-demo.mjs puts
 * `installDemo()` here only while it builds the test copy, so the fake server
 * (./demo.ts) can never reach the real web app: nothing imports it.
 */
export {};
