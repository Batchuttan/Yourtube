// Multi-Participant Composite Call Recorder
// Captures visible video tiles via offscreen Canvas + mixes local & remote audio tracks via AudioContext.

export interface RecordingResult {
  blob: Blob;
  durationSeconds: number;
  mimeType: string;
}

export class CompositeCallRecorder {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D | null;
  private audioCtx: AudioContext | null = null;
  private audioDest: MediaStreamAudioDestinationNode | null = null;
  private connectedAudioIds = new Set<string>();
  private mediaRecorder: MediaRecorder | null = null;
  private chunks: BlobPart[] = [];
  private animInterval: ReturnType<typeof setInterval> | null = null;
  private startedAt = 0;
  private getStreamsFn: () => Array<{ name: string; stream: MediaStream | null; isScreenSharing?: boolean }>;
  private mimeType = "video/webm";

  constructor(
    getStreamsFn: () => Array<{ name: string; stream: MediaStream | null; isScreenSharing?: boolean }>
  ) {
    this.getStreamsFn = getStreamsFn;
    this.canvas = document.createElement("canvas");
    this.canvas.width = 1280;
    this.canvas.height = 720;
    this.ctx = this.canvas.getContext("2d");
  }

  private videoElementMap = new Map<string, HTMLVideoElement>();

  private syncAudioTracks() {
    if (!this.audioCtx || !this.audioDest) return;
    const entries = this.getStreamsFn();
    for (const entry of entries) {
      if (!entry.stream) continue;
      for (const track of entry.stream.getAudioTracks()) {
        if (track.readyState === "live" && !this.connectedAudioIds.has(track.id)) {
          try {
            const singleStream = new MediaStream([track]);
            const source = this.audioCtx.createMediaStreamSource(singleStream);
            source.connect(this.audioDest);
            this.connectedAudioIds.add(track.id);
          } catch {}
        }
      }
    }
  }

  private drawFrame() {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;

    ctx.fillStyle = "#0b0f19";
    ctx.fillRect(0, 0, w, h);

    const entries = this.getStreamsFn();
    this.syncAudioTracks();

    const activeVideoEntries = entries.filter(
      (e) => e.stream && e.stream.getVideoTracks().some((t) => t.readyState === "live" && t.enabled)
    );

    if (activeVideoEntries.length === 0) {
      ctx.fillStyle = "#9ca3af";
      ctx.font = "600 26px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("YourTube Audio / Camera-Off Meeting Recording", w / 2, h / 2);
    } else {
      const count = activeVideoEntries.length;
      const cols = count === 1 ? 1 : count <= 4 ? 2 : 3;
      const rows = Math.ceil(count / cols);
      const cellW = w / cols;
      const cellH = h / rows;

      activeVideoEntries.forEach((entry, idx) => {
        const key = `${entry.name}_${idx}`;
        let vid = this.videoElementMap.get(key);
        if (!vid || vid.srcObject !== entry.stream) {
          vid = document.createElement("video");
          vid.muted = true;
          vid.playsInline = true;
          vid.autoplay = true;
          vid.srcObject = entry.stream;
          vid.play().catch(() => {});
          this.videoElementMap.set(key, vid);
        }

        const col = idx % cols;
        const row = Math.floor(idx / cols);
        const x = col * cellW + 6;
        const y = row * cellH + 6;
        const drawW = cellW - 12;
        const drawH = cellH - 12;

        ctx.fillStyle = "#111827";
        ctx.fillRect(x, y, drawW, drawH);

        if (vid.readyState >= 2 && vid.videoWidth > 0) {
          const aspect = vid.videoWidth / vid.videoHeight;
          let renderW = drawW;
          let renderH = drawW / aspect;
          if (renderH > drawH) {
            renderH = drawH;
            renderW = drawH * aspect;
          }
          const offsetX = x + (drawW - renderW) / 2;
          const offsetY = y + (drawH - renderH) / 2;
          ctx.drawImage(vid, offsetX, offsetY, renderW, renderH);
        }

        // Participant label bar
        ctx.fillStyle = "rgba(0,0,0,0.65)";
        ctx.fillRect(x + 8, y + drawH - 34, Math.min(drawW - 16, 220), 26);
        ctx.fillStyle = "#ffffff";
        ctx.font = "600 14px sans-serif";
        ctx.textAlign = "left";
        ctx.fillText(entry.name.slice(0, 22), x + 16, y + drawH - 16);
      });
    }

    // Recording Timestamp Watermark
    const elapsed = Math.floor((Date.now() - this.startedAt) / 1000);
    const mm = String(Math.floor(elapsed / 60)).padStart(2, "0");
    const ss = String(elapsed % 60).padStart(2, "0");
    ctx.fillStyle = "rgba(220,38,38,0.85)";
    ctx.fillRect(16, 16, 98, 28);
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 14px monospace";
    ctx.textAlign = "left";
    ctx.fillText(`REC ${mm}:${ss}`, 24, 35);
  }

  public start(): void {
    this.chunks = [];
    this.startedAt = Date.now();
    this.connectedAudioIds.clear();

    const AudioContextClass =
      window.AudioContext || (window as any).webkitAudioContext;
    if (AudioContextClass) {
      this.audioCtx = new AudioContextClass();
      this.audioDest = this.audioCtx.createMediaStreamDestination();
      // Keep audio stream alive even if all participants mute
      const silentOsc = this.audioCtx.createOscillator();
      const silentGain = this.audioCtx.createGain();
      silentGain.gain.value = 0;
      silentOsc.connect(silentGain).connect(this.audioDest);
      silentOsc.start();
      this.syncAudioTracks();
    }

    this.drawFrame();
    this.animInterval = setInterval(() => this.drawFrame(), 1000 / 24);

    const canvasStream = this.canvas.captureStream(24);
    const tracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];
    if (this.audioDest) {
      tracks.push(...this.audioDest.stream.getAudioTracks());
    }
    const combinedStream = new MediaStream(tracks);

    const preferredTypes = [
      "video/webm;codecs=vp9,opus",
      "video/webm;codecs=vp8,opus",
      "video/webm",
    ];
    this.mimeType = preferredTypes.find((t) => MediaRecorder.isTypeSupported(t)) || "video/webm";

    this.mediaRecorder = new MediaRecorder(combinedStream, {
      mimeType: this.mimeType,
      videoBitsPerSecond: 1800000,
    });

    this.mediaRecorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) {
        this.chunks.push(e.data);
      }
    };

    this.mediaRecorder.start(1000);
  }

  public stop(): Promise<RecordingResult> {
    return new Promise((resolve) => {
      const durationSeconds = Math.max(1, Math.round((Date.now() - this.startedAt) / 1000));

      const cleanup = () => {
        if (this.animInterval) {
          clearInterval(this.animInterval);
          this.animInterval = null;
        }
        this.videoElementMap.forEach((v) => {
          v.srcObject = null;
        });
        this.videoElementMap.clear();
        if (this.audioCtx && this.audioCtx.state !== "closed") {
          this.audioCtx.close().catch(() => {});
          this.audioCtx = null;
        }
      };

      if (!this.mediaRecorder || this.mediaRecorder.state === "inactive") {
        cleanup();
        resolve({
          blob: new Blob(this.chunks, { type: this.mimeType }),
          durationSeconds,
          mimeType: this.mimeType,
        });
        return;
      }

      this.mediaRecorder.onstop = () => {
        const blob = new Blob(this.chunks, { type: this.mimeType });
        cleanup();
        resolve({
          blob,
          durationSeconds,
          mimeType: this.mimeType,
        });
      };

      this.mediaRecorder.stop();
    });
  }
}

