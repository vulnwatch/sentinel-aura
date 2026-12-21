// LAB ONLY (#501), never merged: reads, once a test file has stalled, the
// state of the pages of the browsers, of their processes, and of the host,
// and writes it to test-results/lab/ and to stderr. It reads internal objects
// of Vitest's Playwright provider, which could change with any update.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import type { Vitest } from "vitest/node";

type Outcome =
  | { ok: true; ms: number; value: unknown }
  | { ok: false; ms: number; error: string };

async function within(ms: number, work: () => Promise<unknown>): Promise<Outcome> {
  const start = performance.now();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const value = await Promise.race([
      work(),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(`no answer within ${ms} ms`)), ms);
      }),
    ]);
    return { ok: true, ms: Math.round(performance.now() - start), value };
  } catch (error) {
    return {
      ok: false,
      ms: Math.round(performance.now() - start),
      error: error instanceof Error ? error.message.split("\n", 3).join(" | ") : String(error),
    };
  } finally {
    clearTimeout(timer);
  }
}

function read(path: string): string | undefined {
  try {
    return readFileSync(path, "utf8");
  } catch {
    return undefined;
  }
}

interface ProcessSample {
  pid: number;
  ppid: number;
  state: string;
  cpuTicks: number;
  threads: number;
  rssKiB: number;
  wchan: string;
  threadNames: Record<string, number>;
  command: string;
}

// The threads of a process, counted by name, with the state of each name.
function threadNames(pid: string): Record<string, number> {
  const names: Record<string, number> = {};
  try {
    for (const task of readdirSync(`/proc/${pid}/task`)) {
      const name = (read(`/proc/${pid}/task/${task}/comm`) ?? "?").trim();
      const stat = read(`/proc/${pid}/task/${task}/stat`) ?? "";
      const state = stat.slice(stat.lastIndexOf(")") + 2).split(" ")[0] ?? "?";
      const key = `${name} ${state}`;
      names[key] = (names[key] ?? 0) + 1;
    }
  } catch {
    // The process ended.
  }
  return names;
}

function processes(): ProcessSample[] {
  const samples: ProcessSample[] = [];
  for (const entry of readdirSync("/proc")) {
    if (!/^\d+$/.test(entry)) continue;
    const stat = read(`/proc/${entry}/stat`);
    if (stat === undefined) continue;
    const fields = stat.slice(stat.lastIndexOf(")") + 2).split(" ");
    const command = (read(`/proc/${entry}/cmdline`) ?? "").split("\0").join(" ").trim();
    const status = read(`/proc/${entry}/status`) ?? "";
    samples.push({
      pid: Number(entry),
      ppid: Number(fields[1]),
      state: fields[0] ?? "?",
      cpuTicks: Number(fields[11]) + Number(fields[12]),
      threads: Number(fields[17]),
      rssKiB: Number(/VmRSS:\s+(\d+)/.exec(status)?.[1] ?? 0),
      wchan: (read(`/proc/${entry}/wchan`) ?? "").trim(),
      threadNames: threadNames(entry),
      command: command.length > 300 ? `${command.slice(0, 300)}…` : command,
    });
  }
  return samples;
}

// What a page or a frame says of itself, at once.
function selfReport(): unknown {
  const lab = (window as unknown as { __lab?: unknown }).__lab;
  return {
    href: location.href,
    visibility: document.visibilityState,
    focus: document.hasFocus(),
    now: Math.round(performance.now()),
    epoch: Math.round(performance.timeOrigin + performance.now()),
    iframes: Array.from(document.querySelectorAll("iframe"), (frame) => frame.src),
    lab,
  };
}

// The delays of a new animation frame and of a timer, or -1 when none came
// within 4 s.
function frameAndTimer(): Promise<unknown> {
  return new Promise((done) => {
    const start = performance.now();
    const result: { raf: number; timer: number } = { raf: -1, timer: -1 };
    let pending = 2;
    const end = () => {
      pending -= 1;
      if (pending === 0) done(result);
    };
    requestAnimationFrame(() => {
      result.raf = Math.round(performance.now() - start);
      end();
    });
    setTimeout(() => {
      result.timer = Math.round(performance.now() - start);
      end();
    }, 10);
    setTimeout(() => done(result), 4000);
  });
}

interface FrameLike {
  url(): string;
  evaluate(fn: () => unknown): Promise<unknown>;
}
interface PageLike extends FrameLike {
  isClosed(): boolean;
  frames(): FrameLike[];
  mainFrame(): FrameLike;
  context(): { newCDPSession(page: unknown): Promise<CdpLike> };
}
interface CdpLike {
  send(method: string, params?: unknown): Promise<unknown>;
  once(event: string, listener: (payload: unknown) => void): void;
  on(event: string, listener: (payload: unknown) => void): void;
  detach(): Promise<void>;
}

