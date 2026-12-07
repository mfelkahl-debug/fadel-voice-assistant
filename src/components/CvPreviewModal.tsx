import { useEffect } from "react";
import { Download, X } from "lucide-react";
import { CV_PDF_PATH } from "../data/fadelCv.ts";

interface CvPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function CvPreviewModal({ isOpen, onClose }: CvPreviewModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="cv-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 md:p-8"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl h-[85vh] flex flex-col rounded-2xl bg-[#1e1813] border border-[#f3ede2]/15 overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-[#f3ede2]/12">
          <div>
            <h2 id="cv-modal-title" className="font-editorial text-xl font-medium text-[#f6f1e7]">
              CV — Fadel EL KAHL
            </h2>
            <p className="text-xs text-[#bcae9b]">Account Manager · Paris & Île-de-France</p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <a
              href={CV_PDF_PATH}
              download="CV_Fadel_EL_KAHL_Key_Account_Manager.pdf"
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-xl bg-[#4f704c] text-[#faf6ee] hover:bg-[#5c8159] transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Télécharger le PDF</span>
            </a>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fermer l'aperçu du CV"
              className="inline-flex items-center justify-center w-9 h-9 rounded-xl border border-[#f3ede2]/15 text-[#e6dccb] hover:bg-[#f3ede2]/10 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="flex-1 bg-[#14100c]">
          <iframe
            src={CV_PDF_PATH}
            title="Curriculum Vitae de Fadel EL KAHL"
            className="w-full h-full border-0"
          />
        </div>
      </div>
    </div>
  );
}
