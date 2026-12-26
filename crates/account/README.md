# account

Sign-in with a passkey, saved progress, "my slip words", and keys for developers. One Rust crate for the Worker in
[`crates/edge`](../edge), with its data in Cloudflare D1.

A person plays at once, as a guest. "Save my progress" makes a passkey, and the same player becomes an account: nothing
is copied and nothing is lost. There is no password, no email address and no outside sign-in company.

The browser side is a typed client in [`web/src/account/api`](../../web/src/account/api). Build screens on that, not on
raw calls.

## Routes

JSON in, JSON out. The session is a cookie that page scripts cannot read. Every call that is not a GET must come from our
own page: the `Origin` header is checked. There is no CORS on these routes, on purpose.

| Route | Body | Answer |
|---|---|---|
| `GET /v1/account` | | `Me` |
| `POST /v1/account/guest` | | `Me`. With a session already, it gives back that player. |
| `PATCH /v1/account` | `{ name }` | `Me`. `name` is 1 to 40 characters, or `null` to remove it. |
| `POST /v1/account/passkeys/begin` | | `{ publicKey }`: creation options in the JSON form of the WebAuthn standard |
| `POST /v1/account/passkeys/finish` | `RegistrationResponseJSON` | `Me`. A guest is an account from here on. |
| `DELETE /v1/account/passkeys/:id` | | `Me`. The last passkey stays. All other devices are signed out. API keys still work. Needs a fresh sign-in. |
| `POST /v1/account/signin/begin` | `{ again?: boolean }` | `{ publicKey }`: request options. `again` asks the person who is signed in to prove it once more. |
| `POST /v1/account/signin/finish` | `AuthenticationResponseJSON` | `Me`. A guest's plays and slip words move into the account (`merged: true`). |
| `POST /v1/account/signout` | `{ everywhere?: boolean }` | `Me` with `who: "nobody"`. A guest who signs out is deleted: ask first. API keys still work, also with `everywhere`. |
| `GET /v1/account/progress` | | `Progress` |
| `POST /v1/account/plays` | `Play` | `Progress`. The same `id` twice counts once, so a retry is safe. |
| `GET /v1/account/slips?lang=kn-IN&limit=20` | | `{ v: 1, slips: SlipWord[] }`, the words to practise first come first |
| `POST /v1/account/slips` | `{ slips?: Slip[], right?: { lang, meant }[] }` | the same list. 20 of each at most. With `?all=1` the answer includes words beyond the first 50. |
| `GET /v1/account/slips/due` | | The oldest open word with a sentence whose last slip and last correct try predate today in India. The edge returns zero or one in `due`, with `refreshAfter` in seconds. |
| `POST /v1/account/slips/later` | | Hide the card for this player until midnight in India. |
| `POST /v1/account/slips/practise?ui=en-IN` | `{ lang, meant, heard }` | The open `SlipWord` with the next practice `line` when available. The two practice lines alternate. The ride keeps the original. |
| `POST /v1/account/slips/forget` | `{ lang, meant, heard }` | the same list, without this word |
| `POST /v1/account/note` | `{ about: "heard" \| "line" \| "broken" \| "other", scene?, ui, speaks?, words? }` | `{ kept: true }`. What felt wrong. It needs no session. |
| `GET /v1/account/export` | | everything we hold about this player, as a JSON file. An account needs a fresh sign-in. |
| `DELETE /v1/account` | | `Me` with `who: "nobody"`. All rows are gone and all keys stop. An account needs a fresh sign-in. |
| `GET /v1/keys` | | `{ keys: Key[] }` |
| `POST /v1/keys` | `{ name, capRupees? }` | `{ key: Key, secret }`. The secret is shown this one time. Accounts only, fresh sign-in. |
| `DELETE /v1/keys/:id` | | `{ keys: Key[] }`. The key stops at once. |
| `DELETE /v1/keys` | | `{ keys: Key[] }`. All keys of this account stop at once. Needs a fresh sign-in. |
| `GET /v1/usage?days=30` | | `Usage` |

"Fresh sign-in" means: the passkey was used in the last 10 minutes. If not, the answer is `fresh` (403). Call
`signin/begin` with `again: true`, then send the first request again.

### Shapes

