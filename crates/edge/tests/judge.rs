//! The judge link. A stranger who could make its cookie would take the money that is kept for the judges.

use edge::judge::{is_judge, ticket};

const CODE: &str = "0123456789abcdef0123456789abcdef";
const NOW: u64 = 1_800_000_000_000;
const DAY: u64 = 86_400_000;

/// What a browser sends back for a `Set-Cookie` line.
fn sent(line: &str) -> String {
    format!("theme=dark; {}; other=1", line.split(';').next().unwrap())
}

#[test]
fn the_right_code_gives_a_cookie_that_works_until_the_code_changes_or_it_is_old() {
    let line = ticket(Some(CODE), CODE, NOW).unwrap();
    for part in ["; Path=/", "; Secure", "; HttpOnly", "; SameSite=Strict"] {
        assert!(line.contains(part), "{part}");
    }
    assert!(!line.contains(CODE), "the cookie must not tell the code");
    let cookies = sent(&line);
    assert!(is_judge(Some(CODE), Some(&cookies), NOW + 30 * DAY));
    assert!(!is_judge(Some(CODE), Some(&cookies), NOW + 61 * DAY));
    assert!(!is_judge(Some("fedcba9876543210fedcba9876543210"), Some(&cookies), NOW), "a new code ends the old cookies");
    assert!(!is_judge(None, Some(&cookies), NOW), "no code, no judges");
}

#[test]
fn nobody_else_is_a_judge() {
    for (why, ours, code) in [
        ("a wrong code", Some(CODE), "0123456789abcdef0123456789abcdee"),
        ("the start of the code", Some(CODE), "0123456789abcdef"),
        ("an empty code", Some(CODE), ""),
        ("a Worker without a code", None, ""),
        ("a Worker with an empty code", Some(""), ""),
        ("a Worker with a code that is easy to guess", Some("judge"), "judge"),
    ] {
        assert_eq!(ticket(ours, code, NOW), None, "{why}");
    }
    let made_up = sent(&ticket(Some("a code of a stranger"), "a code of a stranger", NOW).unwrap());
    for cookies in [None, Some(""), Some("__Host-judge="), Some("__Host-judge=true"), Some(made_up.as_str())] {
        assert!(!is_judge(Some(CODE), cookies, NOW), "{cookies:?}");
    }
}
