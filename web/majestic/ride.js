import { filmedWalk } from "./walk.js";
const byId = (id) => document.getElementById(id);
const main = document.querySelector("main");
const [road, world, scene, idle, panel, home, audio, pause, resume] = [
  "road",
  "world",
  "scene",
  "idle",
  "panel",
  "home",
  "audio",
  "pause",
  "resume",
].map(byId);
const walkFrames = filmedWalk(road);
const streetPhoto = byId("streetPhoto");
const media = (name) => new URL(name, document.baseURI).href;
const street = new Audio(media("street/sfx/street.mp3")),
  steps = new Audio(media("street/sfx/steps.mp3"));
street.loop = steps.loop = true;
street.volume = 0.29;
steps.volume = 0.45;
const pavement = { distance: 7, turn: 0, step: 0 };
main.tabIndex = -1;
let ride,
  mode = "",
  muted = false,
  epoch = 0,
  direction = 0,
  last = 0,
  drag,
  usedLizard = false,
  fare = 0;
const sample = new Audio();
let autoWalk = false;
function hear(word) {
  sample.pause();
  if (muted) {
    muted = false;
    mute();
  }
  sample.src = media(word + ".mp3");
  sample.play().catch(() => {});
}
const calm = matchMedia("(prefers-reduced-motion:reduce)").matches;
function mute() {
  for (const el of [scene, street, steps, sample]) el.muted = muted;
  audio.innerHTML =
    '<svg viewBox="0 0 24 24" width="23" height="23" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 9h4l5-4v14l-5-4H3z"/><path d="' +
    (muted ? "M16 9l6 6m0-6-6 6" : "M16 9q3 3 0 6M19 6q6 6 0 12") +
    '"/></svg>';
  audio.setAttribute("aria-label", muted ? "Turn sound on" : "Mute sound");
}
audio.onclick = () => {
  muted = !muted;
  mute();
};
mute();
function screen(state, layer, html = "") {
  epoch++;
  sample.pause();
  autoWalk = false;
  mode = state;
  main.className = state;
  if (state === "walk") main.focus({ preventScroll: true });
  home.hidden = audio.hidden = state === "start";
  panel.hidden = !html;
  panel.innerHTML = html;
  if (layer === road || layer === world) streetPhoto.src = media("street.jpg");
  streetPhoto.hidden = layer !== road && layer !== world;
  for (const el of [road, world, scene, idle]) {
    el.hidden = el !== layer;
    if (el.hidden && el.pause) el.pause();
  }
  if (layer !== world) ride?.pause();
  if (layer === idle && !calm) idle.play().catch(() => {});
  if (state === "start" || state === "playing") street.pause();
  else street.play().catch(() => {});
  direction = 0;
  drag = null;
  steps.pause();
  pause.hidden = state !== "playing";
  resume.hidden = true;
}
function button(text, act, cls = "") {
  return (
    '<button class="' +
    cls +
    '" data-action="' +
    act +
    '">' +
    text +
    "</button>"
  );
}
function prompt(title, desc, html, kicker = "") {
  return (
    (kicker ? "<small>" + kicker + "</small>" : "") +
    "<h2>" +
    title +
    "</h2><p>" +
    desc +
    "</p>" +
    html
  );
}
const film = '<a href="./ride.mp4">Watch the film</a>';
function start() {
  usedLizard = false;
  fare = 0;
  walkFrames.show(0);
  screen(
    "start",
    road,
    "<small>SURVIVE INDIA</small><h1>One seat to<br>Majestic</h1><p>₹200 in your pocket. One bus to catch.</p>" +
      button("Find an auto", "walk") +
      '<div class="row">' +
      button("Explore in 3D", "world", "link") +
      film +
      "</div>",
  );
}
home.onclick = start;
function sounds(show) {
  return (
    '<div class="row">' +
    button(
      "<strong>ha<b>ll</b>i</strong><span>ಹಲ್ಲಿ" +
        (show ? " · lizard" : "") +
        "</span>▷ Listen",
      "halli",
      "sound",
    ) +
    button(
      "<strong>ha<b>LL</b>i</strong><span>ಹಳ್ಳಿ" +
        (show ? " · village" : "") +
        "</span>▷ Listen",
      "halliBack",
      "sound",
    ) +
    "</div>"
  );
}
function choose() {
  screen(
    "choice",
    idle,
    prompt(
      "Ask for your village bus.",
      "Which word goes in “namma ___”?",
      sounds(false) +
        '<div class="row">' +
        button("Tell him halli", "wrong") +
        button("Tell him haLLi", "right") +
        "</div>",
      "LISTEN FIRST",
    ),
  );
}
function fix() {
  usedLizard = true;
  screen(
    "choice",
    scene,
    prompt(
      "He’s outbid you.",
      "Curl your tongue back for the LL in haLLi.",
      sounds(true) +
        button("Tell Manju haLLi", "right") +
        button("Let the lizard go", "bye", "link"),
    ),
  );
}
function recall() {
  screen(
    "choice",
    scene,
    prompt(
      "Quick, which means village?",
      "Your bus is pulling in.",
      '<div class="row">' +
        button("haLLi", "board") +
        button("halli", "miss") +
        "</div>",
      "LAST CALL",
    ),
  );
}
function miss() {
  screen(
    "choice",
    scene,
    prompt(
      "That’s the lizard again!",
      "Curl your tongue back. Listen for the LL.",
      sounds(true) + button("haLLi · Catch the bus", "board"),
    ),
  );
}
function price() {
  screen(
    "choice",
    idle,
    prompt(
      "He wants ₹220.",
      "You’re ₹20 short. Start low.",
      button("Offer ₹150", "offer"),
      "MAJESTIC",
    ),
  );
}
function deal() {
  screen(
    "choice",
    idle,
    prompt(
      "Down to ₹190.",
      "You can afford it. Want to push your luck?",
      button("Try ₹160  ·  Call him aṇṇa", "deal") +
        button("Take the ride for ₹190", "accept", "minor"),
    ),
  );
}
function win() {
  screen(
    "choice",
    scene,
    prompt(
      "You made the bus.",
      "₹" +
        (200 - fare) +
        " left for chai. " +
        (usedLizard
          ? "The lizard can take the next one."
          : "Nobody else took your seat."),
      button("Play again", "start") +
        button("Replay the finale", "dance", "link"),
      "MAJESTIC   /   ₹" + fare,
    ),
  );
}
function lose() {
  screen(
    "choice",
    scene,
    prompt(
      "The lizard got your ride.",
      "He paid cash. You still have ₹200 and one more try.",
      button("Try haLLi instead", "right") +
        button("Back to the street", "start", "link"),
    ),
  );
}
function play(name, then) {
  screen("playing", scene);
  // Keep a real image in place while Safari starts the next clip.
  streetPhoto.src = media("poster.jpg");
  streetPhoto.hidden = false;
  scene.classList.add("warming");
  const id = epoch;
  scene.src = media(name + ".mp4");
  const run = () =>
    scene.play().catch(() => {
      if (epoch === id && !scene.error) resume.hidden = false;
    });
  scene.onended = () => {
    if (epoch === id) {
      scene.onended = null;
      then();
    }
  };
  scene.onerror = () => {
    if (epoch !== id) return;
    screen(
      "error",
      idle,
      prompt(
        "The clip didn’t load.",
        "Try this part again.",
        button("Retry", "retry") + film,
      ),
    );
  };
  actions.retry = () => play(name, then);
  run();
}
function toggle() {
  if (mode !== "playing") return;
  if (scene.paused) {
    scene
      .play()
      .then(() => (resume.hidden = true))
      .catch(() => {});
  } else {
    scene.pause();
    resume.hidden = false;
  }
}
pause.onclick = resume.querySelector("button").onclick = toggle;
scene.onpause = () => {
  if (mode === "playing" && !scene.ended && scene.currentTime > 0)
    resume.hidden = false;
};
scene.onplaying = () => {
  scene.classList.remove("warming");
  streetPhoto.hidden = true;
  resume.hidden = true;
};
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    scene.pause();
    steps.pause();
    street.pause();
    direction = 0;
    drag = null;
  } else if (mode !== "playing" && mode !== "start")
    street.play().catch(() => {});
});
const actions = {
  start,
  halli: () => hear("lizard"),
  halliBack: () => hear("village"),
  board: () => play("bus", win),
  miss,
  walk: () => walk(false),
  world: () => walk(true),
  hello: () => play("hello", choose),
  wrong: () => play("wrong", fix),
  right: () => play("right", price),
  bye: () => play("lost", lose),
  offer: () => play("offer", deal),
  deal: () => {
    fare = 160;
    play("deal", actions.dance);
  },
  accept: () => {
    fare = 190;
    actions.dance();
  },
  dance: () => play("dance", () => play("wheels", recall)),
};
panel.onclick = (e) => {
  const a = e.target.closest("[data-action]");
  if (a) actions[a.dataset.action]();
};
function move(delta) {
  const d = pavement.distance;
  pavement.distance = Math.max(0, Math.min(7, d + delta));
  pavement.step += Math.abs(d - pavement.distance) * 5.6;
  if (!road.hidden) walkFrames.show((7 - pavement.distance) / 7);
  if (byId("progress")) {
    byId("progress").style.width = (100 * (7 - pavement.distance)) / 7 + "%";
    const near = pavement.distance < 0.72;
    byId("talk").hidden = !near;
    if (byId("skip")) byId("skip").hidden = near;
    if (near && autoWalk) {
      direction = 0;
      autoWalk = false;
    }
    byId("tip").textContent = near ? "There’s Manju." : "Walk up to the auto.";
  }
}
function frame(t, id) {
  if (mode !== "walk" || id !== epoch) return;
  const dt = Math.min(0.28, (t - last) / 1000);
  last = t;
  const d = pavement.distance;
  move(direction * dt * 2.55);
  if (d !== pavement.distance) {
    if (steps.paused) steps.play().catch(() => {});
  } else steps.pause();
  requestAnimationFrame((next) => frame(next, id));
}
async function walk(real) {
  pavement.distance = 7;
  pavement.turn = 0;
  walkFrames.show(0);
  if (!real) walkFrames.prepare();
  if (real) {
    screen(
      "loading",
      road,
      prompt(
        "Opening the 3D street…",
        "You can switch to the filmed walk at any time.",
        button("Use the filmed walk", "walk"),
      ),
    );
    const id = epoch;
    try {
      if (!ride) {
        const { createStreet } = await import("../src/street/index.ts");
        if (id !== epoch) return;
        world.classList.add("warming");
        world.hidden = false;
        ride = createStreet(world, { backend: "webgl", pavement });
        ride.setScene("bengaluru-auto");
        world.addEventListener("street:quality", (e) => {
          if (e.detail === "off" && mode === "walk" && !world.hidden)
            walk(false);
        });
      }
      await ride.ready;
      if (epoch !== id) return;
      if (ride.quality === "off") throw Error();
      world.classList.remove("warming");
      ride.resume();
    } catch {
      if (id === epoch)
        screen(
          "error",
          road,
          prompt(
            "3D is unavailable here.",
            "The filmed walk works without 3D.",
            button("Use the filmed walk", "walk"),
          ),
        );
      return;
    }
  }
  screen(
    "walk",
    real ? world : road,
    '<h2 id="tip">Walk up to the auto.</h2><p>Hold the arrows' +
      (real ? " or drag to look around" : " or swipe up") +
      '.</p><div id="rail"><i id="progress"></i></div><nav><button class="minor" data-dir="1">↓ Back</button><button data-dir="-1">↑ Forward</button></nav><button id="talk" data-action="hello" hidden>Namaskara, Manju!</button>' +
      (real
        ? button("Use the filmed walk", "walk", "link")
        : '<button id="skip" data-action="hello" class="link">Skip to Manju</button>'),
  );
  last = performance.now();
  if (!real && !calm) {
    autoWalk = true;
    direction = -1;
  }
  const walkId = epoch;
  requestAnimationFrame((next) => frame(next, walkId));
}
main.onpointerdown = (e) => {
  if (mode !== "walk") return;
  const btn = e.target.closest("button");
  if (btn && !btn.dataset.dir) return;
  autoWalk = false;
  direction = 0;
  e.target.setPointerCapture(e.pointerId);
  if (btn) direction = Number(btn.dataset.dir);
  else drag = [e.clientX, e.clientY];
};
main.onpointermove = (e) => {
  if (!drag || mode !== "walk") return;
  pavement.turn = Math.max(
    -0.9,
    Math.min(0.9, pavement.turn + (e.clientX - drag[0]) * 0.004),
  );
  move((e.clientY - drag[1]) * 0.022);
  drag = [e.clientX, e.clientY];
};
main.onlostpointercapture =
  main.onpointerup =
  main.onpointercancel =
    () => {
      if (!autoWalk) direction = 0;
      drag = null;
    };
