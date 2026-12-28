# One seat to Majestic

This is a standalone Kannada prototype. The production web entry does not import it.
Build from web with the installed Vite binary and `--config majestic/vite.config.mjs`.
The build writes to `dist/majestic`. Serve the resulting index and assets alongside the private media set listed in media.sha256. Copy street/fonts and street/sfx from the existing public folder. Verify the files with `sha256sum -c media.sha256` from that directory, with the manifest passed by its full path. No account, server credentials or generation calls are needed at playback.

* Find an auto draws 72 frames from the filmed approach onto a canvas. The street photograph stays underneath while the frames load. Hold Forward or Back or swipe up and down to change course. Explore in 3D uses the game's existing live street, procedural driver and a new camera on the pavement. Drag horizontally to look. W/S and the arrow keys also work.
* Both paths switch to the same pre-rendered performance when you greet the driver. This uses a new illustration with reference to the Survive India song concept, video generations and lip sync. The animated close-up is not a 3D mesh.
* Player lines are synthetic. Manju's lines are recordings from the Bengaluru Sarvam demo ride. The voice samples are the game's replay of the slipped word and correction. The project supplied the street sounds and Bengaluru victory song.
* There is no microphone, recognition, account or persistent score. The choices use a scripted story. The lizard getaway, recall and ₹190 exit are editorial branches. The film follows the ₹160 route.
* QA paths include letting the lizard leave, trying the corrected word, accepting ₹190, and pushing to ₹160. Both paid fares lead to recall and a ride to the bus. The budget starts at ₹200.

To rebuild the private walk frames from the original clip, run this in the media directory with an empty frames folder.

```sh
ffmpeg -i approach.mp4 -vf 'fps=12,scale=432:768:flags=lanczos,tile=3x3' -c:v libwebp -quality 79 -compression_level 4 -start_number 0 frames/street-%d.webp
```
