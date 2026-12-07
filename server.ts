import "dotenv/config";
import crypto from "crypto";
import express from "express";
import http from "http";
import path from "path";
import { fileURLToPath } from "url";
import { WebSocketServer, WebSocket } from "ws";
import { GoogleGenAI, type LiveServerMessage, Modality } from "@google/genai";
import { buildLuciaSystemInstruction, type LanguageMode } from "./src/server/luciaPrompt.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Dedicated Live API client configured with v1beta at module scope
const liveAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: "v1beta",
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

const LUCIA_VOICE_NAME = "Aoede";

type LiveSession = Awaited<ReturnType<typeof liveAi.live.connect>>;

interface ClientControlMessage {
  type: "start" | "audio" | "text" | "context" | "stop";
  language?: LanguageMode;
  data?: string;
  text?: string;
}

interface BridgeRecord {
  readyPromise: Promise<void>;
  sendInput: (msg: ClientControlMessage) => Promise<void>;
  close: () => void;
}

function normalizeLanguageMode(lang?: string): LanguageMode {
  if (lang === "fr" || lang === "es" || lang === "pt" || lang === "ary" || lang === "auto") {
    return lang;
  }
  return "auto";
}

function createLuciaLiveBridge(
  initialLang: LanguageMode,
  emit: (payload: Record<string, unknown>) => void,
  onFatalClose?: (reason: string) => void
): BridgeRecord {
  let session: LiveSession | null = null;
  let isClosed = false;

  const close = () => {
    if (isClosed) return;
    isClosed = true;
    if (session) {
      try {
        session.close();
      } catch {
        // Ignore close errors
      }
      session = null;
    }
  };

  const readyPromise = (async () => {
    try {
      const connectedSession = await liveAi.live.connect({
        model: "gemini-4-live",
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: {
                voiceName: LUCIA_VOICE_NAME,
              },
            },
          },
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          systemInstruction: buildLuciaSystemInstruction(initialLang),
        },
        callbacks: {
          onmessage: (message: LiveServerMessage) => {
            const content = message.serverContent;

            if (content?.inputTranscription?.text) {
              emit({
                type: "inputTranscript",
                text: content.inputTranscription.text,
              });
            }

            if (content?.outputTranscription?.text) {
              emit({
                type: "outputTranscript",
                text: content.outputTranscription.text,
              });
            }

            for (const part of content?.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                emit({
                  type: "audio",
                  data: part.inlineData.data,
                });
              }
            }

            if (content?.interrupted) {
              emit({ type: "interrupted" });
            }

            if (content?.turnComplete) {
              emit({ type: "turnComplete" });
            }
          },
          onerror: (err: unknown) => {
            const msg = err instanceof Error ? err.message : "Erreur de connexion Gemini Live.";
            emit({ type: "error", message: msg });
          },
          onclose: (event: { reason?: string }) => {
            if (!isClosed) {
              isClosed = true;
              emit({
                type: "closed",
                reason: event?.reason || "Session terminée",
              });
            }
          },
        },
      });

      if (isClosed) {
        connectedSession.close();
        return;
      }

      session = connectedSession;
      emit({ type: "ready" });
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : "Impossible de démarrer la session vocale Gemini Live.";
      emit({ type: "error", message: msg });
      close();
      onFatalClose?.(msg);
    }
  })();

  const sendInput = async (msg: ClientControlMessage) => {
    await readyPromise;
    if (!session || isClosed) return;

    if (msg.type === "audio" && msg.data) {
      session.sendRealtimeInput({
        audio: {
          data: msg.data,
          mimeType: "audio/pcm;rate=16000",
        },
      });
    } else if (msg.type === "text" && msg.text) {
      session.sendRealtimeInput({
        text: msg.text,
      });
    } else if (msg.type === "context" && msg.language) {
      const nextLang = normalizeLanguageMode(msg.language);
      session.sendContextUpdate({
        systemInstruction: buildLuciaSystemInstruction(nextLang),
      });
    } else if (msg.type === "stop") {
      close();
    }
  };

  return { readyPromise, sendInput, close };
}

function sendJson(ws: WebSocket, payload: Record<string, unknown>) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

