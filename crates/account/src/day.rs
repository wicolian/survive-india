//! Days in India. A streak and a daily limit turn over at midnight there.

const DAY: i64 = 86_400_000;
/// India is 5 hours and 30 minutes ahead, all year.
const AHEAD: i64 = 19_800_000;

/// The day in India, counted from 1970.
pub fn day(now_ms: i64) -> i64 {
    (now_ms + AHEAD).div_euclid(DAY)
}

pub fn midnight(now_ms: i64) -> i64 {
    day(now_ms) * DAY - AHEAD
}

/// Seconds until the next day begins there.
pub fn seconds_left(now_ms: i64) -> i64 {
    ((day(now_ms) + 1) * DAY - AHEAD - now_ms) / 1000 + 1
}

/// 2026-12-25. The method is Howard Hinnant's "civil from days".
pub fn write(day: i64) -> String {
    let z = day + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z.rem_euclid(146_097);
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let y = yoe + era * 400 + i64::from(m <= 2);
    format!("{y:04}-{m:02}-{d:02}")
}

/// The run of days that is alive now, and the longest one. `days`: the newest first, no day twice.
pub fn streak(days: &[i64], today: i64) -> (i64, i64) {
    let (mut now, mut best, mut run) = (0, 0, 0);
    for (i, d) in days.iter().enumerate() {
        run = if i > 0 && days[i - 1] == d + 1 { run + 1 } else { 1 };
        best = best.max(run);
        // Yesterday still counts: today is not over.
        if days[0] >= today - 1 && days[0] - d == i as i64 {
            now = run;
        }
    }
    (now, best)
}
