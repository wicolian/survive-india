//! The ear for a runtime that is not JavaScript: three exports and no imports.
//!
//! 1. `ear_alloc(size)` gives the address of `size` bytes. Write the call there, as JSON text:
//!    `["plan", "the line", "kn-IN"]`, with the name of a function of this crate and its arguments, all as text.
//! 2. `ear_call(address, size)` runs it. The call is freed. The answer is one 64-bit number: address << 32 | size.
//! 3. Read the answer: `{"ok": "..."}` or `{"error": "..."}`. Then free it with `ear_free(address, size)`.

use serde_json::json;

fn run(call: &[u8]) -> Result<String, String> {
    let call: Vec<String> = serde_json::from_slice(call).map_err(|e| format!("the call: {e}"))?;
    let call: Vec<&str> = call.iter().map(String::as_str).collect();
    match call[..] {
        ["plan", meant, code] => crate::plan(meant, code),
        ["next", plan, heard] => crate::next(plan, heard),
        ["report", plan, heard] => crate::report(plan, heard),
        ["listens", plan, heard, seconds] => crate::listens(plan, heard, crate::read("seconds", seconds)?),
        ["plain_words", plan, heard] => crate::plain_words(plan, heard),
        ["rivals", word, code] => crate::rivals(word, code),
        ["aksharas", text, code] => crate::aksharas(text, code),
        ["roman", text, code] => crate::roman(text, code),
        _ => Err(format!("no function \"{}\" with {} arguments", call.first().unwrap_or(&""), call.len().saturating_sub(1))),
    }
}

#[no_mangle]
pub extern "C" fn ear_alloc(size: usize) -> *mut u8 {
    Box::into_raw(vec![0u8; size].into_boxed_slice()) as *mut u8
}

/// # Safety
/// `at` must come from `ear_alloc(size)` or from an answer of `ear_call`, and must not be freed before.
#[no_mangle]
pub unsafe extern "C" fn ear_free(at: *mut u8, size: usize) {
    drop(Box::from_raw(std::ptr::slice_from_raw_parts_mut(at, size)));
}

/// # Safety
/// `at` must come from `ear_alloc(size)`. This call frees it.
#[no_mangle]
pub unsafe extern "C" fn ear_call(at: *mut u8, size: usize) -> u64 {
    let call = Box::from_raw(std::ptr::slice_from_raw_parts_mut(at, size));
    let answer = match run(&call) {
        Ok(text) => json!({ "ok": text }),
        Err(text) => json!({ "error": text }),
    };
    let answer = answer.to_string().into_bytes().into_boxed_slice();
    let size = answer.len() as u64;
    (Box::into_raw(answer) as *mut u8 as usize as u64) << 32 | size
}
