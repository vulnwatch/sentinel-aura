import { readFileSync } from "node:fs";
import { relative, resolve } from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { playwright } from "@vitest/browser-playwright";
import type { Plugin } from "vite";
import { defineConfig } from "vitest/config";
import { armDebuggers, diagnose, labSilence } from "./lab/diagnose";
import type {
  BrowserCommand,
  ReportedHookContext,
  Reporter,
  TestCase,
  TestModule,
  TestSpecification,
  Vitest,
} from "vitest/node";

// A command of the unit and component tests that sets the preference for
// reduced motion that the browser reports to the page of the tests, as a
// user's desktop does (docs/design-system.md, Focus and Motion). The tests
// that set it restore it.
const emulateReducedMotion: BrowserCommand<[reduce: boolean]> = async (
  { page },
  reduce,
) => {
  await page.emulateMedia({
    reducedMotion: reduce ? "reduce" : "no-preference",
  });
};

// A reporter of the unit and component tests that ends a run in which a test
// file stops (docs/deployment.md, Workflow Inventory, Stalled test files).
// Vitest runs each test file in a page of the browser, and every test and
// hook timeout is a timer of that page: when the page stops running while the
// browser stays alive, no timeout fires, and Vitest waits for the result of
// the file without a limit (vitest-dev/vitest#11243), until CI cancels the
// job, with no summary and no name of the file (#500). So when a file has
// reported nothing for STALL_MS, or no file has reported for as long while
// some have not ended, the reporter prints the browser, the file, what it
// last reported, such as the test or the hook in progress, and the tests of
// the file that failed before, with their first error, which the run would
// print only as it ends; then it ends the run with a failure. The page sends
// its reports in batches, every 100 ms, so the reports of the last moments
// before it stopped can be missing: it may have stopped in a later test, and
// what the tests printed, such as the warning of src/test-setup.ts for a test
// that failed, which the page sends at once, can name it. The longest
// silence of a file that runs is far shorter: a test that times out after
// Vitest's 15 seconds, the screenshot of its failure, at most 5 seconds, and
// each hook, at most 30. A run in watch mode, which a developer stops, is
// left alone. It measures the silence with performance.now(), which a host
// that sleeps, such as a laptop during a local run, does not advance.
// LAB ONLY (#501): LAB_STALL_MS.
const STALL_MS = Number(process.env.LAB_STALL_MS) || 2 * 60 * 1000;
const STALL_CHECK_MS = 5 * 1000;

interface RunningFile {
  // What the page of the file last reported, such as the test in progress.
  activity: string;
  // When it reported it.
  since: number;
  // The tests of the file that failed, each with the first line of its first
  // error.
  failed: string[];
}

function fileKey(project: string, moduleId: string): string {
  return `${project}\u0000${moduleId}`;
}

function describeEntity(entity: ReportedHookContext["entity"]): string {
  return entity.type === "module" ? "the file" : `"${entity.fullName}"`;
}

function moduleOf(entity: ReportedHookContext["entity"]): TestModule {
  return entity.type === "module" ? entity : entity.module;
}

class StalledTestFileReporter implements Reporter {
  private root = "";
  private watch = false;
  private vitest: Vitest | undefined;
  // The files of the run that have not ended, named by browser and path.
  private readonly pending = new Map<string, string>();
  private readonly running = new Map<string, RunningFile>();
  private lastReport = 0;
  private timer: ReturnType<typeof setInterval> | undefined;

  onInit(vitest: Vitest) {
    this.vitest = vitest;
    this.root = vitest.config.root;
    this.watch = vitest.config.watch;
  }

  onTestRunStart(specifications: ReadonlyArray<TestSpecification>) {
    if (this.watch) {
      return;
    }
    for (const { project, moduleId } of specifications) {
      this.pending.set(
        fileKey(project.name, moduleId),
        `${project.name} ${relative(this.root, moduleId)}`,
      );
    }
    this.lastReport = performance.now();
    // LAB ONLY (#501).
    if (process.env.LAB_DIAGNOSE && this.vitest) {
      armDebuggers(this.vitest);
    }
    this.timer = setInterval(() => {
      this.check();
    }, STALL_CHECK_MS);
    this.timer.unref();
  }

