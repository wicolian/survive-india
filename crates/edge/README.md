# The edge

One Cloudflare Worker, in Rust. It serves the app, the game and the strict ear.

| Route | What it does |
|---|---|
| `POST /v1/ear` | The strict ear for everybody: a WAV and the text that was meant. It gives back what was really said, word by word. |
| `POST /api/start`, `/api/turn`, `/api/drill`, `/api/voice` | The game. |
| `GET /api/audio/:key`, `/api/scenes` | The spoken lines, and the list of scenes. |

The shapes are in [`web/src/contract.ts`](../../web/src/contract.ts).

## Try the ear

```sh
curl https://<address>/v1/ear -F audio=@me.wav -F "text=ನಮ್ಮ ಹಳ್ಳಿ ತುಂಬಾ ದೂರ ಇದೆ" -F lang=kn-IN -F ui=en-IN
```

The WAV is 16-bit PCM, mono, 16 kHz. The text is one line or a passage: up to 60 words, 600 characters, 30 seconds, 1 MB.
Any site may call it.

## Run it on your machine

You need Rust with the `wasm32-unknown-unknown` target, `worker-build` (`cargo install worker-build`), Node and Python 3.

```sh
crates/edge/dev.sh mock          # http://127.0.0.1:8820, with a stand-in for Sarvam on port 8821. No key, no cost.
crates/edge/dev.sh real          # the same with the real Sarvam. It costs money. Put SARVAM_API_KEY=... in .dev.vars first.
```

The stand-in can hear: it writes text into sound and reads it back. Like the real one, it hides a slip in a whole line.
Save a file in `crates/edge/src` to build again. Changes in other folders are not watched.

The page itself comes from `web/dist`: run `npm run build` in `web/` first.

## Check it

```sh
cargo test -p edge -p engine                                              # no network
python3 crates/edge/eval/check.py                                         # every route, good and bad requests (about 1 rupee)
python3 crates/edge/eval/play.py --plays 20 --out plays.json              # whole plays, with a synthetic player
cargo run -p edge --example sentences                                     # 50 things a player says, read by the real model
```

Add `--voices http://127.0.0.1:8821` to the two Python scripts when the edge runs with the mock. With the real Sarvam they
need `SARVAM_API_KEY` in the environment, for the voice of the player.

`play.py` counts the two mistakes that matter: a word that was right and was called a slip, and a slip that nobody heard.
Sarvam allows about 150 listens a minute for an account, so 20 plays take a few minutes.

## Deploy

```sh
(cd web && npm ci && npm run build)
npx wrangler@4.177.0 deploy --env next                       # staging. Without --env next: live.
npx wrangler@4.177.0 secret put SARVAM_API_KEY --env next    # once for each environment
```

There is nothing to create first. The Worker needs only Durable Objects, and the free plan has them.

## How it is built

- `src/desk.rs`: one request's way to Sarvam. It keeps the bill and the time, and it knows the prompts.
- `src/play.rs`: a start, a turn, a drill and a voice copy, without a web server. The tests play whole scenes here.
- `src/worker_glue/`: all that knows about Cloudflare. Routes, and five Durable Objects:
  `Play` (one for each session), `Sounds` (spoken lines, made once and kept), `Guard` (the daily spend), `Ears` (the work of
  `/v1/ear`) and `Relay` (makes single calls for a request that has used up its own).

The Worker itself only reads the form and picks an object. On the free plan it has 10 ms of CPU for a request, and a
Durable Object has 30 s.

### Money

`Guard` takes the worst case before a paid call and gives back what was not used. When the day's money is spent, or when
the guard does not answer, the call is refused with `budget`. Set `DAILY_RUPEES` and `DAILY_RUPEES_PER_ADDRESS` in
`wrangler.jsonc`. `REQUESTS_PER_MINUTE` (90) is for each address too: a turn is two paid requests. The header `x-sarvam-rupees` tells what an answer cost.

### Who decides what

The engine (`crates/engine`) decides every price, every move and who wins. The model does two small jobs: it labels what the
player said, and it words the character's next line. Rust checks both. A line with a refusal never closes a deal, and a
line with a number that the engine did not give is thrown away. When the model is slow or down, the scene's own lines are used.

### Privacy

Sound is not stored and not logged. A session keeps the game and the last line's words, and it is deleted after 16 minutes. A
voice sample is used for one call, only after the field `consent=yes`.
