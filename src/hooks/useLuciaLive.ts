import { useCallback, useEffect, useRef, useState } from "react";
import type { LanguageMode } from "../server/luciaPrompt.ts";

export type LiveConnectionState = "idle" | "connecting" | "live" | "error";

export interface TranscriptMessage {
  id: string;
  speaker: "visitor" | "lucia";
  text: string;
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

  const wsRef = useRef<WebSocket | null>(null);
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
    const clean = chunk;
    if (!clean) return;
    setTranscript((prev) => {
      const last = prev[prev.length - 1];
      if (last && last.speaker === speaker) {
        const updated = [...prev];
        updated[updated.length - 1] = {
          ...last,
          text: last.text + clean,
        };
        return updated;
      }
      return [
        ...prev,
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          speaker,
          text: clean,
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

  const playOutputChunk = useCallback(
    (base64Pcm: string) => {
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
    },
    []
  );

  const cleanupResources = useCallback(() => {
    stopQueuedOutput();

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
      try {
        if (wsRef.current.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({ type: "stop" }));
        }
        wsRef.current.close();
      } catch {
        // Ignore
      }
      wsRef.current = null;
    }

    setInputLevel(0);
    setOutputLevel(0);
    setIsSpeaking(false);
  }, [stopQueuedOutput]);

  const startSession = useCallback(
    async (initialPrompt?: string) => {
      if (connectionState === "connecting" || connectionState === "live") {
        if (initialPrompt && wsRef.current?.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({ type: "text", text: initialPrompt }));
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

        let stream: MediaStream | null = null;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            audio: {
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
            },
          });
          streamRef.current = stream;
        } catch {
          // Allow text-triggered audio playback even if microphone permission is unavailable
          setIsMuted(true);
          isMutedRef.current = true;
          if (!initialPrompt) {
            throw new Error(
              "Accès au microphone refusé. Autorisez le micro ou utilisez les suggestions écrites ci-dessous."
            );
          }
        }

        const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
        const ws = new WebSocket(
          `${protocol}//${window.location.host}/api/live?lang=${encodeURIComponent(languageRef.current)}`
        );
        wsRef.current = ws;

        ws.onmessage = (event) => {
          try {
            const msg = JSON.parse(event.data as string) as {
              type: string;
              data?: string;
              text?: string;
              message?: string;
              reason?: string;
            };

            if (msg.type === "ready") {
              setConnectionState("live");

              if (stream && inputCtxRef.current) {
                const source = inputCtxRef.current.createMediaStreamSource(stream);
                const processor = inputCtxRef.current.createScriptProcessor(4096, 1, 1);
                sourceRef.current = source;
                processorRef.current = processor;

                const silentGain = inputCtxRef.current.createGain();
                silentGain.gain.value = 0;

                processor.onaudioprocess = (audioEvent) => {
                  if (isMutedRef.current || wsRef.current?.readyState !== WebSocket.OPEN) {
                    setInputLevel(0);
                    return;
                  }
                  const channelData = audioEvent.inputBuffer.getChannelData(0);
                  setInputLevel(computeRms(channelData));
                  const base64 = pcmFloat32ToBase64(channelData);
                  wsRef.current.send(JSON.stringify({ type: "audio", data: base64 }));
                };

                source.connect(processor);
                processor.connect(silentGain);
                silentGain.connect(inputCtxRef.current.destination);
              }

              const openingPrompt =
                initialPrompt ??
                "Présente-toi brièvement comme Lucia, l'assistante de Fadel EL KAHL, et accueille le visiteur avec chaleur.";
              ws.send(JSON.stringify({ type: "text", text: openingPrompt }));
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
          } catch {
            // Ignore malformed messages
          }
        };

        ws.onerror = () => {
          setErrorMessage("Connexion WebSocket interrompue avec le studio vocal.");
          setConnectionState("error");
          cleanupResources();
        };

        ws.onclose = () => {
          setConnectionState((curr) => (curr === "error" ? "error" : "idle"));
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
    [appendTranscriptChunk, cleanupResources, connectionState, playOutputChunk, stopQueuedOutput]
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

      if (connectionState !== "live" || wsRef.current?.readyState !== WebSocket.OPEN) {
        await startSession(trimmed);
        return;
      }

      wsRef.current.send(JSON.stringify({ type: "text", text: trimmed }));
      setTranscript((prev) => [
        ...prev,
        {
          id: `${Date.now()}-visitor`,
          speaker: "visitor",
          text: trimmed,
        },
      ]);
    },
    [connectionState, startSession]
  );

  const setLanguageMode = useCallback((mode: LanguageMode) => {
    setLanguageModeState(mode);
    languageRef.current = mode;
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: "context", language: mode }));
    }
  }, []);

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
