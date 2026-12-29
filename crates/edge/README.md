# The edge

One Cloudflare Worker, in Rust. It serves the app, the game and the strict ear.

| Route | What it does |
|---|---|
| `POST /v1/ear` | The strict ear for everybody: a WAV and the text that was meant. It checks the clip word by word and flags likely slips. |
| `GET`, `POST /v1/phrases` | The 12 languages that Sarvam hears and does not speak: ten phrases each, and what was heard of one, word by word. No verdict, no score, no voice. The word error of the language is in each answer. |
| `POST /v1/street` | A photo of a real sign becomes its meaning and lines to say, with sound. The work is in [`crates/reach`](../reach). |
| `GET /api/receipt` | What a ride used at Sarvam: each product, its calls, seconds or characters, and our estimate in rupees. |
| `POST /v1/say`, `/v1/call`, `/v1/review`, `/v1/habit` | "How do I say this?", a phone call with a landlady, how that talk went, and which language it was. |
| `POST /v1/talk`, `/v1/talk/turn` | "Practise your own talk". A wish, spoken (`audio`) or written (`wish`), becomes a talk of three lines, in parts. Then one turn: the sealed talk with a clip, or with `skip`. The rules are in [`talk.rs`](../engine/src/talk.rs). |
| `POST /api/start`, `/api/turn`, `/api/drill`, `/api/voice` | The game. |
| `POST /api/telegram` | [Private voice notes](../../docs/telegram.md). 404 on a copy without a bot of its own. |
| `POST /api/carry-on` | The player does not say the asked word again. No listen, no cost. |
| `POST /api/means` | What the driver heard, in the language of the page: `{ session, text }` gives `{ meaning }`, or nothing when nobody could say it. The page asks after his answer is there, so it never delays him. One Mayura call. |
| `POST /v1/near`, `GET /v1/way` | The straight way in for a voice, next to the front door: see below. |
| `GET /v1/open` | Is there room for one more ride today? The app asks this before it asks for the microphone. |
| `/v1/account/*`, `/v1/keys`, `/v1/usage` | Sign-in with a passkey, saved progress and developer keys: [`crates/account`](../account). |
| `GET /api/audio/:key`, `/api/scenes` | The spoken lines, and the list of scenes. |

The shapes are in [`web/src/contract.ts`](../../web/src/contract.ts).

## Try the ear

```sh
curl https://<address>/v1/ear -F audio=@me.wav -F "text=ನಮ್ಮ ಹಳ್ಳಿ ತುಂಬಾ ದೂರ ಇದೆ" -F lang=kn-IN -F ui=en-IN
```

The Telegram bot always uses the public pot. For the game and ear APIs you can bring your own Sarvam key with `-H "x-sarvam-key: sk_..."`. Then Sarvam bills that key, and the daily limits of this
site do not count. The key goes to Sarvam and is not stored or logged. A key that Sarvam refuses gives `sarvam_key` (403) or
`sarvam_wallet` (402), and never falls back to ours. `POST /v1/sarvam-key` with only that header checks a key for free.

The WAV is 16-bit PCM, mono, 16 kHz. The text is one line or a passage: up to 60 words, 600 characters, 30 seconds, 1 MB.
Any site may call it. No key is needed. With a developer's key (`-H "Authorization: Bearer si_ear_..."`) the limits of the key
hold next to the limit of the address.

`heard` is what the strict ear heard. `plain` is what plain Saaras wrote for the same clip: one listen, no key terms, no
other hint than the language. It is the first listen of the ear, so it costs nothing more.

## Run it on your machine

You need Rust with the `wasm32-unknown-unknown` target, `worker-build` (`cargo install worker-build`), Node 22 or newer and Python 3.

```sh
(cd web && npm ci && npm run build)   # the page itself, once, and again after a change in web/
crates/edge/dev.sh mock          # http://localhost:8820, with a stand-in for Sarvam on port 8821. No key, no cost.
crates/edge/dev.sh real          # the same with the real Sarvam. It costs money. Put SARVAM_API_KEY=... in .dev.vars first.
```

