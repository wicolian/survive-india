//! The last instruction of the person, which the visitor has to understand by ear. It comes in pairs that ask for opposite
//! things. People wrote it: of 12 real talks the model gave one pair, and that one made no sense.
use super::{OwnTalk, Topic};
use crate::contract::{Fail, Failure, OwnResult, OwnSurprise};
use crate::desk::{code, speaks};
use crate::play::Street;
use crate::sound::Sound;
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

#[derive(Clone, Copy, Debug, Serialize, Deserialize)]
pub(super) struct Last {
    pair: usize,
    side: usize,
    #[serde(default)]
    correct: Option<usize>,
    tried: bool,
    open: bool,
}

impl<T: Transport> Street<'_, T> {
    /// After all three lines, also on a card that was kept. A doctor, the police or a lawyer gives no made-up instruction.
    pub(super) async fn surprise(&self, own: &mut OwnTalk, scene: &Scene, meaning: &str) -> Option<OwnSurprise> {
        if !own.talk.over() || !own.talk.missed().is_empty() || own.topic.shown() != Topic::Other {
            return None;
        }
        let (visitor, answer) = own.told.last()?;
        let mut state = json!({
            "person": own.plan.role, "place": own.topic.place(), "goal": own.plan.goal,
            "visitor": visitor, "answer": answer, "meaning": meaning,
        });
        // Judge each side separately. A shopkeeper fetching another size can ask you to wait, but not to go.
        let mut questions = vec![];
        for (i, end) in ENDINGS.iter().flatten().enumerate() {
            state[format!("next{i}")] = json!(end.line.get(&Lang::En)?);
            questions.push(format!(
                "At `place`, would `person` naturally say `next{i}` to this visitor immediately after their `answer`? \
                 Require a practical reason in this exchange. Reject a contradiction, a new errand or a change of time."
            ));
        }
        let scores = self.desk.prism(state, &questions, Limit::new(200, 1)).await?;
        let fit: Vec<_> = scores.iter().enumerate().filter(|(_, score)| **score >= 0.7).map(|(i, _)| i).collect();
        if fit.is_empty() {
            return None;
        }
        let mut coins = [0; 2];
        getrandom::fill(&mut coins).ok()?;
        let i = fit[usize::from(coins[0]) % fit.len()];
        let (pair, side) = (i / 2, i % 2);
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
