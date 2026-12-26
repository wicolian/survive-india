//! The mock as a server, for `wrangler dev` without a key: `sarvam-mock [port]`, 8821 when no port is given.
//!
//! It listens on this machine only. Make a clip that it can hear with `sarvam-mock say "<text>" out.wav`.

use sarvam::mock::{own_talk, speech, Mock};
use sarvam::Request;
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::{TcpListener, TcpStream};

#[tokio::main(flavor = "current_thread")]
async fn main() -> std::io::Result<()> {
    let args: Vec<String> = std::env::args().skip(1).collect();
    if let [cmd, text, file] = args.as_slice() {
        if cmd == "say" {
            return std::fs::write(file, speech(text).write());
        }
    }
    let port: u16 = args.first().and_then(|p| p.parse().ok()).unwrap_or(8821);
    let mock = Mock::default()
        .forgive("ಹಲ್ಲಿ", "ಹಳ್ಳಿ")
        .chat(|body| own_talk(body).unwrap_or_else(|| "ok".into()))
        .translation("ಹಲ್ಲಿ", "lizard")
        .translation("ಹಳ್ಳಿ", "village");
    let mock = match std::env::var_os("SARVAM_MOCK_CLIPS") {
        Some(path) => mock.with_recordings(serde_json::from_slice(&std::fs::read(path)?)?)?,
        None => mock,
    };
    let door = TcpListener::bind(("127.0.0.1", port)).await?;
    println!("mock Sarvam on http://127.0.0.1:{port}");
    loop {
        let (mut socket, _) = door.accept().await?;
        if let Some(request) = read(&mut socket).await {
            let (status, body) = mock.answer(&request);
            println!("{status} {request:?}");
            let kind = if body.starts_with(b"{") { "application/json" } else { "audio/mpeg" };
            let head = format!(
                "HTTP/1.1 {status} Mock\r\ncontent-type: {kind}\r\ncontent-length: {}\r\nconnection: close\r\n\r\n",
                body.len()
            );
            let _ = socket.write_all(head.as_bytes()).await;
            let _ = socket.write_all(&body).await;
        }
    }
}

async fn read(socket: &mut TcpStream) -> Option<Request> {
    let mut raw = Vec::new();
    let mut piece = [0; 16_384];
    let split = loop {
        if let Some(i) = raw.windows(4).position(|w| w == b"\r\n\r\n") {
            break i;
        }
        let n = socket.read(&mut piece).await.ok().filter(|n| *n > 0)?;
        raw.extend_from_slice(&piece[..n]);
    };
    let head = String::from_utf8_lossy(&raw[..split]).into_owned();
    let mut body = raw.split_off(split + 4);
    let find = |name: &str| {
        head.lines().skip(1).filter_map(|l| l.split_once(':')).find(|(n, _)| n.eq_ignore_ascii_case(name)).map(|(_, v)| v.trim().to_string())
    };
    if find("expect").is_some() {
        socket.write_all(b"HTTP/1.1 100 Continue\r\n\r\n").await.ok()?;
    }
    if find("transfer-encoding").is_some_and(|v| v.contains("chunked")) {
        body = chunked(socket, body).await?;
    } else {
        let size: usize = find("content-length")?.parse().ok()?;
        while body.len() < size {
            let n = socket.read(&mut piece).await.ok().filter(|n| *n > 0)?;
            body.extend_from_slice(&piece[..n]);
        }
    }
    let path = head.split_whitespace().nth(1)?.to_string();
    let headers = ["api-subscription-key", "content-type"].into_iter().filter_map(|n| Some((n, find(n)?))).collect();
    Some(Request { url: format!("http://mock{path}"), headers, body })
}

async fn chunked(socket: &mut TcpStream, mut raw: Vec<u8>) -> Option<Vec<u8>> {
    let mut out = Vec::new();
    let mut piece = [0; 16_384];
    loop {
        while let Some(i) = raw.windows(2).position(|w| w == b"\r\n") {
            let size = usize::from_str_radix(std::str::from_utf8(&raw[..i]).ok()?.trim(), 16).ok()?;
            if size == 0 {
                return Some(out);
            }
            if raw.len() < i + 2 + size + 2 {
                break;
            }
            out.extend_from_slice(&raw[i + 2..i + 2 + size]);
            raw.drain(..i + 2 + size + 2);
        }
        let n = socket.read(&mut piece).await.ok().filter(|n| *n > 0)?;
        raw.extend_from_slice(&piece[..n]);
    }
}