window.onblur = () => {
  direction = 0;
  autoWalk = false;
  drag = null;
};
window.onkeydown = (e) => {
  if (
    mode === "playing" &&
    e.code === "Space" &&
    document.activeElement.tagName !== "BUTTON"
  ) {
    e.preventDefault();
    toggle();
  }
  if (mode !== "walk") return;
  autoWalk = false;
  const code =
    e.code || (e.key.length === 1 ? "Key" + e.key.toUpperCase() : e.key);
  if (["ArrowUp", "KeyW"].includes(code)) direction = -1;
  if (["ArrowDown", "KeyS"].includes(code)) direction = 1;
  if (["ArrowRight", "ArrowLeft", "KeyA", "KeyD"].includes(code))
    pavement.turn = Math.max(
      -0.9,
      Math.min(
        0.9,
        pavement.turn + (["KeyA", "ArrowLeft"].includes(code) ? 0.05 : -0.05),
      ),
    );
  if (
    e.code === "Enter" &&
    pavement.distance < 0.72 &&
    document.activeElement.tagName !== "BUTTON"
  )
    actions.hello();
};
window.onkeyup = (e) => {
  const code =
    e.code || (e.key.length === 1 ? "Key" + e.key.toUpperCase() : e.key);
  if (["ArrowUp", "ArrowDown", "KeyW", "KeyS"].includes(code)) direction = 0;
};
start();