The stand-in can hear: it writes text into sound and reads it back. Like the real one, it hides a slip in a whole line.
Save a file in `crates/edge/src` to build again. Changes in other folders are not watched.

## Check it

```sh
cargo test -p edge -p engine                                              # no network
python3 crates/edge/eval/check.py                                         # every route, good and bad requests (about 2 rupees)
python3 crates/edge/eval/languages.py                                     # one ride in each of the 10 languages, with kept clips (about 2.4 rupees)
python3 crates/edge/eval/gentle.py                                        # /v1/phrases with one real person in each of the 12 languages (about 0.54 rupees)
python3 crates/edge/eval/play.py --plays 6 --at-once 2 --person           # whole plays at the pace of a person, with the times
python3 crates/edge/eval/abuse.py                                         # orders to the driver, noise, other languages
python3 crates/edge/eval/money.py --state <folder>                        # can anybody pass the limits? (mock, free, 1 minute; 4 of 7 fail, see below)
python3 crates/edge/eval/near.py                                          # after a deploy: the wait by each way in, live (1 minute, about 2 rupees)
python3 crates/edge/eval/ways.py                                          # does the straight way pay from the right pot? (mock, free, 1 minute)
python3 crates/edge/eval/own_key.py                                       # does an own key pay, and only for its visitor? (mock, free, 1 minute)
python3 crates/edge/eval/people.py                                        # 1, 3, 5 and 10 people who ride at the same time (6 minutes)
python3 crates/edge/eval/crowd.py                                         # can one person close the street for others? (mock, free, 4 minutes)
cargo run -p edge --example odd_lines                                     # his answers to 12 lines about something else, with the times (about 0.5 rupees a round)
cargo run -p edge --example sentences                                     # 50 things a player says, read by the real model
```

**4 of the 7 checks of `money.py` fail since 25 Dec.** It expects that a developer key goes on when the limit of its address
is full. Since then a key counts at its address too, so that five keys at one address cannot pay five times the limit of one.
In that run the key gets no answer, and the three checks after it never reach the limit of the day. No limit was passed. The
owner of the project decides which of the two is right; until then the check stays as it is.

With the mock: `languages.py --mock`, `gentle.py --mock --edge http://127.0.0.1:8820`, and `check.py --voices http://127.0.0.1:8821`. In
`check.py`, 10 of the 50 checks need the real Sarvam: dictation and the two recorded lizard clips. The mock does not have them. With the real Sarvam the scripts
need `SARVAM_API_KEY` in the environment, for the voice of the player.

`play.py` counts the two mistakes that matter: a word that was right and was called a slip, and a slip that nobody heard.
Leave the code alone while it runs: each save builds the Worker again, and the turns wait for that.

### How long the player waits

From the end of the player's speech to the first sound of the driver, 25 Dec 2026, 25 turns in 6 scenes with 3 players at once,
real Sarvam, the Worker on a server in Hyderabad: **median 0.95 s, 90 % under 1.25 s, worst 1.79 s**. The player's voice was
synthetic. Not measured: a phone on a mobile network. A play cost 0.34 rupees at Sarvam.

On the page the wait was longer than that: it waited 1.3 s of silence before it sent the line. Now the line goes out at the first
pause of 0.45 s, and the recording goes on. When the player speaks on, the whole line is sent too, with the same `at` (the number of
the turn that it answers), and the ride takes the early line back. At most two early lines for each line. From the end of the speech
to the first sound, 28 Dec 2026, a browser on a computer, the Worker on the same computer, real Sarvam, a synthetic voice, 8 turns
each: **2.43 s before, 1.42 s now** (median), worst 2.60 s and 1.66 s. A learner who rests in the middle of a line costs about 0.06 to
0.1 rupees more. Not measured: a phone, and the live site.

