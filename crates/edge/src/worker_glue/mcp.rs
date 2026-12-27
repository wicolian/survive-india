//! Stateless Streamable HTTP. 2026 clients discover capabilities on demand. The three
//! earlier HTTP revisions start with initialize and do not need a session either.
use super::reach::Prepared;
use super::{address, practice_links, reach, shop, Payer, Purse};
use crate::budget::Full;
use crate::contract::{Fail, Failure};
use crate::desk::{code, Desk, MOST_WORDS};
use crate::play::Street;
use crate::talk::{worst_wish, Kind, Topic, LONGEST_WISH};
use base64::{
    engine::general_purpose::{STANDARD, URL_SAFE_NO_PAD},
    Engine,
};
use futures_util::{FutureExt, StreamExt};
use serde::Deserialize;
use serde_json::{json, Value};
use strict_ear::{plan, roman, Lang};
use worker::*;

const CURRENT: &str = "2026-07-28";
const SUPPORTED: [&str; 4] = [CURRENT, "2025-11-25", "2025-06-18", "2025-03-26"];
const VERSION: &str = "io.modelcontextprotocol/protocolVersion";
const STREET: [Lang; 10] = [Lang::Kn, Lang::Hi, Lang::Ta, Lang::Te, Lang::Ml, Lang::Mr, Lang::Bn, Lang::Gu, Lang::Pa, Lang::Od];

pub(super) async fn answer(mut req: Request, env: &Env, ctx: &Context) -> Result<Response> {
    let origin = env.var("ORIGIN")?.to_string();
    let from = req.headers().get("origin")?;
    let mut response = if from.as_ref().is_some_and(|v| v != &origin && v != "https://indus.sarvam.ai") {
        Response::empty()?.with_status(403)
    } else if req.method() == Method::Options {
        let mut r = Response::empty()?.with_status(204);
        r.headers_mut().set("access-control-allow-methods", "POST")?;
        r.headers_mut().set("access-control-allow-headers", "content-type, mcp-protocol-version, mcp-method, mcp-name")?;
        r
    } else if req.method() != Method::Post {
        let mut r = Response::empty()?.with_status(405);
        r.headers_mut().set("allow", "POST")?;
        r
    } else if !json_content(req.headers().get("content-type")?.as_deref()) {
        Response::empty()?.with_status(415)
    } else {
        post(&mut req, env, ctx, &origin).await?
    };
    if let Some(site) = from.filter(|_| response.status_code() != 403) {
        response.headers_mut().set("access-control-allow-origin", &site)?;
    }
    response.headers_mut().set("cache-control", "no-store")?;
    Ok(response)
}

fn json_content(content_type: Option<&str>) -> bool {
    content_type.and_then(|s| s.split(';').next()).is_some_and(|t| t.trim().eq_ignore_ascii_case("application/json"))
}

fn error(id: &Value, status: u16, code: i32, message: &str, data: Option<Value>) -> Result<Response> {
    let mut body = json!({"jsonrpc":"2.0","error":{"code":code,"message":message}});
    if !id.is_null() {
        body["id"] = id.clone();
    }
    if let Some(data) = data {
        body["error"]["data"] = data;
    }
    Ok(Response::from_json(&body)?.with_status(status))
}

fn matches_name(header: &str, name: &str) -> bool {
    match header.strip_prefix("=?base64?").and_then(|s| s.strip_suffix("?=")) {
        Some(encoded) => STANDARD.decode(encoded).is_ok_and(|v| v == name.as_bytes()),
        None => header == name && header.is_ascii(),
    }
}

