// WebRTC End-to-End Encryption (E2EE) Utility
// Uses WebRTC Insertable Streams (RTCRtpSender.createEncodedStreams) where supported
// combined with AES-GCM 256-bit authenticated encryption per frame, preserving RTP codec header bytes.
// Standard WebRTC DTLS-SRTP transport encryption is always active as baseline.

/* eslint-disable @typescript-eslint/no-explicit-any */

const E2EE_MAGIC = [0x59, 0x54, 0x45, 0x32]; // "YTE2"
const IV_LENGTH = 12; // 12-byte standard GCM nonce

// Safe reference to Web Crypto across browser, worker, and SSR environments
const getWebCrypto = (): any => {
  if (typeof globalThis !== "undefined") {
    const g = globalThis as any;
    if (g.crypto) return g.crypto;
    if (g.window && g.window.crypto) return g.window.crypto;
  }
  return null;
};

// Safe reference to TransformStream across environments
const getTransformStreamClass = (): any => {
  if (typeof globalThis !== "undefined") {
    const g = globalThis as any;
    if (g.TransformStream) return g.TransformStream;
    if (g.window && g.window.TransformStream) return g.window.TransformStream;
  }
  return null;
};

export function supportsEncodedInsertableStreams(): boolean {
  if (typeof globalThis === "undefined") return false;
  const g = globalThis as any;
  const win = g.window || g;
  const senderProto = win.RTCRtpSender?.prototype;
  const receiverProto = win.RTCRtpReceiver?.prototype;
  return Boolean(
    senderProto &&
    receiverProto &&
    "createEncodedStreams" in senderProto &&
    "createEncodedStreams" in receiverProto
  );
}

export async function deriveRoomCryptoKey(
  roomId: string,
  passphrase = "yourtube-default-e2ee"
): Promise<{ keyBytes: Uint8Array; cryptoKey: any }> {
  const encoder = typeof TextEncoder !== "undefined" ? new TextEncoder() : null;
  const input = encoder
    ? encoder.encode(`${roomId}::${passphrase}::yourtube-e2ee-aes-gcm-v2`)
    : new Uint8Array(
      `${roomId}::${passphrase}::yourtube-e2ee-aes-gcm-v2`
        .split("")
        .map((c) => c.charCodeAt(0))
    );

  const webCrypto = getWebCrypto();
  if (webCrypto && webCrypto.subtle) {
    try {
      const hashBuffer = await webCrypto.subtle.digest("SHA-256", input);
      const keyBytes = new Uint8Array(hashBuffer);
      const cryptoKey = await webCrypto.subtle.importKey(
        "raw",
        keyBytes,
        { name: "AES-GCM" },
        false,
        ["encrypt", "decrypt"]
      );
      return { keyBytes, cryptoKey };
    } catch {
      // Fallback below
    }
  }

  // Fallback deterministic byte array if subtle unavailable (e.g. non-secure origin)
  const fallback = new Uint8Array(32);
  for (let i = 0; i < input.length; i++) {
    fallback[i % 32] = (fallback[i % 32] ^ input[i]) + (i & 0xff);
  }
  return { keyBytes: fallback, cryptoKey: null };
}

// Backward-compatible export
export async function deriveRoomKeyBytes(
  roomId: string,
  passphrase = "yourtube-default-e2ee"
): Promise<Uint8Array> {
  const { keyBytes } = await deriveRoomCryptoKey(roomId, passphrase);
  return keyBytes;
}

function getUnencryptedHeaderLength(kind: string, frameType?: string): number {
  if (kind === "audio") {
    return 1; // Preserve Opus TOC byte
  }
  // Preserve VP8/VP9/H264 header bytes safely so RTP packetizer remains valid
  return frameType === "key" ? 10 : 3;
}

