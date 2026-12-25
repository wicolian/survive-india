#!/usr/bin/env bash
# The account routes from the outside, with curl. Start dev.sh first.
set -uo pipefail
base=${1:-http://localhost:8895}
jar=$(mktemp) && trap 'rm -f "$jar"' EXIT
failed=0

# say NAME WANTED-STATUS WANTED-TEXT curl-options...
say() {
  local name=$1 status=$2 text=$3 out
  shift 3
  out=$(curl -s -b "$jar" -c "$jar" -w '\n%{http_code}' "$@")
  if [ "${out##*$'\n'}" = "$status" ] && [[ "$out" == *"$text"* ]]; then
    echo "ok   $name"
  else
    echo "FAIL $name: wanted $status and '$text', got: $out" && failed=1
  fi
}
own=(-H "origin: $base" -H 'content-type: application/json')

say 'nobody is here'                    200 '"who":"nobody"' "$base/v1/account"
say 'a call without our Origin'         403 '"origin"'       -X POST "$base/v1/account/guest"
say 'a call from another site'          403 '"origin"'       -X POST -H 'origin: https://evil.example' "$base/v1/account/guest"
say 'a guest'                           200 '"who":"guest"'  -X POST "${own[@]}" "$base/v1/account/guest"
say 'the cookie is the guest'           200 '"who":"guest"'  "$base/v1/account"
play='{"id":"play-0001","city":"bengaluru","scene":"bengaluru-auto","won":true,"paid":180,"local":62}'
say 'a play'                            200 '"plays":1'      -X POST "${own[@]}" -d "$play" "$base/v1/account/plays"
say 'the same play again'               200 '"plays":1'      -X POST "${own[@]}" -d "$play" "$base/v1/account/plays"
say 'a slip word'                       200 '"count":1'      -X POST "${own[@]}" -d '{"slips":[{"lang":"kn-IN","meant":"ಹಳ್ಳಿ","heard":"ಹಲ್ಲಿ"}]}' "$base/v1/account/slips"
say 'slip words of one language'        200 '"slips":[]'     "$base/v1/account/slips?lang=ta-IN"
say 'a guest gets no key'               403 'passkey_needed' -X POST "${own[@]}" -d '{"name":"x"}' "$base/v1/keys"
say 'a guest has no keys to revoke'      403 'passkey_needed' -X DELETE "${own[@]}" "$base/v1/keys"
say 'revoke all from another site'      403 '"origin"'       -X DELETE -H 'origin: https://evil.example' "$base/v1/keys"
say 'export'                            200 'ಹಲ್ಲಿ'            "$base/v1/account/export"
say 'broken JSON'                       400 '"input"'        -X POST "${own[@]}" -d '{' "$base/v1/account/plays"
say 'no such path'                      404 '"not_found"'    "$base/v1/account/nothing"
head -c 70000 /dev/zero | tr '\0' ' ' > "$jar.big"
say 'a body of 70 KB'                   400 'too large'      -X POST "${own[@]}" --data-binary @"$jar.big" "$base/v1/account/plays"
say 'the same without a length'         400 'too large'      -X POST "${own[@]}" -H 'transfer-encoding: chunked' --data-binary @"$jar.big" "$base/v1/account/plays"
rm -f "$jar.big"
say 'the ear without a key'             200 'no key'         -X POST "$base/v1/ear"
say 'the ear with a wrong key'          401 '"key"'          -X POST -H 'authorization: Bearer si_ear_nonsense' "$base/v1/ear"
cp "$jar" "$jar.old"
say 'a guest signs out'                 200 '"who":"nobody"' -X POST "${own[@]}" "$base/v1/account/signout"
mv "$jar.old" "$jar"
say 'the old cookie opens nothing'      200 '"who":"nobody"' "$base/v1/account"
heads=$(curl -s -D- -o /dev/null -X POST "${own[@]}" "$base/v1/account/guest" | tr -d '\r')
for want in 'Path=/; Secure; HttpOnly; SameSite=Lax' 'cache-control: no-store'; do
  grep -qi "$want" <<< "$heads" && echo "ok   header: $want" || { echo "FAIL header: $want" && failed=1; }
done
grep -qi 'access-control' <<< "$heads" && echo 'FAIL there is a CORS header' && failed=1 || echo 'ok   no CORS header'
exit $failed
