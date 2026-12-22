(() => {
  const audio = document.querySelector("audio");
  if (!audio) return console.log("No <audio> tag found");
  const stream = audio.captureStream
    ? audio.captureStream()
    : audio.mozCaptureStream();
  const recorder = new MediaRecorder(stream);
  const chunks = [];
  recorder.ondataavailable = (e) => chunks.push(e.data);
  recorder.onstop = () => {
    const blob = new Blob(chunks, { type: "audio/webm" });
    // const blob = new Blob(chunks, { type: "audio/mp3" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "captured-track.webm";
    // a.download = "captured-track.mp3";
    a.click();
  };
  audio.addEventListener("play", () => recorder.start(), { once: true });
  audio.addEventListener("ended", () => recorder.stop(), { once: true });
  console.log(
    "Armed: press Play on the track now. It will auto-download when finished.",
  );
})();
