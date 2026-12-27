"""Exercise the real Worker with mock Sarvam. Run python3 crates/edge/eval/mcp.py."""
import base64
import json
import re
import urllib.error
import urllib.parse
import urllib.request

from pots import Edge

WISH = "Ask my landlord to fix the tap tomorrow"
CURRENT = "2026-07-28"
META = {"io.modelcontextprotocol/protocolVersion": CURRENT, "io.modelcontextprotocol/clientCapabilities": {}}


def rpc(edge, method, params=None, status=200, headers=None, notify=False):
    body = {"jsonrpc": "2.0", "method": method, "params": params or {}}
    if not notify:
        body["id"] = "request-7"
    head = {"Content-Type": "application/json", "Accept": "application/json, text/event-stream", **(headers or {})}
    try:
        reply = urllib.request.urlopen(urllib.request.Request(edge.url + "/mcp", json.dumps(body).encode(), head), timeout=30)
    except urllib.error.HTTPError as error:
        reply = error
    raw = reply.read()
    assert reply.status == status and reply.headers.get("Cache-Control") == "no-store", (reply.status, raw[:150])
    if status in (202, 403):
        assert not raw
        return
    data = json.loads(raw)
    assert data["id"] == "request-7" and data["jsonrpc"] == "2.0"
    return data["result" if status == 200 else "error"]


def practice(edge, wish=WISH):
    return rpc(edge, "tools/call", {"name": "practise_talk", "arguments": {"wish": wish, "language": "kn-IN", "app_language": "en-IN"}})


def check(edge):
    for version in ("2025-03-26", "2025-06-18", "2025-11-25"):
        hello = rpc(edge, "initialize", {"protocolVersion": version, "capabilities": {}, "clientInfo": {"name": "test", "version": "1"}})
        assert hello["protocolVersion"] == version and "tools" in hello["capabilities"]
    rpc(edge, "notifications/initialized", status=202, notify=True)
    assert rpc(edge, "ping") == {}
    assert {t["name"] for t in rpc(edge, "tools/list")["tools"]} == {"practise_talk", "check_words"}
    rpc(edge, "ping", status=403, headers={"Origin": "https://wrong.invalid"})
    headers = {"MCP-Protocol-Version": CURRENT, "Mcp-Method": "server/discover"}
    assert CURRENT in rpc(edge, "server/discover", {"_meta": META}, headers=headers)["supportedVersions"]
    assert rpc(edge, "tools/list", {"_meta": META}, 400, headers)["code"] == -32020
    assert rpc(edge, "tools/list", status=400, headers={"MCP-Protocol-Version": "2000-01-01"})["code"] == -32022

    data = practice(edge)
    result = data["structuredContent"]
    assert not data["isError"] and result["role"] == "landlord" and len(result["lines"]) == 3
    assert result["lines"][0] == {"text": "ನಮ್ಮ ಮನೆ ನಲ್ಲಿ ಕೆಟ್ಟಿದೆ", "roman": "namma mane nalli keTTide", "meaning": "The tap in our house is broken"}
    link = urllib.parse.urlsplit(result["link"])
    assert link.path == "/play/" and not link.query and link.fragment.startswith("talk/")
    token = urllib.parse.parse_qs(link.fragment[5:])["ready"][0]
    assert len(result["link"]) < 80 and re.fullmatch("[23456789abcdefghjkmnpqrstuvwxyz]{10}", token), "Cowork needs a short practice link"
    status, head, raw = edge.ask("/v1/talk", "192.0.2.7", body={"ready": token, "lang": "kn-IN"}, audio=b"unused")
    assert status == 200 and float(head["x-sarvam-rupees"]) == 0
    opened = json.loads(raw)["talk"]
    assert opened["talk"] == token and [l["text"] for l in opened["lines"]] == [l["text"] for l in result["lines"]]
    status, _, _ = edge.ask("/v1/talk", "192.0.2.7", body={"ready": token[:-8], "lang": "kn-IN"}, audio=b"unused")
    assert status == 410
    # A link must be playable, not just readable. After one turn the usual seal takes over.
    status, _, raw = edge.ask("/v1/talk/turn", "192.0.2.7", body={"talk": token, "skip": "yes"}, audio=b"unused")
    assert status == 200 and json.loads(raw)["at"] == 1

    # An older link carries a whole plan, like one from the site.
    status, _, raw = edge.ask("/v1/talk", "192.0.2.7", body={"wish": WISH, "lang": "kn-IN"}, audio=b"unused")
    original = json.loads(raw.splitlines()[-1])["talk"]
    status, _, raw = edge.ask("/v1/talk", "192.0.2.7", body={"ready": original["talk"], "lang": "kn-IN"}, audio=b"unused")
    assert status == 200 and json.loads(raw)["talk"]["lines"] == original["lines"]
    refused = practice(edge, "beat the landlord")
    assert refused["isError"] and "hurt" in refused["content"][0]["text"] and "link" not in refused["structuredContent"]


def empty(edge):
    data = practice(edge)
    result = data["structuredContent"]
    assert data["isError"] and "budget" in result["message"] and "lines" not in result
    link = urllib.parse.urlsplit(result["link"])
    encoded = urllib.parse.parse_qs(link.fragment[5:])["wish"][0]
    assert not link.query and base64.urlsafe_b64decode(encoded + "==").decode() == WISH
    args = {"name": "check_words", "arguments": {"language": "kn-IN", "line": "ನಮ್ಮ ಹಳ್ಳಿ"}, "_meta": META}
    headers = {"MCP-Protocol-Version": CURRENT, "Mcp-Method": "tools/call", "Mcp-Name": "check_words"}
    words = rpc(edge, "tools/call", args, headers=headers)["structuredContent"]["words"]
    assert any(w["roman"] == "haLLi" and w["near"]["roman"] == "halli" for w in words)


def shared_address(edge):
    data = practice(edge)
    assert data["isError"] and "address" in data["structuredContent"]["message"]


if __name__ == "__main__":
    for test, port, limits in [(check, 19327, {}), (empty, 19330, {"DAILY_RUPEES": 0}), (shared_address, 19333, {"DAILY_RUPEES_PER_ADDRESS": 0})]:
        worker = Edge(port, **limits)
        try:
            worker.ready()
            test(worker)
            print(test.__name__, "passed", flush=True)
        finally:
            worker.stop()
