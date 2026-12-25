//! The site has one home. A page that somebody opens on another address of the Worker goes there. The API works on both.

/// Where this page lives now. `None`: it stays. `home` is like `https://survive.kelashik.in`, and `url` is the whole address
/// of the request.
pub fn moved(home: &str, url: &str) -> Option<String> {
    let home = home.trim_end_matches('/');
    let (here, rest) = url.split_at(url.find("://")? + 3 + url.split_once("://")?.1.find('/')?);
    let path = rest.split('?').next()?;
    let api = ["/api", "/v1"].iter().any(|a| path.strip_prefix(a).is_some_and(|p| p.is_empty() || p.starts_with('/')));
    let file = path.rsplit('/').next()?.contains('.');
    (!home.is_empty() && here != home && !api && !file).then(|| format!("{home}{rest}"))
}
