//! Pages go to the home of the site. Files and the API stay on every address: other people's code calls /v1/ear there.

use edge::home::moved;

const OLD: &str = "https://survive-india.kelashik.workers.dev";
const HOME: &str = "https://survive.kelashik.in";

#[test]
fn a_page_goes_home_with_its_path_and_its_question() {
    for path in ["/", "/play/", "/play", "/play/?city=chennai&next=/a.b", "/docs/", "/docs/cookbook/reading/", "/account/", "//elsewhere.example/"] {
        assert_eq!(moved(HOME, &format!("{OLD}{path}")).as_deref(), Some(format!("{HOME}{path}").as_str()));
    }
    assert_eq!(moved("https://survive.kelashik.in/", &format!("{OLD}/play/")).as_deref(), Some("https://survive.kelashik.in/play/"));
}

#[test]
fn the_api_and_files_never_move_and_a_page_at_home_stays() {
    for path in ["/v1/ear", "/v1/phrases?ui=hi-IN", "/api/scenes", "/api/audio/abc", "/assets/index-1.js", "/samples/a.wasm", "/share.jpg", "/share.jpg?v=2"] {
        assert_eq!(moved(HOME, &format!("{OLD}{path}")), None, "{path}");
    }
    assert_eq!(moved(HOME, &format!("{HOME}/play/")), None, "it would go round for ever");
    assert_eq!(moved("", &format!("{OLD}/play/")), None, "no home, no change");
}
