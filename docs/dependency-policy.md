# Dependency and runtime policy

Last reviewed: 2026-12-19.

## Supported runtime

Use Node 22.23.4 or a later security patch in Node 22. CI and the Docker stages
track Node 22; `package.json` records the supported range. Keep `@types/node` on
the same major so declarations do not permit APIs absent from the runtime.
The validated dependency candidate uses Node 22.24.0 with npm 10.9.9.

An update to `package-lock.json` does not update an existing Node process or a
previously built container. Rebuild deployment artifacts with a current Node 22
base image through the deployment procedure. Check `process.version` and
`process.versions.undici` on the actual runtime when verifying a deployment.
Node's bundled fetch implementation and the separately installed `undici` npm
package have different version numbers and require separate security maintenance.

## Updating dependencies

Use the committed lockfile and `npm ci` for local acceptance, CI, and image builds.
Review the actual graph, including optional native packages, after regenerating
the lockfile. Preserve compatible parent constraints; do not use `--force`,
`--legacy-peer-deps`, or `npm audit fix --force` to make an update install.

Keep Next and `eslint-config-next` aligned. Keep React and React DOM at the same
exact version, with corresponding React type declarations. Remain on ESLint 9
until the Next, React, import, and accessibility plugins have a tested ESLint 10
combination. HumanFS 0.17 requires Node 24 and is outside the current runtime
policy. Experimental AI SDK video APIs require provider contract checks even
when their package update is a patch release.

For each candidate:

1. Consult current upstream releases, advisories, engines, and peer constraints.
2. Update only the reviewed direct packages and required transitive fixes. Keep
   the manifest and npm-generated lockfile together.
3. Perform a clean install, inspect `npm ls --all`, and run both audit gates.
4. Run lint, typecheck, regression tests, native media decoding, and the production
   build on the supported runtime. For UI/SDK changes, check the affected browser
   and provider flows with synthetic fixtures and blocked external generation.
5. Obtain independent review of the resulting code and evidence before release.

No data migration is part of a dependency-only update. Manifest, lockfile, CI,
and this policy form one reviewed candidate. A local rollback requires a clean
reinstall and repeated checks. If optional grouped library updates fail, prepare
a security-only candidate that retains every required security fix; do not use a
known-vulnerable runtime or package graph as a routine production rollback.

## Required checks

`npm run check` runs lint, typecheck, `npm test`, and build. `npm test` discovers
`scripts/verify-*.mjs`. Missing tests must fail. Historical review reproductions
are not part of the test command. The CI workflow uses explicit steps
for the same checks and supplies an isolated PostgreSQL 16 service to integration
tests. `REQUIRE_POSTGRES_TESTS=1` makes missing PostgreSQL test configuration a
failure instead of a skipped integration suite.

For a local PostgreSQL run, provide `TEST_POSTGRES_HOST` (a local hostname or Unix
socket directory), `TEST_POSTGRES_PORT`, `TEST_POSTGRES_DB`,
`TEST_POSTGRES_USER`, and `TEST_POSTGRES_PASSWORD` for a dedicated disposable
database, then run `REQUIRE_POSTGRES_TESTS=1 npm test`. Tests use unique schemas;
never supply production database connection details.

CI runs `npm run audit:dependencies`, which executes both a production audit and
an all-dependency audit with JSON output. Both the production graph and the full
dependency graph must have zero advisories; no audit exceptions are active. The
gate validates the committed lockfile presence, npm report schema, entry shapes,
metadata counts, exit status consistency, and absence of npm error reports. Any
vulnerability finding (production or development), malformed report, status
mismatch, or audit service failure fails closed. An npm exit code of 1 is never
accepted as a passing audit; stdout JSON is parsed first only to distinguish
vulnerability findings from operational or JSON errors before failing.
`npm run check` includes the same gate.

Do not replace this narrow gate with `npm audit --audit-level=high`: that command
would silently allow unrelated moderate findings. Do not use `npm audit fix --force`
to bypass peer or runtime constraints.

Do not supply provider keys, application `DATABASE_URL`, or storage credentials
to acceptance tests or builds. Disable Next telemetry with
`NEXT_TELEMETRY_DISABLED=1`. CI's PostgreSQL credentials are synthetic and scoped
to its disposable service. A local green test run does not prove an external
provider contract, deployment configuration, or production runtime version.

## Current exception

There are no active dependency audit exceptions.

The previous temporary development-tooling exception for
[GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249) on
`node_modules/@typescript-eslint/typescript-estree/node_modules/minimatch`
`10.2.4` (approved on 2026-10-31 through 2026-11-30 UTC) was retired on
2026-12-19 after updating the `typescript-eslint` toolchain to `8.76.0`, which
adopts `minimatch@^11.0.1` (`11.0.19`) while preserving ESLint 9 and TypeScript 5
compatibility. The legacy `minimatch@3.1.5` copy used by ESLint 9 is outside
the affected range of the `7.x–11.x` advisories.

## Main branch change flow

The protected `main` branch requires the exact `quality` check. Administrators are
subject to the same protection, and direct pushes and administrative bypasses are
not part of the release process. The repository has a single maintainer, so the
branch rule does not require a human approval count. Create a short-lived branch,
open a pull request, wait for the checked head's `quality` result, and merge that
reviewed commit normally. Verify the final commit and successful checks after the
merge.

## Blob SDK transitive security patch