What is left of the wait is his voice: Bulbul makes the whole reply before the page can play it. For that time the page has a short
"hmm" (`web/public/hums`, made by `web/scripts/hums.py`). It starts when the microphone is shut, about 0.1 s later when the answer is
there and 0.25 s later when it is not, and his voice takes over when it is loaded. Seconds from the end of the speech, 28 Dec 2026,
real Sarvam, a synthetic voice, the Worker on the same computer, two turns: hum 1.46 and 1.42, his voice 1.66 and 2.29.

The header `server-timing` of `/v1/ear`, of each turn of a ride and of an own talk tells where the time went: `ride` or `guard`
(`ride-city` and `guard-city` are where these objects run), `listen`, `ear` or `near` (the second listens), `words` or `reply`, `save` and `total`. `total`
starts when the request reaches the Worker, so the last part of the way of the clip is in it.

`eval/near.py` measures the wait by each way in, on the live site. From a computer in Hyderabad, late on 26 Dec 2026, **before**
the straight way and before the work moved out of the objects (seconds, median and slowest):

| | Door of Bengaluru | Door of Hyderabad | Door of Mumbai | Straight |
|---|---|---|---|---|
| `/v1/ear`, a clip of 2 s (8 calls) | 2.18, 3.22 | 1.50, 3.20 | 1.14, 1.62 | 1.49, 1.96 |
| one turn of a ride (5 calls) | 2.07, 2.82 | 1.43, 2.80 | 1.13, 1.22 | 1.47, 1.56 |
| one turn of an own talk (5 calls) | 1.58, 2.44 | 0.94, 2.42 | 0.64, 0.84 | 0.98, 1.18 |

**After**, on the live site at `750231f`, 27 Dec 2026, just after midnight:

| | Door of Bengaluru | Door of Hyderabad | Door of Mumbai | Straight |
|---|---|---|---|---|
| `/v1/ear`, a clip of 2 s (10 calls) | 1.14, 5.39 | 1.52, 5.23 | 0.27, 3.83 | 0.64, 4.19 |
| one turn of a ride (8 calls) | 1.69, 2.70 | 2.02, 2.54 | 0.88, 1.13 | 1.25, 1.49 |
| one turn of an own talk (8 calls) | 1.16, 2.32 | 1.40, 2.16 | 0.36, 0.76 | 0.73, 1.12 |

The slowest ear call was the first one, on a cold server. A page in Bengaluru takes the last column when it is clearly faster, so for it the
check went from 2.18 to 0.64 s. The clips are computer voices, and no phone on a mobile network was measured.

The numbers of a door are the way and the work, measured apart and put together. Two things save the most: the driver looks for his words
while the ear still listens closely, and his voice starts as soon as he has them. When the ear then changes the answer, both
are done again.

## Deploy

```sh
(cd web && npm ci && npm run build)
npx wrangler@4.177.0 deploy --env next                       # staging. Without --env next: live.
# Once for each environment:
npx wrangler@4.177.0 secret put SARVAM_API_KEY --env next
openssl rand -hex 32 | npx wrangler@4.177.0 secret put ACCOUNT_SECRET --env next
# After the first deploy, and when migrations/ has a new file (live: survive-india, without --env next):
npx wrangler@4.177.0 d1 migrations apply survive-india-next --remote --env next
```

The first deploy makes the database for the accounts. Without the secret or the tables the game and the ear still work, and
only the sign-in and the keys say `server`.

An unknown path gives `404.html` from `web/dist`. Only `/api/*`, `/v1/*` and the pages reach the Worker before the files: see
`run_worker_first` in `wrangler.jsonc`. A new page must go on that list.

### A front door

A CDN of ours can stand before the Worker. Then `cf-connecting-ip` is the CDN, and all people would share one limit.

| Name | Kind | What it does |
|---|---|---|
| `FRONT_DOOR_SECRET` | secret | The front door sends it as `x-front-door-secret`, and the visitor's address as `x-visitor-ip`. Only with the right secret does the Worker believe the address. Without this secret it ignores both headers. |
| `STRAIGHT` | var | The address of the Worker itself, for example `https://survive-india.kelashik.workers.dev`. See "The straight way". |
| `HOME` | var | For example `https://survive.kelashik.in`. A page that comes past the front door gets a 302 to this address. `/api/*`, `/v1/*` and files never move. Without `HOME`, or without the secret, nothing moves. |

