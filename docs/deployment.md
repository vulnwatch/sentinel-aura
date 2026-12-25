# Deployment

This document owns Sentinel Aura's CI pipeline, including the conventions that
every workflow follows, the automated dependency updates, and the local Git
hooks that complement the pipeline, and its release process, including how a
deployment verifies a release. The structure of the tooling and the rules for
shell code in workflows, scripts, and hooks belong to `docs/conventions.md`
(Shell Scripting); the rules for branches, commits, and pull requests belong
to `docs/conventions.md` (Git Conventions).

## Contents

- [CI Pipeline](#ci-pipeline)
  - [Workflow Inventory](#workflow-inventory)
  - [Workflow Conventions](#workflow-conventions)
  - [Dependency Updates](#dependency-updates)
  - [Local Git Hooks](#local-git-hooks)
- [Release Process](#release-process)
  - [Versions](#versions)
  - [Supported Sentinel Versions](#supported-sentinel-versions)
  - [Release Chain](#release-chain)
  - [Image](#image)
  - [Supply-Chain Artifacts](#supply-chain-artifacts)
  - [Publication and Immutability](#publication-and-immutability)
  - [Verifying a Release](#verifying-a-release)
  - [Secrets and Settings](#secrets-and-settings)

## CI Pipeline

Continuous integration runs entirely on GitHub Actions. This section is the
authoritative reference for the workflows that exist, the checks that block a
merge, the conventions that every workflow follows, and the local Git hooks
that run a subset of the checks before a change reaches CI.

### Workflow Inventory

| Workflow | Trigger | Purpose | Blocking |
|----------|---------|---------|----------|
| `ci.yml` | Push to `master`, pull request to `master`, manual | `Shell Lint` job: `scripts/lint-shell.sh`, which runs `shellcheck` and `shfmt` on every tracked shell script, library, and Git hook, and `actionlint` on every workflow, each from its official image, pinned by version and digest (`docs/conventions.md`, Shell Scripting). `UI Checks` job: the dependency audit when the run can change the dependencies (Dependency audit), then `scripts/ci.sh ui-checks` (Local run): `scripts/sentinel-contract.sh verify`, which checks that the pinned OpenAPI document is identical to the release asset of the pinned Sentinel version and that the version's image tag names the pinned image digest (`docs/architecture.md`, Backend Contract); the comparison, without writing, of the committed API client with the client that the pinned OpenAPI document generates, which fails the job when they differ or when Orval warns (`docs/architecture.md`, API Client Generation); then the type check, lint, design token check, format check, and unit and component tests of the UI, with their minimum coverage (`docs/conventions.md`, Code Conventions) and the end of a run in which a test file stalls (Stalled test files), all but the design token check run through `scripts/tooling.sh` like every Node.js command (`docs/architecture.md`, Development Environment); the design token check rejects the classes of the UI's modules that bypass the tokens of `docs/design-system.md` with an arbitrary value or property, a modifier, a variant of one theme, such as `dark:`, or a color scheme of their own (`docs/conventions.md`, Checks); then the build and the test of the image that serves the UI in production (Image test), and the generation and check of its SBOM (Release Process, Supply-Chain Artifacts); then a check that `node_modules/` holds no file in the working tree. `End-to-End Tests` job: `scripts/ci.sh e2e` (Local run): `scripts/dev-env.sh e2e`, which builds the image that serves the UI in production and runs the end-to-end tests against it in Chromium and Firefox at the same time (End-to-end tests), and beside it `scripts/dev-env.sh test`, which checks the development proxy (End-to-end tests). `Coverage Upload` job: uploads the coverage report of the tests to Codecov (Coverage reporting) | Yes |
| `pr-metadata.yml` | Pull request to `master` opened, edited, reopened, or synchronized | `PR Metadata` job: validates the title format and length and the issue linkage (`docs/conventions.md`, Pull Request Requirements) with `scripts/check-pr-metadata.sh` | Yes |
| `renovate-validation.yml` | Pull request opened, synchronized, or reopened; manual | Validates `renovate.jsonc` and performs a read-only Renovate dependency lookup (Dependency Updates) | No |
| `image-scan.yml` | Weekly schedule, successful `release.yml` run, manual | `Image Scan` job: pulls the image of the latest release with `scripts/image.sh pull`, or, in a manual run on another branch than `master`, builds the image from that branch, and scans its operating system packages for known vulnerabilities with `scripts/image.sh scan`. `Scan Tracking Issue` job, on `master` only: opens, updates, or closes the issue that tracks the fixable HIGH and CRITICAL ones (Image vulnerability scan) | No |
| `release-please.yml` | Successful `ci.yml` run of a push to `master` | `Release Please` job: opens or updates the release pull request, and, once it is merged, creates the version tag and the draft GitHub Release (Release Process, Release Chain) | No |
| `release.yml` | Push of a version tag | `Build Release Image` job: builds and tests the image of the tagged commit and generates its SBOM. `Publish Release` job: publishes the image, its SBOM, and its attestations, then the GitHub Release (Release Process, Release Chain) | No |

**Blocking** means that the workflow yields a required status check of the
`master` branch protection: a pull request cannot merge until `Shell Lint`,
`UI Checks`, `End-to-End Tests`, `PR Metadata`, and the `codecov/patch`
status that Codecov publishes for the upload of `Coverage Upload` (Coverage
reporting) pass on its latest commit, and its branch must be up to date with
`master`. A non-blocking workflow shows a red status when it fails, but never
prevents a merge.

**Local run.** The `UI Checks` and `End-to-End Tests` jobs run their checks
through `scripts/ci.sh` (Workflow Conventions, Checks in a script), which also
runs them locally, for one job or for all of them. `scripts/ci.sh all`, the
check to run before pushing (`docs/conventions.md`, Checks), runs the checks
of the three jobs, including `scripts/lint-shell.sh` as `Shell Lint` runs it,
and fails when any of them fails.

The checks read the working tree and change no tracked file, so the command
runs before a commit. The dependency audit runs locally as for a pull request
(Dependency audit). `scripts/ci.sh` does not run what needs a CI run:
`PR Metadata`, which needs the pull request; `renovate-validation.yml`; the
image scan; the upload of `Coverage Upload`; and the release workflows. The
SBOM check needs `jq` on the host, which `CONTRIBUTING.md` (Development
Setup) lists.

`scripts/check-pr-metadata.sh` also runs locally, on its own, outside a pull
request. It validates the title of a Renovate pull request (author
`renovate[bot]`, branch `renovate/*`) and of a release-please pull request
(branch `release-please--*`), but exempts both from the issue linkage, as
`docs/conventions.md` (Issues and work units) allows. When such a pull request
gains human-directed scope, its `Closes #<issue>` line is checked in review,
not by the script.

**Coverage reporting.** The tests of `UI Checks` measure coverage with
Istanbul (`docs/architecture.md`, Static Checks and Tests) and fail below the
minimum coverage that `docs/conventions.md` (Checks) sets, which fails the
job. When every check of the job passes, the job retains Istanbul's LCOV
report, `lcov.info`, as a seven-day workflow artifact; it never receives
`CODECOV_TOKEN`, because it runs the code of the dependencies. The separate
`Coverage Upload` job, which runs after a successful `UI Checks`, uploads only
that report to Codecov, with a pinned Codecov CLI version (Dependency Updates)
and the `CODECOV_TOKEN` repository secret, the upload token that Codecov
issues for the repository. On a pull request, a failed upload fails the job,
which can be re-run on its own while the artifact is retained; on a push to
`master` or a manual run it does not fail the run, so that a Codecov outage
does not mark `master` red after a merge. The repository `codecov.yml` makes
the resulting `codecov/patch` status informational, so it always passes, and
the minimum coverage of the tests is the only one that gates a merge; Codecov
shows the coverage of each line that a pull request changes, which the
minimum, over all the measured files together, does not. `codecov.yml` also
has Codecov publish the status as soon as the upload is processed rather than
waiting for, or failing because of, the other checks. `codecov/patch` is a
required check, so a pull request cannot merge before its coverage report is
visible; while Codecov cannot process uploads, merges wait until it recovers.
`codecov.yml` disables the `codecov/project` status, which the minimum
coverage replaces and which the organization's Codecov plan does not publish.

The report is LCOV because Codecov reads every branch of it at its line, as
Istanbul counts it: a line with branches shows as covered when every branch
on it was taken, as partial when some were, and as missed when none was.
Istanbul's Clover and Cobertura reports omit the branches of a line on which
no statement starts, such as a default parameter value; Codecov misreads the
branch counts of the Clover report, so that a line whose branches were all
taken shows as partial and a partly covered one as covered. It also rejects a
Clover or Cobertura report generated more than 12 hours before the upload,
which a re-run of `Coverage Upload` can exceed. Codecov reads Istanbul's JSON
report so that a partly covered line shows as covered too. The LCOV report
names each file by its path in the repository, so Codecov needs no mapping of
the paths.

**Unit test results.** When a check of `UI Checks` fails, the job retains
`test-results/vitest/` — the screenshot of each unit and component test that
failed, which Vitest takes as it fails — as the seven-day workflow artifact
`ui-test-results`, as `End-to-End Tests` retains its results (End-to-end
tests).

**Stalled test files.** Vitest runs each unit and component test file in a
page of its browser and enforces every test and hook timeout with the timers
of that page, so a page that stops running while the browser stays alive
would hold the file, and the job, until the job's timeout, without a summary
and without naming the file. A reporter of the tests, in `vite.config.ts`,
ends every run of the tests that is not in watch mode, `scripts/ci.sh all`
included, with a failure once a test file has reported nothing for two
minutes, or no file has for as long while some have not ended. It first prints
the browser and the file, what the file last reported, such as the test or
the hook in progress, and the tests that it reported as failed, with their
first error, which the run would print only as it ends. The page sends its
reports in batches, every 100 ms, so the file may have stopped a little after
its last report; what its tests printed, such as the warning of
`src/test-setup.ts` for a test that failed, can show where. The job then
fails, and retains `ui-test-results` as after any other failure.

**Dependency audit.** `scripts/tooling.sh audit` runs `npm audit signatures`,
which verifies the registry signatures and the provenance attestations of the
installed packages, and `npm audit`, which reports the known vulnerabilities
of the locked dependency set, development dependencies included; each fails on
any finding. Each is tried again, as a download of an image is (Workflow
Conventions, Downloads of images), when it fails with an error that the
registry or the network causes, such as a response that is not JSON or a
`5xx`, and never after a finding. `UI Checks` runs it, as a blocking step
before its other checks, only when the run can change or ship the locked
dependency set: a pull request or push that changes `package.json`,
`package-lock.json`, or `.npmrc`, a release-please pull request, a manual run,
or a run whose changed files cannot be determined.
`scripts/dependency-audit-scope.sh` takes that decision; locally,
`scripts/ci.sh ui-checks` takes it as for a pull request. Other changes skip
the audit, so a vulnerability disclosed against an unchanged lockfile reaches
the repository as a Dependabot alert and a fix (Dependency Updates) rather
than as a failure of unrelated work, while a dependency change cannot merge
with a known vulnerability.

**Image test.** `scripts/image.sh build` runs the production build through
`scripts/tooling.sh`, then builds the image of `docs/architecture.md`
(Packaging and Serving), with its labels (Release Process, Image), from the
`Containerfile`, so Node.js never enters the image. `scripts/image.sh test`
runs that image with the settings of the Pod Security `restricted` profile,
without a network, and fails unless:

- the image is one image manifest, not an index that holds another manifest
  beside it, such as the provenance attestation that Buildx adds by default
  (Release Process, Supply-Chain Artifacts); Docker's classic image store
  records no descriptor of an image, and keeps no attestation;
- the image carries exactly the labels that the build sets, with their
  values;
- the image declares a numeric non-root user, no process of the container
  runs as root, and the image holds no Node.js;
- the web root holds exactly the production build, and nginx has no server
  but the one of `nginx/default.conf`;
- every path outside the asset directory, `/auth/callback`, `/health`,
  `/ready`, and the asset directory without its trailing slash included, gets
  the entry document with `Cache-Control: no-cache`, also when the request
  names another host;
- a file of the asset directory gets its content, its type, and a year of
  immutable caching, and a missing file and the directory itself get a `404`;
- every response carries each security header of `docs/architecture.md`
  (Security Headers) exactly once, with the documented Content Security
  Policy, a `Permissions-Policy` that only disables features, no
  `Strict-Transport-Security`, and no `Location`; and
- the access log records a request but not the value of its `Cookie` header.

The script checks the manifest, the labels, the user, the content, the
processes, and the access log through Docker; the `image` project of the
end-to-end tests checks the responses, in the network namespace of the
container, where `scripts/tooling.sh e2e` runs it and reaches nginx on the
loopback interface (`docs/conventions.md`, End-to-End Tests).

**End-to-end tests.** The `End-to-End Tests` job runs beside `UI Checks`,
through `scripts/ci.sh e2e` (Local run), which first builds the image with
`scripts/image.sh build`, and so installs the dependencies when they changed,
before the two checks that follow run at the same time and would otherwise
install them at once. `scripts/dev-env.sh e2e` runs the production build
again and builds the image from cached layers, then, for Chromium and Firefox
at the same time, creates an end-to-end environment with Docker Compose: a
new backend from Sentinel's image at the pinned version and digest, loaded
with the example dataset, the UI's image, and the reverse proxy in front of
them, whose network namespace the tests share (`docs/architecture.md`,
Development Environment). In each, it runs the tests of `test/e2e/` except
those of the UI's image alone, `image.spec.ts`, as many at once as the cores
of the runner allow; the tests compare the reference screenshots in Chromium
(`docs/conventions.md`, End-to-End Tests). It then removes the environments.
Meanwhile, `scripts/dev-env.sh test` checks the development proxy against a
backend of its own: that no container of the backend publishes a port, and
that the development server publishes its port on the loopback interface
only; then, with the `dev-server` project of the end-to-end tests, in the
network namespace of the development server, the same-origin checks that the
browsers run against the reverse proxy (`docs/conventions.md`, End-to-End
Tests). Each line of the output of the browsers names its browser, and the
output and the outcome of the development proxy test follow theirs, also
when they fail. The job needs no permission beyond reading the repository,
and no secret:

- when a check fails, it retains `test-results/e2e/` — the report of each
  run, in `test-results/e2e/<project>/report/`, named after the Playwright
  project that the run selects, with the screenshots that differ from their
  references and the traces of the failed tests — as the seven-day workflow
  artifact `e2e-results`. The traces hold the session cookies of the run's
  dataset backends, which no longer exist; and
- on a pull request whose tests pass, it retains the production build, with
  `contract/sentinel-version` and `contract/sentinel-image-digest`, as the
  seven-day workflow artifact `ui-preview`, which `scripts/dev-env.sh
  preview` downloads (`docs/architecture.md`, Development Environment, Local
  preview). A rerun of the job replaces it, so a maintainer reruns it to
  preview a pull request whose artifact expired.

**Image vulnerability scan.** `image-scan.yml` scans the image of the latest
release with Trivy for known vulnerabilities of its operating system packages;
the npm dependencies have the dependency audit. It scans no earlier release,
because security fixes are applied to the latest release only (`SECURITY.md`,
Supported Versions). It runs every Monday, for the advisories published between
releases, and after every successful `release.yml` run, so that a release
that ships a fix closes the tracking issue without waiting for the next
Monday. That trigger follows the `release.yml` run rather than the
publication of its GitHub Release, which the run performs with the
`GITHUB_TOKEN`, whose events start no workflow run; a failed run starts no
scan, because it may not have published its release. The latest release is
the one that GitHub marks as Latest: `scripts/image.sh pull` pulls its image
by the digest that its image tag names, without credentials, because the
package is public (Release Process, Secrets and Settings), and checks that
the image is labeled as that version.

`scripts/image.sh scan` runs Trivy from its official image, which the script
pins by version and digest, in a container with the runner's user and group
IDs and without capabilities, which reads an archive of the UI's image,
receives neither the Docker socket nor a token, and writes its reports to its
output. The scan is advisory: a finding never fails the run, and only a scan
that does not complete does. The `Image Scan` job, which runs the scanner,
only reads the repository; it hands the report of the fixable HIGH and
CRITICAL vulnerabilities to the `Scan Tracking Issue` job, the only one that
can write issues, where `scripts/image-scan-issue.sh` opens an issue labeled
`security` that lists them and names the release and the digest of its image,
or updates the open one, and closes it once a scan finds none. The issue
tracks the image of the latest release, which every run on `master` scans,
manual runs included. A manual run on another branch, such as the branch of a
Renovate pull request or of the release pull request, scans the image built
from that branch instead, which shows whether a change fixes a finding before
a release ships it, and skips the `Scan Tracking Issue` job. Every run retains
the complete report, with every severity and the vulnerabilities without a
fix, as a 90-day workflow artifact.

A fix usually arrives as the `nginx` pull request of Renovate, which updates
the base image of the `Containerfile` and whose `chore(deps):` title is a
patch release signal (Dependency Updates, Release signal of dependency
updates). The fix reaches the scanned image with the release that ships it
(Release Process, Release Chain); until then, the issue stays open. nginx
itself comes from nginx.org's package repository, not from Alpine's, so the
scan does not match nginx's own advisories: a security release of nginx
arrives as an `nginx` pull request as well.

**Static Application Security Testing (SAST).** CodeQL runs through GitHub's
repository-level default setup, not through a workflow of this repository. It
analyzes the JavaScript and TypeScript of the UI and the workflows, on every
pull request and push to `master` and weekly.

### Workflow Conventions

**Pinned action references.** Every `uses:` reference MUST be pinned by full
commit SHA, with a trailing `# vX.Y.Z` comment naming the version that the SHA
corresponds to (for example `actions/checkout@<sha> # v7.0.1`). Mutable
references (`@main`, `@master`, any branch name) and tag references (`@v7`, or
an exact release tag such as `@v7.0.1`) MUST NOT be used: the upstream
maintainer can move a tag to different content, but not a commit SHA.

**Pinned tools.** A tool that a workflow installs, itself or through a script
that it runs — downloaded directly, run as a container image, or requested
through an action's `version:` input — MUST be pinned to an explicit version
and never resolve to the latest release. A container image is pinned by
version and digest. Every pinned version is tracked by Renovate (Dependency
Updates).

**Downloads of images.** A registry can fail a download for a moment, as
Docker Hub does with a `502 Bad Gateway`, which would fail a check that has
nothing to do with it. So the scripts download each container image that
they run, when Docker Engine does not hold it yet, before they run it, and
try a failed download again, twice at most, after a wait that doubles with
each attempt: `scripts/tooling.sh` its tooling image; `scripts/dev-env.sh`,
before it starts each backend, the images of the services of the backend
and of its profile, other than the UI's image, which `scripts/image.sh`
builds; `scripts/lint-shell.sh` the images of its linters; and
`scripts/image.sh sbom` and `scan` Trivy's image. A build, whose base image
Buildx resolves in its registry itself, is not tried again.

**Checkout credentials.** Every `actions/checkout` step sets
`persist-credentials: false`: no workflow pushes to the repository through
Git, and release-please, which creates tags and branches, does so through
GitHub's API (Release Process), so the token stays out of the working copy's
Git configuration.

**Least-privilege permissions.** Every workflow MUST declare an explicit
top-level `permissions:` block that is empty (`{}`) or read-only, rather than
relying on the repository default. A job that needs write access declares it in
its own `permissions:` block, scoped to that job only.

**Timeouts.** Every job MUST declare `timeout-minutes`, sized to the job, so
that a hung step cannot hold a runner until GitHub's default limit of six
hours.

**Concurrency.** A workflow that only validates uses a concurrency group with
`cancel-in-progress: true`, so that a newer run of the same pull request or
ref supersedes an older one. A workflow that creates a release or publishes a
release artifact MUST NOT cancel a run in progress, because an interrupted
release or publication leaves an indeterminate state. Nor does the image
scan, so that a run that is writing its tracking issue finishes first.

**No secrets in workflow files.** Credentials MUST be supplied through GitHub
Secrets and referenced through `${{ secrets.* }}`, never written as literals.
A literal value is permitted only for an obviously non-production test fixture
that is self-evidently unusable outside CI. GitHub secret scanning with push
protection and the optional `gitleaks` pre-commit hook (Local Git Hooks) detect
known credential formats; no workflow scans for secrets, so this convention is
otherwise enforced by review.

**Shell inside workflows.** Shell embedded in `run:` steps follows
`docs/conventions.md` (Shell Scripting), including the `actionlint` validation
and the extraction into `scripts/` of any block that grows beyond simple
orchestration.

**Checks in a script.** The jobs of `ci.yml` run their checks through a script
that also runs them locally, never as steps of their own, so that the list of
checks exists once and a branch that passes them locally does not fail them in
CI: `Shell Lint` runs `scripts/lint-shell.sh`, and `UI Checks` and `End-to-End
Tests` run `scripts/ci.sh` (Workflow Inventory, Local run). The workflow keeps
what the script must not receive or cannot decide: a step that needs a secret
or a write permission, a condition on the event of the run and the check that
it gates, such as the dependency audit scope and the audit, and the steps that
use an action, such as the artifact uploads. The script receives neither a
secret nor a write permission.

### Dependency Updates

The hosted Mend Renovate GitHub App reads `renovate.jsonc` from the repository
root and opens the dependency-update pull requests; no workflow of this
repository runs the bot or creates its pull requests. It tracks:

- the SHA-pinned actions, through the `github-actions` manager, which updates
  the SHA and its version comment together;
- the base image of the `Containerfile`, by version and digest, through the
  `dockerfile` manager;
- the PostgreSQL, Redis, and nginx images of `compose.yaml`, which runs the
  backend of local development, the end-to-end tests, and the local preview
  (`docs/architecture.md`, Development Environment), by version and digest,
  through the `docker-compose` manager. It skips Sentinel's image, whose
  version and digest `scripts/dev-env.sh` takes from `contract/` (Sentinel
  version), and the UI's image, which is built locally. The nginx image of
  `compose.yaml` is the base image of the `Containerfile`, and both are
  updated in one `nginx` pull request;
- the Renovate image of `renovate-validation.yml`, by version and digest,
  through a custom regex manager;
- the tooling image of `scripts/tooling.sh`, by version and digest, through a
  custom regex manager;
- the images of `shellcheck`, `shfmt`, and `actionlint` in
  `scripts/lint-shell.sh` and the Trivy image of `scripts/image.sh`, which
  scans the image and generates its SBOM, by version and digest, through a
  custom regex manager;
- the `version:` inputs of actions that the `github-actions` manager does not
  track (the Codecov CLI of `codecov/codecov-action` in `ci.yml`), through a
  custom regex manager that reads a
  `# renovate: datasource=<datasource> depName=<name>` hint comment placed
  directly above the input, for example
  `# renovate: datasource=github-releases depName=codecov/codecov-cli`; the
  value is the release tag. A new such input follows the same pattern, so that
  Renovate tracks it from the start;
- the npm dependencies of `package.json` and the lockfile, and the versions
  that the overrides of `package.json` force (below), through the `npm`
  manager; and
- the pinned Sentinel version of `contract/sentinel-version`, from
  Sentinel's GitHub Releases, through a custom regex manager (Sentinel
  version).

**Minimum release age.** Renovate proposes a new version of a dependency, a
major, minor, or patch update, only once it is seven days old: the minimum
release age of the npm dependencies (`docs/architecture.md`, Build Tool,
Package Manager, and Node.js), applied to every manager for the same reason,
and three days for the PostgreSQL and Redis images (below).
The actions run with the tokens of the workflows, and the images and tools
run in CI and locally or ship in the UI's image, so a malicious version of
any of them does as much harm as one of an npm package. Renovate dates:

- an npm version by its publication on the registry;
- a version of a GitHub Release, such as Sentinel's or the Codecov CLI's, by
  the publication of the release;
- a version of an action by the later of the publication of its release and
  the date of its tagged commit, or, for a tag without a release, by that
  date alone, which its publisher sets; and
- a version of a Docker Hub image by the last push of its tag.

Renovate proposes the newest version that is old enough; while none is, the
update is listed under "Pending Status Checks" on the Dependency Dashboard. A
version without a release timestamp is held in the same way, so a missing
timestamp never admits a version early. The Mend Renovate App reads the
timestamps of the Docker Hub images that this repository uses; the lookup of
`renovate-validation.yml`, whose Docker Hub requests are anonymous, lacks
those of an image with more than 1,000 tags, such as `postgres` and
`renovate/renovate`, and marks their updates as pending in its debug log
only, which is not a warning.

These updates are not held:

- the pinned Sentinel version (Sentinel version);
- the `nginx` group, the base image of the `Containerfile` and the proxy
  image of `compose.yaml`: upstream rebuilds every current tag every week,
  and Docker Hub dates a version by the last push of its tag, so the newest
  version would never reach the age: Renovate would propose only an earlier
  one, and a security release of nginx would wait until a later release
  replaced it;
- the tooling image: `mcr.microsoft.com` publishes no release timestamps, so
  the image would be held indefinitely, while the npm packages of Playwright,
  which join its pull request (npm dependencies), still wait for the age;
- digest updates: Docker Hub dates a digest by the last push of its tag, and
  the digest refresh of the base image is how a fix of its packages arrives
  (Workflow Inventory, Image vulnerability scan);
- lock file maintenance, which npm's own minimum release age covers (npm
  dependencies); and
- vulnerability-fix pull requests (below).

The version updates of the PostgreSQL and Redis images of `compose.yaml` wait
three days instead of seven. Their official images republish their exact
version tags whenever Debian or the upstream project publishes fixes, every
few days, and Docker Hub dates a version by the last push of its tag, so
under seven days a new version waits for a week without a rebuild, often for
weeks, a security release included. Three days still leave a malicious or
broken release time to be withdrawn, and the risk of the shorter age is
bounded: the images run only the backends of local development, the
end-to-end tests, and the local preview, which hold fictional data, receive
nothing from the host, run as the non-root users of their images without
capabilities, and publish no port (`docs/architecture.md`, Development
Environment), and a broken release fails CI before a maintainer merges it.
Their major updates open as drafts (PostgreSQL and Redis majors, below).

A maintainer can request a held update early with its checkbox on the
Dependency Dashboard, for example a security release of an action, an image,
or a tool, for which Renovate raises no vulnerability-fix pull request
(below). Its pull request is merged like any other; its
`renovate/stability-days` status stays pending until the version reaches the
age, and is not a required check. An npm dependency cannot be delivered early
that way, because npm applies its own minimum release age when Renovate
updates the lockfile: a fix that cannot wait follows the path of an npm fix
younger than the minimum release age (below).

**npm dependencies.** Minor and patch updates are grouped into one pull
request, and each major update gets its own, or one per monorepo when the
`config:recommended` preset groups the packages of one project. A lock file
maintenance pull request, every Monday, regenerates `package-lock.json`,
which keeps the transitive dependencies current, within npm's own minimum
release age. The lockfile holds hundreds of packages, so a nightly regeneration
would open a pull request almost every night, which would conflict with the
npm group on the same file. Renovate does not update the Node.js line of
`package.json`, which follows the tooling image (`docs/architecture.md`, Build
Tool, Package Manager, and Node.js), nor the major version of `@types/node`,
the types of the Node.js of that line: both change by hand, together.

The tooling image and the npm packages of Playwright are updated in one
`Playwright` pull request, because the browsers of the image must be the ones
that the packages expect: `@playwright/test`, which runs the end-to-end tests,
and `playwright` and `playwright-core`, which it requires at its own version.
`@vitest/browser-playwright` launches the browsers of the unit and component
tests through `playwright`, and `@axe-core/playwright` takes the type of the
page that it checks from `playwright-core`. Each accepts any version of the
package that it uses, so `package.json` declares the two packages at the
exact version of `@playwright/test`. Without that declaration, npm would resolve them for those
ranges to the newest version old enough, and lock file maintenance would
install a second version beside the one that `@playwright/test` requires: one
whose browsers the tooling image lacks, and whose page type the end-to-end
tests cannot pass to `@axe-core/playwright`. The image is exempt from the
minimum release age (above), so Renovate raises its update at once and adds
the packages to the same pull request when they reach the age; until then
`UI Checks` fails, and the pull request is not merged.

Renovate updates the lockfile with the npm line of the tooling image
(`constraints.npm` in `renovate.jsonc`, which Renovate does not update either:
it changes by hand with the Node.js line) and with its own copy of the
settings of `.npmrc` (`npmrc` in `renovate.jsonc`), kept in sync with it. The
copy differs in one setting,
`allow-remote=all`: under `allow-remote=none`, the
`npm install --package-lock-only` command that updates the lockfile refuses
the registry tarball of a package that declares `bundleDependencies`, such as
a platform package of Tailwind CSS (npm/cli#9800). Installs still use
`.npmrc`, so `UI Checks` refuses a lockfile that records a dependency fetched
from a URL. The copy is removed once an npm release of that line fixes the
bug.

**Orval.** Its updates get their own pull request, outside the group of minor
and patch updates, because a new version can generate a different API client
and the Mend Renovate App cannot run the generator on its branches. A
maintainer runs `scripts/tooling.sh generate` on the branch of the pull
request and commits the result; until then `UI Checks` fails if the generated
client changes, and it fails as long as the new version warns on the pinned
OpenAPI document (Workflow Inventory). An update that needs more than the
regenerated client, such as tests that the new client no longer type-checks
or a change of `orval.config.ts`, is human-directed scope: it gets a tracking
issue, and the maintainer takes the update in a pull request of their own,
from the topic branch of that issue, with the title prefix of Renovate's pull
request (Release signal of dependency updates). Once it merges, `master`
declares the new version, and Renovate closes its own pull request, which no
longer proposes an update.

**Reference screenshots.** An update that changes how the UI renders, such as
one of the tooling image and its browsers, Tailwind CSS, or React Aria, fails
`End-to-End Tests` while a reference screenshot differs (`docs/conventions.md`,
End-to-End Tests). A maintainer checks the differences in the `e2e-results`
artifact (Workflow Inventory, End-to-end tests), runs
`scripts/dev-env.sh update-screenshots` on the branch of the pull request,
and commits the result, which the pull request diff then shows. Like the
regeneration of an Orval update, the commit only regenerates files from the
updated dependency.

**Local backend.** `End-to-End Tests` runs `scripts/dev-env.sh test` on every
pull request, so an update of `vite`, the tooling image, or an image of
`compose.yaml` that breaks the development proxy or the backend of local
development fails it (Workflow Inventory, End-to-end tests).

**PostgreSQL and Redis majors.** The PostgreSQL and Redis images serve the
backend that Sentinel's image runs, so their major version is the one on
which the pinned Sentinel version runs its tests (Sentinel
`docs/features/platform/testing-strategy.md`, CI Pipeline), within the
versions that it requires (Sentinel `docs/deployment.md`, Software
Requirements). A new major of either image opens as a draft pull request,
which runs CI on the new major but cannot be merged; a maintainer marks it
ready only once the pinned Sentinel version runs its tests on that major,
which step 2 of a change of the pinned Sentinel version checks (Sentinel
version). Renovate rebases it only when it conflicts, rather than after
every merge to `master`, which a branch must be up to date with before it
merges (Workflow Inventory), so a maintainer requests a rebase with its
checkbox before marking it ready.

**Sentinel version.** Renovate proposes every Sentinel release as a new pinned
Sentinel version once its GitHub Release is published, outside the nightly
schedule: a release outside the supported Sentinel versions of the current
pin needs a UI release before a Sentinel host can deploy it
(`docs/architecture.md`, Backend Contract; Release Process, Supported Sentinel
Versions), and a release within them is proposed alike, so that the pin and
the end-to-end tests follow Sentinel's latest release. No minimum release age
delays it, and Renovate opens it before the routine pull requests of the same
run (`prPriority` in `renovate.jsonc`). The Mend Renovate App runs on the
repository every four hours; a maintainer starts a run at once with the
checkbox at the end of the Dependency Dashboard issue. Its pull request
changes only `contract/sentinel-version`, so `UI Checks` fails until a
maintainer completes it on its branch:

1. `scripts/sentinel-contract.sh update` replaces the pinned OpenAPI document
   with the release asset of the new version, and the pinned image digest
   with the one that its tag names, then regenerates the API client, which
   fails as long as Orval warns on the new document, until step 2 resolves
   the warning (`docs/architecture.md`, API Client Generation);
2. the code and the documents of this repository follow what changed between
   the two versions: the operations of the pinned OpenAPI document, and the
   Sentinel sections that the documents cite, read at the tag of the new
   version (`AGENTS.md`, Sentinel as an External Authority);
3. `End-to-End Tests` passes against backends of the new version: the
   end-to-end tests, after `scripts/dev-env.sh update-screenshots` where the
   new version's dataset changes what a screen shows, and the test of the
   development proxy, which routes and forwards requests as before and
   through which a dataset user signs in (Workflow Inventory, End-to-end
   tests); and
4. the pull request states which screens the API changes affect
   (`docs/conventions.md`, Pull Request Requirements).

Step 1, like the regeneration of an Orval update, only regenerates files from
the updated dependency, and so does the regeneration of the reference
screenshots in step 3, so the pull request stays exempt from an issue
(`docs/conventions.md`, Issues and work units). When step 2 changes code or
documents, that work is human-directed scope: it gets a tracking issue, which
the pull request closes. The maintainer can then declare the new version in
`contract/sentinel-version` and take the four steps in a pull request of their
own instead, from the topic branch of that issue, and give it the title prefix
that the next paragraph states for Renovate's pull request; once it merges,
`master` declares the new version, and Renovate closes its own pull request,
which no longer proposes an update.

Its title uses the `feat(deps):` prefix, a minor release signal, when the new
version is outside the supported Sentinel versions of the current pin: for a
major update, and for a minor update while the pin is below 1.0.0
(`docs/architecture.md`, Backend Contract). Every other update uses the
`ci(deps):` prefix, which carries no release signal, because the supported
Sentinel versions of the current pin include the new version; the next
release states the new pin. Renovate sets the prefix from the type of the
update and the current version (`renovate.jsonc`).

Routine updates follow a nightly schedule: Renovate opens them before 06:00
UTC every day (`schedule` in `renovate.jsonc`), so that their pull requests
are ready in the morning, within a day of the version reaching the minimum
release age. The App's four-hourly runs drift, so the window is six hours
long, enough to hold a run even when one is late. Renovate opens every update
that is ready in the first run of the window: it limits neither the pull
requests that it opens in an hour nor those that it keeps open
(`prHourlyLimit` and `prConcurrentLimit`), because a limit would defer the
other updates to the next night. Lock file maintenance runs in the same
window, on Monday only (npm dependencies).

Routine updates use the title prefix that states their release signal
(Release signal of dependency updates, below). So that the titles stay within
the length that the `PR Metadata` check allows (`docs/conventions.md`, Pull
Request Requirements), the `nginx` and `Playwright` pull requests are titled
with the name of their group, also when they hold a single update, and any
other digest update of an image names the image without its tag. Renovate
never merges its own pull requests: `automerge` is disabled, and each one is
merged like any other pull request, after the repository owner authorizes the
merge.

**Release signal of dependency updates.** The title prefix that
`renovate.jsonc` gives an update states whether the update changes what the
UI's image contains, or, for the pinned Sentinel version, whether it leaves
the supported Sentinel versions of the current pin (Sentinel version), and
therefore whether release-please proposes a release for it (Release Process,
Versions):

| Prefix | Updates | Release signal |
|---|---|---|
| `chore(deps):` | What the image contains: the base image of the `Containerfile`, with the nginx image of `compose.yaml` in the `nginx` pull request; the npm `dependencies`, which the build bundles, and the versions that the overrides of `package.json` force; the group of the npm minor and patch updates; the major updates of React's types, which join those of React; and lock file maintenance | Patch, listed under Dependencies |
| `ci(deps):` | What builds, checks, tests, or runs the UI outside its image: the actions and the tools that the workflows pin; the images of the shell lint tools and Trivy; the PostgreSQL and Redis images of `compose.yaml`; the tooling image, `@playwright/test`, `playwright`, and `playwright-core`, in the `Playwright` pull request; the updates of the other npm `devDependencies` that the group of the npm minor and patch updates does not hold: their major updates, other than those of React's types, and those of Orval; and the pinned Sentinel version within the supported Sentinel versions of the current pin (Sentinel version) | None |
| `feat(deps):` | The pinned Sentinel version outside the supported Sentinel versions of the current pin (Sentinel version) | Minor, listed under Features |
| `fix(deps):` | Vulnerability-fix pull requests (below), whatever the dependency | Patch, listed under Bug Fixes |

What the image contains is the inventory of its SBOM (Release Process,
Supply-Chain Artifacts): the operating system packages that the base image
brings, nginx included, and the production dependencies that the build
bundles into the scripts of the UI. The development dependencies and the
tooling image, which runs the build, also shape what the build produces, such
as the CSS that Tailwind CSS generates, and so does the API client that an
Orval update or a change of the pinned Sentinel version within the supported
Sentinel versions regenerates. A change that such an update makes to the
build ships with the next release, which the update does not create on its
own.

Every Renovate pull request keeps the title that Renovate generates, so a
merged update that changes what the image contains reaches the release pull
request without a maintainer's action (Release Process, Release Chain).
Renovate titles a pull request that groups several updates with the prefix of
one of them, so a group whose updates would take different prefixes sets one
for all of them:

- the `nginx` group, `chore(deps):`, the prefix of the base image of the
  `Containerfile`;
- the group of the npm minor and patch updates, which holds runtime and
  development dependencies, `chore(deps):`, because it almost always updates
  a dependency that ships;
- the `Playwright` group and Orval, whose npm updates leave the group of the
  npm minor and patch updates, `ci(deps):`; and
- the major updates of React's types, which `config:recommended` groups with
  those of React, `chore(deps):`, the prefix of React.

A group of the npm minor and patch updates that holds only development
dependencies, a lock file maintenance pull request that moves only
development dependencies, a major update of React's types that arrives
without one of React, and a vulnerability fix of a development dependency
still propose a release; that noise is accepted. Conversely, an update of a
development dependency can raise a locked package that the runtime
dependencies share; that change ships with the next release. An update that
no rule classifies keeps the prefix of the `config:recommended` preset,
`chore(deps):` or, for the runtime dependencies of some managers,
`fix(deps):`; both are release signals, so an unclassified update is proposed
for a release rather than silently left out of one. A dependency that the
image does not contain gets a `ci(deps):` rule when Renovate starts tracking
it. A maintainer's own dependency pull request follows the same
classification in its title, with `fix(deps):` for a security fix (below).

Known vulnerabilities are handled by these complementary mechanisms:

- **GitHub Dependabot alerts** (with the Dependency graph) monitor the
  dependencies as advisories are published. Dependabot security updates stay
  disabled, so that Renovate remains the only component that creates
  dependency pull requests.
- **Renovate vulnerability-fix pull requests** (`vulnerabilityAlerts`) are
  raised from those alerts immediately, outside the nightly schedule and
  without Renovate's minimum release age, labeled `security`, with the
  `fix(deps):` prefix, so that a merged security fix is a patch release
  signal. This requires the Mend Renovate App to have read access to
  Dependabot alerts. Renovate raises them only for the dependencies that
  `package.json` declares. A vulnerable transitive dependency whose fixed
  version lies within the ranges that its dependents allow gets its fix from
  the next lock file maintenance pull request, once the fixed version reaches
  the minimum release age, or earlier by hand (below); a fix outside those
  ranges needs an update of the dependency that requires it, or an override
  (below). A lock file maintenance pull request that delivers a security fix
  keeps its `chore(deps):` title, which proposes a patch release already
  (Release signal of dependency updates).
- **An npm fix younger than the minimum release age** cannot be resolved by
  npm, which applies the age when Renovate updates the lockfile: Renovate
  then reports an artifact update problem on the pull request, or opens none
  until the fixed version reaches the age. A maintainer delivers it earlier
  from a branch, excluding only the fixed package from the age
  (`docs/architecture.md`, Build Tool, Package Manager, and Node.js), and
  merges the pull request with a `fix(deps):` title. For a direct dependency:

  ```bash
  scripts/tooling.sh npm install --min-release-age-exclude=<package> <package>@<version>
  ```

  For a transitive dependency, within the ranges that its dependents allow:

  ```bash
  scripts/tooling.sh npm update --min-release-age-exclude=<package> <package>
  ```

- **An override** (`overrides` in `package.json`) delivers a fix outside the
  ranges that the dependents of the vulnerable package allow, when no version
  of the dependencies that require it allows a fixed one. It is an exception
  that requires the repository owner's decision (`docs/conventions.md`,
  Dependency Admission). It forces the smallest version that fixes the open
  advisories, as an exact version, only under the dependent that pins the
  vulnerable version, and only for the versions of that dependent that pin
  one, so that it stops applying by itself once the dependencies move to a
  later version of the dependent:

  ```json
  "overrides": {
    "<dependent>@<range>": { "<package>": "<version>" }
  }
  ```

  After the change of `package.json`, `scripts/tooling.sh npm install`
  updates the lockfile, with `--min-release-age-exclude=<package>` when the
  version is younger than the minimum release age. `package.json` cannot hold
  comments, so the pull request that adds the override records the
  advisories that it fixes, the justification, the owner's decision, and the
  condition for its removal; it is merged with a `fix(deps):` title, and
  `git blame` on the key of the override leads to it. Renovate tracks the
  forced version and proposes its minor and patch updates, but no major
  update, which could break the dependent (`renovate.jsonc`). Once the
  dependencies allow a version of the dependent that requires a fixed
  version, for example after an update of the dependency that requires the
  dependent, a pull request removes the override and updates the lockfile.
- **The dependency audit** of `UI Checks` (Workflow Inventory, Dependency
  audit) blocks a dependency change that leaves a known vulnerability in the
  locked dependency set. It audits the whole set, so while any advisory is
  open, every dependency pull request fails, a fix pull request for another
  advisory included. A maintainer then combines the pending fixes in one
  branch with the commands above and merges it with a `fix(deps):` title. An
  advisory without a fix that the dependency ranges allow holds every
  dependency change and every release-please pull request back until a fix is
  available within those ranges or the owner decides on an override.
- **The image vulnerability scan** (Workflow Inventory, Image vulnerability
  scan) covers the operating system packages of the image of the latest
  release, which none of the mechanisms above sees.

`renovate-validation.yml` is an advisory check. It runs on every pull request
rather than on a list of Renovate-managed paths, validates `renovate.jsonc` in
strict mode, and performs a read-only lookup with the official Renovate
container, pinned by version and digest, authenticated by the workflow's
read-only `GITHUB_TOKEN`. `scripts/check-renovate-log.sh` fails the job when
the lookup reports a warning for any dependency. The workflow cannot create
branches or pull requests and is not a required check: a failure is visible as
a red status without blocking the merge.

### Local Git Hooks

The repository ships Git hooks in `.githooks/` that give fast feedback before a
commit or a push reaches CI. Activate them once in each clone:

```bash
git config --local core.hooksPath .githooks
```

The setting applies to this clone only. Git uses one hooks directory at a
time, so hooks configured globally through `core.hooksPath` do not run in this
clone while the local setting is active. To deactivate the repository's hooks:

```bash
git config --local --unset core.hooksPath
```

| Hook | Checks |
|------|--------|
| `commit-msg` | The first line of the message follows the Conventional Commits format and the breaking-marker rule and stays under 72 characters (`docs/conventions.md`, Commit Messages). Messages that Git generates (`Merge`, `Revert`, `fixup!`, `squash!`) are skipped |
| `pre-commit` | `scripts/lint-shell.sh` on the staged files: `shellcheck` and `shfmt` on the staged shell scripts and hooks and `actionlint` on the staged workflows, selected as the `Shell Lint` job selects the tracked ones and run from the same images; then `gitleaks` on the staged changes |
| `pre-push` | Blocks pushes to `master` and pushes of tags (`docs/conventions.md`, Git Conventions) |

The hooks are a supplementary safety net: they can be bypassed, while CI and
the branch protection of `master` cannot. The shell and workflow checks of
`pre-commit` read the working-tree content of the staged files; `gitleaks`
scans the staged content.

The shell and workflow checks need no local installation:
`scripts/lint-shell.sh` runs each tool from the image that it pins by version
and digest, through Docker Engine (`docs/architecture.md`, Development
Environment), so `pre-commit`, `scripts/ci.sh all`, and `Shell Lint` run the
same versions, and a Renovate update reaches all of them at once (Dependency
Updates). A commit that stages no shell script, hook, or workflow starts none
of the tools. When Docker Engine cannot run the images, because the setup is
not the supported one or an image cannot be downloaded, `pre-commit` warns and
the commit proceeds, while `scripts/ci.sh all` fails (Workflow Inventory, Local
run).

**Secret scanning.** `gitleaks git --staged` scans the staged changes with
`.gitleaks.toml`, which extends gitleaks' default rule set. It needs
[gitleaks](https://github.com/gitleaks/gitleaks) on the host, 8.19.0 or later,
whose `git` subcommand it runs, and is optional: when it is not installed,
`pre-commit` warns and the commit proceeds. It is local only: no workflow
scans for secrets, and GitHub secret scanning with push protection is the
server-side check. A confirmed false positive of a non-secret value is
allowlisted in `.gitleaks.toml` by a regular expression — never by path — with
a comment that explains why the value is not a secret.

## Release Process

[release-please](https://github.com/googleapis/release-please) automates the
versions, the changelog, and the GitHub Releases, from the commit subjects on
`master` (`docs/conventions.md`, Versioning). A release is one version of the
UI: its image, which a deployment runs by digest, the image's SBOM and signed
attestations, and the GitHub Release that lists its changes and holds them.

### Versions

The UI has one version, which follows Semantic Versioning 2.0.0. Its source of
truth in the repository is the `version` of `package.json`: release-please
updates it in the release pull request, together with `package-lock.json`,
`CHANGELOG.md`, and its record of the current version in
`.release-please-manifest.json`, and tags the merged release as
`v<major>.<minor>.<patch>`. The image and the GitHub Release take their
version from the tag. Until the first release, `package.json` declares
`0.0.0`, which no release has.

The build of the UI takes the same `version` and shows it in About Sentinel
(`docs/screen-map.md`, Sidebar). The image of a release therefore shows the
version of its tag, which `scripts/release.sh check` requires `package.json`
to declare (Release Chain). A build of a commit that no release contains
shows the version of the latest release pull request merged before that
commit, as Sentinel's version does (Sentinel `docs/deployment.md`, Platform
Version and Source of Truth), so only the image of a release is identified
by it.

| Commit subject on `master` | Current version | Release |
|---|---|---|
| `fix:` | Any | Patch |
| `chore(deps):` | Any | Patch |
| `feat:` | Any | Minor |
| `fix!:` or `feat!:` | `0.x.y` | Next minor |
| `fix!:` or `feat!:` | `1.0.0` or later | Next major |
| `docs:`, `chore:` with another scope or none, `ci:`, `test:`, `refactor:` | Any | None on their own |

| Release | Meaning |
|---|---|
| Major | A change that users or a deployment must act on, such as the removal of a screen or a change of how the Sentinel host serves the image (`docs/architecture.md`, Packaging and Serving) |
| Minor | A new screen or capability, or the support of a Sentinel version outside the supported Sentinel versions of the previous release: a later minor version before Sentinel 1.0.0, a later major version from 1.0.0 on (Supported Sentinel Versions) |
| Patch | A fix, including a security fix and a dependency update that fixes a vulnerability, or an update of a dependency that the image contains (Dependency Updates, Release signal of dependency updates) |

**Before 1.0.0.** The first release is `0.1.0` (`initial-version`). While the
version is `0.x.y`, a breaking change advances the minor version
(`bump-minor-pre-major`), so no commit reaches `1.0.0` by itself. The
repository owner decides when the UI reaches `1.0.0`; the squash commit of a
`feat` or `fix` pull request then carries the footer `Release-As: 1.0.0` in
its body, which the maintainer checks in the merge dialog before confirming
the merge, because a footer only in the pull request description has no
effect.

**Pull request descriptions.** The version and the changelog derive only from
the commits on `master`. By default, release-please replaces the message of a
squash commit with the `BEGIN_COMMIT_OVERRIDE` section of its pull request's
description; `ignore-pull-request-overrides` in `release-please-config.json`
makes it ignore every override section of a description. Without it, a
description that only mentions the marker could drop its commit from the
release, and a section in the upstream release notes that a Renovate pull
request quotes could change the version or the changelog. With it, neither the
changelog entry nor the release signal of a merged commit can be corrected
through the description.

**Changelog.** release-please writes `CHANGELOG.md` and the notes of each
GitHub Release. They list the `feat`, `fix`, and `chore(deps)` commits, under
Features, Bug Fixes, and Dependencies, and hide the other types and `chore`
with another scope or none, so commits of only those open no release pull
request. Nobody edits `CHANGELOG.md` by hand.

The Dependencies section matches the `deps` scope of a `chore` commit through
the `scope` key of its entry in the `changelog-sections` of
`release-please-config.json`, which release-please's configuration schema
does not document. The changelog writer that release-please bundles applies
the first entry whose type and scope match, so the Dependencies entry
precedes the hidden `chore` entry. Should an update of release-please stop
applying the key, every `chore` commit would appear under Dependencies: a
release pull request that lists another `chore` commit there shows the
regression, and no dependency update is left out of a release.

**Configuration.** `release-please-config.json` holds the release policy and
changes only through a reviewed pull request. `.release-please-manifest.json`
is release-please's record of the current version, which nobody edits by
hand.

### Supported Sentinel Versions

Each release is built and tested against one Sentinel version, its pinned
Sentinel version: the one that `contract/sentinel-version` declares at its
tagged commit, against which its end-to-end tests passed
(`docs/architecture.md`, Backend Contract). It supports the Sentinel versions
from its pinned version up to, but excluding:

- the next minor version while the pinned version is below 1.0.0: a release
  pinned to `0.12.3` supports `>= 0.12.3, < 0.13.0`; and
- the next major version from 1.0.0 on: a release pinned to `1.4.0` supports
  `>= 1.4.0, < 2.0.0`.

The range follows from the pinned version, so it is known when the image is
built. The image states the pinned version in the label
`io.github.vulnwatch.sentinel-aura.sentinel-version` (Image), which the
image's digest, and so its attestations, cover, and the notes of its GitHub
Release state the range. A Sentinel host deploys a release whose range holds
its Sentinel version, in the order that `docs/architecture.md` (Backend
Contract) states (Sentinel `docs/deployment.md`, Sentinel Host, Versions).

A release is tested against its pinned version only. The later versions of
its range are covered by Sentinel's guarantee that a consumer built and tested
against one version works with them, which applies because the UI honors the
obligations that the contracts of that version place on clients
(`docs/architecture.md`, Backend Contract; Sentinel `docs/deployment.md`,
Consumer Compatibility). A change of the pinned version to a version outside
the range of the current pin, a later minor version before Sentinel 1.0.0 or a
later major version, is therefore a `feat(deps):` commit, a minor release
signal, and any other change of the pinned version a `ci(deps):` commit,
which carries none (Dependency Updates, Sentinel version). A maintainer merges
the release pull request once a `feat(deps):` change is on `master`, so that a
host can deploy the new Sentinel version.

When several changes of the pinned version merge before a release, the
release is pinned to the last one. A Sentinel version below that pin and
outside the range of every earlier release, such as a minor version that a
later change replaced before a release, is supported by no release, and a
host that upgrades skips it.

### Release Chain

1. Pull requests are squash-merged into `master` (`docs/conventions.md`,
   Workflow).
2. After every successful `ci.yml` run of a push to `master`,
   `release-please.yml` opens the release pull request, or updates it, with
   the next version in `package.json` and `package-lock.json`, the new entry
   of `CHANGELOG.md`, and the manifest. It stays open and follows the
   releasable commits that land on `master`.
3. A maintainer merges the release pull request after the repository owner
   authorizes the merge, like any other pull request (`docs/conventions.md`,
   Pull Request Requirements). Its required checks run as on every pull
   request, the dependency audit included (Workflow Inventory, Dependency
   audit), and its branch is up to date with `master`, so the merged commit
   is the one that the checks passed. A release pull request whose audit
   fails is not merged: a fix lands on `master` first, and release-please
   updates the release pull request.
4. The `ci.yml` run of that merge starts `release-please.yml` again, which
   creates the version tag through the Git references API, then a draft
   GitHub Release with the notes of the changelog (`draft` and
   `force-tag-creation` in `release-please-config.json`).
5. The tag starts `release.yml`, whose jobs run one after the other:
   - `Build Release Image` builds the image of the tagged commit with the
     labels of the release (Image), runs the test of the image as `UI
     Checks` does (Workflow Inventory, Image test), generates and checks its
     SBOM (Supply-Chain Artifacts), and retains the image and the SBOM as a
     seven-day workflow artifact. It runs the code of the dependencies, in
     the tooling containers, so it only reads the repository.
   - `Publish Release` runs no code of the dependencies. Before anything
     else, `scripts/release.sh check` verifies that the tag is a version tag
     whose version `package.json` declares, and that it names a draft
     release whose commit is the tag's, and no published release.
     `scripts/image.sh push` then pushes the image, after checking that it is
     labeled as the release, and returns the digest that the registry names
     for its tag; `actions/attest` attests the image's SBOM and build
     provenance; and `scripts/release.sh publish` attaches the assets, writes
     the image, the pinned Sentinel version, and the supported Sentinel
     versions into the notes, and publishes the draft, as its last action.
6. A successful `release.yml` run starts `image-scan.yml`, which scans the
   image of the release that is now the latest one and opens, updates, or
   closes the tracking issue (Workflow Inventory, Image vulnerability scan).
   The scan starts once the run has completed, so it never delays or changes
   a release.

A tag that release-please did not create, or that names another commit than
its draft release, publishes nothing. No workflow of the chain cancels a run
in progress (Workflow Conventions, Concurrency).

### Image

A release publishes one image, `ghcr.io/vulnwatch/sentinel-aura`, under one
tag, its exact version, such as `0.1.0`: there is no `latest`, no
`<major>.<minor>`, and no tag for `master`. A floating tag would move before
the release that it names is published, and a deployment runs one exact
version, whose supported Sentinel versions follow from its label (Supported
Sentinel Versions). The registry does not enforce the immutability of tags,
so a deployment runs the image by the digest that the tag names (Verifying a
Release).

Every build of the image by `scripts/image.sh build` carries these labels,
which replace those of the base image. The image test fails when the image
carries another label or another value (Workflow Inventory, Image test), so
no label of the base image describes this image:

| Label | Value |
|---|---|
| `org.opencontainers.image.title` | `sentinel-aura` |
| `org.opencontainers.image.description` | `Web user interface for Sentinel` |
| `org.opencontainers.image.source`, `org.opencontainers.image.url` | `https://github.com/vulnwatch/sentinel-aura`, through which the registry links the image to the repository |
| `org.opencontainers.image.licenses` | `Apache-2.0` |
| `org.opencontainers.image.version` | The version of the release, or `dev` for a build outside a release |
| `org.opencontainers.image.revision` | The commit that the image is built from |
| `org.opencontainers.image.created` | The time of that commit, in UTC, so that two builds of one commit carry the same labels |
| `io.github.vulnwatch.sentinel-aura.sentinel-version` | The pinned Sentinel version, the minimum of the supported Sentinel versions (Supported Sentinel Versions) |
| `maintainer` | Empty, in place of the maintainers of the base image |

### Supply-Chain Artifacts

Each release publishes three records of its image:

| Record | Meaning | Publication |
|---|---|---|
| CycloneDX SBOM | Inventory of the components of the image | The release asset `sentinel-aura-<version>.sbom.cdx.json`, where `<version>` omits the tag's `v` |
| SBOM attestation | Signed claim that the SBOM describes the image's digest | GitHub's attestations API, the registry, beside the image, and the release asset `sentinel-aura-<version>.sbom.sigstore.json` |
| Build provenance | Signed SLSA provenance of the image's digest: the repository, the commit, the workflow, and the run that built and published it | GitHub's attestations API, the registry, and the release asset `sentinel-aura-<version>.provenance.sigstore.json` |

The subject of both attestations is
`ghcr.io/vulnwatch/sentinel-aura@sha256:<digest>`, never a tag. Each bundle
asset is the Sigstore bundle that `actions/attest` produced, so a deployment
can verify the image without the attestations API or the registry. The
attestations create no storage record (`create-storage-record: false`), which
would only add the registry to the organization's metadata of linked
artifacts and need a further permission.

The image carries no other record: its tag names one image manifest, which is
the subject of both attestations. `scripts/image.sh build` disables the
provenance attestation that Buildx adds by default, an unsigned record that
the containerd image store keeps and a push publishes beside the image, in an
index that the tag would name; the image test fails for such an index
(Workflow Inventory, Image test).

**SBOM scope.** `scripts/image.sh sbom` generates the SBOM with Trivy, run
offline from the image that the script pins, and checks it. One CycloneDX
document, whose subject is the image, named `ghcr.io/vulnwatch/sentinel-aura`
with the image's version, holds two inventories:

- the operating system packages of the image, nginx included, which Trivy
  reads from the image; and
- the production dependencies of `package-lock.json`, which the build bundles
  into the scripts of the UI. The bundle keeps none of their manifests, so a
  scan of the image cannot find them, and Trivy reads them from the lockfile,
  without the development dependencies, which do not ship.

The check fails unless the document is CycloneDX, describes the image and its
version, lists the image's nginx package and exactly the production
dependencies of the lockfile, at their locked versions, and has unique
references, which its dependency graph resolves. `UI Checks` runs the same
generation and check on every pull request (Workflow Inventory), so a change
that breaks the SBOM fails before a release. The SBOM is an inventory, not a
vulnerability report: the image scan and the dependency audit report the
vulnerabilities (Workflow Inventory). It can list a production dependency of
which the build bundles no code.

### Publication and Immutability

A version is released when its GitHub Release is published, which
`scripts/release.sh publish` does last, once both attestations exist and every
asset is attached.

- **Before publication** the version is not released, even when its image tag
  exists, and a deployment does not use it. A rerun of failed jobs or of all
  jobs is allowed: it can rebuild the image, point its tag to a new digest,
  add attestations of that digest, and replace the draft's assets.
- **After publication** the image tag, the Git tag, and the assets are final.
  `scripts/release.sh check` fails for a published release before the first
  push, so a rerun neither moves the image tag nor adds an attestation. A
  correction ships as a new release.

Release immutability is enabled for the repository (Secrets and Settings). It
locks the Git tag and the assets of every release published while it is
enabled, and adds a release attestation, which `gh release verify` checks; it
does not protect the image tag, which the check of `Publish Release` protects.
`scripts/release.sh publish` warns when the release that it published is not
immutable.

| Failure of a `release.yml` run | Repair |
|---|---|
| `Build Release Image` fails for a transient cause, such as a download | Re-run failed jobs |
| `Build Release Image` fails for a cause in the tagged commit | The version cannot be fixed, because only release-please creates tags (`docs/conventions.md`, Workflow) and a run publishes only the commit of the draft release: the release stays a draft, and the fix ships in the next release |
| `Publish Release` fails while the release is a draft | Re-run failed jobs. A rerun can push a new digest; the superseded one was never part of a published release |
| `Publish Release` fails because release-please created the tag but no draft release | Re-run the `release-please.yml` run that created the tag, which creates the draft, then re-run failed jobs |
| The seven-day artifact expired while the release is a draft | Re-run all jobs |
| The release is published | Nothing to repair: a rerun fails at `scripts/release.sh check`, before any push or attestation |

### Verifying a Release

A deployment uses a version only once its GitHub Release is published,
resolves the version's tag to its digest once, verifies the image by that
digest, checks that the Sentinel version of the host is one of the supported
Sentinel versions of the release (Supported Sentinel Versions), and deploys
the image by the same digest, so that the deployed image is the verified one.
The commands need Docker with its Buildx plugin and the GitHub CLI, `gh`,
signed in:

```bash
set -euo pipefail

VERSION="0.1.0" # the published release to verify
# The Sentinel version that the host runs after the deployment, which upgrades
# Sentinel first when the release needs it (docs/architecture.md, Backend
# Contract).
SENTINEL_VERSION="0.11.0"
IMAGE_NAME="ghcr.io/vulnwatch/sentinel-aura"
DIGEST="$(docker buildx imagetools inspect "${IMAGE_NAME}:${VERSION}" \
  --format '{{.Manifest.Digest}}')"
IMAGE="${IMAGE_NAME}@${DIGEST}"

# The build provenance: built and published by the Release workflow of this
# repository, from the tag of the version.
gh attestation verify "oci://${IMAGE}" \
  --repo vulnwatch/sentinel-aura \
  --signer-workflow vulnwatch/sentinel-aura/.github/workflows/release.yml \
  --source-ref "refs/tags/v${VERSION}"

# The signed claim that the SBOM describes the image.
gh attestation verify "oci://${IMAGE}" \
  --repo vulnwatch/sentinel-aura \
  --signer-workflow vulnwatch/sentinel-aura/.github/workflows/release.yml \
  --source-ref "refs/tags/v${VERSION}" \
  --predicate-type https://cyclonedx.org/bom

# The release, whose Git tag and assets release immutability locked.
gh release verify "v${VERSION}" --repo vulnwatch/sentinel-aura

# The supported Sentinel versions of the release hold the Sentinel version of
# the host: at least the pinned version that the label states, and of the
# same minor version while that version is below 1.0.0, of the same major
# version from 1.0.0 on.
docker pull "${IMAGE}"
PINNED="$(docker image inspect "${IMAGE}" \
  --format '{{index .Config.Labels "io.github.vulnwatch.sentinel-aura.sentinel-version"}}')"
if [[ "${PINNED}" == 0.* ]]; then SERIES="${PINNED%.*}."; else SERIES="${PINNED%%.*}."; fi
if [[ "${SENTINEL_VERSION}" != "${SERIES}"* ]] ||
  ! printf '%s\n' "${PINNED}" "${SENTINEL_VERSION}" | sort -C -V; then
  echo "release ${VERSION}, pinned to Sentinel ${PINNED}, does not support Sentinel ${SENTINEL_VERSION}" >&2
  exit 1
fi

# Deploy the image as ${IMAGE}, by its digest.
```

`--source-ref` rejects a digest that the build of another version attested.
To verify with the bundle assets instead of the attestations API, download
them with `gh release download "v${VERSION}" --repo vulnwatch/sentinel-aura
--pattern '*.sigstore.json'` and add `--bundle
sentinel-aura-<version>.provenance.sigstore.json` (respectively
`sentinel-aura-<version>.sbom.sigstore.json`) to the command; the bundle of
the published release binds the digest attested for that release.
`--bundle-from-oci` verifies the copy in the registry instead. `gh release
verify-asset "v${VERSION}" <file> --repo vulnwatch/sentinel-aura` confirms
that a downloaded asset, such as the SBOM, is the published one.

The verification checks the signer workflow, the source ref, the predicate
type, and the subject digest. The provenance establishes which commit and
workflow run built and published the digest; it does not prove that the
build is reproducible.

### Secrets and Settings

- **`RELEASE_TOKEN`**: the repository secret of `release-please.yml`, a
  fine-grained personal access token whose resource owner is the `vulnwatch`
  organization, limited to this repository, with read and write access to
  Contents, Issues, and Pull requests. The `GITHUB_TOKEN` cannot replace it:
  its pull requests and tags start no workflow run, so the release pull
  request would get no required checks and the tag no `release.yml` run. Only
  the `Release Please` job receives it, which checks out and runs no code of
  the repository. When it expires, `release-please.yml` fails until a
  maintainer replaces it.
- **Release immutability**, in Settings → General → Releases, is enabled
  (Publication and Immutability).
- **The `sentinel-aura` package** in the registry is public, so that a
  deployment pulls and verifies the image, and the image scan pulls it
  (Workflow Inventory, Image vulnerability scan), without registry
  credentials. A new package is private: the repository owner makes it public
  once, after the first release publishes it; a public package cannot become
  private again.
