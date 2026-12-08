// Waits until the browser has rendered two more frames, in which React has
// rendered what an event before them set and run the effects of that render.
export async function nextFrames() {
  await new Promise((done) => requestAnimationFrame(done));
  await new Promise((done) => requestAnimationFrame(done));
}

// Waits until the focus has settled after an element or an overlay that held
// it left the page: six frames, which hold the four at most after which an
// overlay that closed moves the focus when React Aria has not
// (useFocusAfterClose, src/components/screen-heading.tsx), and the two in
// which React Aria's table moves it to a row once it renders again.
export async function focusSettledFrames() {
  await nextFrames();
  await nextFrames();
  await nextFrames();
}
