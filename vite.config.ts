import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { playwright } from "@vitest/browser-playwright";
import type { Plugin } from "vite";
import { defineConfig } from "vitest/config";
import type { BrowserCommand } from "vitest/node";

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
  define: { SENTINEL_AURA_VERSION: JSON.stringify(uiVersion()) },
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
    // Gives the document of each test file the focus before its tests.
    setupFiles: ["src/test-setup.ts"],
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
      instances: [{ browser: "chromium" }, { browser: "firefox" }],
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
