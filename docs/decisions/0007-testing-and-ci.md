# 0007: Testing and CI

Status: Accepted, 2026-11-29

## Decision

- Lint with ESLint 9 and `eslint-config-next`. ESLint 10 is outside the versions that the config's `import`, `jsx-a11y` and `react` plugins accept. The registry marks the ESLint 9 release we use as deprecated, so move up when those plugins support 10. Typecheck with `next typegen` and `tsc --noEmit`.
- Vitest for unit tests, with `convex-test` for database functions. `convex-test` does not enforce Convex's size or time limits.
- Playwright (desktop Chromium, 375px Chromium and WebKit) against a production build, with `@axe-core/playwright` for automated accessibility checks.
- GitHub Actions on Linux runners. Tests need no secrets, scripture requests or cloud deployment.
- `pnpm test:e2e` runs `scripts/with-local-backend.mjs`: a throwaway local Convex backend without an account (CI downloads the backend program). It loads the fixtures twice and fails unless the second load leaves every record identical. It works in a temporary copy without `.env.local`, with an empty home folder, and refuses any backend that is not anonymous and local. Playwright refuses to start without that local address.

## Limits of these checks

A passing axe run does not show that a screen is accessible. Playwright's WebKit is not Safari. Real Safari and screen reader testing are manual and are tracked in the [checklist](../checklist.md).