The front door must set both headers itself, also when the visitor sent them, and it must pass on `origin`, `cookie`,
`authorization`, `content-type`, `accept` and `x-ride`. It must keep no answer of `/api/*` and `/v1/*`.

### The straight way

The front door sends a post from its own city to Cloudflare. From Mumbai, Delhi and Chennai that takes 0.1 s. From Bengaluru,
Hyderabad, Kolkata and Pune the post reached Cloudflare in Singapore or Los Angeles, and took 0.4 to 1.7 s (26 Dec 2026). So a page
times one tiny post each way when it is idle. When straight wins by 0.1 s, the voice goes to `STRAIGHT`, the address of the Worker
itself. After one failure the page uses the front door for the rest of the visit, because some networks block `workers.dev`. The
rules are in [`src/near.rs`](src/near.rs) and [`web/src/net/near.ts`](../../web/src/net/near.ts).

- **Who pays.** A cookie is not sent there. The front door gives a sealed pass for 10 minutes, bound to the address that the straight
  way sees. It has a hash of the visitor's address and the mark of a judge, and no cookie and no code. So both ways are one limit
  and one pot. A bad pass is a 401, and never a public caller. Past the front door a cookie counts for nothing.
- **Without a pass** the straight way is a public caller by its own address, as before. A person with an IPv4 and an IPv6 address is
  two addresses there, also as before.
- **A lost answer.** The page repeats the request by the front door with the same number (`request` in the form). The guard knows the
  numbers that were paid in the last two minutes, and says `busy` to the second one.
- **An own key of Sarvam** goes only to the front door.

`STRAIGHT` is in `wrangler.jsonc`. Without it there is only the front door. `eval/ways.py` checks all this on the mock.

## How it is built

- `src/desk.rs`: one request's way to Sarvam. It keeps the bill and the time, and it knows the prompts.
- `src/play.rs`: a start, a turn, a drill and a voice copy, without a web server. The tests play whole scenes here.
- `src/worker_glue/`: all that knows about Cloudflare. Routes, and five Durable Objects:
  `Play` (one for each session), `Sounds` (spoken lines, made once and kept), `Guard` (the daily spend), `Ears` (kept answers for
  sample clips) and `Relay` (makes calls for a long passage: one request may have 6 open at a time, and the others stand in line).
- A Durable Object opens in Singapore when India asks for it, and the Worker runs next to Mumbai, where Sarvam is near. So the
  listening is done in the Worker, also for a turn of a ride: `Play` gives the ride and the money in one call (`/begin`) and gets
  the ride back in another (`/done`). In between it lets no other turn in, for 45 seconds at most.

### Money

`Guard` takes the worst case before a paid call and gives back what was not used. When the day's money is spent, or when
the guard does not answer, the call is refused with `budget`. Set `DAILY_RUPEES` and `DAILY_RUPEES_PER_ADDRESS` in
`wrangler.jsonc`. A refusal is a `429` with `full`: `street` (the limit of the day, for everybody) or `you` (this address), and
`retryAfter`, the seconds until midnight in India. Its `reason` is `closed`. No ride starts when there is no room to finish it. A call with a
developer's key counts against the key, its account, the address that it comes from, all keys together, and the day. An IPv6
network (/48) has three times the limit of one address. The last ₹15 of a day are for people
who used less than ₹3 that day, so somebody who comes late still gets a live answer (only when the day has ₹150 or more). `REQUESTS_PER_MINUTE` (90) is for each address too: a turn is two paid requests. The header `x-sarvam-rupees` tells what an answer cost.

**Two pots over all days.** Each paid call takes from one of two pots, and none pays for the other:

| Pot | Who | All days together | One day | One address in a day |
|---|---|---|---|---|
| public | Everybody, also with a developer's key | `TOTAL_RUPEES` | `DAILY_RUPEES` | `DAILY_RUPEES_PER_ADDRESS` |
| judges | Who came by the judge link | `JUDGE_TOTAL_RUPEES` | the same number | `JUDGE_DAILY_RUPEES_PER_ADDRESS` |