```ts
interface Me {
  v: 1;
  who: "nobody" | "guest" | "account";
  name?: string;
  /** Times are milliseconds since 1970. */
  since?: number;
  passkeys?: { id: string; addedAt: number; usedAt: number; synced: boolean }[];
  /** Until this time the sign-in counts as fresh. */
  freshUntil?: number;
  /** Only after a sign-in: a guest's plays were added to this account. */
  merged?: boolean;
}

interface Play {
  id: string;          // made by the app, 8 to 64 of A-Z a-z 0-9 _ -
  city: string; scene: string;
  won: boolean;
  paid?: number; fair?: number; outsider?: number;   // whole rupees in the game
  local?: number;      // 0 to 100: how local the player sounded
}

interface Progress {
  v: 1;
  last: { city: string; scene: string } | null;
  plays: number; wins: number;
  /** Days in India (IST) in a row with at least one play. `today`: today counts already. */
  streak: { days: number; best: number; today: boolean; lastDay: string | null };
  scenes: { city: string; scene: string; plays: number; wins: number; bestPaid: number | null; bestLocal: number | null; lastAt: number }[];
}

interface Slip {
  lang: string; meant: string; heard: string;        // native script
  kind?: string;                                     // a SlipKind
  meantRoman?: string; heardRoman?: string;
  meantMeaning?: string; heardMeaning?: string;
}
interface SlipWord extends Slip {
  count: number; right: number; lastAt: number; // right counts tries since the last slip
  days?: number; rightAt?: number | null; sentences?: number; // distinct correct days since the slip, last correct time, practice lines opened
}

interface Key { id: string; name: string; hint: string; capRupees: number; madeAt: number; usedAt: number | null; revokedAt: number | null }

interface Usage {
  today: string;                                     // the day in India, 2026-12-25
  spentRupees: number; accountCapRupees: number;     // today, all keys of this account
  days: { day: string; key: string; calls: number; seconds: number; rupees: number }[];
}

interface Refusal { error: Reason; message: string; retryAfter?: number; detail?: string }
```

| `error` | Status | What to do |
|---|---|---|
| `input` | 400 | A field is wrong. `detail` says which one. |
| `session` | 401 | Nobody is here: call `guest`, or sign in. |
| `passkey_needed` | 403 | A guest asked for something that needs an account. Offer "Save my progress". |
| `fresh` | 403 | Ask for the passkey again, then repeat the call. |
| `origin` | 403 | The call did not come from our page. |
| `challenge` | 400 | This passkey request was used already, or belongs to another browser. Start again. |
| `expired` | 400 | More than 5 minutes passed. Start again. |
| `passkey` | 400 | The answer of the passkey is not valid. `detail` names the check. |
| `unknown_passkey` | 404 | We do not know this passkey: its account was deleted. |
| `cloned` | 403 | The counter of the passkey went back. It can be a copy. |
| `limit` | 429 | Too many tries from this address, its network, or in total. `retryAfter` is in seconds. |
| `full` | 409 | A list is at its limit (10 passkeys, 5 keys). |
| `not_found` | 404 | No such key, passkey or path. |
| `server` | 500 | Our fault. |

`POST /v1/ear` with a key can also give: `key` (401, no such key or revoked) and `budget` (429, a daily limit is reached).

## A developer key

`si_ear_` and 56 hex characters. The last 8 are a checksum, so a typing mistake is refused without a look in the
database. Send it as `Authorization: Bearer si_ear_...`. We keep a SHA-256 of it and the first 6 characters, never the key.

Three daily limits hold for a key, and each one is checked in the same database step that takes the money:
the limit of the key (`capRupees`), of the account (`ACCOUNT_DAILY_RUPEES`), and of all keys together
(`KEYS_DAILY_RUPEES`). To revoke a key and make a new one does not reset a limit, and neither does a new account.
The worst case is taken before the call to Sarvam. What was not used is given back after it.

## Tables

In [`migrations/`](../../migrations). Every table with a `player` column loses its rows when the player is deleted.

