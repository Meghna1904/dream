"use client";

import { useEffect, useRef, useState } from "react";
import { keepAudio, loadAudio } from "./model";
import { ScreenTitle } from "./primitives";
import { Icon } from "./ornaments";

type Stage = "idle" | "requesting" | "recording" | "paused" | "saving" | "ready";
type Props = {
  dim: boolean;
  setDim: (value: boolean) => void;
  draftAvailable: boolean;
  onResume: () => void;
  onWrite: (fragment: boolean) => void;
  onRecorded: (id: string) => void;
  onKeep: () => void;
};

export function Recorder({ dim, setDim, draftAvailable, onResume, onWrite, onRecorded, onKeep }: Props) {
  const [stage, setStage] = useState<Stage>("idle");
  const [error, setError] = useState("");
  const [seconds, setSeconds] = useState(0);
  const [clip, setClip] = useState<{ id: string; saved: boolean }>();
  const audio = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const context = useRef<AudioContext | null>(null);
  const wave = useRef<AnalyserNode | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const started = useRef(0);
  const elapsed = useRef(0);
  const lastBlob = useRef<Blob | undefined>(undefined);
  const onSaved = useRef(onRecorded);
  useEffect(() => { onSaved.current = onRecorded; }, [onRecorded]);

  function releaseMicrophone() {
    stream.current?.getTracks().forEach(track => track.stop());
    stream.current = null;
    audio.current = null;
    wave.current = null;
    if (context.current) void context.current.close().catch(() => {});
    context.current = null;
  }

  useEffect(() => () => {
    if (audio.current) audio.current.onstop = null;
    releaseMicrophone();
  }, []);

  useEffect(() => {
    const surface = canvas.current;
    const drawing = surface?.getContext("2d");
    if (!surface || !drawing) return;
    let frame = 0;
    const analyser = wave.current;
    const data = new Uint8Array(analyser?.fftSize ?? 0);
    const paint = () => {
      const { width, height } = surface;
      drawing.clearRect(0, 0, width, height);
      drawing.strokeStyle = getComputedStyle(surface).color;
      drawing.lineWidth = 1.5;
      drawing.beginPath();
      if (stage === "recording" && analyser) {
        analyser.getByteTimeDomainData(data);
        for (let i = 0; i < data.length; i++) {
          const x = (i / (data.length - 1)) * width;
          const y = (data[i] / 256) * height;
          if (i === 0) drawing.moveTo(x, y);
          else drawing.lineTo(x, y);
        }
      } else {
        drawing.moveTo(0, height / 2);
        drawing.lineTo(width, height / 2);
      }
      drawing.stroke();
      if (stage === "recording") {
        setSeconds(Math.floor((elapsed.current + performance.now() - started.current) / 1000));
        frame = requestAnimationFrame(paint);
      }
    };
    paint();
    return () => cancelAnimationFrame(frame);
  }, [stage]);

  async function storeClip(blob: Blob, id = crypto.randomUUID()) {
    setStage("saving");
    setError("");
    lastBlob.current = blob;
    try {
      await keepAudio(id, blob);
      lastBlob.current = undefined;
      setClip({ id, saved: true });
      onSaved.current(id);
    } catch {
      setClip({ id, saved: false });
      setError("Device storage is unavailable. Retry saving or download your recording while this page is open.");
    } finally { setStage("ready"); }
  }

  async function start() {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setError("Microphone recording requires a supported browser on localhost or HTTPS. You can upload an audio file or start typing.");
      return;
    }
    setError("");
    setStage("requesting");
    setSeconds(0);
    setClip(undefined);
    elapsed.current = 0;
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = ["audio/webm;codecs=opus", "audio/mp4", "audio/webm"].find(type => MediaRecorder.isTypeSupported(type));
      const recorder = mimeType ? new MediaRecorder(stream.current, { mimeType }) : new MediaRecorder(stream.current);
      audio.current = recorder;
      try {
        context.current = new AudioContext();
        if (context.current.state === "suspended") await context.current.resume();
        wave.current = context.current.createAnalyser();
        wave.current.fftSize = 512;
        context.current.createMediaStreamSource(stream.current).connect(wave.current);
      } catch { /* recording is still available without Web Audio */ }
      const chunks: Blob[] = [];
      recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
      recorder.onstop = () => {
        const blob = new Blob(chunks, { type: recorder.mimeType || chunks[0]?.type || "application/octet-stream" });
        releaseMicrophone();
        if (blob.size) void storeClip(blob);
        else { setError("No audio was captured. You can try recording again."); setStage("idle"); }
      };
      recorder.onerror = () => setError("The microphone connection was interrupted.");
      recorder.start(300);
      started.current = performance.now();
      setStage("recording");
    } catch (cause) {
      releaseMicrophone();
      setError(cause instanceof DOMException && cause.name === "NotAllowedError" ? "Microphone permission was declined. You can allow it in browser settings, upload audio, or start typing." : "The microphone could not be started. Try again or upload an audio file.");
      setStage("idle");
    }
  }

  function togglePause() {
    const recorder = audio.current;
    if (recorder?.state === "recording") {
      recorder.pause();
      elapsed.current += performance.now() - started.current;
      setStage("paused");
    } else if (recorder?.state === "paused") {
      recorder.resume();
      started.current = performance.now();
      setStage("recording");
    }
  }

  function stop() {
    if (audio.current?.state === "recording") setSeconds(Math.floor((elapsed.current + performance.now() - started.current) / 1000));
    if (audio.current && audio.current.state !== "inactive") {
      setStage("saving");
      audio.current.stop();
    }
  }

  const active = stage === "recording" || stage === "paused";
  const blocked = active || stage === "saving" || stage === "requesting" || (stage === "ready" && clip?.saved === false);
  const time = String(Math.floor(seconds / 60)).padStart(2, "0") + ":" + String(seconds % 60).padStart(2, "0");
  const status = { idle: "Ready to record", requesting: "Waiting for microphone permission", recording: "Recording", paused: "Paused", saving: "Saving voice note", ready: "Voice note ready" };

  return <section className="record-screen">
    <button className="text-button morning" aria-pressed={dim} onClick={() => setDim(!dim)}><Icon name="moon" size={17}/> {dim ? "Morning mode on" : "Morning mode"}</button>
    <ScreenTitle title="Record a dream"/>
    <div className="record-instrument">
      <button className="record-mic" aria-label={stage === "paused" ? "Resume recording" : stage === "recording" ? "Pause recording" : "Start recording"} disabled={stage === "requesting" || stage === "saving" || clip?.saved === false} onClick={active ? togglePause : start}><Icon name={stage === "recording" ? "pause" : stage === "paused" ? "play" : "mic"} size={42}/></button>
      <p className="record-time" aria-label="Recording duration">{time}</p>
      <canvas ref={canvas} className="waveform" width={640} height={68} aria-hidden="true"/>
      <p className="record-status" role="status">{status[stage]}</p>
      {active && <div className="record-actions"><button className="button quiet" onClick={togglePause}><Icon name={stage === "paused" ? "play" : "pause"}/>{stage === "paused" ? "Resume" : "Pause"}</button><button className="button primary" onClick={stop}><Icon name="stop"/> Stop</button></div>}
      {error && <p className="notice" role="alert">{error}</p>}
      {stage === "ready" && clip && (clip.saved ?
        <div className="clip"><AudioNote id={clip.id}/><button className="button primary" onClick={() => { setClip(undefined); setStage("idle"); onKeep(); }}>Continue to entry <Icon name="arrow" size={17}/></button></div> :
        <div className="record-actions"><button className="button primary" onClick={() => lastBlob.current && storeClip(lastBlob.current, clip.id)}>Retry save</button><button className="button quiet" onClick={() => { if (lastBlob.current) download(lastBlob.current); }}>Download audio</button></div>)}
    </div>
    <div className="capture-options">
      <button className="text-button" disabled={blocked} onClick={() => onWrite(false)}><Icon name="pen" size={17}/> Start typing</button>
      <button className="text-button" disabled={blocked} onClick={() => onWrite(true)}>Add a fragment</button>
      <label className="text-button upload"><Icon name="upload" size={17}/> Upload audio<input type="file" accept="audio/*" aria-label="Upload voice note" disabled={blocked} onChange={event => { const file = event.target.files?.[0]; if (file) void storeClip(file); event.target.value = ""; }}/></label>
    </div>
    {draftAvailable && !blocked && <button className="text-button accent" onClick={onResume}>Resume saved draft <Icon name="arrow" size={17}/></button>}
    <p className="privacy-note">Your microphone turns on only when you start recording. Audio stays in this browser.</p>
  </section>;
}

function download(blob: Blob) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "dream-voice-note." + (blob.type.includes("mp4") ? "m4a" : blob.type.includes("webm") ? "webm" : blob.type.includes("wav") ? "wav" : "audio");
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function AudioNote({ id }: { id: string }) {
  const [url, setURL] = useState<string>();
  const [error, setError] = useState(false);
  useEffect(() => {
    let live = true;
    let current: string | undefined;
    loadAudio(id).then(blob => {
      if (!live) return;
      if (!blob) { setError(true); return; }
      current = URL.createObjectURL(blob);
      setURL(current);
    }).catch(() => { if (live) setError(true); });
    return () => { live = false; if (current) URL.revokeObjectURL(current); };
  }, [id]);
  return url ? <audio controls preload="metadata" src={url} aria-label="Dream voice note"/> : <p>{error ? "This voice note is unavailable on this device." : "Loading voice note…"}</p>;
}
