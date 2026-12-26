// Written by crates/ear-wasm/tests/types.rs from the Rust types. Do not edit.
import type { Lang, Listen, Mode, Plan, Probe, ProbeResult, Proof, Report, SlipKind, Verdict } from "../src/types.js";

/** Every field must be here: an optional field in types.ts that Rust does not send is a fault too. */
type Full<T> = T extends readonly (infer U)[] ? (number extends T["length"] ? Full<U>[] : T) : T extends object ? { [K in keyof T]-?: Full<T[K]> } : T;

export const langs: Record<Lang, true> = { "kn-IN": true, "hi-IN": true, "ta-IN": true, "te-IN": true, "ml-IN": true, "mr-IN": true, "bn-IN": true, "gu-IN": true, "pa-IN": true, "od-IN": true, "en-IN": true, "ne-IN": true, "kok-IN": true, "mai-IN": true, "doi-IN": true, "brx-IN": true, "sa-IN": true, "as-IN": true, "sd-IN": true, "sat-IN": true, "mni-IN": true, "ur-IN": true, "ks-IN": true };
export const modes: Record<Mode, true> = { "transcribe": true, "verbatim": true, "translit": true, "codemix": true };
export const kinds: Record<SlipKind, true> = { "retroflex": true, "length": true, "double": true, "aspiration": true, "voicing": true, "vowel": true, "nasal": true, "sibilant": true, "other": true };
export const verdicts: Record<Verdict, true> = { "ok": true, "slip": true, "unsure": true, "missing": true };
export const proofs: Record<Proof, true> = { "alone": true, "together": true };
export const plan: Full<Plan> = {
  "lang": "kn-IN",
  "meant": "ಹಳ್ಳಿ",
  "words": [
    {
      "meant": "ಹಳ್ಳಿ",
      "rivals": [
        {
          "at": [
            1
          ],
          "kind": "retroflex",
          "text": "ಹಲ್ಲಿ"
        }
      ]
    }
  ]
};
export const probes: Full<Probe>[] = [
  {
    "id": 0,
    "keyterms": [],
    "mode": "transcribe",
    "span": null,
    "times": true
  },
  {
    "id": 1,
    "keyterms": [
      "ಹಳ್ಳಿ"
    ],
    "mode": "verbatim",
    "span": [
      0.5,
      1.25
    ],
    "times": false
  }
];
export const heard: Full<ProbeResult> = {
  "id": 0,
  "text": "ಹಳ್ಳಿ",
  "words": [
    {
      "end": 1.25,
      "start": 0.5,
      "text": "ಹಳ್ಳಿ"
    }
  ]
};
export const listen: Full<Listen> = {
  "failed": true,
  "from": 0.5,
  "mode": "verbatim",
  "roman": "halli",
  "text": "ಹಲ್ಲಿ",
  "to": 1.25,
  "words": [
    0
  ],
  "wrote": [
    "ಹಲ್ಲಿ",
    null
  ]
};
export const report: Full<Report> = {
  "heard": "ಹಳ್ಳಿ",
  "lang": "kn-IN",
  "meant": "ಹಳ್ಳಿ",
  "measured": false,
  "reading": {
    "added": [
      {
        "at": 1,
        "end": 1.5,
        "start": 1.25,
        "text": "ಮತ್ತೆ"
      }
    ],
    "changed": [
      0
    ],
    "correct": 1,
    "correct_per_minute": 60,
    "in_doubt": [
      1
    ],
    "seconds": 1.0,
    "skipped": [
      2
    ]
  },
  "score": 50,
  "words": [
    {
      "aksharas": [
        {
          "end": 0.75,
          "ok": true,
          "start": 0.5,
          "text": "ಹ"
        }
      ],
      "end": 1.25,
      "heard": "ಹಲ್ಲಿ",
      "meant": "ಹಳ್ಳಿ",
      "proof": "alone",
      "slip": {
        "at": [
          1
        ],
        "kind": "retroflex",
        "rival": true
      },
      "start": 0.5,
      "verdict": "slip"
    },
    {
      "aksharas": [
        {
          "end": 0.75,
          "ok": true,
          "start": 0.5,
          "text": "ಹ"
        }
      ],
      "end": 1.25,
      "heard": "ಹಲ್ಲಿ",
      "meant": "ಹಳ್ಳಿ",
      "proof": null,
      "slip": null,
      "start": 0.5,
      "verdict": "slip"
    }
  ]
};