| Table | Holds | Goes away |
|---|---|---|
| `players` | random id, name, when saved, last day of dismissal | a guest: 30 days after the last visit |
| `passkeys` | credential id, public key, counter, synced or not | with the player |
| `sessions` | SHA-256 of the cookie, player, last use, last proof | on sign-out, or after 30 days without a visit |
| `challenges` | SHA-256 of an open passkey request and of the browser that asked | after one use, or 5 minutes |
| `plays` | one row for each finished scene | with the player |
| `slips` | word meant, word heard, counts and last slip and correct times | with the player, or when it is forgotten |
| `api_keys` | SHA-256 of the key, name, limit | with the player |
| `key_days` | for each key and day: calls, seconds, rupees | with the player |
| `key_totals` | rupees of deleted accounts for one day, with no name or id | after 2 days |
| `notes` | what felt wrong: a choice, words, scene, language. No player and no address. | after 90 days |
| `limits` | counts for each address and each IPv6 network (a keyed hash, not the address) | after the hour or day |
| `rematch_...` | the test with invited friends, with their recordings: [docs/rematch.md](../../docs/rematch.md). No player is in it | when the friend deletes it, or after 31 January 2027 |

No sound is stored, except the recordings of the rematch. Our code stores no IP address: the tables hold a keyed hash of it, for an hour or a day. The request
logs of Cloudflare are a separate thing. They can hold the address of a visitor for some days, and a setting turns them
off: `observability.logs.invocation_logs` in [`wrangler.jsonc`](../../wrangler.jsonc). Look there before you promise more
than this.

### Limits

| What | One address | IPv6 network (/48) | Whole site | Window |
|---|---|---|---|---|
| guests | 60 | 300 | 10,000 | hour |
| passkey requests | 60 | 300 | 10,000 | hour |
| sign-ins | 60 | 300 | 10,000 | hour |
| plays and slip words saved | 1,200 | 6,000 | 100,000 | hour |
| notes about what felt wrong | 10 | 50 | 300 | hour |
| new accounts | 100 | 500 | 5,000 | day |
| keys made (and 20 for one account) | 100 | 500 | 2,000 | day |

One address is one IPv4 address or one IPv6 /64. A try goes from the left to the right and stops at the first limit that
is reached, so a refused try never uses up the count of other people. For keys, only a key that was made counts.

### Why the session is a row and not a signed token

A signed token stays good until it runs out, also after sign-out or "delete my account". A row can end at once. It costs
one read for each account call, and the game itself does not need one. The cookie is 32 random bytes, and only its hash
is in the table, so a copy of the table opens nobody's session.

## Threats

| | An attacker tries | What stops it |
|---|---|---|
| 1 | A fake site asks for our passkey (phishing) | The browser binds a passkey to our address. We check `origin`, `rpIdHash` and `crossOrigin` again. |
| 2 | Send a caught sign-in answer again | A challenge works once: one SQL step deletes it and reads it. |
| 3 | Use a challenge from another browser, or an old one | It is tied to a cookie of the browser that asked, and ends after 5 minutes. |
| 4 | Change the signed data, or send a key of a weaker kind | The signature covers all of it. Only ES256 on P-256 and RS256 with 2048 to 4096 bits. |
| 5 | Use a copied passkey | A counter that goes back is refused. (Synced passkeys always say 0, so this helps only for device keys.) |
| 6 | Register a passkey id that belongs to somebody else | The id is unique in the table, and a sign-in checks that the user handle owns it. |
| 7 | Another site sends a request with our cookie (CSRF), a sister site on `kelashik.workers.dev` too | Exact `Origin` check on each change, `SameSite=Lax`, a `__Host-` cookie, no CORS. |
| 8 | Steal a session and keep the account | HttpOnly cookie. A new passkey, a new key, an export, or a delete needs the passkey again. "Sign out everywhere" ends the other sessions, and "Revoke all keys" ends the keys. |
| 9 | Plant a known cookie before sign-in (fixation) | `__Host-` cookies cannot be set by another host, and each sign-in makes a new session. |
| 10 | Fill the tables | Limits for each address, each IPv6 network and the whole site, a limit on every list, text and public key, old rows are removed. |
| 11 | Spend our Sarvam money with keys: many calls at once, new keys, new accounts | Money is taken before the call in one SQL step against three limits. A delete keeps the day's total. |
| 12 | Read a stolen copy of the database | Cookies, keys and challenges are hashes of long random values. Addresses are keyed hashes. |

Not covered:

- A player can send made-up plays. Progress is for the player alone, so never give a prize or a ranking for it.
- Somebody with very many addresses (167 of IPv4, or 34 IPv6 networks) can use up the hourly count of the whole site. Then
  nobody can sign in until the next hour, but everybody can still play. The counts of a day need fewer: 20 addresses or 4
  networks can close key making until midnight (UTC), and 50 or 10 can do it to new accounts. A rate rule of
  Cloudflare in front of the Worker is the tool against that.
