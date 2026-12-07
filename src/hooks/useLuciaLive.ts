import { useCallback, useEffect, useRef, useState } from "react";
import type { LanguageMode } from "../server/luciaPrompt.ts";

export type LiveConnectionState = "idle" | "connecting" | "live" | "error";

export interface TranscriptMessage {
  id: string;
  speaker: "visitor" | "lucia";
  text: string;
}

interface ServerEventPayload {
  type: string;
  sessionId?: string;
  data?: string;
  text?: string;
  message?: string;
  reason?: string;
}

function pcmFloat32ToBase64(float32: Float32Array): string {
  const buffer = new ArrayBuffer(float32.length * 2);
  const view = new DataView(buffer);
  for (let i = 0; i < float32.length; i++) {
    const clamped = Math.max(-1, Math.min(1, float32[i]));
    view.setInt16(i * 2, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
  }
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64PcmToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const sampleCount = Math.floor(bytes.byteLength / 2);
  const view = new DataView(bytes.buffer);
  const float32 = new Float32Array(sampleCount);
  for (let i = 0; i < sampleCount; i++) {
    float32[i] = view.getInt16(i * 2, true) / 32768;
  }
  return float32;
}

function computeRms(samples: Float32Array): number {
  if (samples.length === 0) return 0;
  let sum = 0;
  for (let i = 0; i < samples.length; i++) {
    sum += samples[i] * samples[i];
  }
  return Math.min(1, Math.sqrt(sum / samples.length) * 3.5);
}

export function useLuciaLive() {
  const [connectionState, setConnectionState] = useState<LiveConnectionState>("idle");
  const [languageMode, setLanguageModeState] = useState<LanguageMode>("auto");
  const [isMuted, setIsMuted] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [inputLevel, setInputLevel] = useState(0);
  const [outputLevel, setOutputLevel] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [transcript, setTranscript] = useState<TranscriptMessage[]>([]);

  const transportRef = useRef<"none" | "ws" | "sse">("none");
  const wsRef = useRef<WebSocket | null>(null);
  const sseRef = useRef<EventSource | null>(null);
  const sseSessionIdRef = useRef<string | null>(null);
  const sseSendQueueRef = useRef<Promise<void>>(Promise.resolve());
  const handshakeTimerRef = useRef<number | null>(null);

  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const isMutedRef = useRef(false);
  const languageRef = useRef<LanguageMode>("auto");
  const nextStartTimeRef = useRef(0);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const speakingTimerRef = useRef<number | null>(null);

  const appendTranscriptChunk = useCallback((speaker: "visitor" | "lucia", chunk: string) => {
    if (!chunk) return;
    setTranscript((prev) => {
      const last = prev[prev.length - 1];
      if (last && last.speaker === speaker) {
        const updated = [...prev];
        updated[updated.length - 1] = {
          ...last,
          text: last.text + chunk,
        };
        return updated;
      }
      return [
        ...prev,
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          speaker,
          text: chunk,
        },
      ];
    });
  }, []);

  const stopQueuedOutput = useCallback(() => {
    for (const source of activeSourcesRef.current) {
      try {
        source.stop();
        source.disconnect();
      } catch {
        // Ignore already-stopped nodes
      }
    }
    activeSourcesRef.current.clear();
    nextStartTimeRef.current = 0;
    setIsSpeaking(false);
    setOutputLevel(0);
  }, []);

  const playOutputChunk = useCallback((base64Pcm: string) => {
    const ctx = outputCtxRef.current;
    if (!ctx) return;

    if (ctx.state === "suspended") {
      void ctx.resume();
    }

    const samples = base64PcmToFloat32(base64Pcm);
    if (samples.length === 0) return;

    const audioBuffer = ctx.createBuffer(1, samples.length, 24000);
    audioBuffer.getChannelData(0).set(samples);

    const source = ctx.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(ctx.destination);

    const now = ctx.currentTime;
    const startTime = Math.max(now + 0.02, nextStartTimeRef.current);
    nextStartTimeRef.current = startTime + audioBuffer.duration;

    activeSourcesRef.current.add(source);
    setIsSpeaking(true);
    setOutputLevel(computeRms(samples));

    if (speakingTimerRef.current) {
      window.clearTimeout(speakingTimerRef.current);
    }

    source.onended = () => {
      activeSourcesRef.current.delete(source);
      if (activeSourcesRef.current.size === 0) {
        speakingTimerRef.current = window.setTimeout(() => {
          if (activeSourcesRef.current.size === 0) {
            setIsSpeaking(false);
            setOutputLevel(0);
          }
        }, 120);
      }
    };

    source.start(startTime);
  }, []);

  const sendControlPayload = useCallback((payload: Record<string, unknown>) => {
    if (transportRef.current === "ws" && wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(payload));
      return;
    }

    if (transportRef.current === "sse" && sseSessionIdRef.current) {
      const sessionId = sseSessionIdRef.current;
      sseSendQueueRef.current = sseSendQueueRef.current
        .then(async () => {
          if (transportRef.current !== "sse" || sseSessionIdRef.current !== sessionId) return;
          await fetch("/api/live/input", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ sessionId, ...payload }),
          });
        })
        .catch(() => {
          // Ignore transient chunk drop on teardown
        });
    }
  }, []);

  const cleanupResources = useCallback(() => {
    stopQueuedOutput();

    if (handshakeTimerRef.current) {
      window.clearTimeout(handshakeTimerRef.current);
      handshakeTimerRef.current = null;
    }

    if (speakingTimerRef.current) {
      window.clearTimeout(speakingTimerRef.current);
      speakingTimerRef.current = null;
    }

    if (processorRef.current) {
      try {
        processorRef.current.disconnect();
      } catch {
        // Ignore
      }
      processorRef.current.onaudioprocess = null;
      processorRef.current = null;
    }

    if (sourceRef.current) {
      try {
        sourceRef.current.disconnect();
      } catch {
        // Ignore
      }
      sourceRef.current = null;
    }

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }

    if (inputCtxRef.current) {
      void inputCtxRef.current.close();
      inputCtxRef.current = null;
    }

    if (outputCtxRef.current) {
      void outputCtxRef.current.close();
      outputCtxRef.current = null;
    }

    if (wsRef.current) {
      const ws = wsRef.current;
      wsRef.current = null;
      ws.onopen = null;
      ws.onmessage = null;
      ws.onerror = null;
      ws.onclose = null;
      try {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: "stop" }));
        }
        if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
          ws.close(1000, "Client closed");
        }
      } catch {
        // Ignore
      }
    }

    if (sseRef.current) {
      const sse = sseRef.current;
      sseRef.current = null;
      sse.onopen = null;
      sse.onmessage = null;
      sse.onerror = null;
      sse.close();
    }

    if (sseSessionIdRef.current) {
      const sessionId = sseSessionIdRef.current;
      sseSessionIdRef.current = null;
      void fetch("/api/live/input", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId, type: "stop" }),
        keepalive: true,
      }).catch(() => {
        // Ignore teardown error
      });
    }

    transportRef.current = "none";
    setInputLevel(0);
    setOutputLevel(0);
    setIsSpeaking(false);
  }, [stopQueuedOutput]);

  const attachMicPipeline = useCallback(() => {
    const stream = streamRef.current;
    const ctx = inputCtxRef.current;
    if (!stream || !ctx || processorRef.current) return;

    const source = ctx.createMediaStreamSource(stream);
    const processor = ctx.createScriptProcessor(4096, 1, 1);
    sourceRef.current = source;
    processorRef.current = processor;

    const silentGain = ctx.createGain();
    silentGain.gain.value = 0;

    processor.onaudioprocess = (audioEvent) => {
      if (isMutedRef.current || transportRef.current === "none") {
        setInputLevel(0);
        return;
      }
      const channelData = audioEvent.inputBuffer.getChannelData(0);
      setInputLevel(computeRms(channelData));
      const base64 = pcmFloat32ToBase64(channelData);
      sendControlPayload({ type: "audio", data: base64 });
    };

    source.connect(processor);
    processor.connect(silentGain);
    silentGain.connect(ctx.destination);
  }, [sendControlPayload]);

  const handleServerPayload = useCallback(
    (msg: ServerEventPayload, initialPrompt?: string) => {
      if (msg.type === "session" && msg.sessionId) {
        sseSessionIdRef.current = msg.sessionId;
      } else if (msg.type === "ready") {
        if (handshakeTimerRef.current) {
          window.clearTimeout(handshakeTimerRef.current);
          handshakeTimerRef.current = null;
        }
        setConnectionState("live");
        attachMicPipeline();

        const openingPrompt =
          initialPrompt ??
          "Présente-toi brièvement comme Lucia, l'assistante de Fadel EL KAHL, et accueille le visiteur avec chaleur.";
        sendControlPayload({ type: "text", text: openingPrompt });

        if (initialPrompt) {
          setTranscript((prev) => [
            ...prev,
            {
              id: `${Date.now()}-visitor`,
              speaker: "visitor",
              text: initialPrompt,
            },
          ]);
        }
      } else if (msg.type === "audio" && msg.data) {
        playOutputChunk(msg.data);
      } else if (msg.type === "inputTranscript" && msg.text) {
        appendTranscriptChunk("visitor", msg.text);
      } else if (msg.type === "outputTranscript" && msg.text) {
        appendTranscriptChunk("lucia", msg.text);
      } else if (msg.type === "interrupted") {
        stopQueuedOutput();
      } else if (msg.type === "error") {
        setErrorMessage(msg.message || "Erreur lors de l'échange vocal.");
        setConnectionState("error");
        cleanupResources();
      } else if (msg.type === "closed") {
        setConnectionState("idle");
        cleanupResources();
      }
    },
    [
      appendTranscriptChunk,
      attachMicPipeline,
      cleanupResources,
      playOutputChunk,
      sendControlPayload,
      stopQueuedOutput,
    ]
  );

  const connectViaSse = useCallback(
    (initialPrompt?: string) => {
      transportRef.current = "sse";
      sseSendQueueRef.current = Promise.resolve();
      const sse = new EventSource(
        `/api/live/stream?lang=${encodeURIComponent(languageRef.current)}`
      );
      sseRef.current = sse;

      sse.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data as string) as ServerEventPayload;
          handleServerPayload(msg, initialPrompt);
        } catch {
          // Ignore malformed SSE event
        }
      };

      sse.onerror = () => {
        if (sseRef.current !== sse) return;
        setErrorMessage("Impossible d'établir la connexion avec le studio vocal.");
        setConnectionState("error");
        cleanupResources();
      };
    },
    [cleanupResources, handleServerPayload]
  );

  const startSession = useCallback(
    async (initialPrompt?: string) => {
      if (connectionState === "connecting" || connectionState === "live") {
        if (initialPrompt && transportRef.current !== "none") {
          sendControlPayload({ type: "text", text: initialPrompt });
          setTranscript((prev) => [
            ...prev,
            {
              id: `${Date.now()}-visitor`,
              speaker: "visitor",
              text: initialPrompt,
            },
          ]);
        }
        return;
      }

      setErrorMessage(null);
      setConnectionState("connecting");

      try {
        const inputCtx = new AudioContext({ sampleRate: 16000 });
        const outputCtx = new AudioContext({ sampleRate: 24000 });
        inputCtxRef.current = inputCtx;
        outputCtxRef.current = outputCtx;

        if (inputCtx.state === "suspended") await inputCtx.resume();
        if (outputCtx.state === "suspended") await outputCtx.resume();

        try {
          const stream = await navigator.mediaDevices.getUserMedia({
            audio: {
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
            },
          });
          streamRef.current = stream;
        } catch {
          setIsMuted(true);
          isMutedRef.current = true;
          if (!initialPrompt) {
            throw new Error(
              "Accès au microphone refusé. Autorisez le micro ou utilisez les suggestions écrites ci-dessous."
            );
          }
        }

        // Try WebSocket first; if blocked by a deployment proxy before ready, fall back seamlessly to SSE + HTTP POST
        const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
        const ws = new WebSocket(
          `${protocol}//${window.location.host}/api/live?lang=${encodeURIComponent(languageRef.current)}`
        );
        wsRef.current = ws;
        transportRef.current = "ws";

        let wsReady = false;
        let fellBackToSse = false;

        const triggerSseFallback = () => {
          if (fellBackToSse || wsReady) return;
          fellBackToSse = true;
          if (handshakeTimerRef.current) {
            window.clearTimeout(handshakeTimerRef.current);
            handshakeTimerRef.current = null;
          }
          if (wsRef.current === ws) {
            wsRef.current = null;
          }
          ws.onopen = null;
          ws.onmessage = null;
          ws.onerror = null;
          ws.onclose = null;
          try {
            if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
              ws.close();
            }
          } catch {
            // Ignore
          }
          connectViaSse(initialPrompt);
        };

        handshakeTimerRef.current = window.setTimeout(() => {
          if (!wsReady) {
            triggerSseFallback();
          }
        }, 3500);

        ws.onmessage = (event) => {
          try {
            const msg = JSON.parse(event.data as string) as ServerEventPayload;
            if (msg.type === "ready") {
              wsReady = true;
            }
            handleServerPayload(msg, initialPrompt);
          } catch {
            // Ignore malformed messages
          }
        };

        ws.onerror = () => {
          if (!wsReady) {
            triggerSseFallback();
            return;
          }
          setErrorMessage("Connexion vocale interrompue avec le studio.");
          setConnectionState("error");
          cleanupResources();
        };

        ws.onclose = (event) => {
          if (wsRef.current !== ws) return;
          if (!wsReady && !fellBackToSse) {
            triggerSseFallback();
            return;
          }
          if (event.code !== 1000 && event.code !== 1005) {
            setErrorMessage(event.reason || "Connexion vocale interrompue avec le studio.");
            setConnectionState("error");
          } else {
            setConnectionState((curr) => (curr === "error" ? "error" : "idle"));
          }
          cleanupResources();
        };
      } catch (err: unknown) {
        const msg =
          err instanceof Error
            ? err.message
            : "Impossible de démarrer l'assistant vocal Lucia.";
        setErrorMessage(msg);
        setConnectionState("error");
        cleanupResources();
      }
    },
    [cleanupResources, connectionState, connectViaSse, handleServerPayload, sendControlPayload]
  );

  const stopSession = useCallback(() => {
    cleanupResources();
    setConnectionState("idle");
  }, [cleanupResources]);

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      isMutedRef.current = next;
      if (next) setInputLevel(0);
      return next;
    });
  }, []);

  const sendTextMessage = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed) return;

      if (connectionState !== "live" || transportRef.current === "none") {
        await startSession(trimmed);
        return;
      }

      sendControlPayload({ type: "text", text: trimmed });
      setTranscript((prev) => [
        ...prev,
        {
          id: `${Date.now()}-visitor`,
          speaker: "visitor",
          text: trimmed,
        },
      ]);
    },
    [connectionState, sendControlPayload, startSession]
  );

  const setLanguageMode = useCallback(
    (mode: LanguageMode) => {
      setLanguageModeState(mode);
      languageRef.current = mode;
      if (transportRef.current !== "none") {
        sendControlPayload({ type: "context", language: mode });
      }
    },
    [sendControlPayload]
  );

  const clearTranscript = useCallback(() => {
    setTranscript([]);
  }, []);

  useEffect(() => {
    return () => {
      cleanupResources();
    };
  }, [cleanupResources]);

  return {
    connectionState,
    languageMode,
    isMuted,
    isSpeaking,
    inputLevel,
    outputLevel,
    errorMessage,
    transcript,
    startSession,
    stopSession,
    toggleMute,
    sendTextMessage,
    setLanguageMode,
    clearTranscript,
  };
}
