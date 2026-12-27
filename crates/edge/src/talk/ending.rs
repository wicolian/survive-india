//! The last instruction of the person, which the visitor has to understand by ear. It comes in pairs that ask for opposite
//! things. People wrote it: of 12 real talks the model gave one pair, and that one made no sense.
use super::{OwnTalk, Topic};
use crate::contract::{Fail, Failure, OwnResult, OwnSurprise};
use crate::desk::{code, speaks};
use crate::play::Street;
use crate::sound::Sound;
use engine::talk::parrots;
use engine::{Moment, Scene};
use sarvam::{Limit, Transport};
use serde::{Deserialize, Serialize};
use serde_json::json;
use std::collections::HashMap;
use std::sync::LazyLock;
use strict_ear::Lang;

type Words = HashMap<Lang, String>;

#[derive(Deserialize)]
struct Ending {
    line: Words,
    action: Words,
    /// What happens to a visitor who did the other thing.
    miss: Words,
}

static ENDINGS: LazyLock<Vec<[Ending; 2]>> = LazyLock::new(|| serde_json::from_str(include_str!("endings.json")).expect("our own file"));

// One question per pair, in endings.json order. Append only: saved cards use the pair number.
const SITUATIONS: [&str; 11] = [
    "Is there a reason to follow up this evening? No if a different day is agreed.",
    "Is the person doing something for the visitor right now, while the visitor is still here?",
    "Is the garment available for the visitor to try on now? No if still looking, already tried, told to take it away or already asked to try it on.",
    "Does the person still need to see a physical problem, with no photo or video already sent?",
    "Is the visitor able and willing to use the phone for follow-up? No for a broken phone, refusal or request to stop calling.",
    "Is handling the bill still an option? No if already put away, kept or handed over.",
    "Has the visitor already received the garment so they can check the label on it?",
    "Does the visitor need to wait now, with no previous instruction to wait or go?",
    "Could this arrangement benefit from a written reminder, with no message sent yet?",
    "Is there plumbing work for the visitor to check once it is done?",
    "Is the visitor changing plans, taking leave or missing school or work? No for repairs or purchases.",
];

#[derive(Clone, Copy, Debug, Serialize, Deserialize)]
pub(super) struct Last {
    pair: usize,
    side: usize,
    #[serde(default)]
    correct: Option<usize>,
    tried: bool,
    open: bool,
}

fn already_said(instruction: &str, text: &str) -> bool {
    // A different number can hide the same request. Also check for half a line in consecutive words.
    let words = instruction.split_whitespace().collect::<Vec<_>>();
    let span = words.len().div_ceil(2).max(2);
    parrots(instruction, text) || words.windows(span).any(|part| text.contains(part.join(" ").trim_end_matches(['.', '।', '?'])))
}