  onTestModuleQueued(module: TestModule) {
    this.report(module, "the import of the file, before its tests");
  }

  onTestModuleCollected(module: TestModule) {
    this.report(module, "the collection of its tests, before they run");
  }

  onTestCaseReady(test: TestCase) {
    this.report(test.module, `the test "${test.fullName}"`);
  }

  onTestCaseResult(test: TestCase) {
    const result = test.result();
    const file = this.report(test.module, `the end of "${test.fullName}"`);
    if (result.state === "failed") {
      const error = result.errors[0]?.message.split("\n", 1)[0] ?? "";
      file?.failed.push(`"${test.fullName}": ${error}`);
    }
  }

  onHookStart(hook: ReportedHookContext) {
    this.report(
      moduleOf(hook.entity),
      `the ${hook.name} hook of ${describeEntity(hook.entity)}`,
    );
  }

  onHookEnd(hook: ReportedHookContext) {
    this.report(
      moduleOf(hook.entity),
      `the end of the ${hook.name} hook of ${describeEntity(hook.entity)}`,
    );
  }

  onTestModuleEnd(module: TestModule) {
    const key = fileKey(module.project.name, module.moduleId);
    this.running.delete(key);
    this.pending.delete(key);
    this.lastReport = performance.now();
  }

  onTestRunEnd() {
    clearInterval(this.timer);
  }

  private report(module: TestModule, activity: string) {
    if (this.timer === undefined) {
      return undefined;
    }
    const key = fileKey(module.project.name, module.moduleId);
    const file = this.running.get(key) ?? { activity, since: 0, failed: [] };
    file.activity = activity;
    file.since = performance.now();
    this.running.set(key, file);
    this.lastReport = file.since;
    return file;
  }

  private check() {
    const now = performance.now();
    // LAB ONLY (#501).
    if (process.env.LAB_TRACE && this.vitest) {
      let silent = 0;
      for (const file of this.running.values()) {
        silent = Math.max(silent, now - file.since);
      }
      labSilence(this.vitest, silent);
    }
    for (const [key, file] of this.running) {
      if (now - file.since >= STALL_MS) {
        const failed =
          file.failed.length === 0
            ? "It has reported no failed test."
            : `The tests that it has reported as failed:\n${file.failed.map((test) => `  - ${test}`).join("\n")}`;
        this.stop(
          `The test file ${this.pending.get(key) ?? key} has reported nothing for ${Math.round((now - file.since) / 1000)} s. It last reported ${file.activity}; its page sends its reports every 100 ms, so it may have stopped later, as what its tests printed above can show.\n${failed}`,
        );
        return;
      }
    }
    if (this.pending.size > 0 && now - this.lastReport >= STALL_MS) {
      this.stop(
        `No test file has reported for ${Math.round((now - this.lastReport) / 1000)} s, and these have not ended:\n${[...this.pending.values()].map((file) => `  - ${file}`).join("\n")}`,
      );
    }
  }

  private stop(message: string) {
    clearInterval(this.timer);
    process.stderr.write(
      `\n[stalled test file] ${message}\nVitest ends no test file whose page stopped running, so the run stops here, failed.\n`,
    );
    // LAB ONLY (#501): the state of the pages and processes first.
    const vitest = this.vitest;
    if (process.env.LAB_DIAGNOSE && vitest) {
      const deadline = setTimeout(() => process.exit(1), 300_000);
      void diagnose(vitest, message)
        .catch((error: unknown) => {
          process.stderr.write(`[lab] the diagnosis failed: ${String(error)}\n`);
        })
        .finally(() => {
          clearTimeout(deadline);
          process.exit(1);
        });
      return;
    }
    process.exit(1);
  }
}