interface CallFrame {
  functionName: string;
  location: { scriptId: string; lineNumber: number; columnNumber: number };
  url: string;
}

// Pauses the JavaScript that runs in the page, and returns its stack, with the
// lines of the source around each frame.
async function stackOf(session: CdpLike): Promise<unknown> {
  const paused = new Promise((done) => {
    session.once("Debugger.paused", done);
  });
  const pause = await within(10000, () => session.send("Debugger.pause"));
  const event = await within(15000, () => paused);
  if (!event.ok) return { pause, event };
  const { callFrames, reason, asyncStackTrace } = event.value as {
    callFrames: CallFrame[];
    reason: string;
    asyncStackTrace?: unknown;
  };
  const sources = new Map<string, string[]>();
  const frames = [];
  for (const frame of callFrames.slice(0, 40)) {
    let lines = sources.get(frame.location.scriptId);
    if (!lines) {
      const source = await within(5000, () =>
        session.send("Debugger.getScriptSource", { scriptId: frame.location.scriptId }),
      );
      lines = source.ok ? (source.value as { scriptSource: string }).scriptSource.split("\n") : [];
      sources.set(frame.location.scriptId, lines);
    }
    const line = frame.location.lineNumber;
    const text = lines[line] ?? "";
    const column = frame.location.columnNumber;
    frames.push({
      functionName: frame.functionName,
      url: frame.url || scriptUrls.get(frame.location.scriptId) || "",
      line: line + 1,
      column: column + 1,
      // The source at the frame: the line itself near the column, which can be
      // long in a bundled dependency, and the lines around it.
      at: text.slice(Math.max(0, column - 200), column + 200),
      around: lines.slice(Math.max(0, line - 3), line + 4).map((l) => l.slice(0, 240)),
    });
  }
  return { reason, frames, asyncStackTrace };
}
interface ProviderLike {
  browserName: string;
  pages: Map<string, PageLike>;
  browser: { newBrowserCDPSession(): Promise<CdpLike> } | null;
}

async function pageState(
  browserName: string,
  sessionId: string,
  page: PageLike,
  directory: string,
  stamp: string,
): Promise<unknown> {
  const state: Record<string, unknown> = { sessionId, url: page.url(), closed: page.isClosed() };
  state.top = await within(5000, () => page.evaluate(selfReport));
  state.topFrameAndTimer = await within(6000, () => page.evaluate(frameAndTimer));
  const frames: unknown[] = [];
  for (const frame of page.frames()) {
    if (frame === page.mainFrame()) continue;
    const first = await within(5000, () => frame.evaluate(selfReport));
    const probe = await within(6000, () => frame.evaluate(frameAndTimer));
    const second = await within(5000, () => frame.evaluate(selfReport));
    frames.push({ url: frame.url(), first, probe, second });
  }
  state.frames = frames;
  if (browserName === "chromium") {
    const cdp = await within(5000, () => page.context().newCDPSession(page));
    if (cdp.ok) {
      const session = cdp.value as CdpLike;
      state.metrics = await within(5000, async () => {
        await session.send("Performance.enable");
        return session.send("Performance.getMetrics");
      });
      state.lifecycle = await within(5000, () =>
        session.send("Runtime.evaluate", { expression: "document.readyState", returnByValue: true }),
      );
      const armed = debuggers.get(page);
      if ((!state.top || !(state.top as Outcome).ok) && armed) {
        state.stack = await within(60000, () => stackOf(armed));
      } else if (!armed) {
        state.stack = "the page had no debugger enabled";
      }
      const shot = await within(8000, () =>
        session.send("Page.captureScreenshot", { format: "png" }),
      );
      if (shot.ok) {
        const file = resolve(directory, `${stamp}-${sessionId}.png`);
        writeFileSync(file, Buffer.from((shot.value as { data: string }).data, "base64"));
        state.screenshot = { ok: true, ms: shot.ms, file };
      } else {
        state.screenshot = shot;
      }
      await within(2000, () => session.detach());
    } else {
      state.cdp = cdp;
    }
  }
  return state;
}

// A CDP session with the debugger enabled for each page of Chromium, opened
// as the page opens, so that a page whose JavaScript runs without end can
// still be paused: a session opened later cannot enable the debugger then.
const debuggers = new Map<unknown, CdpLike>();
const scriptUrls = new Map<string, string>();
const arming = new Set<unknown>();

