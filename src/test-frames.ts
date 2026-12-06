// Waits until the browser has rendered two more frames, in which React has
// rendered what an event before them set and run the effects of that render.
export async function nextFrames() {
  await new Promise((done) => requestAnimationFrame(done));
  await new Promise((done) => requestAnimationFrame(done));
}

// Waits until the browser has rendered more frames than a table or a part
// waits at most for a row to leave it before it moves the focus
// (src/components/row-focus.ts, REMOVAL_FRAMES, which is 10), after which the
// focus has settled.
export async function focusSettledFrames() {
  for (let frame = 0; frame < 15; frame += 1) {
    await new Promise((resolve) => {
      requestAnimationFrame(resolve);
    });
  }
}
