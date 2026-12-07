import type { LiveConnectionState } from "../hooks/useLuciaLive.ts";

interface BotanicalArtworkProps {
  connectionState: LiveConnectionState;
  isSpeaking: boolean;
  inputLevel: number;
  outputLevel: number;
}

export function BotanicalArtwork({
  connectionState,
  isSpeaking,
  inputLevel,
  outputLevel,
}: BotanicalArtworkProps) {
  const activeEnergy = isSpeaking ? Math.max(0.25, outputLevel) : inputLevel;
  const outerScale = 1 + activeEnergy * 0.14;
  const innerScale = 1 + activeEnergy * 0.22;
  const ringOpacity = connectionState === "live" ? 0.55 + activeEnergy * 0.45 : 0.3;

  return (
    <div
      className="relative flex items-center justify-center w-44 h-44 mx-auto select-none"
      aria-hidden="true"
    >
      {/* Ambient botanical halo */}
      <div
        className="absolute inset-2 rounded-full transition-transform duration-150 ease-out"
        style={{
          background:
            "radial-gradient(circle, rgba(143, 181, 115, 0.24) 0%, rgba(120, 82, 50, 0.16) 55%, transparent 74%)",
          transform: `scale(${outerScale})`,
          opacity: ringOpacity,
        }}
      />

      {/* Fine artistic botanical & acoustic SVG */}
      <svg
        viewBox="0 0 200 200"
        className="w-full h-full overflow-visible"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <linearGradient id="luciaRingWarm" x1="20" y1="20" x2="180" y2="180" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#A6C48A" stopOpacity="0.85" />
            <stop offset="50%" stopColor="#D3B17D" stopOpacity="0.7" />
            <stop offset="100%" stopColor="#7C5638" stopOpacity="0.85" />
          </linearGradient>
          <radialGradient id="luciaCore" cx="50%" cy="45%" r="55%">
            <stop offset="0%" stopColor="#3B543E" />
            <stop offset="65%" stopColor="#263628" />
            <stop offset="100%" stopColor="#241B14" />
          </radialGradient>
        </defs>

        {/* Outer orbital ring */}
        <circle
          cx="100"
          cy="100"
          r="84"
          stroke="url(#luciaRingWarm)"
          strokeWidth="1"
          strokeDasharray="4 6"
          opacity={connectionState === "live" ? 0.75 : 0.38}
        />

        {/* Dynamic breathing ring */}
        <circle
          cx="100"
          cy="100"
          r="66"
          stroke="#9BBF80"
          strokeWidth={isSpeaking ? "1.5" : "1"}
          opacity={ringOpacity}
          style={{
            transformOrigin: "100px 100px",
            transform: `scale(${innerScale})`,
            transition: "transform 140ms cubic-bezier(0.16, 1, 0.3, 1)",
          }}
        />

        {/* Core medallion */}
        <circle cx="100" cy="100" r="52" fill="url(#luciaCore)" stroke="rgba(243, 237, 226, 0.16)" strokeWidth="1" />

        {/* Artistic Mediterranean olive leaf arcs */}
        <path
          d="M66 116C76 92 98 78 134 84C122 108 100 122 66 116Z"
          stroke="#C8A978"
          strokeWidth="1.1"
          strokeOpacity="0.65"
          fill="rgba(166, 196, 138, 0.08)"
        />
        <path
          d="M74 84C92 78 112 92 126 116C102 118 82 106 74 84Z"
          stroke="#9BBF80"
          strokeWidth="1.1"
          strokeOpacity="0.7"
          fill="rgba(200, 169, 120, 0.06)"
        />

        {/* Subtle acoustic harmonic bars in the center */}
        <g stroke="#F3EDE2" strokeWidth="1.6" strokeLinecap="round" opacity="0.9">
          <line
            x1="84"
            y1={100 - (6 + activeEnergy * 12)}
            x2="84"
            y2={100 + (6 + activeEnergy * 12)}
          />
          <line
            x1="92"
            y1={100 - (10 + activeEnergy * 20)}
            x2="92"
            y2={100 + (10 + activeEnergy * 20)}
          />
          <line
            x1="100"
            y1={100 - (14 + activeEnergy * 26)}
            x2="100"
            y2={100 + (14 + activeEnergy * 26)}
          />
          <line
            x1="108"
            y1={100 - (10 + activeEnergy * 18)}
            x2="108"
            y2={100 + (10 + activeEnergy * 18)}
          />
          <line
            x1="116"
            y1={100 - (6 + activeEnergy * 12)}
            x2="116"
            y2={100 + (6 + activeEnergy * 12)}
          />
        </g>
      </svg>
    </div>
  );
}
