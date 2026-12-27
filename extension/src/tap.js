// Passes a voice on in pieces of 100 ms.
class Tap extends AudioWorkletProcessor {
  constructor() { super(); this.piece = new Float32Array(1600); this.filled = 0; }

  process([[input]]) {
    const samples = input || new Float32Array(128); // nothing connected is silence, so that time goes on
    for (let i = 0; i < samples.length; i += 1) {
      this.piece[this.filled] = samples[i];
      this.filled += 1;
      if (this.filled === this.piece.length) { this.port.postMessage(this.piece); this.piece = new Float32Array(1600); this.filled = 0; }
    }
    return true;
  }
}
registerProcessor('tap', Tap);