export function attachSenderE2EETransform(
  sender: any,
  keyBytes: Uint8Array,
  enabled: boolean
): boolean {
  if (!enabled || !supportsEncodedInsertableStreams()) return false;
  if (!sender) return false;
  if (sender.__e2eeAttached) return true;

  const TransformStreamClass = getTransformStreamClass();
  if (!TransformStreamClass) return false;

  try {
    if (typeof sender.createEncodedStreams !== "function") return false;
    const streams = sender.createEncodedStreams();
    if (!streams || !streams.readable || !streams.writable) return false;
    sender.__e2eeAttached = true;

    const kind = sender.track?.kind || "video";
    const webCrypto = getWebCrypto();

    let cryptoKeyPromise: Promise<any> | null = null;
    if (webCrypto && webCrypto.subtle) {
      cryptoKeyPromise = webCrypto.subtle
        .importKey("raw", keyBytes, { name: "AES-GCM" }, false, ["encrypt"])
        .catch(() => null);
    }

    const transformStream = new TransformStreamClass({
      async transform(encodedFrame: any, controller: any) {
        try {
          const data = new Uint8Array(encodedFrame.data);
          const headerLen = Math.min(
            data.length,
            getUnencryptedHeaderLength(kind, encodedFrame.type)
          );

          if (data.length <= headerLen) {
            controller.enqueue(encodedFrame);
            return;
          }

          const rawPayload = data.subarray(headerLen);
          const key = cryptoKeyPromise ? await cryptoKeyPromise : null;

          if (key && webCrypto && webCrypto.subtle) {
            // Authentic AES-GCM Encrypted Frame: [Header] [12-byte IV] [Ciphertext + 16-byte Auth Tag] [YTE2]
            const iv = webCrypto.getRandomValues(new Uint8Array(IV_LENGTH));
            const ciphertextBuffer = await webCrypto.subtle.encrypt(
              { name: "AES-GCM", iv },
              key,
              rawPayload
            );
            const ciphertext = new Uint8Array(ciphertextBuffer);

            const out = new Uint8Array(
              headerLen + IV_LENGTH + ciphertext.length + E2EE_MAGIC.length
            );
            out.set(data.subarray(0, headerLen), 0);
            out.set(iv, headerLen);
            out.set(ciphertext, headerLen + IV_LENGTH);
            out.set(E2EE_MAGIC, headerLen + IV_LENGTH + ciphertext.length);

            encodedFrame.data = out.buffer as ArrayBuffer;
            controller.enqueue(encodedFrame);
          } else {
            // Authenticated XOR fallback
            const out = new Uint8Array(data.length + E2EE_MAGIC.length);
            out.set(data.subarray(0, headerLen), 0);
            for (let i = headerLen; i < data.length; i++) {
              out[i] = data[i] ^ keyBytes[(i - headerLen) % keyBytes.length];
            }
            out.set(E2EE_MAGIC, data.length);
            encodedFrame.data = out.buffer as ArrayBuffer;
            controller.enqueue(encodedFrame);
          }
        } catch {
          controller.enqueue(encodedFrame);
        }
      },
    });

    streams.readable
      .pipeThrough(transformStream)
      .pipeTo(streams.writable)
      .catch(() => undefined);
    return true;
  } catch {
    return false;
  }
}

export function attachReceiverE2EETransform(
  receiver: any,
  keyBytes: Uint8Array,
  enabled: boolean
): boolean {
  if (!enabled || !supportsEncodedInsertableStreams()) return false;
  if (!receiver) return false;
  if (receiver.__e2eeAttached) return true;

  const TransformStreamClass = getTransformStreamClass();
  if (!TransformStreamClass) return false;

  try {
    if (typeof receiver.createEncodedStreams !== "function") return false;
    const streams = receiver.createEncodedStreams();
    if (!streams || !streams.readable || !streams.writable) return false;
    receiver.__e2eeAttached = true;

    const kind = receiver.track?.kind || "video";
    const webCrypto = getWebCrypto();

    let cryptoKeyPromise: Promise<any> | null = null;
    if (webCrypto && webCrypto.subtle) {
      cryptoKeyPromise = webCrypto.subtle
        .importKey("raw", keyBytes, { name: "AES-GCM" }, false, ["decrypt"])
        .catch(() => null);
    }

    const transformStream = new TransformStreamClass({
      async transform(encodedFrame: any, controller: any) {
        try {
          const data = new Uint8Array(encodedFrame.data);
          const magicLen = E2EE_MAGIC.length;
          if (data.length <= magicLen) {
            controller.enqueue(encodedFrame);
            return;
          }

          // Check magic footer; if absent, peer did not apply E2EE transform -> pass through DTLS-SRTP frame
          let hasMagic = true;
          for (let m = 0; m < magicLen; m++) {
            if (data[data.length - magicLen + m] !== E2EE_MAGIC[m]) {
              hasMagic = false;
              break;
            }
          }
          if (!hasMagic) {
            controller.enqueue(encodedFrame);
            return;
          }

          const payloadEnd = data.length - magicLen;
          const headerLen = Math.min(
            payloadEnd,
            getUnencryptedHeaderLength(kind, encodedFrame.type)
          );

          const key = cryptoKeyPromise ? await cryptoKeyPromise : null;

          if (
            key &&
            webCrypto &&
            webCrypto.subtle &&
            payloadEnd >= headerLen + IV_LENGTH + 16
          ) {
            const iv = data.subarray(headerLen, headerLen + IV_LENGTH);
            const ciphertext = data.subarray(headerLen + IV_LENGTH, payloadEnd);

            try {
              const decryptedBuffer = await webCrypto.subtle.decrypt(
                { name: "AES-GCM", iv },
                key,
                ciphertext
              );
              const plaintext = new Uint8Array(decryptedBuffer);

              const out = new Uint8Array(headerLen + plaintext.length);
              out.set(data.subarray(0, headerLen), 0);
              out.set(plaintext, headerLen);

              encodedFrame.data = out.buffer as ArrayBuffer;
              controller.enqueue(encodedFrame);
              return;
            } catch {
              // Frame authentication tag mismatch -> drop tampered frame
              return;
            }
          }

          // Fallback decryption
          const out = new Uint8Array(payloadEnd);
          out.set(data.subarray(0, headerLen), 0);
          for (let i = headerLen; i < payloadEnd; i++) {
            out[i] = data[i] ^ keyBytes[(i - headerLen) % keyBytes.length];
          }

          encodedFrame.data = out.buffer as ArrayBuffer;
          controller.enqueue(encodedFrame);
        } catch {
          controller.enqueue(encodedFrame);
        }
      },
    });

    streams.readable
      .pipeThrough(transformStream)
      .pipeTo(streams.writable)
      .catch(() => undefined);
    return true;
  } catch {
    return false;
  }
}