impl<T: Transport> Street<'_, T> {
    /// After all three lines, also on a card that was kept. A doctor, the police or a lawyer gives no made-up instruction.
    pub(super) async fn surprise(&self, own: &mut OwnTalk, scene: &Scene) -> Option<OwnSurprise> {
        if !own.talk.over() || !own.talk.missed().is_empty() || own.topic.shown() != Topic::Other {
            return None;
        }
        let ((visitor, answer), before) = own.told.split_last()?;
        let earlier = before.iter().flat_map(|(said, reply)| [said.as_str(), reply.as_str()]).collect::<Vec<_>>().join(" / ");
        let mut state = json!({
            "a_person": own.plan.role, "b_place": own.topic.place(), "c_goal": own.plan.goal,
            "d_earlier": earlier, "e_visitor": visitor, "f_answer": answer,
        });
        // Ask about all 22 possible lines and their 11 situations in one call.
        // A line can sound natural even after the visitor has already put the bill away.
        let mut questions = vec![];
        for (i, end) in ENDINGS.iter().flatten().enumerate() {
            state[format!("next{i:02}")] = json!(end.line.get(&Lang::En)?);
            questions.push(format!(
                "Could `a_person` naturally add `next{i:02}` immediately after `f_answer` at `b_place`? It must help with `c_goal`, \
                 never repeat something said or done in this conversation or contradict the plan."
            ));
        }
        questions.extend(SITUATIONS.map(String::from));
        questions.push("Is `f_answer` free of any farewell or instruction to leave? No for goodbye, have a nice day or take this away.".into());
        let scores = self.desk.prism(state, &questions, Limit::new(290, 1)).await?;
        let (&still_talking, scores) = scores.split_last()?;
        if still_talking < 0.5 {
            return None;
        }
        let (lines, situations) = scores.split_at_checked(2 * ENDINGS.len())?;
        // A visitor may switch to English even in a talk in another language.
        let english = own.told.iter().any(|(a, b)| a.chars().chain(b.chars()).any(|c| c.is_ascii_alphabetic()));
        let mut fit = vec![];
        let mut best = 0.0_f64;
        for (pair, (&situation, both)) in situations.iter().zip(ENDINGS.iter()).enumerate() {
            if situation < 0.6 || lines[2 * pair].max(lines[2 * pair + 1]) < 0.7 {
                continue;
            }
            // A seller already said “try it on” in a longer answer. Neither side of that pair is a new choice.
            let said = |line: &str| own.told.iter().any(|(a, b)| already_said(line, a) || already_said(line, b));
            if both.iter().any(|end| {
                end.line.get(&scene.lang).is_some_and(|line| said(line)) || english && end.line.get(&Lang::En).is_some_and(|line| said(line))
            }) {
                continue;
            }
            for side in 0..2 {
                let score = lines[2 * pair + side];
                if score >= 0.7 {
                    best = best.max(score);
                    fit.push((pair, side, score));
                }
            }
        }
        // Randomize among close choices. A weak match must not displace a much better one.
        fit.retain(|(_, _, score)| *score >= best - 0.1);
        if fit.is_empty() {
            return None;
        }
        let mut coins = [0; 2];
        getrandom::fill(&mut coins).ok()?;
        let (pair, side, _) = fit[usize::from(coins[0]) % fit.len()];
        let (both, ui) = (&ENDINGS[pair], speaks(&own.ui).unwrap_or(Lang::En));
        let sound = Sound::acted(both[side].line.get(&scene.lang)?, code(scene.lang), &scene.npc.voice, Moment::Talk, false);
        let [a, b] = both.each_ref().map(|e| e.action.get(&ui).cloned());
        // Even when only one instruction fits, its button must not always be on the same side.
        let reversed = coins[1] & 1 == 1;
        let actions = if reversed { [b?, a?] } else { [a?, b?] };
        let correct = Some(if reversed { 1 - side } else { side });
        let out = OwnSurprise { audio: self.signer.listening(&sound)?, actions };
        own.ending = Some(Last { pair, side, correct, tried: false, open: true });
        Some(out)
    }
}

impl OwnTalk {
    /// No listen, score or model answer. A miss leaves one more choice.
    pub fn choose(&mut self, action: usize) -> Result<OwnResult, Failure> {
        if action > 1 {
            return Err(Fail::Input.into());
        }
        let ui = speaks(&self.ui).unwrap_or(Lang::En);
        let last = self.ending.as_mut().filter(|l| l.open).ok_or(Fail::Gone)?;
        let end = ENDINGS.get(last.pair).ok_or(Fail::Gone)?.get(last.side).ok_or(Fail::Gone)?;
        // Old cards had fixed button order. Their third pair was retired, so never grade it as the new one.
        if last.correct.is_none() && last.pair == 2 {
            return Err(Fail::Gone.into());
        }
        let right = last.correct.unwrap_or(last.side) == action;
        last.open = !right && !last.tried;
        last.tried = true;
        let say = |words: &Words| words.get(&ui).cloned().unwrap_or_default();
        Ok(OwnResult { right, meaning: say(&end.line), consequence: (!right).then(|| say(&end.miss)), retry: None })
    }

    pub fn can_choose(&self) -> bool {
        self.ending.is_some_and(|last| last.open)
    }
}

#[cfg(test)]
mod tests {
    use super::already_said;

    #[test]
    fn a_shopkeeper_who_asked_for_one_minute_must_not_ask_for_two() {
        let wait = "यहीं दो मिनट रुकिए।";
        assert!(already_said(wait, "बदल दूँ? हाँ, एक मिनट रुकिए।"));
        assert!(!already_said(wait, "जी, मैं अभी बड़ा साइज़ निकालता हूँ।"));
    }
}
