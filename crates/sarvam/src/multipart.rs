//! multipart/form-data. The boundary comes from the content, so the same form always gives the same bytes and an answer
//! cache can use them as a key.

pub struct Form {
    parts: Vec<(String, Vec<u8>)>,
}

impl Form {
    pub fn new() -> Form {
        Form { parts: Vec::new() }
    }

    pub fn text(mut self, name: &str, value: impl Into<String>) -> Form {
        self.parts.push((format!("Content-Disposition: form-data; name=\"{name}\""), value.into().into_bytes()));
        self
    }

    pub fn wav(mut self, name: &str, bytes: Vec<u8>) -> Form {
        let head = format!("Content-Disposition: form-data; name=\"{name}\"; filename=\"{name}.wav\"\r\nContent-Type: audio/wav");
        self.parts.push((head, bytes));
        self
    }

    /// The content type and the body.
    pub fn finish(self) -> (String, Vec<u8>) {
        let mut hash = 0xcbf2_9ce4_8422_2325_u64;
        for b in self.parts.iter().flat_map(|(h, v)| h.bytes().chain(v.iter().copied())) {
            hash = (hash ^ b as u64).wrapping_mul(0x0100_0000_01b3);
        }
        let mut boundary = format!("strict-{hash:016x}");
        while self.parts.iter().any(|(_, v)| v.windows(boundary.len()).any(|w| w == boundary.as_bytes())) {
            boundary.push('x');
        }
        let mut body = Vec::with_capacity(self.parts.iter().map(|(h, v)| h.len() + v.len() + 48).sum());
        for (head, value) in &self.parts {
            body.extend_from_slice(format!("--{boundary}\r\n{head}\r\n\r\n").as_bytes());
            body.extend_from_slice(value);
            body.extend_from_slice(b"\r\n");
        }
        body.extend_from_slice(format!("--{boundary}--\r\n").as_bytes());
        (format!("multipart/form-data; boundary={boundary}"), body)
    }
}