`@vercel/blob` 2.8.2 resolves OIDC 3.8.10, which pins `@vercel/cli-config` 0.3.1
and vulnerable Zod 4.1.11 (GHSA-mrhx-c7xc-m3w5). A narrowly scoped npm override
selects the official cli-config 0.3.6 patch, whose Zod constraint is `^4.6.6`.
This retains the OIDC major required by Blob rather than forcing a major SDK
upgrade or accepting a production advisory. On 2026-12-19, the transitive
`undici` copy under `@vercel/blob` (`^6.23.0`) was also updated in-range from
`6.29.1` to `6.29.2`, closing the 4 advisories published on 2026-12-04 (3 High,
1 Low). Revisit the `@vercel/cli-config` override when Blob's supported OIDC
range includes an upstream corrected dependency chain. The lockfile, regression
suite and both audit gates must pass with these patches.

## Workflow SDK transitive security patches

`workflow` 5.3.0 introduces runtime/build dependencies with older Zod, Undici,
minimatch and semver pins. The committed overrides select:

- the existing direct `zod` (`$zod`, `4.6.7`);
- `undici@7.30.5` for the pinned `7.30.0` copies (`@workflow/world-local` and
  `@workflow/world-vercel`), closing 19 advisories published on `7.x` between
  `7.30.1` and `7.30.5` (13 from 2026-12-04: 7 High, 4 Medium, 2 Low; plus 6
  from 2026-11-05: 1 High, 5 Medium);
- `minimatch@11.0.19` for `@vercel/queue`, `@oclif/core`, `@swc/cli` and
  `filelist`, closing `GHSA-cf2h-pxjq-68xw`, `GHSA-c859-jr93-m5j4` and
  subsequent `11.0.x` advisories through `11.0.14` while preserving their
  reviewed named `minimatch()` / `match()` APIs;
- `semver@7.8.6` for `@workflow/core` and `@workflow/next` (which pin exact
  `7.7.4`), closing `GHSA-rfgr-cjwv-66j6` while preserving `semver.valid()`,
  `semver.satisfies()` and `semver.gte()`.

Regression tests in `scripts/verify-workflow.mjs` exercise all reviewed override
consumers. This adds no audit exception. Revisit overrides when `workflow` is
upgraded to releases that adopt fixed upstream versions. Clean install,
production build, SDK runtime smoke, regressions and both audit gates must pass;
do not run concurrent npm mutations on one dependency tree.

**Tracked out-of-scope residual advisories under `workflow@5.3.0`:**
`@workflow/web@5.0.7` has one published moderate repository advisory
(`GHSA-f84v-m5cx-h8jj`, patched in `5.3.2`), and its transitive dependency
`srvx@0.12.8` (`^0.12.4`) has two published moderate repository advisories
(`GHSA-9wvx-gmp5-6r74` and `GHSA-w2h4-3wg9-55gj`, patched only in breaking
`1.0.9`). Neither is reported in the current npm audit feed yet; upgrading
`workflow` is tracked in a separate follow-up PR, and the fail-closed audit gate
will intentionally flag them if promoted to the global npm advisory database
before that upgrade lands.

## Security maintenance update (2026-12-19)

- **Next.js and ESLint alignment:** Updated `next` and `eslint-config-next`
  together from `^16.4.3` to `^16.5.3`, resolving the 7 advisories affecting
  `16.4.3`, the `next build` `SecurityFatalError` agent check, and the 8
  official advisories published on 2026-12-15 (`16.5.2`+). Added a top-priority
  `nextjs` group in `.github/dependabot.yml` (`patterns: ["next",
  "eslint-config-next"]`) so Dependabot version updates keep both packages
  aligned; because Dependabot security updates only bump vulnerable packages,
  single-package security PRs for `next` still require manual alignment of
  `eslint-config-next` before merge.
- **`next-intl` proxy hardening:** Updated `next-intl` from `^4.14.9` to
  `^4.17.4`, closing the 2 advisories that directly affect `src/proxy.ts`
  (`GHSA-xg96-vg5r-gpm6` High and `GHSA-xccw-x2vr-f6qm` Moderate), updating
  `@formatjs/intl-localematcher` to `0.10.4` (`GHSA-g699-h2pw-8w42` High), and
  closing the 3 localized-`pathnames` advisories (`GHSA-8xj9-697w-gg46`,
  `GHSA-7xw8-3j9f-x635`, `GHSA-wwc5-pjwh-8r8x` Moderate) as defense in depth.
- **Transitive lockfile security patches:** Updated `cross-spawn` to `7.1.2`
  (1 Critical, 2 High), `ws` to `8.23.4` (5 High: `GHSA-37g9-w4hg-h9qr`,
  `GHSA-8862-65x6-997w`, `GHSA-25qv-j4h4-x525`, `GHSA-rx28-c24h-x234`,
  `GHSA-w7p6-25gg-jppr`), all vulnerable `semver` copies to `7.8.6` / `6.3.2`
  (`GHSA-rfgr-cjwv-66j6`), `brace-expansion` to `5.1.6` / `1.1.22`
  (`GHSA-6jwq-xf8q-xcwh` High), `flatted` to `3.6.1` (`GHSA-rpvg-j7px-h4mj`,
  `GHSA-362p-2g6x-jgj9`, `GHSA-2pmx-fqfh-7m9p` High), and `sharp` in the
  lockfile to `0.35.6` (within `"sharp": "^0.35.5"`, matching `next@16.5.3`'s
  `optionalDependencies.sharp: "^0.35.6"` to avoid duplicate native binaries
  and adopt `semver@^7.8.6`).
