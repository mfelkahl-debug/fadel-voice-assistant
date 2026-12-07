import { useState } from "react";
import { ArrowUpRight, FileText, Mail, MapPin, Mic, Phone } from "lucide-react";
import {
  CERTIFICATIONS,
  CORE_SKILLS,
  CV_PDF_PATH,
  EDUCATION,
  EXPERIENCES,
  FADEL_LANGUAGES,
  FADEL_PROFILE,
  INTERESTS,
  LUCIA_LANGUAGES,
} from "./data/fadelCv.ts";
import { useLuciaLive } from "./hooks/useLuciaLive.ts";
import { LuciaVoiceStudio } from "./components/LuciaVoiceStudio.tsx";
import { CvPreviewModal } from "./components/CvPreviewModal.tsx";

export default function App() {
  const [isCvModalOpen, setIsCvModalOpen] = useState(false);

  const {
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
  } = useLuciaLive();

  const handlePrimaryVoiceAction = () => {
    const studioEl = document.getElementById("lucia-studio");
    if (studioEl) {
      studioEl.scrollIntoView({ behavior: "smooth", block: "center" });
    }
    if (connectionState === "idle" || connectionState === "error") {
      void startSession();
    }
  };

  const handleStarterPrompt = (langId: (typeof LUCIA_LANGUAGES)[number]["id"], prompt: string) => {
    setLanguageMode(langId);
    void sendTextMessage(prompt);
  };

  return (
    <div className="min-h-screen artistic-canvas relative text-[#f3ede2]">
      <div className="pointer-events-none fixed inset-0 canvas-grain" aria-hidden="true" />

      {/* Top Navigation Bar — strict 3-zone contract */}
      <header className="sticky top-0 z-30 backdrop-blur-md bg-[#18130f]/80 border-b border-[#f3ede2]/10">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="font-editorial text-2xl font-medium tracking-tight text-[#f6f1e7] whitespace-nowrap shrink-0"
          >
            {FADEL_PROFILE.fullName}
          </a>

          <nav
            aria-label="Navigation principale"
            className="hidden md:flex items-center gap-7 text-sm text-[#d6cab7]"
          >
            <a
              href="#lucia-studio"
              className="hover:text-[#f6f1e7] transition-colors whitespace-nowrap shrink-0"
            >
              Lucia
            </a>
            <a
              href="#parcours"
              className="hover:text-[#f6f1e7] transition-colors whitespace-nowrap shrink-0"
            >
              Parcours
            </a>
            <a
              href="#formation"
              className="hover:text-[#f6f1e7] transition-colors whitespace-nowrap shrink-0"
            >
              Formation
            </a>
            <a
              href="#contact"
              className="hover:text-[#f6f1e7] transition-colors whitespace-nowrap shrink-0"
            >
              Contact
            </a>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={handlePrimaryVoiceAction}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-xl bg-[#4f704c] text-[#faf6ee] hover:bg-[#5c8159] transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9bbf80]"
            >
              <Mic className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Parler à Lucia</span>
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="relative z-10 max-w-6xl mx-auto px-6">
        {/* Hero Split Section */}
        <section className="pt-12 pb-14 md:pt-16 md:pb-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            {/* Left Editorial Column */}
            <div className="lg:col-span-6 flex flex-col justify-between gap-8">
              <div className="space-y-6">
                <p className="text-xs tracking-wide text-[#b5cc9f]">
                  {FADEL_PROFILE.targetRole} · {FADEL_PROFILE.location} · Master 2 ESCE
                </p>

                <h1 className="font-editorial text-4xl sm:text-5xl lg:text-[3.5rem] font-normal leading-[1.08] tracking-tight text-[#f7f2e9]">
                  L'art de bâtir des partenariats durables, raconté par Lucia.
                </h1>

                <p className="text-base leading-relaxed text-[#d9cebc] max-w-xl">
                  {FADEL_PROFILE.summary}
                </p>

                <div className="flex flex-wrap items-center gap-4 pt-1">
                  <button
                    type="button"
                    onClick={handlePrimaryVoiceAction}
                    className="inline-flex items-center gap-2.5 px-6 py-3 text-sm font-medium rounded-xl bg-[#4f704c] text-[#faf6ee] hover:bg-[#5c8159] transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9bbf80]"
                  >
                    <Mic className="w-4 h-4" aria-hidden="true" />
                    <span>
                      {connectionState === "live" ? "Appel en cours avec Lucia" : "Échanger avec Lucia"}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsCvModalOpen(true)}
                    className="inline-flex items-center gap-2 px-5 py-3 text-sm font-medium rounded-xl border border-[#f3ede2]/20 text-[#f3ede2] hover:bg-[#f3ede2]/8 transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9bbf80]"
                  >
                    <FileText className="w-4 h-4 text-[#c8a978]" aria-hidden="true" />
                    <span>Consulter le CV (PDF)</span>
                  </button>
                </div>
              </div>

              {/* Multilingual Starter Prompts for Lucia */}
              <div className="border-t border-[#f3ede2]/12 pt-6 space-y-3">
                <p className="text-xs text-[#bcae9b]">
                  Lancer directement la conversation dans l'une des 4 langues de Lucia :
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {LUCIA_LANGUAGES.filter((l) => l.id !== "auto").map((lang) => (
                    <button
                      key={lang.id}
                      type="button"
                      onClick={() => handleStarterPrompt(lang.id, lang.greetingPrompt)}
                      className="text-left rounded-xl border border-[#f3ede2]/12 bg-[#221c16]/70 px-4 py-3 hover:border-[#9bbf80]/50 hover:bg-[#273528]/70 transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9bbf80]"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs font-medium text-[#b5cc9f]">
                        <span>{lang.label}</span>
                        <span className="text-[#c8a978]">{lang.nativeLabel}</span>
                      </div>
                      <p className="mt-1 text-xs text-[#ded4c3] line-clamp-2">
                        {lang.greetingPrompt}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Right Column — Lucia Real-Time Voice Studio */}
            <div className="lg:col-span-6">
              <LuciaVoiceStudio
                connectionState={connectionState}
                languageMode={languageMode}
                isMuted={isMuted}
                isSpeaking={isSpeaking}
                inputLevel={inputLevel}
                outputLevel={outputLevel}
                errorMessage={errorMessage}
                transcript={transcript}
                onStart={(prompt) => void startSession(prompt)}
                onStop={stopSession}
                onToggleMute={toggleMute}
                onSendText={(txt) => void sendTextMessage(txt)}
                onLanguageChange={setLanguageMode}
                onClearTranscript={clearTranscript}
              />
            </div>
          </div>

          {/* Full-width Key Highlights Strip */}
          <div className="mt-12 grid grid-cols-2 lg:grid-cols-4 gap-6 border-y border-[#f3ede2]/12 py-7">
            <div>
              <div className="font-editorial text-3xl font-medium text-[#f7f2e9] tabular-nums">
                4+ ans
              </div>
              <div className="mt-1 text-xs text-[#c5b9a6]">
                Expérience terrain B2B & retail
              </div>
            </div>
            <div>
              <div className="font-editorial text-3xl font-medium text-[#f7f2e9] tabular-nums">
                2024 – Présent
              </div>
              <div className="mt-1 text-xs text-[#c5b9a6]">
                Commercial comptes B2B · Porcelanosa
              </div>
            </div>
            <div>
              <div className="font-editorial text-3xl font-medium text-[#f7f2e9] tabular-nums">
                4 langues
              </div>
              <div className="mt-1 text-xs text-[#c5b9a6]">
                Voix de Lucia : FR · ES · PT · Darija
              </div>
            </div>
            <div>
              <div className="font-editorial text-3xl font-medium text-[#f7f2e9] tabular-nums">
                Master 2
              </div>
              <div className="mt-1 text-xs text-[#c5b9a6]">
                Ingénierie d'Affaires · ESCE Paris
              </div>
            </div>
          </div>
        </section>

        {/* Professional Experience Section */}
        <section id="parcours" className="py-12 md:py-16 border-b border-[#f3ede2]/12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12">
            <div className="lg:col-span-4 space-y-3">
              <p className="text-xs text-[#b5cc9f]">01. Parcours professionnel</p>
              <h2 className="font-editorial text-3xl md:text-4xl font-normal text-[#f7f2e9]">
                Vente complexe et gestion de comptes
              </h2>
              <p className="text-sm leading-relaxed text-[#cfc4b2]">
                De la coordination terrain à la négociation multi-interlocuteurs pour des projets
                d'envergure nationale.
              </p>
            </div>

            <div className="lg:col-span-8 divide-y divide-[#f3ede2]/12">
              {EXPERIENCES.map((exp) => (
                <article key={`${exp.company}-${exp.period}`} className="py-6 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="font-editorial text-2xl font-medium text-[#f6f1e7]">
                      {exp.role} <span className="text-[#c8a978]">— {exp.company}</span>
                    </h3>
                    <div className="text-xs text-[#bcae9b] tabular-nums">
                      {exp.location} · {exp.period}
                    </div>
                  </div>
                  <ul className="mt-3 space-y-2 text-sm leading-relaxed text-[#ded4c3]">
                    {exp.highlights.map((line) => (
                      <li key={line} className="flex items-start gap-2.5">
                        <span className="text-[#9bbf80] select-none" aria-hidden="true">
                          —
                        </span>
                        <span>{line}</span>
                      </li>
                    ))}
                  </ul>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Education, Skills & Certifications Section */}
        <section id="formation" className="py-12 md:py-16 border-b border-[#f3ede2]/12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12">
            {/* Academic Track */}
            <div className="lg:col-span-6 rounded-2xl bg-[#202b22]/75 border border-[#f3ede2]/12 p-6 md:p-8 space-y-6">
              <div>
                <p className="text-xs text-[#b5cc9f]">02. Formation académique</p>
                <h2 className="mt-2 font-editorial text-3xl font-normal text-[#f7f2e9]">
                  Ingénierie d'affaires & développement commercial
                </h2>
              </div>

              <div className="divide-y divide-[#f3ede2]/12">
                {EDUCATION.map((edu) => (
                  <div key={edu.degree} className="py-4 first:pt-0 last:pb-0">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h3 className="text-base font-medium text-[#f6f1e7]">{edu.degree}</h3>
                      <span className="text-xs text-[#c8a978] tabular-nums">{edu.period}</span>
                    </div>
                    <p className="mt-1 text-sm text-[#cfc4b2]">
                      {edu.institution} · {edu.city}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {/* Skills, Certifications & Languages */}
            <div className="lg:col-span-6 rounded-2xl bg-[#241c15]/85 border border-[#f3ede2]/12 p-6 md:p-8 space-y-6">
              <div>
                <p className="text-xs text-[#c8a978]">03. Expertise & outils</p>
                <h2 className="mt-2 font-editorial text-3xl font-normal text-[#f7f2e9]">
                  Compétences, certifications & langues
                </h2>
              </div>

              <div className="space-y-5 text-sm">
                <div>
                  <h3 className="text-xs font-medium text-[#b5cc9f] mb-1.5">Compétences clés</h3>
                  <p className="text-[#e5dccb] leading-relaxed">{CORE_SKILLS.join(" · ")}</p>
                </div>

                <div className="border-t border-[#f3ede2]/10 pt-4">
                  <h3 className="text-xs font-medium text-[#b5cc9f] mb-1.5">Certifications</h3>
                  <p className="text-[#e5dccb] leading-relaxed tabular-nums">
                    {CERTIFICATIONS.join(" · ")}
                  </p>
                </div>

                <div className="border-t border-[#f3ede2]/10 pt-4">
                  <h3 className="text-xs font-medium text-[#b5cc9f] mb-2">
                    Langues maîtrisées par Fadel
                  </h3>
                  <ul className="space-y-1.5 text-[#e5dccb]">
                    {FADEL_LANGUAGES.map((item) => (
                      <li key={item.name} className="flex flex-wrap justify-between gap-2">
                        <span className="font-medium">{item.name}</span>
                        <span className="text-[#bfb3a0] text-xs">{item.level}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="border-t border-[#f3ede2]/10 pt-4">
                  <h3 className="text-xs font-medium text-[#b5cc9f] mb-1.5">Centres d'intérêt</h3>
                  <p className="text-[#e5dccb]">{INTERESTS.join(" · ")}</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Contact Section */}
        <section id="contact" className="py-14 md:py-20">
          <div className="rounded-2xl bg-[#1f2920]/80 border border-[#f3ede2]/12 p-8 md:p-12 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-8">
            <div className="space-y-3 max-w-xl">
              <p className="text-xs text-[#b5cc9f]">04. Prendre contact</p>
              <h2 className="font-editorial text-3xl md:text-4xl font-normal text-[#f7f2e9]">
                Discutons d'une opportunité Key Account Manager
              </h2>
              <p className="text-sm leading-relaxed text-[#d6cab7]">
                Disponible à Paris et en Île-de-France pour échanger autour de vos comptes
                stratégiques et partenariats B2B.
              </p>
            </div>

            <div className="space-y-3 text-sm text-[#efe7da] tabular-nums">
              <a
                href={`tel:${FADEL_PROFILE.phone.replaceAll(".", "")}`}
                className="flex items-center gap-3 hover:text-[#b5cc9f] transition-colors"
              >
                <Phone className="w-4 h-4 text-[#c8a978] shrink-0" aria-hidden="true" />
                <span>{FADEL_PROFILE.phone}</span>
              </a>
              <a
                href={`mailto:${FADEL_PROFILE.email}`}
                className="flex items-center gap-3 hover:text-[#b5cc9f] transition-colors"
              >
                <Mail className="w-4 h-4 text-[#c8a978] shrink-0" aria-hidden="true" />
                <span>{FADEL_PROFILE.email}</span>
              </a>
              <div className="flex items-center gap-3 text-[#cfc4b2]">
                <MapPin className="w-4 h-4 text-[#c8a978] shrink-0" aria-hidden="true" />
                <span>{FADEL_PROFILE.location}</span>
              </div>
              <div className="pt-2">
                <a
                  href={CV_PDF_PATH}
                  download="CV_Fadel_EL_KAHL_Key_Account_Manager.pdf"
                  className="inline-flex items-center gap-2 text-xs font-medium text-[#b5cc9f] hover:text-[#d5e5c4] transition-colors"
                >
                  <span>Télécharger le CV officiel (PDF)</span>
                  <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                </a>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="relative z-10 border-t border-[#f3ede2]/10 py-6">
        <div className="max-w-6xl mx-auto px-6 flex flex-wrap items-center justify-between gap-4 text-xs text-[#a99c89]">
          <span>Fadel EL KAHL · Key Account Manager</span>
          <span>Lucia · Assistante vocale FR · ES · PT · الدارجة</span>
        </div>
      </footer>

      <CvPreviewModal isOpen={isCvModalOpen} onClose={() => setIsCvModalOpen(false)} />
    </div>
  );
}
