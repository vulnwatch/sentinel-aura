import { beforeEach, onTestFinished } from "vitest";

// LAB ONLY (#501), never merged: records in each test file's document what it
// last did, for lab/diagnose.ts to read once the file has stalled. It keeps
// the timer functions and the clock as they are before any test replaces them
// with a fake clock. It requests no animation frame, which would keep the
// page drawing.
const realSetTimeout = window.setTimeout.bind(window);
const realNow = performance.now.bind(performance);

const lab = {
  loaded: Math.round(realNow()),
  // The last tick of a timer every 500 ms, and the longest gap between ticks.
  timer: 0,
  ticks: 0,
  longestGap: 0,
  test: "",
  phase: "loaded",
  since: Math.round(realNow()),
  tests: 0,
  failed: [] as string[],
};
(window as unknown as { __lab: typeof lab }).__lab = lab;

function tick() {
  const now = realNow();
  if (lab.timer !== 0) {
    lab.longestGap = Math.max(lab.longestGap, Math.round(now - lab.timer));
  }
  lab.timer = Math.round(now);
  lab.ticks += 1;
  realSetTimeout(tick, 500);
}
tick();

beforeEach(({ task, onTestFailed }) => {
  lab.test = task.fullName;
  lab.phase = "test";
  lab.since = Math.round(realNow());
  lab.tests += 1;
  onTestFailed(() => {
    lab.failed.push(task.fullName);
  });
  onTestFinished(() => {
    lab.phase = "finished";
    lab.since = Math.round(realNow());
  });
});
