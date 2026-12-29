# The street

[filmed.ts](filmed.ts) is the street that players see: the films of [Street Stories](../../majestic/README.md), painted on one canvas. Add `?street=3d` to the address to see the one below, which we built first. Both follow [api.ts](api.ts).

## The 3D street

One street corner, 12 scenes, one person who listens to you. Say a word wrong and the wrong thing appears: a lizard, a tooth, a tiger. Say it right and the thing leaves.

Everything you see is made by code in this folder. There are no downloaded models and no photos. The app talks to it through [api.ts](api.ts) only.

## The moment that matters

1. `npc("listening")`: he puts a hand behind his ear.
2. `npc("confused")` and `prop("lizard")`: a lizard lands on two milk crates. He jumps, his eyes go wide, his hand points at it. Then he looks at you.
3. `prop(null)`: the lizard runs away along the pavement. His eyes follow it.
4. `fare(120)` and `npc("happy")`: the number on the meter runs down.

The camera moves so that the person and the thing are both in the picture, on a phone and on a laptop.

## The big moment (the home page)

`big("lizard", "slip")` drops the thing from the sky and makes it as big as the auto. `big("house", "right")` lands it behind the auto, smaller.
Call `prepareBig([...])` after `ready`, so that the drop does not stop the picture. `after(f)` runs after each picture, and `stream()` gives the
street sounds: the shared clip uses both.

## When the player is rude

Comedy, not violence: nobody is hit, nobody has a weapon, nobody is hurt.

| Call | What happens |
|---|---|
| `npc("angry")` | A horn. The driver gets out (a seller comes round the cart) and walks close to the camera. His face is red, steam comes from his ears, and he tells the player off with a finger. People stop and look, and one films it. He stays there through `talking`, `listening`, `annoyed` and `confused` |
| `calmed()` | The player said sorry. He breathes out, waves it off and goes back to his seat. Call it once, then set the next state |
| `npc("idle")`, `npc("happy")` | He goes back to his seat with no wave |
| `npc("leaving")` | He goes back first, then he drives away with a wave and smoke. This is every "no deal" |
| `warm()` | A kind word: a nod and a hand on the chest for 1.6 seconds, on top of any state |

    street.npc("angry");   // a rude word; then npc("talking") while his voice plays
    street.calmed();       // sorry
    street.npc("leaving"); // a second rude word

## Who sees the 3D street

The app asks two questions, in `canDraw()` in `web/src/stage/street.ts`:

1. Does the browser give WebGL 2, on a real graphics chip?
2. Is the name of that chip not a drawing program (SwiftShader, llvmpipe, "software", "basic render")?

Two times yes gives the 3D street. There is no rule about memory, price or age. A slow phone gets a plainer street, not a still picture: fewer pixels, then no shadows. The still picture comes back only when the 3D files do not load, when the chip stops, or after three errors.

So the still picture is for: iOS 14 and older, very old Android phones with no WebGL 2, Lockdown Mode on an iPhone, and a browser with its graphics chip switched off.

An iPhone gets the 3D street. Safari, and so every browser on an iPhone, always draws with WebGL 2 here: WebGL 2 is the older and safer way, and it was as fast in our measurements.

## Replay days

The game passes the turn’s day to `street.look`. The regular ride uses `dusk`. Only the petrol queue moves the camera up a little, so the line of autos is visible above the roof. At the markets the customers wait behind the seller instead.

The light street uses a WebP from `web/public/street/days` named for the scene and day. Each is a render from this same street. To refresh one, open `/street.html?lab=1&calm=1&quality=high&backend=webgl&ui=0&city=bengaluru-auto` at 1200 × 900 with a pixel ratio of 1. Substitute the scene ID and run this in the page after it opens.

```js
await street.ready
street.pause()
street.fare(null)
street.look("first")
const canvas = document.querySelector("#street")
canvas.lab.step(16) // photograph the shops for the wet road
street.after(() => {
  const link = document.createElement("a")
  link.download = "bengaluru-auto-first.webp"
  let quality = 0.88
  do {
    link.href = canvas.toDataURL("image/webp", quality)
    quality -= 0.05
  } while (link.href.length > 175024 && quality > 0.4)
  link.click()
})
canvas.lab.step(16)
street.after(null)
```

