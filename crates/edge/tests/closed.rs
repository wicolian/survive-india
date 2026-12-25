//! What the API says when there is no money. "Come back tomorrow" is a lie when the total is spent.

use edge::budget::Full;
use edge::contract::{Fail, Failure};
use engine::Library;

#[test]
fn a_limit_of_the_day_names_the_time_and_a_spent_total_does_not() {
    let library = Library::built_in();
    for ui in ["en-IN", "hi-IN", "kn-IN", "ta-IN", "te-IN", "ml-IN", "mr-IN", "bn-IN", "gu-IN", "pa-IN", "od-IN"] {
        let body = |whose| Failure { full: Some((whose, 3600)), ..Fail::Budget.into() }.body(&library, ui);
        for (whose, name) in [(Full::Street, "street"), (Full::You, "you")] {
            let b = body(whose);
            assert_eq!((&b["error"], &b["reason"], &b["full"], &b["retryAfter"]), (&"budget".into(), &"closed".into(), &name.into(), &3600.into()));
        }
        let over = body(Full::Ever);
        assert_eq!((&over["error"], &over["reason"], &over["full"], over.get("retryAfter")), (&"budget".into(), &"used_up".into(), &"ever".into(), None));
        assert!(over["message"].as_str().is_some_and(|m| !m.is_empty() && m != body(Full::Street)["message"]), "{ui}");
    }
    let empty_wallet = Failure::from(sarvam::Error::NoCredit).body(&library, "en-IN");
    assert_eq!((&empty_wallet["reason"], empty_wallet.get("retryAfter")), (&"used_up".into(), None), "midnight does not fill our wallet");
}