- An API key works without a device, so it goes on after its passkey is removed and after "sign out everywhere". That is on
  purpose: a running service must not stop without a word. The page says it at both steps and offers "Revoke all keys".
- When the Worker stops in the middle of a call with a key, the money of that call stays taken until midnight in India.

## What to attack first

1. **An answer used again.** Record one `signin/finish` body. Send it twice, send it from another browser, send it to
   `passkeys/finish`, send it after five minutes.
2. **The money of a key.** Send many `/v1/ear` calls at the same moment with one key. Then revoke the key, make a new one,
   delete the account, make a new account, and look if any of these gives new money.
3. **A neighbour site.** Put a page on another `*.kelashik.workers.dev` address and make it post to `/v1/account/*`
   with the player's cookie.
4. **A strange public key.** Register with a broken CBOR map, a point that is not on the curve, an RSA key of 1024 or
   16384 bits, a second `alg`. The answer must be a plain refusal, never a 500.
5. **The hourly counts.** Come from many addresses and use up the count of the whole site. This one works: see "Not
   covered". Play must go on when it does.

## Set up

| Name | Kind | Value |
|---|---|---|
| `ACCOUNT_DB` | D1 binding | the database |
| `RP_ID` | var | `survive-india.kelashik.workers.dev` (staging: `survive-india-next.kelashik.workers.dev`) |
| `ORIGIN` | var | `https://` and the same name |
| `ACCOUNT_DAILY_RUPEES` | var | `20` when it is missing |
| `KEYS_DAILY_RUPEES` | var | `40` when it is missing |
| `FRONT_DOOR_SECRET` | secret | May be missing. See "A front door" in [crates/edge](../edge/README.md). |
| `ACCOUNT_SECRET` | secret | 32 random bytes. It hashes addresses. A new one only starts the address counts again: nobody is signed out. |

Without one of the first three or the secret, every account call answers `server` (500), and no key works. The game does
not need any of them.

```sh
# Once for each environment. Without --env next: the live site.
npx wrangler@4.177.0 d1 create survive-india-next                                  # put the id in wrangler.jsonc
npx wrangler@4.177.0 d1 migrations apply survive-india-next --remote --env next    # again after each new file in migrations/
openssl rand -hex 32 | npx wrangler@4.177.0 secret put ACCOUNT_SECRET --env next
```

A passkey belongs to one `RP_ID`. A passkey from staging does not work on the live site, and the other way round. If
the site gets its own domain later, people must register again, so choose the domain before you invite many people.

## Try it and check it

```sh
cargo test -p account                                   # the passkey checks, and whole flows on the real SQL in SQLite

crates/account/example-worker/dev.sh                    # a Worker with only these routes, on http://localhost:8895, with a local D1
crates/account/example-worker/curl-check.sh             # the routes from the outside
CHROME=/path/to/chrome node crates/account/example-worker/browser-check.mjs
```

You need Rust with `wasm32-unknown-unknown`, `worker-build`, Node 22, and once `npm ci` in `web/`.

The browser check drives one real Chrome with a virtual authenticator, through the client in `web/src/account/api`:
register, sign out, sign in, a second device, a copied passkey, keys, delete. Its last output is in
[`browser-check.txt`](example-worker/browser-check.txt). A virtual authenticator is not a phone: nobody has tried this with
a real finger on iOS, Android or Windows yet.

## How it is built

| File | What it does |
|---|---|
| `src/passkey.rs` | All checks of a passkey answer. No storage, no clock. The signatures are checked by `p256` and `rsa` (RustCrypto). |
| `src/desk.rs` | Routes, cookies, the `Origin` check, limits, and who is here. |
| `src/sign_in.rs` | Guests, passkeys, sessions, export, delete. |
| `src/progress.rs`, `src/day.rs` | Plays, streaks, slip words. |
| `src/keys.rs` | Developer keys and the money limits. |
| `src/db.rs` | One small trait: run these SQL statements as one step. |
| `src/worker.rs` | D1, vars and requests: the only file that knows Cloudflare. |

For the ear, the edge calls two functions: `worker::open_ear` before the work and `EarPass::close` after it.
