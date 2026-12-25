//! Reads every content file and says what is wrong with it: `cargo run -q -p engine --example check-content`

fn main() {
    let lib = engine::Library::built_in();
    for s in &lib.scenes {
        println!("good: {} ({} hints, {} traps)", s.id, s.hints.len(), s.traps.len());
    }
    for p in &lib.problems {
        println!("BAD:  {p}");
    }
    if lib.scenes.is_empty() {
        println!("There is no scene that can be played.");
    }
    std::process::exit((!lib.problems.is_empty()) as i32);
}
