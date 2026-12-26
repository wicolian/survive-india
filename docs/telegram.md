# Send Manju a voice note

The bot is [@SurviveIndiaBot](https://t.me/SurviveIndiaBot). On a copy of your own it is off until you add a bot: with either secret missing, `/api/telegram` returns 404.

In a private Telegram chat, send /start or /new for Bengaluru. Manju sends a voice note. Tap a line to see its script, how it sounds and what it means. Hold the mic and read it. For the ear check, we listen again to shorter pieces of the same recording. If the ear is unsure, you can try the word again. Send a note without tapping to speak freely. Free talk checks the request and the price, with no pronunciation score.

Send /cities to pick one of ten cities, /privacy for the data notice or /stop to end a ride. The bot uses the language of Telegram when the game has it, otherwise English.

## Owner setup

Create a bot with @BotFather. Keep group access off. Use a fresh random webhook secret, for example 32 random bytes as hex. Save both values in your password manager. First release this code with both secrets absent and make sure the site's HTTPS front door passes POST requests and the secret header through to the Worker. Keep request and header logging off.

From the repository root in Bash, enter the two values at the prompts. These [Wrangler secret commands](https://developers.cloudflare.com/workers/configuration/secrets/) each deploy a new Worker version immediately. Run them only when ready to go live.

```bash
read -rs -p 'BotFather token: ' TELEGRAM_TOKEN && echo
read -rs -p 'Webhook secret: ' TELEGRAM_HOOK && echo
printf '%s' "$TELEGRAM_TOKEN" | npx --yes wrangler@4.177.0 secret put TELEGRAM_TOKEN
printf '%s' "$TELEGRAM_HOOK" | npx --yes wrangler@4.177.0 secret put TELEGRAM_HOOK
curl --fail --silent --show-error --config - <<END
url = "https://api.telegram.org/bot${TELEGRAM_TOKEN}/setWebhook"
data-urlencode = "url=https://survive.kelashik.in/api/telegram"
data-urlencode = "secret_token=${TELEGRAM_HOOK}"
data-urlencode = "allowed_updates=[\"message\",\"callback_query\"]"
data = "max_connections=1"
END
unset TELEGRAM_TOKEN TELEGRAM_HOOK
```

Check for `"ok":true` and send /start privately. Keep [one webhook connection](https://core.telegram.org/bots/api#setwebhook) so Telegram waits for a turn to finish before sending the next one. The Worker waits for the chat object before it returns 200. If Telegram hangs up first, the turn still ends. A chat handles one update at a time, including /stop. Each Telegram request has four seconds to get the headers and body. A short explicit rate limit may cause one retry.

Keep [Worker traces](https://developers.cloudflare.com/workers/observability/traces/) off in both the default and next environments. The bot token is part of the URL. Keep invocation logs off too. Never use a debug trace with the real values. Leave TELEGRAM_BASE unset.

## Switch off

Remove the webhook, then remove both secrets. This discards pending updates.

```bash
read -rs -p 'BotFather token: ' TELEGRAM_TOKEN && echo
curl --fail --silent --show-error --config - <<END
url = "https://api.telegram.org/bot${TELEGRAM_TOKEN}/deleteWebhook"
data = "drop_pending_updates=true"
END
unset TELEGRAM_TOKEN
npx --yes wrangler@4.177.0 secret delete TELEGRAM_HOOK
npx --yes wrangler@4.177.0 secret delete TELEGRAM_TOKEN
```

## Cost and privacy

Allow about ₹1 in Sarvam charges for a short ride. The local mock estimated ₹1.01 for six notes with a fresh sound store. It varies with speech length, close listens and cached sound. The site checks for ₹1.50 of room before starting. Each turn reserves its worst case first. Each new fixed line also goes through the public guard before Bulbul speaks it. A stored line costs nothing to play again. If Sarvam fails and we ask again, each try that may be on the bill counts. The bot can use up to ₹25 of the public day, with up to ₹6 for one Telegram account. Both limits reset at midnight in India. TELEGRAM_DAILY_RUPEES can lower the ₹25 ceiling for a smaller deployment. The same guard counts the bot's reservations and refunds against the public limits. If a reservation will not fit, the bot links to the site. The bot has no judge or bring-your-own-key mode.

Telegram sees and keeps the chat, including voice notes. Sarvam processes the clip and may interpret the words. Our Worker uses the chat number only while answering. It keeps no name, username, Telegram number, recording or transcript. Only the game's fixed sounds enter the sound store. The Play object holds the game, its own lines and the selected choice for up to 15 minutes. An answer that did not reach the chat waits there too, and its feedback can name a word that was heard. A deal or a lost ride clears the ride when its last answer arrives. /stop clears it at once. A one-way HMAC of the user number identifies the ride and the daily allowance. It uses ACCOUNT_SECRET when present, otherwise the bot token. Changing that key changes the allowance identity. The public pot still applies.

For [Telegram's 24-hour update window](https://core.telegram.org/bots/api#getting-updates), the object keeps update numbers and expiry times, even after /stop. It also keeps the times of notes that did not work. The next update we answer after a minute removes them, or the end of the 24 hours. It records each number as started before paid work, and as done after it. A second delivery of that number cannot pay again. A previously unseen number still gets a turn even if a newer number arrived first.

If the Worker dies in the middle of a turn, Telegram sends the update again. It finds the number started and not done. If the answer was ready, it goes out. If not, the bot says "try again" once and hears nothing. While Sarvam works, the object writes down the most that the turn can have cost so far. The next update, or the alarm at the end of the ride, keeps that much on the books and gives back the rest of the reservation. A call with no answer counts at its worst case, because nobody knows if Sarvam bills it. If the Worker dies in the short moment between a reservation and its note, the whole reservation stays on the books until midnight.

If the text or the voice of a paid turn does not reach Telegram, the ride keeps that answer. The bot says "try again". The next note or a tap on an old button, also a city from an older list, brings the missed answer with working buttons. It is not a new turn, and the player's new note is not heard. When only Telegram's receipt was lost, the same answer can arrive twice. That is on purpose: it costs nothing, and nobody has to reply to a line they never heard. A sound that is not in the store yet is still paid for once. To bound storage, a chat accepts up to 2,048 updates in a rolling day. At that limit /stop still clears the ride.

An unrelated text, a forwarded note, a photo or a file gets at most one hint per minute. Nothing in it is read. Groups, channels and edited messages get no answer. Invalid voice notes have their own limit of eight replies per chat per minute, so a recent hint does not hide the recording instructions.

## Local check

Use the [local Worker prerequisites](../crates/edge/README.md), Python 3 and ffmpeg with libopus. Use a checkout without local bot secrets. Run the check from the repository root.

```sh
python3 crates/edge/telegram.py
```

This runs dev.sh in mock mode against a loopback Telegram stand-in with temporary state. It transcodes the computer voices from Watch to Ogg Opus. The mock matches the sound of whole clips and cuts to known word times. The real game and ear make the decisions. The check also keeps a web ride open across a rejected clip, sends eight concurrent updates, stalls a download before /stop, retries a paid update after restart, loses two voices on the way to the chat, kills the Worker while it listens and while it answers, and checks two accounts with a ₹1.50 bot ceiling. The Rust tests cover the full ₹25 and ₹6 limits. The mock's MP3 has a test header and text, so this checks the upload, not playback. The local runtime ends a turn even when the caller hangs up, so the check cannot show that part. No real Telegram delivery, real speech recognition or billing is tested.

The bot accepts private mono Ogg Opus voice notes with a reported size and duration. The file limit is 400 KiB and the game accepts 0.2 to 12 seconds. The reader supports a single stream, standard mono headers, zero gain and packets that end on the same page. The last page may lack its end mark, as in notes from Telegram for iPhone before 26 Oct 2026. The file must then stop right after a whole page. The reader counts decoded samples after pre-skip and final packet padding. Gaps in the phone clock add no audio. Send a new voice note if a file is refused. [Telegram accepts MP3](https://core.telegram.org/bots/api#sendvoice) on multipart upload, so Manju uses the same sound as the site.