export function armDebuggers(vitest: Vitest): void {
  const timer = setInterval(() => {
    for (const project of vitest.projects) {
      const provider = (project as unknown as { browser?: { provider?: ProviderLike } }).browser
        ?.provider;
      if (provider?.browserName !== "chromium") continue;
      for (const page of provider.pages.values()) {
        if (debuggers.has(page) || arming.has(page) || page.isClosed()) continue;
        arming.add(page);
        void (async () => {
          try {
            const session = await page.context().newCDPSession(page);
            session.on("Debugger.scriptParsed", (event) => {
              const { scriptId, url } = event as { scriptId: string; url: string };
              if (url) scriptUrls.set(scriptId, url);
            });
            // Breakpoints, and debugger statements, do not pause the page; a
            // request to pause does.
            await session.send("Debugger.enable", { maxScriptsCacheSize: 50_000_000 });
            await session.send("Debugger.setBreakpointsActive", { active: false });
            debuggers.set(page, session);
          } catch (error) {
            process.stderr.write(`[lab] cannot enable the debugger of a page: ${String(error)}\n`);
          } finally {
            arming.delete(page);
          }
        })();
      }
    }
  }, 1000);
  timer.unref();
}

// Samples the threads of each renderer of Chromium 20 times over 5 s: the CPU
// that each spends, and the states, wait channels, and system calls in which
// it is found.
async function sampleThreads(): Promise<unknown> {
  const renderers = processes().filter((sample) => sample.command.includes("--type=renderer"));
  const threads = new Map<string, { name: string; first: number; last: number; states: Record<string, number> }>();
  for (let round = 0; round < 20; round += 1) {
    for (const renderer of renderers) {
      let tasks: string[] = [];
      try {
        tasks = readdirSync(`/proc/${renderer.pid}/task`);
      } catch {
        continue;
      }
      for (const task of tasks) {
        const base = `/proc/${renderer.pid}/task/${task}`;
        const stat = read(`${base}/stat`);
        if (stat === undefined) continue;
        const fields = stat.slice(stat.lastIndexOf(")") + 2).split(" ");
        const ticks = Number(fields[11]) + Number(fields[12]);
        const key = `${renderer.pid}/${task}`;
        const entry = threads.get(key) ?? {
          name: (read(`${base}/comm`) ?? "?").trim(),
          first: ticks,
          last: ticks,
          states: {},
        };
        entry.last = ticks;
        const syscall = (read(`${base}/syscall`) ?? "?").split(" ")[0];
        const at = `${fields[0]} ${(read(`${base}/wchan`) ?? "").trim()} sys=${syscall}`;
        entry.states[at] = (entry.states[at] ?? 0) + 1;
        threads.set(key, entry);
      }
    }
    await new Promise((done) => setTimeout(done, 250));
  }
  return [...threads.entries()]
    .map(([key, entry]) => ({ thread: key, name: entry.name, ticks: entry.last - entry.first, states: entry.states }))
    .sort((a, b) => b.ticks - a.ticks)
    .slice(0, 40);
}

export async function diagnose(vitest: Vitest, message: string): Promise<void> {
  const directory = resolve(vitest.config.root, "test-results/lab");
  mkdirSync(directory, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const report: Record<string, unknown> = { message, at: new Date().toISOString() };
  report.threads = await sampleThreads();
  const before = processes();
  report.loadavg = read("/proc/loadavg")?.trim();
  report.pressure = {
    cpu: read("/proc/pressure/cpu")?.trim(),
    memory: read("/proc/pressure/memory")?.trim(),
    io: read("/proc/pressure/io")?.trim(),
  };
  report.memAvailable = /MemAvailable:\s+(\d+ kB)/.exec(read("/proc/meminfo") ?? "")?.[1];
  const browsers: Record<string, unknown> = {};
  for (const project of vitest.projects) {
    const provider = (project as unknown as { browser?: { provider?: ProviderLike } }).browser
      ?.provider;
    if (!provider) continue;
    const entry: Record<string, unknown> = {};
    if (provider.browserName === "chromium" && provider.browser) {
      const browserCdp = await within(5000, () => provider.browser!.newBrowserCDPSession());
      if (browserCdp.ok) {
        const session = browserCdp.value as CdpLike;
        entry.processInfo = await within(5000, () => session.send("SystemInfo.getProcessInfo"));
        entry.systemInfo = await within(5000, () => session.send("SystemInfo.getInfo"));
        await within(2000, () => session.detach());
      } else {
        entry.browserCdp = browserCdp;
      }
    }
    const pages: unknown[] = [];
    for (const [sessionId, page] of provider.pages) {
      pages.push(await pageState(provider.browserName, sessionId, page, directory, stamp));
    }
    entry.pages = pages;
    browsers[project.name] = entry;
  }
  report.browsers = browsers;
  const after = processes();
  report.processes = after.map((sample) => {
    const earlier = before.find((other) => other.pid === sample.pid);
    return { ...sample, cpuTicksDuringDiagnosis: earlier ? sample.cpuTicks - earlier.cpuTicks : null };
  });
  const text = JSON.stringify(report, null, 2);
  writeFileSync(resolve(directory, `${stamp}.json`), text);
  process.stderr.write(`\n[lab] diagnosis of the stall:\n${text}\n`);
}