async fn post(req: &mut Request, env: &Env, ctx: &Context, origin: &str) -> Result<Response> {
    let mut bytes = Vec::new();
    if let Ok(mut stream) = req.stream() {
        while let Some(chunk) = stream.next().await {
            let chunk = chunk?;
            if bytes.len() + chunk.len() > 16 * 1024 {
                return Ok(Response::empty()?.with_status(413));
            }
            bytes.extend(chunk);
        }
    }
    let Ok(body) = serde_json::from_slice::<Value>(&bytes) else {
        return error(&Value::Null, 400, -32700, "Parse error", None);
    };
    let (id, params) = (&body["id"], &body["params"]);
    let method = body["method"].as_str().unwrap_or_default();
    if body["jsonrpc"] != "2.0" || method.is_empty() || (body.get("id").is_some() && !(id.is_string() || id.is_i64() || id.is_u64())) {
        return error(&Value::Null, 400, -32600, "Invalid request", None);
    }
    let meta = &params["_meta"];
    let version = req.headers().get("mcp-protocol-version")?;
    let modern = version.as_deref() == Some(CURRENT) || meta.get(VERSION).is_some() || method == "server/discover";
    if let Some(v) = version.as_deref().filter(|v| !SUPPORTED.contains(v)) {
        return error(id, 400, -32022, "Unsupported protocol version", Some(json!({"requested":v,"supported":SUPPORTED})));
    }
    if id.is_null() {
        return Ok(Response::empty()?.with_status(202));
    }
    let invalid = || error(id, 400, -32602, "Invalid params", None);
    if body.get("params").is_some() && !params.is_object() {
        return invalid();
    }
    if modern {
        if !meta[VERSION].is_string() || !meta["io.modelcontextprotocol/clientCapabilities"].is_object() {
            return invalid();
        }
        let name = match method {
            "tools/call" | "prompts/get" => Some(&params["name"]),
            "resources/read" => Some(&params["uri"]),
            _ => None,
        };
        if name.is_some_and(|n| !n.is_string()) {
            return invalid();
        }
        let header = req.headers().get("mcp-name")?.unwrap_or_default();
        if version.as_deref() != Some(CURRENT)
            || meta[VERSION] != CURRENT
            || req.headers().get("mcp-method")?.as_deref() != Some(method)
            || name.is_some_and(|n| header.is_empty() || !matches_name(&header, n.as_str().unwrap_or_default()))
        {
            return error(id, 400, -32020, "Header mismatch", None);
        }
    }
    let info = json!({"name":"survive-india","version":env!("CARGO_PKG_VERSION")});
    let mut result = match method {
        "initialize" if !modern => {
            let Some(v) = params["protocolVersion"].as_str() else { return invalid() };
            if !params["capabilities"].is_object() || !params["clientInfo"]["name"].is_string() || !params["clientInfo"]["version"].is_string() {
                return invalid();
            }
            let agreed = if SUPPORTED[1..].contains(&v) { v } else { SUPPORTED[1] };
            json!({"protocolVersion":agreed,"capabilities":{"tools":{}},"serverInfo":info})
        }
        "ping" if !modern => json!({}),
        "server/discover" if modern => json!({"supportedVersions":SUPPORTED,"capabilities":{"tools":{}}}),
        "tools/list" => tools(),
        "tools/call" => {
            let args = &params["arguments"];
            if params.get("arguments").is_some() && !args.is_object() {
                return invalid();
            }
            match params["name"].as_str() {
                Some("check_words") => check_words(args),
                Some("practise_talk") => practise(args, req, env, ctx, origin).await,
                Some(_) => return error(id, 400, -32602, "Unknown tool", None),
                None => return invalid(),
            }
        }
        _ => return error(id, 404, -32601, "Method not found", None),
    };
    if modern {
        result["resultType"] = json!("complete");
        result["_meta"] = json!({"io.modelcontextprotocol/serverInfo":info});
        if method != "tools/call" {
            result["ttlMs"] = json!(0);
            result["cacheScope"] = json!("public");
        }
    }
    Response::from_json(&json!({"jsonrpc":"2.0","id":id,"result":result}))
}

fn tools() -> Value {
    let language = json!({"type":"string","enum":STREET});
    let mut ui = STREET.to_vec();
    ui.push(Lang::En);
    json!({"tools":[
        {"name":"practise_talk","description":"Prepare for a real conversation. Give the person and goal without private details. Show each line with its text, roman and meaning exactly as returned. Do not translate the meaning. Copy the practice link exactly. Words only, no advice.",
         "inputSchema":{"type":"object","additionalProperties":false,"properties":{
            "wish":{"type":"string","minLength":1,"maxLength":LONGEST_WISH},"language":language,
            "app_language":{"type":"string","enum":ui,"default":"en-IN","description":"Language for the meanings"}
         },"required":["wish","language"]}},
        {"name":"check_words","description":"Find possible sound confusions in one line in its own script. Free. No recording or verdict.",
         "inputSchema":{"type":"object","additionalProperties":false,"properties":{
            "line":{"type":"string","minLength":1,"maxLength":LONGEST_WISH},"language":language
         },"required":["line","language"]}}
    ]})
}

fn output(data: Value, failed: bool) -> Value {
    json!({"content":[{"type":"text","text":data.to_string()}],"structuredContent":data,"isError":failed})
}