// The script that applies the stored theme before the page renders
// (src/theme-script.ts; docs/behaviors.md, Preferences). The build emits it as
// a file of its own, and the entry document loads it as a classic script, a
// script file of the UI's origin under the unchanged Content Security Policy
// (docs/architecture.md, Security Headers). It runs right after the meta
// element of the color schemes, before the stylesheet and the application
// load, and sets that element to the stored theme, which the browser uses for
// the blank page until the stylesheet arrives. A classic script cannot import
// or export, so the build fails when the emitted file does either. It also
// fails when the entry document lacks that meta element.
const THEME_SCRIPT = "src/theme-script.ts";
const COLOR_SCHEME_META = /<meta name="color-scheme" content="light dark" \/>/;

function themeScript(): Plugin {
  let root = "";
  let base = "/";
  let command = "";
  return {
    name: "sentinel-aura:theme-script",
    configResolved(config) {
      root = config.root;
      base = config.base;
      command = config.command;
    },
    buildStart() {
      if (command === "build") {
        this.emitFile({
          type: "chunk",
          id: resolve(root, THEME_SCRIPT),
          name: "theme-script",
        });
      }
    },
    transformIndexHtml: {
      order: "post",
      handler(html, { filename, bundle }) {
        // Only the entry document, not the pages of the unit tests.
        if (resolve(filename) !== resolve(root, "index.html")) {
          return html;
        }
        if (!COLOR_SCHEME_META.test(html)) {
          throw new Error(
            'index.html has no <meta name="color-scheme" content="light dark" />, after which the theme script runs',
          );
        }
        let src = `/${THEME_SCRIPT}`;
        if (bundle) {
          const script = resolve(root, THEME_SCRIPT);
          const chunk = Object.values(bundle).find(
            (file) => file.type === "chunk" && file.facadeModuleId === script,
          );
          if (chunk?.type !== "chunk") {
            throw new Error(`the build has no file of ${THEME_SCRIPT}`);
          }
          if (
            chunk.imports.length > 0 ||
            chunk.dynamicImports.length > 0 ||
            chunk.exports.length > 0
          ) {
            throw new Error(
              `${THEME_SCRIPT} runs as a classic script, so it must import and export nothing`,
            );
          }
          src = `${base}${chunk.fileName}`;
        }
        return html.replace(
          COLOR_SCHEME_META,
          (meta) => `${meta}\n    <script src="${src}"></script>`,
        );
      },
    },
  };
}

// The version of the UI, the version of package.json, which release-please
// sets (docs/deployment.md, Release Process, Versions). The build, the
// development server, and the tests replace SENTINEL_AURA_VERSION with it,
// as a string, and About Sentinel shows it (src/components/about-dialog.tsx;
// docs/screen-map.md, Sidebar). The build fails when it is not a version such
// as 1.2.3, which the address of its release could not hold.
function uiVersion(): string {
  const manifest: unknown = JSON.parse(
    readFileSync(resolve(import.meta.dirname, "package.json"), "utf8"),
  );
  const version =
    typeof manifest === "object" && manifest !== null && "version" in manifest
      ? manifest.version
      : undefined;
  if (typeof version !== "string" || !/^\d+\.\d+\.\d+$/.test(version)) {
    throw new Error(
      `package.json declares no version such as 1.2.3: ${String(version)}`,
    );
  }
  return version;
}

