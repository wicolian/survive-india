use futures_util::{Stream, StreamExt};
use std::future::Future;
use std::pin::Pin;

/// A POST. Sarvam needs nothing else from us.
#[derive(Clone, PartialEq)]
pub struct Request {
    pub url: String,
    pub headers: Vec<(&'static str, String)>,
    pub body: Vec<u8>,
}

/// Headers hold the key, so they are never printed.
impl std::fmt::Debug for Request {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "POST {} ({} bytes)", self.url, self.body.len())
    }
}

impl Request {
    pub fn header(&self, name: &str) -> Option<&str> {
        self.headers.iter().find(|(n, _)| n.eq_ignore_ascii_case(name)).map(|(_, v)| v.as_str())
    }
}

pub type Bytes = Pin<Box<dyn Stream<Item = Result<Vec<u8>, NetError>>>>;

pub struct Response {
    pub status: u16,
    /// Seconds, from the `retry-after` header.
    pub retry_after: Option<f32>,
    pub body: Bytes,
}

impl Response {
    pub fn whole(status: u16, body: impl Into<Vec<u8>>) -> Response {
        let body = body.into();
        Response { status, retry_after: None, body: Box::pin(futures_util::stream::iter([Ok(body)])) }
    }

    pub async fn read(mut self) -> Result<Vec<u8>, NetError> {
        let mut all = Vec::new();
        while let Some(piece) = self.body.next().await {
            all.append(&mut piece?);
        }
        Ok(all)
    }
}

/// The request did not get an answer.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct NetError(pub String);

/// Carries bytes and tells the time. Dropping the future of `send` must stop the request.
#[allow(async_fn_in_trait)] // Workers run on one thread, so the futures are not `Send` on purpose.
pub trait Transport {
    async fn send(&self, request: Request) -> Result<Response, NetError>;
    fn sleep(&self, ms: u32) -> impl Future<Output = ()> + 'static;
    fn now_ms(&self) -> u64;
}

impl<T: Transport> Transport for &T {
    async fn send(&self, request: Request) -> Result<Response, NetError> {
        (**self).send(request).await
    }
    fn sleep(&self, ms: u32) -> impl Future<Output = ()> + 'static {
        (**self).sleep(ms)
    }
    fn now_ms(&self) -> u64 {
        (**self).now_ms()
    }
}

impl<T: Transport> Transport for std::rc::Rc<T> {
    async fn send(&self, request: Request) -> Result<Response, NetError> {
        (**self).send(request).await
    }
    fn sleep(&self, ms: u32) -> impl Future<Output = ()> + 'static {
        (**self).sleep(ms)
    }
    fn now_ms(&self) -> u64 {
        (**self).now_ms()
    }
}
