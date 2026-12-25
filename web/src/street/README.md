# The 3D street

One street corner, 12 scenes, one person who listens to you. Say a word wrong and the wrong thing appears: a lizard, a tooth, a tiger. Say it right and the thing leaves.

Everything you see is made by code in this folder. There are no downloaded models and no photos. The app talks to it through [api.ts](api.ts) only.

## The moment that matters

1. `npc("listening")`: he puts a hand behind his ear.
2. `npc("confused")` and `prop("lizard")`: a lizard lands on two milk crates. He jumps, his eyes go wide, his hand points at it. Then he looks at you.
3. `prop(null)`: the lizard runs away along the pavement. His eyes follow it.
4. `fare(120)` and `npc("happy")`: the number on the meter runs down.

The camera moves so that the person and the thing are both in the picture, on a phone and on a laptop.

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
- Files: about 390 KB of script (gzip, three.js is most of it) and one sign font of 12 to 48 KB for each script. The 38 sounds are 758 KB together. They load only after the app turns the sound on.
- City change: a bus drives past and the new city is there. In 24 changes in a row the bus took 0.86 to 1.13 seconds, after a wait of 0.15 to 0.5 seconds. No errors. The longest single frame was 233 ms, behind the bus.

Not measured: a real phone. 390 x 844 above is the size of a phone on a laptop chip. Safari and Firefox are not tested.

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
| `driver.ts`, `sari.ts` | The person: seven states, mouth, eyes, the surprise |
| `auto.ts`, `taxi.ts`, `cart.ts` | What the person sits in or stands behind |
| `props.ts`, `beasts.ts`, `things.ts` | 69 things that can be heard, and how they move and leave |
| `corner.ts`, `ground.ts`, `mirror.ts`, `traffic.ts`, `weather.ts`, `landmark.ts` | The street |
| `signs.ts`, `sound.ts`, `wipe.ts` | Sign letters, sounds, the bus that hides a city change |
| `sculpt.ts`, `clay.ts`, `kit.ts`, `materials.ts` | The tools that make shapes and paint |
| `demo.ts` | The page `/street.html` with a button for everything |

## Limits

- A model wrote the words on the signs. No native speaker has checked them.
- A model made the sounds. No person has listened to all of them.
- With reduced motion the thing appears and leaves with no jump and no run.
- With no WebGPU and no WebGL 2 the quality is "off", and the app shows a still picture.
