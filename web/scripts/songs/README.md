# The song of a good deal

Twelve songs of ten or eleven seconds, one for each scene, made once on 28 Dec 2026 and served as files from `web/public/songs`. No model runs when a player hears one.

They are really sung, by ElevenLabs Music. The shout is the character's own Bulbul voice from the ride.

The words are whole sentences that `content/scenes` already has: the greeting, "okay, let us go", and the end of the last line. `hooks.py` finds them. Only Chennai has words of its own, in `own.py`: the refrain of our own Tamil song. A price is never sung.

| Step | What it does |
|---|---|
| `song.py SCENE:0-5` | six sung takes at 125 beats a minute from ElevenLabs Music (`music_v2_5`), with the time of each word |
| `stem.py TAKE` | the voice without the band, and how much it sings: range, notes, held notes |
| `speak.py a SCENE` | the lines in the voice of the character. `take.json` holds the takes of the shout |
| `cut.py TAKE:0` | two beats of drums, one chorus, the last hit, the shout. A take that leaves a word out is refused |
| `tiger.py SONG WORDS` | the same for Chennai, from the finished Tamil song |
| `hear.py CUT` | writes down what a transcriber hears in the song |
| `ship.py` | writes one mp3 and one json (the words, their times, how open the mouth is) for each cut in `pick.json` |

Run them in this folder, with `ELEVENLABS_API_KEY` and `SARVAM_API_KEY` in the environment, ffmpeg, and numpy, scipy, soundfile and pyworld. One round of shouts costs less than one rupee.

The takes were chosen by these measurements and not by ear. No person who speaks these languages has checked the songs.
