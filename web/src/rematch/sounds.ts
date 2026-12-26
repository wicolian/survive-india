import { createRecorder, MicError, type Clip } from "../audio/recorder";
import { createSpeaker } from "../audio/speaker";
import { pushLevel } from "../stage/level";
import type { EndpointOptions } from "../audio/endpoint";

export const speaker = createSpeaker();
export const recorder = createRecorder();

/** One recording. null: nobody spoke, or it was cancelled. */
export async function record(endpoint: EndpointOptions, onOpen: () => void): Promise<Clip | null> {
  speaker.stop();
  try {
    const clip = await recorder.record({ endpoint, onOpen, onLevel: pushLevel });
    return clip.spoke ? clip : null;
  } catch (e) {
    if (e instanceof MicError) throw e;
    return null;
  }
}

/** Opens the microphone for a moment, so that a phone asks for it before anything counts. */
export async function tryMic(): Promise<void> {
  if (!navigator.mediaDevices?.getUserMedia) throw new MicError("unsupported");
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    for (const track of stream.getTracks()) track.stop();
  } catch (e) {
    const name = e instanceof DOMException ? e.name : "";
    throw new MicError(name === "NotAllowedError" || name === "SecurityError" ? "denied" : name === "NotFoundError" ? "nomic" : "micbusy");
  }
}