fn problem(message: &str) -> Value {
    output(json!({"message":message}), true)
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Words {
    language: Lang,
    line: String,
}

fn valid(text: &str, language: Lang) -> bool {
    STREET.contains(&language) && !text.trim().is_empty() && text.chars().count() <= LONGEST_WISH
}

fn check_words(args: &Value) -> Value {
    let Ok(Words { language, line }) = serde_json::from_value(args.clone()) else { return problem("Give a line and its language code.") };
    if !valid(&line, language) || line.split_whitespace().count() > MOST_WORDS {
        return problem("Give up to 60 words and 300 characters in a supported street language.");
    }
    // Most spellings one sound away are not real words. Teach only pairs in the library.
    let words: Vec<_> = super::LIBRARY.with(|library| {
        plan(&line, language)
            .words
            .into_iter()
            .filter_map(|w| {
                let meaning = library.meaning(language, &w.meant)?;
                let (rival, other) = w.rivals.iter().find_map(|r| library.meaning(language, &r.text).map(|m| (r, m)))?;
                let shown = roman(&w.meant, language);
                Some(json!({
                    "word": w.meant, "roman": shown, "meaning": meaning,
                    "near": {"word": rival.text, "roman": roman(&rival.text, language), "meaning": other},
                    "tip": library.tip(rival.kind, "en-IN", &shown)
                }))
            })
            .collect()
    });
    output(json!({"words":words,"note":"Only known pairs are listed. No speech was checked."}), false)
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Wish {
    language: Lang,
    #[serde(default = "english")]
    app_language: Lang,
    wish: String,
}

fn english() -> Lang {
    Lang::En
}

async fn practise(args: &Value, req: &Request, env: &Env, ctx: &Context, origin: &str) -> Value {
    let Ok(Wish { language, app_language: ui, wish }) = serde_json::from_value(args.clone()) else {
        return problem("Give a wish, a street language code and optionally an app language code.");
    };
    if !valid(&wish, language) || !(ui == Lang::En || STREET.contains(&ui)) {
        return problem("Use a listed language and describe the talk in 1 to 300 characters.");
    }
    let link = format!("{origin}/play/#talk/lang={}&ui={}", code(language), code(ui));
    // No judge cookie, straight-way pass or personal key can change who pays here.
    let payer = Payer::site(address(req, env));
    // Finish settlement even if the client times out while Sarvam is working.
    let env = env.clone();
    let work = async move {
        let env = &env;
        let wish_link = || format!("{link}&wish={}", URL_SAFE_NO_PAD.encode(wish.trim()));
        let Ok(shop) = shop(env) else { return problem("Practice is unavailable. Try again later.") };
        let sarvam = shop.sarvam(env, &payer);
        let street = Street { desk: Desk::new(&sarvam, &shop.library), signer: &shop.signer };
        let Ok(scene) = street.player_of(language) else { return problem("Choose another street language.") };
        let purse = match Purse::open(env, &payer, worst_wish(0.0), 0).await {
            Ok(purse) => purse,
            Err(Failure { kind: Fail::Budget, full, .. }) => {
                let message = match full {
                    Some((Full::Ever, _)) => "The public practice budget is used up.",
                    Some((Full::You, _)) => "This address has used its practice budget for today.",
                    Some((Full::Street, _)) => "Today's public practice budget is used up.",
                    None => "The practice budget could not be checked. Try again later.",
                };
                return output(json!({"message":message,"link":wish_link()}), true);
            }
            Err(_) => return problem("Practice is busy. Try again later."),
        };
        let made = reach::prepare(&street, &shop, wish.trim(), scene, code(ui), |_, _, _, _| {}).await;
        purse.close(street.desk.spent().micros, street.desk.listens()).await;
        match made {
            Ok(Prepared::Ready(talk)) => {
                let lines: Vec<_> = talk.lines.iter().map(|l| json!({"text":l.text,"roman":l.roman,"meaning":l.meaning})).collect();
                let practice = practice_links::save(env, &shop, &talk.talk).await;
                let mut data = json!({"role":talk.role,"goal":talk.goal,"lines":lines});
                if let Some(id) = practice {
                    data["link"] = json!(format!("{link}&ready={id}"));
                } else {
                    data["link"] = json!(wish_link());
                    data["notice"] = json!("The link opens your request. Tap it to make a new set of lines.");
                }
                if talk.topic != Topic::Other {
                    data["note"] = json!("These are words to practise. They give no medical or legal advice.");
                }
                output(data, false)
            }
            Ok(Prepared::Refused(Kind::Harmful)) => {
                problem("I cannot help with a talk that could hurt someone. Ask for a safe way to solve the problem.")
            }
            Ok(Prepared::Refused(_)) => problem("Who will you speak to and what do you need to say?"),
            Err(_) => problem("The three lines are not ready. Try again later."),
        }
    }
    .boxed_local()
    .shared();
    ctx.wait_until(work.clone().map(drop));
    work.await
}