A total does not start again at midnight or with a deploy. When it is spent, the refusal has `full: "ever"` and
`reason: "used_up"`, and no `retryAfter`. The lanes of listens (see below) are for both pots together.

**The judge link** is `/judge/<code>`. The code is the secret `JUDGE_CODE`, 16 characters or more. The right code sets a signed
cookie for 60 days that a script cannot read. Each code, right or wrong, goes on to the home page, so a wrong one gives no
hint. A new code ends the old cookies. A front door must pass on `/judge/*` and keep nothing of it.

**The count.** `crates/edge/count.py` prints the rupees of each pot on the live street, and `count.py next` on staging. It
proves with the Sarvam key on your computer that it may ask, and it does not send the key. The rupees are our own estimates.

`eval/pots.py` sends crowds of 120 calls at a small limit, on the mock, and checks that no pot gives more than it has.
When the last money of a pot is only held by calls that still run, the others hear `busy`, and not `used_up`.

### The minute of Sarvam

An account at Sarvam has a number of listens for each minute (`LISTENS_PER_MINUTE`, 150). A line takes about 10, so the guard
spreads them. When the minute is full, a turn of the game does not wait. The whole line goes, and alone each word that has a
known near word (village and lizard), so the slip that the game is about is still heard. The listens to two words each stay
away. They count in `lost`, and their words are "not sure". `/v1/ear` waits up to 8 s, and then it says `busy` with `retryAfter`. A close listen that Sarvam refuses gets a second try. When it
stays lost, its words are `unsure` and `lost` counts it: "ok" always means that every listen to the word came back and agreed.
In a line of their own, a word with a known near word is cut out and heard once. Only when that does not write the word itself, two
more cuts go side by side, and two of the three must agree before the character asks. So a turn in Kannada or Bengali keeps at least 7 listens free
(the line, and 3 for each of 2 words) and gives back what it did not use. With no room for two cuts of a word, nobody asks about it.
`check.py --full` fills the limit on purpose and looks at this. Measured on 25 Dec 2026, one run: Sarvam lets about 70 listens
of our account go at once, and then about 3 more each second.

How many people can ride at the same time depends on the plan at Sarvam. `LISTENS_PER_MINUTE` must be the number of the plan.
These are the numbers of the plans in Sarvam's documents, read on 25 Dec 2026:

| Plan | Requests a minute |
|---|---|
| Pay as you go (ours) | 150 |
| Pro | 200 |
| Growth | 1,000 |
| Business | 4,000 |

And this is what a ride is like with 150, from `people.py` on 25 Dec 2026. **Sarvam was a mock here**, with the same limit
of listens. It shows the pacing of our server, and not the ear. Each person waits for the driver and then speaks.

| People at once | Turns | Listens lost | Right words "not sure" | Right words blamed | Slips heard | First sound, median and worst |
|---|---|---|---|---|---|---|
| 1 | 4 | 0 | 0 of 17 | 0 | none planted | 0.35 and 0.56 s |
| 5 | 22 | 9 | 17 of 105 | 0 | 2 of 2 | 0.37 and 0.55 s |
| 10 | 43 | 98 | 135 of 185 | 0 | 6 of 11 | 0.73 and 3.84 s |

So about 5 people at once is what this plan holds. With 10, still nobody is blamed for a right word, but the ear misses slips and
is often "not sure". The runs are small, and nobody measured the larger plans.

One caller cannot close the lane for the others. An address (for IPv6 its /48) that asks for more than half of the lane is
"loud": a part of the lane is closed for it, so that quiet callers go first. The part is larger while it has several calls
open at the same time. When nobody else speaks, a loud caller still gets the whole pace, so a class or an office behind one
address works. A text with far more words than the clip
can hold is refused before the first listen. With three addresses or more, one person can still make the street slow.

### When a slip counts

