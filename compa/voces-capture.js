class CaptureProcessor extends AudioWorkletProcessor {
  constructor(options) {
    super();
    this.frameSize = options.processorOptions?.frameSize;
    this.frame = null;
    this.offset = 0;
  }

  process(inputs) {
    const [channels] = inputs;
    const length = channels?.[0]?.length ?? 0;
    for (let index = 0; index < length; index++) {
      this.frame ??= new Float32Array(this.frameSize ?? length);
      let sum = 0;
      for (const channel of channels) sum += channel[index];
      this.frame[this.offset++] = sum / channels.length;
      if (this.offset === this.frame.length) {
        this.port.postMessage(this.frame, [this.frame.buffer]);
        this.frame = null;
        this.offset = 0;
      }
    }
    return true;
  }
}
registerProcessor('capture-processor', CaptureProcessor);
