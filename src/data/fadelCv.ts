import type { LanguageMode } from "../server/luciaPrompt.ts";

export interface ExperienceItem {
  role: string;
  company: string;
  location: string;
  period: string;
  highlights: string[];
}

export interface EducationItem {
  degree: string;
  institution: string;
  city: string;
  period: string;
}

export interface LanguageOption {
  id: LanguageMode;
  label: string;
  nativeLabel: string;
  greetingPrompt: string;
}

export const CV_PDF_PATH =
  "/assets/aistudio/CV_Fadel_EL_KAHL_-_Key_Account_Manager__FR__3429acd9.pdf";

export const FADEL_PROFILE = {
  fullName: "Fadel EL KAHL",
  targetRole: "Key Account Manager",
  location: "Paris & Île-de-France",
  phone: "07.71.60.36.54",
  email: "mf.elkahl@gmail.com",
  summary:
    "Étudiant en Master 2 Ingénierie d'Affaires à l'ESCE avec plus de 4 ans d'expérience terrain en vente complexe et gestion de portefeuille B2B. Habitué à défendre un positionnement premium et à négocier sur des cycles multi-interlocuteurs, orienté résultats et partenariats stratégiques au sein d'un grand groupe international.",
};

export const EXPERIENCES: ExperienceItem[] = [
  {
    role: "Commercial (Alternance)",
    company: "PORCELANOSA",
    location: "Paris & Arcueil",
    period: "2024 – Présent",
    highlights: [
      "Dépassement régulier des objectifs commerciaux et développement du chiffre d'affaires sur le portefeuille clients.",
      "Pilotage de comptes B2B sur des cycles de vente complexes, dont la rénovation multi-sites d'une enseigne nationale (acheteurs, directions financières, architectes et maîtres d'œuvre).",
      "Négociation d'offres sur mesure en défendant les marges et développement de partenariats d'apport d'affaires.",
      "Suivi complet du pipeline commercial (devis, facturation, fidélisation) sur Salesforce CRM et SAP.",
    ],
  },
  {
    role: "Conseiller Commercial Projets B2B & B2C (Alternance)",
    company: "SAINT MACLOU",
    location: "Paris",
    period: "2022 – 2024",
    highlights: [
      "Découverte des besoins, conseil technique sur mesure et accompagnement commercial auprès d'une clientèle professionnelle et particulière.",
      "Gestion complète des dossiers clients (devis, acomptes, encaissements, planification, chantiers et projets) et fidélisation long terme.",
    ],
  },
  {
    role: "Manager de Shift (CDI Temps Partiel)",
    company: "ULTIMATE BURGER",
    location: "Drancy",
    period: "2021 – 2022",
    highlights: [
      "Coordination opérationnelle de l'équipe en période de forte affluence, contrôle des flux financiers et clôtures de caisse.",
      "Gestion directe de la relation client et résolution des imprévus opérationnels.",
    ],
  },
  {
    role: "Employé Commercial (CDI)",
    company: "OUBI FOOD WHOLESALE",
    location: "Bobigny",
    period: "2019 – 2021",
    highlights: [
      "Accueil de la clientèle professionnelle sur site, prise de commandes et facturation comptoir.",
      "Contrôle des réceptions de marchandises et suivi rigoureux des stocks.",
    ],
  },
];

export const EDUCATION: EducationItem[] = [
  {
    degree: "Master Ingénierie d'Affaires",
    institution: "ESCE International Business School",
    city: "Paris",
    period: "2025 – 2027",
  },
  {
    degree: "Bachelor Développement Commercial",
    institution: "Pigier",
    city: "Paris",
    period: "2024 – 2025",
  },
  {
    degree: "BTS Management Commercial Opérationnel (MCO)",
    institution: "Pigier",
    city: "Paris",
    period: "2022 – 2024",
  },
];

export const CORE_SKILLS = [
  "Gestion de comptes",
  "Négociation B2B",
  "Développement de portefeuille",
  "Prescription & partenariats",
  "Défense de marge",
  "Salesforce CRM",
  "SAP",
];

export const CERTIFICATIONS = [
  "HubSpot Sales Hub (2026)",
  "Data Analyst – Liora (2026)",
];

export const FADEL_LANGUAGES = [
  { name: "Français", level: "Langue maternelle" },
  { name: "Anglais", level: "Intermédiaire avancé · communication professionnelle" },
  { name: "Arabe", level: "Avancé · oral fluide" },
  { name: "Espagnol", level: "Notions de base" },
];

export const INTERESTS = ["Cinéma", "Sport", "Voyages"];

export const LUCIA_LANGUAGES: LanguageOption[] = [
  {
    id: "auto",
    label: "Multilingue",
    nativeLabel: "Auto",
    greetingPrompt:
      "Bonjour Lucia ! Peux-tu te présenter avec ton accent marseillais et me résumer le profil de Fadel pour un poste de Key Account Manager ?",
  },
  {
    id: "fr",
    label: "Français",
    nativeLabel: "Marseille",
    greetingPrompt:
      "Bonjour Lucia, parle-moi de l'expérience de Fadel chez Porcelanosa sur les comptes B2B complexes.",
  },
  {
    id: "es",
    label: "Español",
    nativeLabel: "Español",
    greetingPrompt:
      "Hola Lucia, ¿puedes presentarme en español la trayectoria de Fadel EL KAHL y sus competencias en negociación B2B?",
  },
  {
    id: "pt",
    label: "Português",
    nativeLabel: "Português",
    greetingPrompt:
      "Olá Lucia, podes falar-me em português sobre a experiência do Fadel com grandes contas e ferramentas como Salesforce e SAP?",
  },
  {
    id: "ary",
    label: "الدارجة",
    nativeLabel: "Darija",
    greetingPrompt:
      "Salam Lucia, momkin tcherhi liya b darija l-khibra dyal Fadel f l-bi3 B2B u l-master dyalo f ESCE?",
  },
];