The ear gives each slip its kind of proof. `together`: the whole line, or a listen with a neighbour too, wrote the near word.
It counts at once, as before. `alone`: only the word cut out alone sounded like it. A right word said fast can do that too, so
it is a question first: the character is puzzled, no price moves, nothing is saved, and the answer names the word in `ask`.
The player says that one word once more. If the slip is there again, and not only in the tight cut, it counts. In every other
case (right, not sure, silent, the same doubt again, or the player carries on) it is forgotten, and the character answers the
line that waited. A word is asked for once in a ride. `together` is not certain either: the ear can be wrong there too.

### Another line than the one on the screen

People say an earlier line, or something of their own. Then no word of the screen's line is marked. One rule decides it for a ride, for
an own talk and for `/v1/ear`: `other_line` in `crates/ear/src/line.rs`. It needs words that are not in the line, so half a line, a cough
or a badly said line is never another line. `/v1/ear` then answers with `"other": true`, and words that were not there are `missing`.
In 47 cases on the mock (`tests/fair.rs`), 11 had a false mark before this rule and none after it. All 11 real slips are heard as before.

### A word that comes back

On a second ride a word that was missed before stands in a line of the moment that needs it: the place after "Where to?", the word of an
offer after his price. That line has `recall`, the word as it stands in `text`. A word in a line that takes the deal or walks away stays in its place
in the list, because as the first line it would end the ride. Only a word in no line of the scene comes back as a question.

A first ride has no earlier one, so its own words come back, from the third line on, in two lines at most: a word that slipped or that the ear was
not sure of, else the last word of his usual bid that was right before. The number is never the gap, and a line that takes the deal or walks away has
none. A slip in the hidden word does not lower the meter (`Game::by_heart`), and the bid counts without it.

### The language of the street

`Library::tongue` reads from the words if a line was in the language of the street, also when English came in its letters. He understands a bid in
English and may take it. But his price does not come down for it, he says why once (`tease` in a scene), and nobody hears that their Kannada is good.
When our lists do not know the words, he neither praises nor jokes. A lone "haa" can be a sigh: before it closes a deal, he asks once.

### Strict and gentle

`lab/human/languages.json` says for which languages tests with real people proved the ear. There the ear is `strict` and works
as above. In every other language it is `gentle`: each slip starts as `alone`, so it is a question first. A ride asks at most
two. What stays open is in `notSure` at the end. It cost nothing, and it is no blame. `/v1/ear` tells the state in `state`.

Sarvam hears more languages than it speaks. Those are for the ear only: the street refuses them and says why.

### Respect

The street hears how you say it. The words are in `content/tone/<lang>.json`: a "you" for a child, an insult, a sorry, a kind
word. The lists decide. The chat model may only point at a word of the line that is on no list. A rude word counts when a
second listen writes it too. These never count: a word of our own line read aloud, a slip, and a rude "you" next to a price
(Hindi "tera", your, is almost "terah", 13).

No respect keeps the price where it is. An insult costs one step of 10 rupees. The second rude line ends the ride. A sorry
takes the step off again, and a kind word makes the first counter-offer 10 rupees better. A raised voice (`loud`) alone does
nothing. No native speaker has checked the lists yet.

### Answers that are kept

With `fixed=yes`, `/v1/ear` keeps the answer for a week, under a hash of the clip, the line and the languages (`src/kept.rs`).
That is for sample files of our pages, which every visitor sends again. A deploy starts empty. An answer with a lost listen is
not kept. Without the field nothing is kept, so the voice of a person is always heard live.

### Who decides what

The engine (`crates/engine`) decides every price, every move and who wins. The model does two small jobs: it labels what the
player said, and it words the character's next line. Rust checks both. A word that the ear is not sure of never moves the price, and one slip alone on a line does not either. A line with a refusal never closes a deal, and a
line with a number that the engine did not give is thrown away. When the model is slow or down, the scene's own lines are used.

### Privacy

Sound is not stored and not logged. A session keeps the game and the last line's words, and it is deleted after 16 minutes. A
voice sample is used for one call, only after the field `consent=yes`.
