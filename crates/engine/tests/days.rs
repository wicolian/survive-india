use engine::{first_price, lowest_price, Act, Day, Game, Library, Place, Said, Tone};

fn line(act: Act) -> Said {
    Said {
        act,
        place: if act == Act::Want {
            Place::Right
        } else {
            Place::None
        },
        offer: None,
        doubt: false,
    }
}

#[test]
fn five_different_days_and_safe_prices_for_every_scene_and_history() {
    fn visit(library: &Library, recent: &mut Vec<Day>) {
        let mut choices = vec![];
        for salt in 0..5 {
            let day = Day::choose(&salt.to_string(), recent).unwrap();
            assert!(!recent.contains(&day));
            if choices.contains(&day) {
                continue;
            }
            choices.push(day);
            for scene in &library.scenes {
                for local in 0..=100 {
                    let floor = lowest_price(scene.money, local);
                    let (mut game, _) = Game::start_on(scene, Some(day));
                    game.local = local;
                    game.step(scene, &line(Act::Want), None);
                    let normal = first_price(scene.money, local);
                    match day {
                        Day::Rain => {
                            assert_eq!(game.asked, (normal + 10).min(scene.money.outsider))
                        }
                        Day::Cricket => assert_eq!(game.asked, (normal - 10).max(floor)),
                        _ => assert_eq!(game.asked, normal),
                    }
                    for (act, tone) in [
                        (Act::Other, Tone::Angry),
                        (Act::Other, Tone::Sorry),
                        (Act::Less, Tone::Polite),
                        (Act::No, Tone::Plain),
                        (Act::Leave, Tone::Plain),
                        (Act::Yes, Tone::Plain),
                    ] {
                        game.step_spoken(scene, &line(act), None, tone, tone == Tone::Polite);
                        assert!((floor..=scene.money.outsider).contains(&game.asked));
                        assert_eq!(game.asked % 10, 0);
                        if game.over() {
                            break;
                        }
                    }
                }
            }
            if recent.len() < 4 {
                recent.push(day);
                visit(library, recent);
                recent.pop();
            }
        }
        assert_eq!(choices.len(), 5 - recent.len());
    }
    let library = Library::built_in();
    assert_eq!(library.scenes.len(), 12);
    visit(&library, &mut vec![]);
    assert!(Day::choose("ride", &[Day::Rain, Day::Rain]).is_none());
    assert!(Day::choose("ride", &Day::ALL).is_none());
}

#[test]
fn manju_changes_his_counter_offer_and_how_long_he_waits() {
    let library = Library::built_in();
    let scene = library.scene("bengaluru-auto").unwrap();
    let quote = |day| {
        let (mut g, _) = Game::start_on(scene, day);
        g.step(scene, &line(Act::Want), None);
        g
    };
    let counter = |day, tone| {
        let mut g = quote(day);
        g.step_in_tone(scene, &line(Act::Less), None, tone);
        g.asked
    };
    assert_eq!(
        counter(Some(Day::First), Tone::Plain) + 10,
        counter(None, Tone::Plain)
    );
    assert_eq!(
        counter(Some(Day::Queue), Tone::Polite) + 10,
        counter(None, Tone::Polite)
    );
    let mut home = quote(Some(Day::Home));
    let asked = home.asked;
    for _ in 0..2 {
        home.step_spoken(scene, &line(Act::Other), None, Tone::Plain, true);
        assert_eq!(home.asked, asked - 10);
    }
    for (day, tries) in [(Day::Queue, 2), (Day::Cricket, 4)] {
        let mut g = quote(Some(day));
        for at in 1..=tries {
            g.step(
                scene,
                &Said {
                    offer: Some(10),
                    ..line(Act::Offer)
                },
                None,
            );
            assert_eq!(g.over(), at == tries);
        }
    }
}

/// The last ride before home: a kind request brings the price down, and the joke about a wrong word in it is not lost.
#[test]
fn on_the_way_home_a_wrong_word_in_the_bid_keeps_its_joke_and_the_bid_counts() {
    let library = Library::built_in();
    let scene = library.scene("bengaluru-auto").unwrap();
    let (mut game, _) = Game::start_on(scene, Some(Day::Home));
    game.step(scene, &line(Act::Want), None);
    let asked = game.asked;
    let report = serde_json::from_value(serde_json::json!({"lang": "kn-IN", "meant": "ಅಣ್ಣ, ನೂರ ಅರವತ್ತು ರೂಪಾಯಿಗೆ ಬರ್ತೀರಾ?", "heard": "", "score": 0, "words": [
        {"meant": "ಅಣ್ಣ", "heard": "ಅನ್ನ", "verdict": "slip", "start": 0.0, "end": 0.0, "slip": {"kind": "retroflex", "at": [1], "rival": true}, "aksharas": []},
        {"meant": "ಅರವತ್ತು", "heard": "ಅರವತ್ತು", "verdict": "ok", "start": 0.0, "end": 0.0, "aksharas": []},
    ]})).unwrap();
    let bid = Said { offer: Some(160), ..line(Act::Offer) };
    let turn = game.step_spoken(scene, &bid, Some(&report), Tone::Polite, true);
    assert_eq!(scene.traps[turn.trap.expect("the joke")].meant, "ಅಣ್ಣ");
    assert!(game.asked < asked && turn.price == Some(game.asked), "{turn:?}");
}
