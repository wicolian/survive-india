//! The way to mount the crate, as in `crates/edge`, with a stand-in for the ear: it "costs" 0.25 rupees and hears nothing.

use account::worker as desk;
use worker::*;

const WORST: u64 = 1_000_000;

#[event(fetch)]
async fn fetch(req: Request, env: Env, _: Context) -> Result<Response> {
    let path = req.path();
    if desk::is_mine(&path) {
        return desk::answer(req, &env).await;
    }
    if path == "/v1/ear" && req.method() == Method::Post {
        let pass = match desk::open_ear(&req, &env, WORST).await {
            Ok(pass) => pass,
            Err(refusal) => return desk::refuse(&refusal),
        };
        let who = pass.as_ref().map(|p| p.who());
        if let Some(pass) = pass {
            pass.close(3.5, 250_000).await;
        }
        return Response::ok(who.unwrap_or_else(|| "no key".into()));
    }
    env.assets("ASSETS")?.fetch_request(req).await
}
