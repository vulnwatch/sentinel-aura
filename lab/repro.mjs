// LAB ONLY (#501), never merged: tries to reproduce the stall of a Chromium
// page without Vitest. Each of PAGES pages, in a browser context of its own
// as Vitest opens them, holds a same-origin iframe sized by CSS as Vitest's
// orchestrator sizes it, renders a list into the iframe, and, in a loop,
// resizes the viewport to 1280 × 800, sets the iframe to that size, renders,
// hovers and clicks, waits two animation frames, then resizes back to
// 414 × 896, as the tests' hooks do. A page whose main thread does not answer
// an evaluation within 10 s has stalled: the script prints it and exits 1.
import { chromium } from "playwright";

const PAGES = Number(process.env.REPRO_PAGES ?? 3);
const MINUTES = Number(process.env.REPRO_MINUTES ?? 20);
const deadline = Date.now() + MINUTES * 60_000;

const iframeHtml = `<!doctype html><html><head><style>
  body { font: 14px sans-serif; margin: 0 }
  .row { display: flex; gap: 8px; padding: 4px; border-bottom: 1px solid #ccc }
  .row:hover { background: #eef }
  .cell { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap }
  .pop { position: fixed; top: 40px; right: 40px; width: 240px; height: 120px;
         background: white; box-shadow: 0 4px 12px #0004; transition: opacity 100ms }
</style></head><body><div id="list"></div><script>
  window.render = (n) => {
    const list = document.getElementById("list");
    list.replaceChildren();
    for (let i = 0; i < n; i += 1) {
      const row = document.createElement("div");
      row.className = "row";
      row.tabIndex = 0;
      for (let c = 0; c < 6; c += 1) {
        const cell = document.createElement("span");
        cell.className = "cell";
        cell.textContent = "Fictional cell " + i + "." + c + " " + "x".repeat((i * 7 + c) % 40);
        row.append(cell);
      }
      row.addEventListener("click", () => {
        const pop = document.createElement("div");
        pop.className = "pop";
        pop.textContent = "Fictional popover " + i;
        document.body.append(pop);
        requestAnimationFrame(() => requestAnimationFrame(() => pop.remove()));
      });
      list.append(row);
    }
  };
  window.frames2 = () => new Promise((done) =>
    requestAnimationFrame(() => requestAnimationFrame(done)));
</script></body></html>`;

const topHtml = `<!doctype html><html><head><style>
  body { margin: 0 }
  iframe { border: none; width: var(--w, 414px); height: var(--h, 896px) }
</style></head><body><iframe id="f" name="f"></iframe></body></html>`;

function within(ms, promise, what) {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(`no answer within ${ms} ms: ${what}`)), ms);
    }),
  ]).finally(() => clearTimeout(timer));
}

async function runPage(browser, index) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.route("http://repro.test/top", (route) =>
    route.fulfill({ contentType: "text/html", body: topHtml }),
  );
  await page.route(/^http:\/\/repro\.test\/frame/, (route) =>
    route.fulfill({ contentType: "text/html", body: iframeHtml }),
  );
  await page.goto("http://repro.test/top");
  let iterations = 0;
  while (Date.now() < deadline) {
    // A new document in the iframe now and then, as Vitest loads each test
    // file into a new iframe.
    if (iterations % 50 === 0) {
      await page.evaluate(
        () =>
          new Promise((done) => {
            const frame = document.getElementById("f");
            frame.onload = done;
            frame.src = "http://repro.test/frame?" + Math.random();
          }),
      );
    }
    const frame = page.frame({ name: "f" });
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.evaluate(() => {
      document.body.style.setProperty("--w", "1280px");
      document.body.style.setProperty("--h", "800px");
    });
    await within(10_000, frame.evaluate((n) => window.render(n), 60 + (iterations % 40)), "render");
    const row = frame.locator(".row").nth(iterations % 20);
    await row.hover({ timeout: 10_000 });
    await row.click({ timeout: 10_000 });
    await within(10_000, frame.evaluate(() => window.frames2()), "two frames");
    await page.setViewportSize({ width: 414, height: 896 });
    await page.evaluate(() => {
      document.body.style.setProperty("--w", "414px");
      document.body.style.setProperty("--h", "896px");
    });
    await within(10_000, page.evaluate(() => 1), "evaluate after resize");
    iterations += 1;
    if (iterations % 500 === 0) {
      console.log(`page ${index}: ${iterations} iterations`);
    }
  }
  return iterations;
}

const browser = await chromium.launch();
try {
  const results = await Promise.all(
    Array.from({ length: PAGES }, (_, index) =>
      runPage(browser, index).catch((error) => {
        throw new Error(`page ${index} stalled: ${error.message}`);
      }),
    ),
  );
  console.log(`no stall: ${results.join(", ")} iterations`);
  await browser.close();
} catch (error) {
  console.log(`STALL ${error.message}`);
  process.exit(1);
}