export default defineConfig({
  plugins: [react(), tailwindcss(), themeScript()],
  define: {
    SENTINEL_AURA_VERSION: JSON.stringify(uiVersion()),
    // LAB ONLY (#501).
    __LAB_NORESIZE__: JSON.stringify(process.env.LAB_VARIANT === "noresize"),
  },
  // Vite pre-bundles the dependencies that the entry document loads, for the
  // development server and for the tests, to which Vitest adds those of the
  // test files. src/main.test.ts imports the entry point under a URL that Vite
  // cannot scan, and a dependency that Vite finds only while the tests run
  // makes it reload them.
  optimizeDeps: { entries: ["index.html"] },
  // The development server of docs/architecture.md (Local Development): one
  // origin for the UI and the API, as on the Sentinel host.
  server: {
    port: 5173,
    strictPort: true,
    // No CORS: Vite's CORS middleware runs before the proxy, so it would
    // answer preflight requests and add CORS headers to the API's responses.
    cors: false,
    proxy: {
      // /api and every path under it, matched by whole path segment: Vite
      // tests the expression against the request URL, query included, so
      // /apidocs and /api-keys stay with the UI. The path is forwarded
      // unchanged to the API of the backend that scripts/dev-env.sh starts.
      "^/api(/|\\?|$)": {
        target: "http://sentinel:8000",
        // Forward the Host header unchanged, with Origin and Sec-Fetch-Site,
        // which Sentinel's cross-origin request protection reads.
        changeOrigin: false,
      },
    },
  },
  test: {
    include: ["src/**/*.test.{ts,tsx}"],
    // Vitest's own reporter, and the end of a run in which a test file stops.
    reporters: ["default", new StalledTestFileReporter()],
    // Gives the document of each test file the focus before its tests.
    setupFiles: [
      "src/test-setup.ts",
      // LAB ONLY (#501).
      ...(process.env.LAB_WATCH ? ["src/lab-watch.ts"] : []),
    ],
    // Holds the screenshots of failed tests, among other attachments.
    attachmentsDir: "test-results/vitest",
    browser: {
      enabled: true,
      // A time zone with daylight saving time and an offset from UTC, so
      // that the tests tell the time zone of the browser from UTC, as the
      // dates and times that a user enters and reads require
      // (docs/behaviors.md, Dates and Times). The tests pass in any time
      // zone; this one only lets them see a confusion of the two.
      provider: playwright({
        contextOptions: { timezoneId: "Europe/Berlin" },
        // Without the form history of Firefox, which remembers the values of
        // the fields of a submitted form in the profile that every test file
        // of the run shares, across browser contexts too, and offers those
        // that begin with what a field holds in a popup of its own: that
        // popup takes the next key, such as Escape, which the page then
        // never receives, so a test would depend on what an earlier one
        // submitted (#487; microsoft/playwright#44886). Playwright's Firefox
        // turns off the autofill of addresses and credit cards, not this.
        launchOptions: {
          firefoxUserPrefs: { "browser.formfill.enable": false },
        },
      }),
      headless: true,
      instances: [
        // LAB ONLY (#501): LAB_VARIANT=newheadless runs the full Chromium in
        // its new headless mode rather than chrome-headless-shell.
        process.env.LAB_VARIANT === "newheadless"
          ? {
              browser: "chromium",
              provider: playwright({
                contextOptions: { timezoneId: "Europe/Berlin" },
                launchOptions: { channel: "chromium" },
              }),
            }
          : { browser: "chromium" },
        { browser: "firefox" },
      ],
      commands: { emulateReducedMotion },
    },
    coverage: {
      provider: "istanbul",
      include: ["src/**/*.{ts,tsx}"],
      // The generated API client: its requests are tested through the shared
      // request function, and its other code belongs to its generator.
      exclude: ["src/api/generated/**"],
      // lcov.info, which lcovonly writes, is the report that CI uploads to
      // Codecov, which reads every branch of it as Istanbul counts it
      // (docs/deployment.md, Workflow Inventory, Coverage reporting).
      reporter: ["text", "html", "lcovonly"],
      // A subdirectory, because Vitest removes and recreates the reports
      // directory, and coverage/ is a mount point in the tooling container.
      reportsDirectory: "coverage/unit",
      // The minimum coverage of the measured files together, not of each
      // file: below it, the run fails, and so do UI Checks and scripts/ci.sh
      // all (docs/conventions.md, Checks).
      thresholds: { statements: 95, branches: 95, functions: 95, lines: 95 },
    },
  },
});
