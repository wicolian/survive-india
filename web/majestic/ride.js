import { tour, progress, save } from "./tour.js";
import { finish, pronunciation } from "../src/majestic/lesson";
import { ask } from "../src/site/ear";
import { createRecorder } from "../src/audio/recorder";
import { filmedWalk } from "./walk.js";
const songs = import.meta.glob("../public/songs/*.json", {
  eager: true,
  import: "default",
});
const byId = (id) => document.getElementById(id);
const main = document.querySelector("main");
const [road, world, scene, panel, home, audio, pause, resume] = [
  "road",
  "world",
  "scene",
  "panel",
  "home",
  "audio",
  "pause",
  "resume",
].map(byId);
const stamps = progress();
const query = new URLSearchParams(location.search);
const level = tour.find((l) => l.scene === query.get("scene")) ?? tour[0];
const manju = level.id === "village";
const walkFrames = filmedWalk(road, manju);
const sheets = manju ? "frames" : level.id;
const actor = manju ? "poster.jpg" : level.id + "/actor.webp";
const corner = manju ? "street.jpg" : level.id + "/road.webp";
const language = level.tag;
const voiceEnabled = import.meta.env.VITE_RECORDED_ONLY !== "1";
const mic = createRecorder();
let replayUrl;
const fullGame = voiceEnabled
  ? '<a class="advance" href="/play/?ride&amp;story=' +
    level.scene +
    '">Talk to ' +
    level.driver +
    " live</a>"
  : "";

let check,
  spoken = false,
  unaided = true,
  optionOrder = false;
const correctAudio = manju ? "village" : level.id + "/a",
  wrongAudio = manju ? "lizard" : level.id + "/b";
function lineAudio(right) {
  const prefix = level.clips ? "../literal/" + level.id + "-" : level.id + "/";
  return prefix + (right ? "right" : "slip");
}
function link(l) {
  return "?scene=" + l.scene;
}
function local(text) {
  return '<span lang="' + language + '">' + text + "</span>";
}
const photo = byId("portrait");
photo.src = actor;
road.setAttribute("aria-label", level.driver + " in " + level.city);
byId("city").innerHTML = level.city + " <span>" + level.language + "</span>";
walkFrames.prepare(sheets, true);