async function startServer() {
  const app = express();
  const server = http.createServer(app);
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: "2mb" }));

  app.get("/api/health", (_req, res) => {
    res.json({
      ok: true,
      hasApiKey: Boolean(process.env.GEMINI_API_KEY),
    });
  });

  // SSE + HTTP POST Live Session Store (resilient fallback when proxies block WebSockets)
  const sseSessions = new Map<string, BridgeRecord>();

  app.get("/api/live/stream", (req, res) => {
    const initialLang = normalizeLanguageMode(
      typeof req.query.lang === "string" ? req.query.lang : undefined
    );

    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");
    res.flushHeaders?.();

    const writeSse = (payload: Record<string, unknown>) => {
      if (!res.writableEnded) {
        res.write(`data: ${JSON.stringify(payload)}\n\n`);
      }
    };

    if (!process.env.GEMINI_API_KEY) {
      writeSse({
        type: "error",
        message: "GEMINI_API_KEY manquante dans Settings > Secrets.",
      });
      res.end();
      return;
    }

    const sessionId = crypto.randomUUID();
    writeSse({ type: "session", sessionId });

    const keepalive = setInterval(() => {
      if (!res.writableEnded) {
        res.write(": keepalive\n\n");
      }
    }, 15000);

    const bridge = createLuciaLiveBridge(
      initialLang,
      (payload) => {
        writeSse(payload);
        if (payload.type === "closed" || payload.type === "error") {
          clearInterval(keepalive);
          sseSessions.delete(sessionId);
          if (!res.writableEnded) {
            res.end();
          }
        }
      },
      () => {
        clearInterval(keepalive);
        sseSessions.delete(sessionId);
        if (!res.writableEnded) {
          res.end();
        }
      }
    );

    sseSessions.set(sessionId, bridge);

    req.on("close", () => {
      clearInterval(keepalive);
      sseSessions.delete(sessionId);
      bridge.close();
    });
  });

  app.post("/api/live/input", async (req, res) => {
    const body = req.body as (ClientControlMessage & { sessionId?: string }) | undefined;
    const sessionId = body?.sessionId;
    if (!sessionId || !body?.type) {
      res.status(400).json({ error: "Paramètres manquants." });
      return;
    }

    const bridge = sseSessions.get(sessionId);
    if (!bridge) {
      res.status(404).json({ error: "Session vocale expirée ou fermée." });
      return;
    }

    try {
      await bridge.sendInput(body);
      if (body.type === "stop") {
        sseSessions.delete(sessionId);
      }
      res.json({ ok: true });
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : "Erreur lors de l'envoi audio.";
      res.status(500).json({ error: errorMsg });
    }
  });

  // WebSocket server dedicated to Gemini Live API bridge
  const wss = new WebSocketServer({ noServer: true });

  const heartbeatInterval = setInterval(() => {
    for (const client of wss.clients) {
      const tracked = client as WebSocket & { isAlive?: boolean };
      if (tracked.isAlive === false) {
        tracked.terminate();
        continue;
      }
      tracked.isAlive = false;
      tracked.ping();
    }
  }, 20000);

  wss.on("close", () => {
    clearInterval(heartbeatInterval);
  });

  server.on("upgrade", (request, socket, head) => {
    let pathname = "/";
    try {
      const reqUrl = new URL(request.url ?? "/", "http://localhost");
      pathname = reqUrl.pathname;
    } catch {
      pathname = request.url ?? "/";
    }

    if (pathname === "/api/live") {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit("connection", ws, request);
      });
    } else if (process.env.NODE_ENV === "production") {
      socket.destroy();
    }
  });

  wss.on("connection", (clientWs: WebSocket, request) => {
    const trackedWs = clientWs as WebSocket & { isAlive?: boolean };
    trackedWs.isAlive = true;
    clientWs.on("pong", () => {
      trackedWs.isAlive = true;
    });

    const reqUrl = new URL(request.url ?? "/", "http://localhost");
    const initialLang = normalizeLanguageMode(reqUrl.searchParams.get("lang") ?? undefined);

    if (!process.env.GEMINI_API_KEY) {
      sendJson(clientWs, {
        type: "error",
        message: "GEMINI_API_KEY manquante dans Settings > Secrets.",
      });
      clientWs.close(1011, "Missing API key");
      return;
    }

    const bridge = createLuciaLiveBridge(
      initialLang,
      (payload) => sendJson(clientWs, payload),
      () => {
        if (clientWs.readyState === WebSocket.OPEN) {
          clientWs.close(1011, "Live connection failed");
        }
      }
    );

    clientWs.on("message", async (rawData) => {
      try {
        const msg = JSON.parse(rawData.toString()) as ClientControlMessage;
        await bridge.sendInput(msg);
      } catch (err: unknown) {
        const errorMsg = err instanceof Error ? err.message : "Erreur lors de l'envoi audio.";
        sendJson(clientWs, { type: "error", message: errorMsg });
      }
    });

    clientWs.on("close", () => {
      bridge.close();
    });

    clientWs.on("error", () => {
      bridge.close();
    });
  });

  if (process.env.NODE_ENV === "production") {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("/{*splat}", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  } else {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  }

  server.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
