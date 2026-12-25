//! The headers of the front door. A stranger who could name an address would have the limits of as many people as they like.

use account::door::visitor;

const CLOUDFRONT: &str = "130.176.1.1";

/// Who the visitor is, for a Worker with this secret and a request with these two headers.
fn who(ours: Option<&str>, secret: Option<&str>, ip: Option<&str>) -> String {
    visitor(ours, |name| match name {
        "x-front-door-secret" => secret.map(String::from),
        "x-visitor-ip" => ip.map(String::from),
        "cf-connecting-ip" => Some(CLOUDFRONT.into()),
        _ => None,
    })
}

#[test]
fn only_the_right_secret_names_the_visitor() {
    for ip in ["203.0.113.7", "2001:db8:1:2::5"] {
        assert_eq!(who(Some("open sesame"), Some("open sesame"), Some(ip)), ip);
    }
    for (why, ours, secret, ip) in [
        ("a wrong secret", Some("open sesame"), Some("open sesamf"), Some("203.0.113.7")),
        ("the start of the secret", Some("open sesame"), Some("open"), Some("203.0.113.7")),
        ("an empty secret", Some("open sesame"), Some(""), Some("203.0.113.7")),
        ("no secret", Some("open sesame"), None, Some("203.0.113.7")),
        ("a Worker without a secret", None, Some("open sesame"), Some("203.0.113.7")),
        ("a Worker without a secret, and an empty header", None, Some(""), Some("203.0.113.7")),
        ("a Worker with an empty secret, and an empty header", Some(""), Some(""), Some("203.0.113.7")),
        ("the right secret and no visitor", Some("open sesame"), Some("open sesame"), None),
        ("the right secret and no address", Some("open sesame"), Some("open sesame"), Some("203.0.113.7, 198.51.100.1")),
    ] {
        assert_eq!(who(ours, secret, ip), CLOUDFRONT, "{why}");
    }
}
