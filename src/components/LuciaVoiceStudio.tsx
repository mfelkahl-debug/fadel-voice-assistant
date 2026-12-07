import { useEffect, useRef, useState, type FormEvent } from "react";
import { AlertCircle, Mic, MicOff, PhoneOff, Send, Trash2, Volume2 } from "lucide-react";
import { BotanicalArtwork } from "./BotanicalArtwork.tsx";
import { LUCIA_LANGUAGES } from "../data/fadelCv.ts";
import type { LiveConnectionState, TranscriptMessage } from "../hooks/useLuciaLive.ts";
import type { LanguageMode } from "../server/luciaPrompt.ts";

interface LuciaVoiceStudioProps {
  connectionState: LiveConnectionState;
  languageMode: LanguageMode;
  isMuted: boolean;
  isSpeaking: boolean;
  inputLevel: number;
  outputLevel: number;
  errorMessage: string | null;
  transcript: TranscriptMessage[];
  onStart: (prompt?: string) => void;
  onStop: () => void;
  onToggleMute: () => void;
  onSendText: (text: string) => void;
  onLanguageChange: (mode: LanguageMode) => void;
  onClearTranscript: () => void;
}

export function LuciaVoiceStudio({
  connectionState,
  languageMode,
  isMuted,
  isSpeaking,
  inputLevel,
  outputLevel,
  errorMessage,
  transcript,
  onStart,
  onStop,
  onToggleMute,
  onSendText,
  onLanguageChange,
  onClearTranscript,
}: LuciaVoiceStudioProps) {
  const [draft, setDraft] = useState("");
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [transcript]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    onSendText(draft);
    setDraft("");
  };

  const stateLabel =
    connectionState === "connecting"
      ? "Connexion au studio vocal..."
      : connectionState === "live"
      ? isSpeaking
        ? "Lucia vous répond"
        : isMuted
        ? "Microphone coupé · Échange écrit actif"
        : "Lucia vous écoute"
      : connectionState === "error"
      ? "Session interrompue"
      : "Prête pour l'entretien vocal";

  return (
    <section
      id="lucia-studio"
      aria-label="Studio vocal de Lucia"
      className="h-full flex flex-col justify-between rounded-2xl bg-[#211b15]/90 border border-[#f3ede2]/12 p-6 md:p-8 shadow-2xl shadow-black/30"
    >
      {/* Top studio metadata + language segmented control */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-editorial text-2xl font-medium tracking-tight text-[#f6f1e7]">
              Lucia
            </h2>
            <p className="text-xs text-[#cfc4b2]">
              Voix féminine · Accent marseillais · FR / ES / PT / Darija
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs font-medium text-[#b5cc9f]">
            {isSpeaking ? (
              <Volume2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            ) : (
              <Mic className="w-4 h-4 shrink-0" aria-hidden="true" />
            )}
            <span>{stateLabel}</span>
          </div>
        </div>

        {/* Interactive language selector */}
        <div
          role="group"
          aria-label="Langue principale de Lucia"
          className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#16120e] border border-[#f3ede2]/10"
        >
          {LUCIA_LANGUAGES.map((lang) => {
            const active = languageMode === lang.id;
            return (
              <button
                key={lang.id}
                type="button"
                onClick={() => onLanguageChange(lang.id)}
                className={`flex-1 min-w-fit px-3 py-2 text-xs font-medium rounded-lg transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9bbf80] ${
                  active
                    ? "bg-[#2f4532] text-[#f6f1e7]"
                    : "text-[#cfc4b2] hover:text-[#f6f1e7] hover:bg-[#f3ede2]/5"
                }`}
              >
                {lang.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Central artistic botanical visualizer & call controls */}
      <div className="py-6 flex flex-col items-center gap-5">
        <BotanicalArtwork
          connectionState={connectionState}
          isSpeaking={isSpeaking}
          inputLevel={inputLevel}
          outputLevel={outputLevel}
        />

        <div className="flex flex-wrap items-center justify-center gap-3">
          {connectionState === "live" || connectionState === "connecting" ? (
            <>
              <button
                type="button"
                onClick={onToggleMute}
                disabled={connectionState === "connecting"}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-xl border border-[#f3ede2]/20 bg-[#2a221b] text-[#f6f1e7] hover:bg-[#352b22] transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9bbf80]"
              >
                {isMuted ? (
                  <>
                    <MicOff className="w-4 h-4 text-[#d3a372]" aria-hidden="true" />
                    <span>Réactiver micro</span>
                  </>
                ) : (
                  <>
                    <Mic className="w-4 h-4 text-[#9bbf80]" aria-hidden="true" />
                    <span>Couper micro</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={onStop}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium rounded-xl bg-[#7b4332] text-[#f8f4ec] hover:bg-[#8e4e3b] transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#d3a372]"
              >
                <PhoneOff className="w-4 h-4" aria-hidden="true" />
                <span>Terminer</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => onStart()}
              className="inline-flex items-center gap-2.5 px-6 py-3 text-sm font-medium rounded-xl bg-[#4f704c] text-[#faf6ee] hover:bg-[#5c8159] transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9bbf80]"
            >
              <Mic className="w-4 h-4" aria-hidden="true" />
              <span>Démarrer l'échange vocal</span>
            </button>
          )}
        </div>
      </div>

      {/* Error banner (never color-only) */}
      {errorMessage && (
        <div
          role="alert"
          className="mb-4 flex items-start gap-2.5 rounded-xl border border-[#c97b63]/40 bg-[#3a221b]/80 px-4 py-3 text-xs text-[#f6d9ce]"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#e59d86]" aria-hidden="true" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Live transcription & text fallback bar */}
      <div className="space-y-3 border-t border-[#f3ede2]/12 pt-4">
        <div className="flex items-center justify-between text-xs text-[#bcae9b]">
          <span>Transcription en direct</span>
          {transcript.length > 0 && (
            <button
              type="button"
              onClick={onClearTranscript}
              className="inline-flex items-center gap-1.5 text-[#bcae9b] hover:text-[#f6f1e7] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Effacer</span>
            </button>
          )}
        </div>

        <div className="h-36 overflow-y-auto pr-1 space-y-3 text-sm leading-relaxed">
          {transcript.length === 0 ? (
            <p className="text-xs text-[#a59784] leading-relaxed">
              Démarrez l'appel ou cliquez sur une question en français, espagnol, portugais ou arabe
              marocain pour entendre Lucia présenter le parcours de Fadel.
            </p>
          ) : (
            transcript.map((item) => (
              <div
                key={item.id}
                className="border-b border-[#f3ede2]/8 pb-2.5 last:border-b-0 last:pb-0"
              >
                <div className="text-xs font-medium text-[#b5cc9f] mb-0.5">
                  {item.speaker === "lucia" ? "Lucia" : "Vous"}
                </div>
                <p className="text-[#ebe3d4] text-[13px]">{item.text}</p>
              </div>
            ))
          )}
          <div ref={transcriptEndRef} />
        </div>

        <form onSubmit={handleSubmit} className="flex items-center gap-2 pt-1">
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Poser une question à Lucia (FR, ES, PT, Darija)..."
            aria-label="Poser une question écrite à Lucia"
            className="flex-1 min-w-0 rounded-xl bg-[#17130f] border border-[#f3ede2]/15 px-3.5 py-2.5 text-sm text-[#f6f1e7] placeholder:text-[#8f8270] focus:outline-none focus:border-[#9bbf80]"
          />
          <button
            type="submit"
            disabled={!draft.trim()}
            aria-label="Envoyer la question"
            className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-[#344936] text-[#f6f1e7] hover:bg-[#415c44] transition-colors duration-150 shrink-0 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9bbf80]"
          >
            <Send className="w-4 h-4" aria-hidden="true" />
          </button>
        </form>
      </div>
    </section>
  );
}