const streetPhoto = byId("streetPhoto");
function media(name) {
  return new URL(name, document.baseURI).href;
}
const street = new Audio(media("../street/sfx/street.mp3")),
  steps = new Audio(media("../street/sfx/steps.mp3"));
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
  return sample.play().catch(() => {
    if (sample.error && !panel.hidden)
      byId("notice").textContent = "Couldn’t play that sound. Tap again.";
  });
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
  if (replayUrl) {
    sample.pause();
    URL.revokeObjectURL(replayUrl);
    replayUrl = null;
  }
  check?.abort();
  check = null;
  mic.cancel();
  byId("notice").textContent = "";
  byId("subtitle").hidden = true;
  byId("skipClip").hidden = state !== "playing";
  scene.ontimeupdate = null;
  scene.onended = null;
  scene.onerror = null;
  if (state !== "playing") byId("skipClip").onclick = null;
  sample.pause();
  autoWalk = false;
  mode = state;
  main.className = state;

  byId("menu").hidden = state !== "start";
  home.hidden = audio.hidden = state === "start";
  panel.hidden = !html;
  panel.innerHTML = html;
  panel.scrollTop = 0;
  main.dataset.scene = level.scene;

  main.focus({ preventScroll: true });

  if (layer === road || layer === world) streetPhoto.src = media(corner);
  streetPhoto.hidden = layer !== road && layer !== world;
  for (const el of [road, world, scene, photo]) {
    el.hidden = el !== layer;
    if (el.hidden && el.pause) el.pause();
  }
  if (layer !== world) ride?.pause();

  if (["start", "playing", "mic", "passport"].includes(state)) street.pause();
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
const film = manju ? '<a href="./ride.mp4">Watch the film</a>' : "";
function start() {
  usedLizard = false;
  fare = 0;
  spoken = false;
  unaided = true;
  optionOrder = Math.random() < 0.5;
  walkFrames.show(0);
  screen(
    "start",
    road,
    "<small>SURVIVE INDIA</small><h1>" +
      level.title +
      "</h1><p>" +
      level.goal +
      "</p>" +
      button(
        level.id === "taxi"
          ? "Find a taxi"
          : level.id === "fruit" || level.id === "flowers"
            ? "Visit the stall"
            : "Find an auto",
        "walk",
      ) +
      '<div class="row">' +
      button("Explore in 3D", "world", "link") +
      film +
      "</div>",
  );
  byId("menu").hidden = false;
  byId("menu").textContent = "Passport  " + stamps.size + "/" + tour.length;
}
byId("menu").onclick = passport;
home.onclick = start;
function passport() {
  screen(
    "passport",
    photo,
    "<small>" +
      stamps.size +
      " OF " +
      tour.length +
      " STOPS</small><h2>Street passport</h2><p>Pick a street. Keep your stamps on this device.</p><div class=stops>" +
      tour
        .map((l) => {
          const stamp = stamps.get(l.id);
          return (
            '<a class=stop href="' +
            link(l) +
            '"><img loading="lazy" alt="" src="./' +
            l.id +
            '/small.webp"><div><small>' +
            l.city +
            " / " +
            l.language +
            "</small><strong>" +
            l.ride.to +
            "</strong></div><span>" +
            (stamp
              ? (stamp.recalled ? "Recalled" : "Played") +
                (stamp.spoken ? "<br>Spoken" : "")
              : "→") +
            "</span></a>"
          );
        })
        .join("") +
      "</div>",
  );
}
function sounds(show) {
  const buttons = [level.meant, level.heard].map((w, i) =>
    button(
      "<strong>" +
        w.roman +
        "</strong>" +
        local(w.own) +
        (show ? "<span>" + w.en + "</span>" : "") +
        "▷ Listen",
      i ? "halli" : "halliBack",
      "sound",
    ),
  );
  if (!optionOrder) buttons.reverse();
  return '<div class="row">' + buttons.join("") + "</div>";
}
function choose(note = "") {
  const buttons = [
    button(level.meant.roman, "right"),
    button(level.heard.roman, "wrong"),
  ];
  if (!optionOrder) buttons.reverse();
  const blank = level.words
    .map((w, i) => (level.at === i ? "___" : w.roman))
    .join(" ");
  screen(
    "choice",
    photo,
    prompt(
      manju ? "Ask for your village bus." : level.ask,
      manju ? "namma ___" : "“" + blank + "”",
      button("Speak the line", "read", "voice-action") +
        sounds(false) +
        '<div class="row">' +
        buttons.join("") +
        "</div>",
      note || "SPEAK OR PICK A WORD",
    ),
  );
}
function twist() {
  if (manju) return play("wrong", fix);
  play(level.id + "/twist", fix, level.heard.roman + " = " + level.heard.en);
}
function fix() {
  usedLizard = true;
  screen(
    "choice",
    scene,
    prompt(
      level.joke,
      level.sound.tip[0].toUpperCase() + level.sound.tip.slice(1) + ".",
      sounds(true) +
        button("Say the line", "read") +
        '<div class="row">' +
        button("Pick " + level.meant.roman, "right", "link") +
        (manju
          ? button("Let the lizard go", "bye", "link")
          : button("Back to choices", "cancel", "link")) +
        "</div>",
    ),
  );
}
function prepareSpeech(note = "") {
  screen(
    "choice",
    photo,
    prompt(
      level.roman,
      local(level.phrase) + "<br>" + level.en.join(""),
      button("Hear the line", "listen", "minor") +
        button("Start microphone", "speak") +
        (voiceEnabled
          ? '<small>Audio goes to Sarvam for this check. <a class="privacy" href="/privacy/">Privacy</a></small>'
          : "<small>Private preview. Listen back on this device. No grading or upload.</small>") +
        button("Back to choices", "cancel", "link"),
      note || level.language,
    ),
  );
}
async function speak() {
  screen(
    "mic",
    photo,
    prompt(
      level.roman,
      "Opening your microphone…",
      button("Cancel", "cancel", "minor"),
    ),
  );
  const id = epoch;
  try {
    const clip = await mic.record({
      onLevel(value) {
        const meter = byId("level");
        if (epoch === id && meter) meter.value = value;
      },
      onOpen() {
        if (epoch !== id) return;
        panel.innerHTML = prompt(
          level.roman,
          local(level.phrase) +
            '<meter aria-label="Microphone volume" id="level" min="0" max="1" value="0"></meter>',
          button("Finish speaking", "stop") +
            button("Cancel", "cancel", "link"),
          "LISTENING",
        );
      },
    });
    if (epoch !== id) return;
    if (!clip.spoke)
      return prepareSpeech("I couldn’t hear you. Move closer and try again.");
    if (clip.early)
      return prepareSpeech("Try once more after Listening appears.");
    if (!voiceEnabled) {
      screen(
        "choice",
        photo,
        prompt(
          "Hear the difference",
          level.roman,
          button("Play my take", "myTake") +
            button("Play the example", "listen", "minor") +
            button("Record again", "read", "link") +
            button("Back to choices", "cancel", "link"),
          "LOCAL PRACTICE",
        ),
      );
      replayUrl = URL.createObjectURL(clip.wav);
      return;
    }
    panel.innerHTML = prompt(
      "Checking the line…",
      level.roman,
      button("Cancel", "cancel", "minor"),
    );
    check = new AbortController();
    const report = await ask(
      { lang: level.lang, text: level.phrase },
      clip.wav,
      AbortSignal.any([check.signal, AbortSignal.timeout(15000)]),
    );
    if (epoch !== id) return;
    const result = pronunciation(level, report);
    if (result === "other")
      return manju ? play("lizard", fix, "halli = lizard") : twist();
    if (result === "retry")
      return prepareSpeech("Not sure. Try again or use the choices.");
    spoken = true;
    correct();
  } catch (e) {
    if (epoch !== id) return;
    prepareSpeech(
      e.problem
        ? "Microphone unavailable. Try the choices."
        : "Voice check unavailable. You can still play.",
    );
  }
}
function correct() {
  screen(
    "choice",
    photo,
    prompt(
      level.meant.roman + " = " + level.meant.en,
      level.roman + "<br>" + local(level.phrase),
      (spoken ? fullGame : "") +
        button("Hear the line", "listen", "minor") +
        button(manju ? "Practise the fare" : "Take the challenge", "question"),
      spoken ? "YOUR LINE MATCHED" : "RIGHT WORD",
    ),
  );
  if (spoken) hear("../street/sfx/win");
  else hear(lineAudio(true));
}
function question() {
  if (manju) return play("right", price);
  quiz();
}
function quiz() {
  // Reconstruct the sentence in a new order before the final test.
  const order = level.words.map((w, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  if (order.every((n, i) => n === i)) order.push(order.shift());
  let count = 0;
  screen(
    "challenge",
    photo,
    prompt(
      "Build the line.",
      level.en.join(" "),
      '<div id="built"></div><div class="pieces">' +
        order
          .map(
            (i) =>
              '<button data-index="' +
              i +
              '">' +
              level.words[i].roman +
              "</button>",
          )
          .join("") +
        "</div>" +
        button("Hear it again", "listen", "link"),
      "IN ORDER",
    ),
  );
  const row = byId("built");
  row.textContent = "Tap the first word.";
  panel.querySelector(".pieces").onclick = (e) => {
    const target = e.target.closest("button");
    if (!target || target.disabled) return;
    const word = level.words[Number(target.dataset.index)];
    if (word.own !== level.words[count].own) {
      byId("notice").textContent = "Try another word.";
      return;
    }
    byId("notice").textContent = "";
    count++;
    target.disabled = true;
    row.textContent = level.words
      .slice(0, count)
      .map((w) => w.roman)
      .join(" ");
    if (count === order.length) recall();
  };
}
function recall() {
  const options = [
    button(level.meant.roman, "board"),
    button(level.heard.roman, "miss"),
  ];
  if (Math.random() < 0.5) options.reverse();
  screen(
    "choice",
    manju ? scene : photo,
    prompt(
      "Which means “" + level.meant.en + "”?",
      manju
        ? "Your bus is pulling in."
        : "One last word for " + level.driver + ".",
      '<div class="row">' + options.join("") + "</div>",
      "FROM MEMORY",
    ),
  );
}
function miss() {
  unaided = false;
  screen(
    "choice",
    manju ? scene : photo,
    prompt(
      "That means “" + level.heard.en + "”.",
      level.sound.tip + ".",
      sounds(true) + button("Try again from memory", "recall"),
    ),
  );
}
function price() {
  screen(
    "choice",
    photo,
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
    photo,
    prompt(
      "Down to ₹190.",
      "You can afford it. Want to push your luck?",
      button("Call him aṇṇa and offer ₹160", "deal") +
        button("Take the ride for ₹190", "accept", "minor"),
    ),
  );
}
function win() {
  const stamp = finish(stamps.get(level.id), unaided, spoken);
  save(stamps, level, stamp);
  const next = tour.find((l) => !stamps.has(l.id));
  const achievement = unaided ? "Recalled" : "With help";
  screen(
    "choice",
    scene,
    prompt(
      manju ? "You made the bus." : level.ride.to + " complete!",
      (manju ? "₹" + (200 - fare) + " left for chai. " : "") +
        level.meant.roman +
        " means " +
        level.meant.en +
        ".",
      fullGame +
        (next
          ? '<a class="advance" href="' +
            link(next) +
            '">Next / ' +
            next.city +
            " / " +
            next.ride.to +
            "</a>"
          : button("All 12 stamps! View passport", "passport")) +
        "<div class=row>" +
        button("Play again", "start", "link") +
        button("Replay the song", "replay", "link") +
        "</div>",
      achievement +
        (spoken ? " + spoken" : "") +
        " / " +
        stamps.size +
        " of " +
        tour.length,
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
function play(name, then, caption = "") {
  screen("playing", scene);
  // Keep a real image in place while Safari starts the next clip.
  streetPhoto.src = media(actor);
  streetPhoto.hidden = false;
  scene.classList.add("warming");
  const id = epoch;
  scene.poster = media(actor);
  scene.src = media(name + ".mp4");
  const subtitle = byId("subtitle");
  subtitle.textContent = caption;
  subtitle.hidden = !caption;
  if (name === level.id + "/win") {
    const song = songs["../public/songs/" + level.scene + ".json"];
    scene.ontimeupdate = () => {
      const time = scene.currentTime;
      const line = song?.lines.find(
        (l) => time >= l.at[0] - 0.12 && time <= l.end + 0.15,
      );
      subtitle.textContent = line
        ? line.roman + " / " + line.meaning["en-IN"]
        : caption;
      subtitle.hidden = !subtitle.textContent;
    };
  }
  byId("skipClip").onclick = () => {
    if (epoch === id) {
      scene.pause();
      then();
    }
  };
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
      photo,
      prompt(
        "The clip didn’t load.",
        "Try this part again.",
        button("Retry", "retry") + film,
      ),
    );
  };
  actions.retry = () => play(name, then, caption);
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
  if (mode !== "playing") return;
  scene.classList.remove("warming");
  streetPhoto.hidden = true;
  resume.hidden = true;
};
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    if (mode === "mic") choose("Recording cancelled.");
    sample.pause();
    scene.pause();
    steps.pause();
    street.pause();
    direction = 0;
    drag = null;
  } else if (!["playing", "start", "mic", "passport"].includes(mode))
    street.play().catch(() => {});
});
const actions = {
  start,
  passport,
  myTake: () => {
    if (replayUrl) {
      sample.src = replayUrl;
      sample.play().catch(() => {
        byId("notice").textContent = "Tap again to listen.";
      });
    }
  },
  halli: () => hear(wrongAudio),
  halliBack: () => hear(correctAudio),
  board: () =>
    manju
      ? play("bus", win)
      : play(level.id + "/win", win, level.driver + " / " + level.language),
  miss,
  recall,
  question,
  correct,
  listen: () => hear(lineAudio(true)),
  repeat: () => hear(lineAudio(false)),
  read: () => prepareSpeech(),
  speak,
  stop: () => mic.finish(),
  cancel: () => choose(),
  walk: () => walk(false),
  world: () => walk(true),
  hello: () => (manju ? play("hello", () => choose()) : choose()),
  wrong: () => twist(),
  right: () => correct(),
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
  dance: () =>
    play(
      level.id + "/win",
      () => (manju ? play("wheels", recall) : recall()),
      manju ? "" : level.driver + "  /  " + level.language,
    ),
  replay: () => play(level.id + "/win", win),
  quiz,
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
    byId("tip").textContent = near
      ? "There’s " + level.driver + "."
      : "Walk up to " + level.driver + ".";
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
  if (!real) walkFrames.prepare(sheets);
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
        ride.setScene(level.scene);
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
      '.</p><div id="rail"><i id="progress"></i></div><nav><button class="minor" data-dir="1">↓ Back</button><button data-dir="-1">↑ Forward</button></nav><button id="talk" data-action="hello" hidden>Talk to ' +
      level.driver +
      "</button>" +
      (real
        ? button("Use the filmed walk", "walk", "link")
        : '<button id="skip" data-action="hello" class="link">Skip the walk</button>'),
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
  if (e.key === "Escape" && mode !== "start") {
    start();
    return;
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