Use the same scene ID and day in the filename. Check that the result is under 132 KB. The app requests only the active replay picture when the 3D street is unavailable.

## Numbers

Measured on 25 December 2026 in Chrome on one weak laptop graphics chip (Intel UHD, Tiger Lake), Bengaluru auto with the lizard, quality "auto".

| Screen | WebGPU | WebGL 2 |
|---|---|---|
| 390 x 844, 3 pixels per point | 58.5 to 60 fps, 624 x 1350 pixels | 59.5 to 60 fps, 527 x 1141 to 624 x 1350 pixels |
| 1440 x 900, 1 pixel per point | 60 fps, 1204 x 752 to 1440 x 900 pixels | 59 to 59.8 fps, 1080 x 675 pixels |
| 1440 x 900, 2 pixels per point | 59.8 to 60 fps, 1392 x 870 to 1421 x 888 pixels | 59 to 60 fps, 1080 x 675 pixels |

- One picture: 50 or 51 draw calls and about 316,000 triangles with WebGPU, 41 or 42 draw calls and about 267,000 triangles with WebGL.
- Before the first picture the street times a few pictures and chooses a sharpness that the chip can hold. That is why the pixel size changes from run to run.
- First picture: 1.1 to 3.1 seconds after the start on this chip, with the files already there.
- Files: about 390 KB of script (gzip, three.js is most of it) and one sign font of 12 to 48 KB for each script. The 41 sounds are 784 KB together. They load only after the app turns the sound on.
- City change: a bus drives past and the new city is there. In 24 changes in a row on 26 December (WebGL) the bus took 0.87 to 0.90 seconds, after a wait of 0.10 to 0.42 seconds. No errors. The longest single frame was 283 ms, behind the bus.

- The angry close-up, with the three people who stop and look: 60 fps at both sizes, with WebGPU and with WebGL. 59 or 60 draw calls and about 313,000 triangles with WebGPU, 47 or 48 and about 265,000 with WebGL.
- The first seconds: the whole app, with the processor made 4 times slower. The 3D street was there 6 seconds after the start. Before that the still picture moves: the longest time with no change on the screen was 0.32 seconds.

Not measured: a real phone. 390 x 844 above is the size of a phone on a laptop chip. The engine of Safari (WebKit on Linux, with no graphics chip) opens the street with no errors, but that says nothing about the speed on an iPhone. Firefox is not tested.

## Slips come from the content

`heard.json` lists the things that each scene can hear. The street builds these first, so they appear with no wait. After a change in `content/`:

    node web/src/street/heard.mjs

`heard.test.ts` fails when the list is old, or when a scene names a thing that the street cannot show. The slips that the ear can call come first in each list.

The street shows what the app asks for. It does not decide if the player said a word wrong. A slip with `ear: false` must come from the app as a joke or a word card, never as something the player said.

## Files

| File | Job |
|---|---|
| `index.ts`, `api.ts` | The door. Calls are safe before the street is ready |
| `stage.ts` | Renderer, camera, light, quality, the meter, one frame |
| `cities.ts` | One table for each city and market: signs, paint, people, sky |
| `driver.ts`, `sari.ts` | The person: eight states, mouth, eyes, the surprise, the walk to the camera |
| `crowd.ts` | Three people who come and look when somebody shouts |
| `auto.ts`, `taxi.ts`, `cart.ts` | What the person sits in or stands behind |
| `props.ts`, `beasts.ts`, `things.ts` | 69 things that can be heard, and how they move and leave |
| `corner.ts`, `ground.ts`, `mirror.ts`, `traffic.ts`, `day.ts`, `weather.ts`, `landmark.ts` | The street |
| `signs.ts`, `sound.ts`, `wipe.ts` | Sign letters, sounds, the bus that hides a city change |
| `sculpt.ts`, `clay.ts`, `kit.ts`, `materials.ts` | The tools that make shapes and paint |
| `demo.ts` | The page `/street.html` with a button for everything |

## Limits

- A model wrote the words on the signs. No native speaker has checked them.
- A model made the sounds. No person has listened to all of them.
- With reduced motion each new state is one cut to a new still picture. The thing appears and leaves with no jump and no run. The angry driver is close at once, with no walk, and the crowd stands there.
- There is no sound of a murmuring crowd: it would need voices, and no voice here comes from another company.
