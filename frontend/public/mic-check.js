// This local check reads microphone energy for ten seconds. It never creates a recording.
(() => {
  const button = document.getElementById("micTest");
  const status = document.getElementById("micStatus");
  const dial = document.querySelector(".dial-panel .voice-dial");
  let generation = 0, active = false, stream, context, frame, timer;
  function stop(message) {
    generation++;
    active = false;
    cancelAnimationFrame(frame);
    clearTimeout(timer);
    stream?.getTracks().forEach(track => track.stop());
    stream = undefined;
    if (context && context.state !== "closed") context.close().catch(() => {});
    context = undefined;
    dial.classList.remove("is-live");
    dial.style.removeProperty("--swell");
    dial.style.removeProperty("--arc");
    button.setAttribute("aria-pressed", "false");
    button.querySelector("span").textContent = "Try the microphone";
    status.textContent = message;
  }
  button.addEventListener("click", async () => {
    if (active) { stop("Microphone check stopped."); return; }
    if (!navigator.mediaDevices?.getUserMedia || !window.AudioContext) {
      status.textContent = "Open the local app in a browser with microphone access.";
      return;
    }
    active = true;
    const run = ++generation;
    button.setAttribute("aria-pressed","true");
    button.querySelector("span").textContent = "Cancel check";
    status.textContent = "Allow microphone access to see your voice.";
    try {
      context = new AudioContext();
      await context.resume();
      if (generation !== run) return;
      const input = await navigator.mediaDevices.getUserMedia({audio:true});
      if (generation !== run) { input.getTracks().forEach(track => track.stop()); return; }
      stream = input;
      const analyser = context.createAnalyser();
      analyser.fftSize = 1024;
      context.createMediaStreamSource(stream).connect(analyser);
      const samples = new Float32Array(analyser.fftSize);
      dial.classList.add("is-live");
      button.querySelector("span").textContent = "Stop check";
      status.textContent = "Listening on this device for 10 seconds.";
      let smooth = 0;
      function draw() {
        if (generation !== run) return;
        analyser.getFloatTimeDomainData(samples);
        let energy = 0;
        for (const sample of samples) energy += sample * sample;
        const db = 10 * Math.log10(Math.max(1e-12, energy / samples.length));
        smooth = .72 * smooth + .28 * Math.max(0,Math.min(1,(db + 65) / 50));
        dial.style.setProperty("--swell", (1 + smooth * .105).toFixed(3));
        dial.style.setProperty("--arc", (smooth * 360).toFixed(1) + "deg");
        frame = requestAnimationFrame(draw);
      }
      draw();
      timer = setTimeout(() => stop("Check complete. No audio was saved."), 10000);
      stream.getAudioTracks()[0].addEventListener("ended", () => {
        if (generation === run) stop("Microphone disconnected.");
      });
    } catch (error) {
      if (generation === run) stop(error.name === "NotAllowedError" ? "Allow microphone access in your browser to try again." : "Microphone unavailable. Connect a microphone and try again.");
    }
  });
  window.addEventListener("pagehide", () => stop(""));
  document.addEventListener("visibilitychange", () => { if (document.hidden && active) stop("Microphone check stopped."); });
})();

