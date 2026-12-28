// On iOS, seeking a paused movie can advance the controls without displaying
// its frames. Draw decoded tiles, leaving the street photo behind slow loads.
export function filmedWalk(canvas, village) {
  const context = canvas.getContext("2d");
  const sheets = Array(village ? 8 : 4);
  const size = village ? 432 : 324;
  canvas.width = size;
  canvas.height = (size * 16) / 9;
  let requested = 0,
    shown = -1;
  function draw() {
    if (!context || shown === requested) return;
    const img = sheets[Math.floor(requested / 9)];
    if (!img) return;
    const { width, height } = canvas;
    const tile = requested % 9;
    context.drawImage(
      img,
      (tile % 3) * width,
      Math.floor(tile / 3) * height,
      width,
      height,
      0,
      0,
      width,
      height,
    );
    shown = requested;
  }
  const loaded = new Set();
  function load(i, path) {
    if (loaded.has(i)) return;
    loaded.add(i);
    const img = new Image();
    img.decoding = "async";
    img.onload = () => {
      sheets[i] = img;
      draw();
    };
    img.onerror = () => loaded.delete(i);
    img.src = new URL(path + "/street-" + i + ".webp", document.baseURI).href;
  }
  return {
    prepare(path, first = false) {
      for (let i = 0; i < (first ? 1 : sheets.length); i++) load(i, path);
    },
    show(progress) {
      requested = Math.round(progress * (9 * sheets.length - 1));
      draw();
    },
  };
}
