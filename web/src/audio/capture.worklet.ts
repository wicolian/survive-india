// Runs on the audio thread. It only hands blocks of samples to the page.
interface Port {
  readonly port: MessagePort;
}
declare const AudioWorkletProcessor: { prototype: Port; new (): Port };
declare function registerProcessor(name: string, ctor: new () => Port): void;

const BLOCK = 1024;

class Capture extends AudioWorkletProcessor {
  private block = new Float32Array(BLOCK);
  private at = 0;

  process(inputs: Float32Array[][]): boolean {
    const input = inputs[0]?.[0];
    if (!input) return true;
    for (let i = 0; i < input.length; i++) {
      this.block[this.at++] = input[i]!;
      if (this.at === BLOCK) {
        this.port.postMessage(this.block, [this.block.buffer]);
        this.block = new Float32Array(BLOCK);
        this.at = 0;
      }
    }
    return true;
  }
}

registerProcessor("capture", Capture);

export {};
