import "dotenv/config";
import express from "express";
import http from "http";
import path from "path";
import { fileURLToPath } from "url";
import { WebSocketServer, WebSocket } from "ws";
import { GoogleGenAI, LiveServerMessage, Modality } from "@google/genai";
import { buildLuciaSystemInstruction, LanguageMode } from "./src/server/luciaPrompt.ts";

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

function sendJson(ws: WebSocket, payload: Record<string, unknown>) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function normalizeLanguageMode(lang?: string): LanguageMode {
  if (lang === "fr" || lang === "es" || lang === "pt" || lang === "ary" || lang === "auto") {
    return lang;
  }
  return "auto";
}

async function startServer() {
  const app = express();
  const server = http.createServer(app);
  const PORT = 3000;

  app.use(express.json());

  app.get("/api/health", (_req, res) => {
    res.json({
      ok: true,
      hasApiKey: Boolean(process.env.GEMINI_API_KEY),
    });
  });

  // WebSocket server dedicated to Gemini Live API bridge
  const wss = new WebSocketServer({ noServer: true });

  server.on("upgrade", (request, socket, head) => {
    const reqUrl = new URL(request.url ?? "/", `http://${request.headers.host ?? "localhost"}`);
    if (reqUrl.pathname === "/api/live") {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit("connection", ws, request);
      });
    } else if (process.env.NODE_ENV === "production") {
      socket.destroy();
    }
  });

  wss.on("connection", (clientWs: WebSocket, request) => {
    const reqUrl = new URL(request.url ?? "/", `http://${request.headers.host ?? "localhost"}`);
    const initialLang = normalizeLanguageMode(reqUrl.searchParams.get("lang") ?? undefined);

    if (!process.env.GEMINI_API_KEY) {
      sendJson(clientWs, {
        type: "error",
        message: "GEMINI_API_KEY manquante dans Settings > Secrets.",
      });
      clientWs.close(1011, "Missing API key");
      return;
    }

    let session: LiveSession | null = null;
    let isClosed = false;

    const closeUpstream = () => {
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

    const connectToLive = async (lang: LanguageMode) => {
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
            systemInstruction: buildLuciaSystemInstruction(lang),
          },
          callbacks: {
            onmessage: (message: LiveServerMessage) => {
              const content = message.serverContent;

              if (content?.inputTranscription?.text) {
                sendJson(clientWs, {
                  type: "inputTranscript",
                  text: content.inputTranscription.text,
                });
              }

              if (content?.outputTranscription?.text) {
                sendJson(clientWs, {
                  type: "outputTranscript",
                  text: content.outputTranscription.text,
                });
              }

              for (const part of content?.modelTurn?.parts ?? []) {
                if (part.inlineData?.data) {
                  sendJson(clientWs, {
                    type: "audio",
                    data: part.inlineData.data,
                  });
                }
              }

              if (content?.interrupted) {
                sendJson(clientWs, { type: "interrupted" });
              }

              if (content?.turnComplete) {
                sendJson(clientWs, { type: "turnComplete" });
              }
            },
            onerror: (err: unknown) => {
              const msg = err instanceof Error ? err.message : "Erreur de connexion Gemini Live.";
              sendJson(clientWs, { type: "error", message: msg });
            },
            onclose: (event: { reason?: string }) => {
              if (!isClosed) {
                isClosed = true;
                sendJson(clientWs, {
                  type: "closed",
                  reason: event?.reason || "Session terminée",
                });
              }
            },
          },
        });

        if (isClosed || clientWs.readyState !== WebSocket.OPEN) {
          connectedSession.close();
          return;
        }

        session = connectedSession;
        sendJson(clientWs, { type: "ready" });
      } catch (err: unknown) {
        const msg =
          err instanceof Error
            ? err.message
            : "Impossible de démarrer la session vocale Gemini Live.";
        sendJson(clientWs, { type: "error", message: msg });
        clientWs.close(1011, "Live connection failed");
      }
    };

    const sessionReadyPromise = connectToLive(initialLang);

    clientWs.on("message", async (rawData) => {
      try {
        const msg = JSON.parse(rawData.toString()) as ClientControlMessage;
        await sessionReadyPromise;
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
          closeUpstream();
        }
      } catch (err: unknown) {
        const errorMsg = err instanceof Error ? err.message : "Erreur lors de l'envoi audio.";
        sendJson(clientWs, { type: "error", message: errorMsg });
      }
    });

    clientWs.on("close", () => {
      closeUpstream();
    });

    clientWs.on("error", () => {
      closeUpstream();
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
