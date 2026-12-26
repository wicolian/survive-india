use engine::Library;

#[test]
fn the_ride_and_the_next_two_reviews_have_different_lines_in_every_city() {
    let library = Library::built_in();
    for scene in &library.scenes {
        for trap in &scene.traps {
            let word = &trap.meant;
            let ride = &library.again(scene.lang, word).unwrap().text;
            let first = &library.practice(scene.lang, word, 1).unwrap().text;
            let second = &library.practice(scene.lang, word, 2).unwrap().text;
            assert!(ride != first && ride != second && first != second, "{word}");
        }
    }
}
