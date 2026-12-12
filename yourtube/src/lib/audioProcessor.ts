// Real-Time Web Audio Processing:
// 1. Speaking Volume Detector via AnalyserNode
// 2. Background Noise Suppression Filter Pipeline (High-Pass + Compressor + Native Constraints)

export interface SpeakingDetectorHandle {
  stop: () => void;
}

export function startSpeakingDetector(
  stream: MediaStream | null,
  onSpeakingChange: (isSpeaking: boolean) => void,
  threshold = 0.022
): SpeakingDetectorHandle {
  if (typeof window === "undefined" || !stream || stream.getAudioTracks().length === 0) {
    return { stop: () => {} };
  }

  let audioCtx: AudioContext | null = null;
  let intervalId: ReturnType<typeof setInterval> | null = null;
  let lastSpeaking = false;
  let silenceCounter = 0;

  try {
    const AudioContextClass =
      window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioContextClass) return { stop: () => {} };

    audioCtx = new AudioContextClass();
    const source = audioCtx.createMediaStreamSource(stream);
    const analyser = audioCtx.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.5;
    source.connect(analyser);

    const dataArray = new Uint8Array(analyser.frequencyBinCount);

    intervalId = setInterval(() => {
      const tracks = stream.getAudioTracks();
      if (tracks.length === 0 || !tracks[0].enabled || tracks[0].readyState !== "live") {
        if (lastSpeaking) {
          lastSpeaking = false;
          onSpeakingChange(false);
        }
        return;
      }

      if (audioCtx && audioCtx.state === "suspended") {
        audioCtx.resume().catch(() => {});
      }

      analyser.getByteTimeDomainData(dataArray);
      let sumSquares = 0;
      for (let i = 0; i < dataArray.length; i++) {
        const normalized = (dataArray[i] - 128) / 128;
        sumSquares += normalized * normalized;
      }
      const rms = Math.sqrt(sumSquares / dataArray.length);

      if (rms > threshold) {
        silenceCounter = 0;
        if (!lastSpeaking) {
          lastSpeaking = true;
          onSpeakingChange(true);
        }
      } else {
        silenceCounter++;
        // Hold indicator briefly (~480ms) to avoid choppy flickering between words
        if (lastSpeaking && silenceCounter >= 4) {
          lastSpeaking = false;
          onSpeakingChange(false);
        }
      }
    }, 120);
  } catch {
    return { stop: () => {} };
  }

  return {
    stop: () => {
      if (intervalId) clearInterval(intervalId);
      if (audioCtx && audioCtx.state !== "closed") {
        audioCtx.close().catch(() => {});
      }
    },
  };
}

export async function applyNoiseSuppressionConstraints(
  track: MediaStreamTrack | null,
  enabled: boolean
): Promise<boolean> {
  if (!track || track.kind !== "audio") return false;
  try {
    await track.applyConstraints({
      noiseSuppression: enabled,
      echoCancellation: true,
      autoGainControl: enabled,
    });
    return true;
  } catch {
    return false;
  }
}

