// Audio never leaves this module except as a PCM WAV returned to the caller.
// RMS is dBFS, not calibrated SPL. Browser/device processing affects this measure.
export async function openMic() {
  if (!navigator.mediaDevices?.getUserMedia) {
    const err = Error("Microphone needs HTTPS or localhost.");
    err.code = "https";
    throw err;
  }
  return navigator.mediaDevices.getUserMedia({
    audio: {
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: false,
    },
    video: false,
  });
}
export function downsample(samples, fromRate, toRate = 16000) {
  if (!fromRate || fromRate <= toRate) return samples;
  const ratio = fromRate / toRate;
  const len = Math.max(1, Math.round(samples.length / ratio));
  const out = new Float32Array(len);
  for (let i = 0; i < len; i++) {
    const start = Math.floor(i * ratio);
    const end = Math.min(samples.length, Math.floor((i + 1) * ratio));
    let sum = 0;
    for (let j = start; j < end; j++) sum += samples[j];
    out[i] = end > start ? sum / (end - start) : samples[Math.min(start, samples.length - 1)] || 0;
  }
  return out;
}
const WORKLET_CODE = `class CaptureProcessor extends AudioWorkletProcessor{process(i){const c=i[0]&&i[0][0];if(c)this.port.postMessage(c.slice());return true}}registerProcessor("capture-processor",CaptureProcessor);`;
export function wav(samples, rate) {
  const b = new ArrayBuffer(44 + samples.length * 2),
    v = new DataView(b);
  const str = (o, s) =>
    [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, "RIFF");
  v.setUint32(4, 36 + samples.length * 2, true);
  str(8, "WAVE");
  str(12, "fmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  str(36, "data");
  v.setUint32(40, samples.length * 2, true);
  samples.forEach((x, i) =>
    v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, x)) * 32767, true),
  );
  return new Blob([b], { type: "audio/wav" });
}
export async function capture(
  stream,
  {
    maxSeconds = 10,
    autoStop = true,
    noise = -60,
    onLevel = () => {},
    signal,
    calibrate = false,
  } = {},
) {
  const ctx = new AudioContext();
  await ctx.resume();
  const source = ctx.createMediaStreamSource(stream);
  const mute = ctx.createGain();
  mute.gain.value = 0;
  let node = null;
  let useWorklet = false;
  if (ctx.audioWorklet && typeof AudioWorkletNode !== "undefined") {
    const url = URL.createObjectURL(new Blob([WORKLET_CODE], { type: "application/javascript" }));
    try {
      await ctx.audioWorklet.addModule(url);
      node = new AudioWorkletNode(ctx, "capture-processor");
      useWorklet = true;
    } catch {
      node = null;
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  if (!node) {
    node = ctx.createScriptProcessor(2048, 1, 1);
  }
  source.connect(node);
  node.connect(mute);
  mute.connect(ctx.destination);
  return new Promise((resolve, reject) => {
    let chunks = [],
      samples = 0,
      energy = 0,
      voicedEnergy = 0,
      voicedSamples = 0,
      first = null,
      last = 0,
      pauseStart = null,
      pauses = 0,
      ended = false;
    const finish = (abort = false) => {
      if (ended) return;
      ended = true;
      clearTimeout(timer);
      signal?.removeEventListener("abort", cancel);
      if (useWorklet) node.port.onmessage = null;
      else node.onaudioprocess = null;
      node.disconnect();
      source.disconnect();
      mute.disconnect();
      ctx.close();
      if (abort) {
        reject(new DOMException("Stopped", "AbortError"));
        return;
      }
      const all = new Float32Array(samples);
      let offset = 0;
      chunks.forEach((c) => {
        all.set(c, offset);
        offset += c.length;
      });
      const db =
        10 *
        Math.log10(
          Math.max(
            voicedSamples && !calibrate
              ? voicedEnergy / voicedSamples
              : energy / Math.max(samples, 1),
            1e-12,
          ),
        );
      const targetRate = ctx.sampleRate > 16000 ? 16000 : ctx.sampleRate;
      const pcm = downsample(all, ctx.sampleRate, 16000);
      resolve({
        blob: wav(pcm, targetRate),
        metrics: {
          db,
          noise,
          duration: samples / ctx.sampleRate,
          voiced: voicedSamples / ctx.sampleRate,
          pauses,
          first: first === null ? 0 : first,
          last,
          spoken: first !== null && last > first ? last - first : 0,
        },
      });
    };
    const cancel = () => finish(true);
    signal?.addEventListener("abort", cancel, { once: true });
    const timer = setTimeout(() => finish(), (maxSeconds + 0.25) * 1000);
    if (signal?.aborted) {
      finish(true);
      return;
    }
    const pushFrame = (a) => {
      chunks.push(a);
      samples += a.length;
      let power = 0;
      for (let i = 0; i < a.length; i++) power += a[i] * a[i];
      energy += power;
      const level = 10 * Math.log10(Math.max(power / a.length, 1e-12)),
        t = samples / ctx.sampleRate;
      onLevel(level);
      const speech = level > Math.max(noise + 6, -65);
      if (speech) {
        if (first === null) first = t;
        if (pauseStart !== null && t - pauseStart > 0.4) pauses++;
        pauseStart = null;
        last = t;
        voicedEnergy += power;
        voicedSamples += a.length;
      } else if (first !== null && pauseStart === null) pauseStart = t;
      if (t >= maxSeconds || (autoStop && first !== null && t - last >= 1.5))
        finish();
    };
    if (useWorklet) {
      node.port.onmessage = (e) => pushFrame(new Float32Array(e.data));
    } else {
      node.onaudioprocess = (e) => pushFrame(new Float32Array(e.inputBuffer.getChannelData(0)));
    }
  });
}
export function speak(text, lang, signal) {
  if (signal?.aborted) return Promise.resolve();
  return new Promise((resolve) => {
    if (!window.speechSynthesis) {
      resolve();
      return;
    }
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang;
    u.rate = 0.85;
    const voice = speechSynthesis
      .getVoices()
      .find((v) => v.lang.toLowerCase().startsWith(lang.slice(0, 2)));
    if (voice) u.voice = voice;
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      signal?.removeEventListener("abort", abort);
      resolve();
    };
    const abort = () => {
      speechSynthesis.cancel();
      finish();
    };
    const timer = setTimeout(finish, Math.max(6000, text.length * 250));
    u.onend = finish;
    u.onerror = finish;
    signal?.addEventListener("abort", abort, { once: true });
    speechSynthesis.speak(u);
  });
}
export const Recognition =
  typeof window === "undefined"
    ? null
    : window.SpeechRecognition || window.webkitSpeechRecognition;
