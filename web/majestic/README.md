# Street Stories

Open `/majestic/` to start with Manju or choose a stop in Passport. A link such as `/majestic/?scene=chennai-auto` starts directly in Chennai. There are 12 stops in 10 spoken languages. Instructions are in English. All recordings are synthetic. The words and voices still need native speaker review.

## Play with a voice

1. Walk up to the character. Select Speak the line and listen to the example. Tap Start microphone, then wait for Listening. The actor holds still while you speak.
2. The existing recorder sends one completed line to the game's ear. A confirmed match unlocks live conversation with that character. A confirmed near word in a strict language triggers the visual joke. Partial, disputed and uncertain results stay open. The page offers another try or the two recorded choices.
3. Talk live opens the regular game for that stop, using its existing speech recognition, spoken replies, fare rules, budget and microphone checks. A saved ride or closed budget still takes precedence. The film and tap choices do not determine the fare in a live game.
4. Complete the short challenge to save a stamp. Reconstruct the phrase and recall the sound. In the Majestic story you bargain, then answer on the way to the bus. Song clips use each existing city's recording and timing. An incorrect recall offers a hint, and a first-try recall on a later run upgrades the stamp.

## Play without a microphone

A browser agent or a person can use the same buttons. Hold Forward or Back, swipe in the street, or press W or S. Skip the walk and Skip clip advance past footage. Listen buttons preview the sounds. Pick a word, put the phrase in order and answer the recall question. A stamp records assisted completion, unaided recall and speech confirmation separately. Only an actual confirmed microphone attempt can earn the spoken mark. Progress stays in local storage under `majestic.v1.` per lesson. No audio goes into the passport.

## Build and check

Run the normal web build. The recorded preview uses `VITE_RECORDED_ONLY=1` with the standalone Vite config, the media in `public/majestic`, and the existing literal recordings and street assets. That preview allows local microphone playback only. The voice grading and live handoff controls are omitted. Keep the review build separate from production.

From `web/public/majestic`, run `sha256sum -c ../../majestic/media.sha256` to verify the media. Each stop loads its own imagery. The filmed walk draws decoded frames on a canvas above a street photograph, including during loading. Explore in 3D uses the game's existing real-time street and a pavement camera. The filmed performances are pre-rendered and may contain small shifts in pose and scenery between shots.

The lesson data reuses the game's literal pairs plus two Kannada market pairs. The voice verdict checks are in `src/majestic/lesson.test.ts`. A recorded choice, a simulated response or a screenshot does not demonstrate live pronunciation accuracy.
