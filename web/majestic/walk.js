// Scrubbing a paused video can leave a blank layer in mobile browsers.
// Draw only decoded frames and keep the last good one during loading.
export function filmedWalk(canvas) {
  const context = canvas.getContext("2d");
  const size = 3;
  const perSheet = size * size;
  const sheets = Array(8);
  let requested = 0;
  let shown = -1;

  function draw() {
    if (!context || requested === shown) return;
    const sheet = sheets[Math.floor(requested / perSheet)];
    if (!sheet) return;
    const cell = requested % perSheet;
    const { width, height } = canvas;
    context.drawImage(
      sheet,
      (cell % size) * width,
      Math.floor(cell / size) * height,
      width,
      height,
      0,
      0,
      width,
      height,
    );
    shown = requested;
  }

  function load(index) {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => {
      sheets[index] = img;
      draw();
    };
    img.src = new URL(
      "frames/street-" + index + ".webp",
      document.baseURI,
    ).href;
  }
  load(0);
  let started = false;
  return {
    prepare() {
      if (started) return;
      started = true;
      for (let i = 1; i < sheets.length; i++) load(i);
    },
    show(progress) {
      requested = Math.round(progress * (sheets.length * perSheet - 1));
      if (requested === 0 && shown > 0 && !sheets[0]) {
        context.clearRect(0, 0, canvas.width, canvas.height);
        shown = -1;
      }
      draw();
    },
  };
}
