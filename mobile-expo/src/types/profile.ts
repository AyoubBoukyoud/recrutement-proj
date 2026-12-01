export type Language = 'fr' | 'ar' | 'en' | 'de';
export type CefrLevel = 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2';
export type AvailabilityStatus = 'immediate' | 'within_1_month' | 'within_2_months';
export type EducationLevel =
  | 'general_school'
  | 'vocational'
  | 'professional_training'
  | 'bachelor'
  | 'master'
  | 'other';

export type Education = {
  id: number;
  level: EducationLevel;
  field: string | null;
  institution: string | null;
  started_at: string | null;
  ended_at: string | null;
};

export type CandidateLanguage = {
  id: number;
  language: Language;
  /** The effective level — what a recruiter sees. Derived, never written directly. */
  cefr_level: CefrLevel | null;
  /** What the candidate claims. Survives an assessment that disagrees. */
  self_declared_cefr: CefrLevel | null;
  /** What the last assessment predicted, kept whether or not it won. */
  ai_cefr: CefrLevel | null;
  ai_assessed_at: string | null;
  /** Which source produced `cefr_level`. `certified` needs a certificate document. */
  source: 'self_declared' | 'certified' | 'ai_assessed';
  /** The two sources are two CEFR bands or more apart. */
  level_discrepancy: boolean;
  certificate_document_id: number | null;
  certificate_document: CandidateDocument | null;
};

export type DocumentType = 'cv' | 'certificate' | 'diploma';
/**
 * `needs_review` means something was read but not confidently — the candidate
 * corrects a pre-filled form. `failed` means the page could not be read at all
 * and needs a better photo. Collapsing the two told everyone to re-photograph
 * a document that had already given up most of its content.
 */
export type OcrStatus = 'pending' | 'processing' | 'completed' | 'needs_review' | 'failed';

export type ExtractedFields = {
  /** Which pipeline produced these — Gemini reads PDFs, Tesseract images. */
  extracted_by?: 'gemini' | 'tesseract';
  /** A weak local pass was sent to the cloud engine for a second opinion. */
  escalated_to_cloud?: boolean;
  /** Which Tesseract language packs the local pass ran with. */
  ocr_languages?: string[];

  // Tesseract (regex heuristics over raw OCR text)
  raw_text?: string;
  probable_name?: string | null;
  dates?: string[];

  // Gemini (structured CV understanding)
  full_name?: string | null;
  first_name?: string | null;
  last_name?: string | null;
  date_of_birth?: string | null;
  profession?: string | null;
  specialization?: string | null;
  years_of_experience?: number | null;
  educations?: {
    level: EducationLevel;
    field?: string | null;
    institution?: string | null;
    started_at?: string | null;
    ended_at?: string | null;
  }[];
  languages?: { language: Language; cefr_level?: CefrLevel | null }[];

  // Both
  email?: string | null;
  phone?: string | null;
};

export type DocumentExtraction = {
  id: number;
  extracted_fields: ExtractedFields | null;
  confidence: number | null;
  reviewed_at: string | null;
};

/**
 * What confirming an extraction actually did to the profile. Reported rather
 * than assumed: the default is to fill blanks, so some values are deliberately
 * left alone and the candidate should be told which.
 */
export type ProfileUpdateResult = {
  applied: string[];
  skipped: string[];
};

export type CandidateDocument = {
  id: number;
  type: DocumentType;
  file_path: string;
  /** Public URL of the stored file — what "view my certificate" opens. */
  url: string | null;
  ocr_status: OcrStatus;
  /** Absent unless the endpoint eager-loaded it (the Documents screen does). */
  extraction?: DocumentExtraction | null;
};

export type AssessmentStatus = 'pending' | 'processing' | 'completed' | 'failed';

/** Why a failed assessment failed — each needs different wording to the candidate. */
export type AssessmentFailureReason = 'too_short' | 'unintelligible' | 'transcription_unavailable';

/** One line of "here is how the level was reached". */
export type ScoreComponent = {
  key: string;
  label: string;
  detail: string;
  contribution: number;
  max: number;
};

export type PronunciationDetail = {
  score: number;
  mean_confidence: number;
  unclear_word_ratio: number;
  unclear_words: { word: string; probability: number }[];
  pause_count: number;
  pause_seconds: number;
  articulation_rate: number;
};

export type ScoreBreakdown = {
  components: ScoreComponent[];
  penalty: ScoreComponent;
  total: number;
  max_total: number;
  /** False when the transcriber returned no word timings, so clarity was not measured. */
  estimated_from_clarity: boolean;
  pronunciation: PronunciationDetail | null;
};

export type LanguageAssessmentResult = {
  id: number;
  language: Language;
  status: AssessmentStatus;
  failure_reason: AssessmentFailureReason | null;
  transcript: string | null;
  duration_seconds: number | null;
  words_per_minute: number | null;
  filler_word_ratio: number | null;
  /** 0-100 clarity: how confidently the ASR model recognised the speech. */
  pronunciation_score: number | null;
  predicted_cefr: CefrLevel | null;
  score_breakdown: ScoreBreakdown | null;
  created_at: string;
};

/** Section keys line up 1:1 with the builder's steps, plus three optional extras. */
export type CompletenessSectionKey =
  | 'personal'
  | 'education'
  | 'languages'
  | 'availability'
  | 'consents'
  | 'video'
  | 'cv'
  | 'certificates';

export type Completeness = {
  sections: { key: CompletenessSectionKey; complete: boolean; required: boolean }[];
  completed: number;
  total: number;
  percent: number;
  missing_required: CompletenessSectionKey[];
  can_submit: boolean;
  submitted_at: string | null;
};

export type CandidateProfile = {
  id: number;
  first_name: string | null;
  last_name: string | null;
  profession: string | null;
  specialization: string | null;
  years_of_experience: number | null;
  date_of_birth: string | null;
  availability_status: AvailabilityStatus | null;
  terms_consent_at: string | null;
  cndp_consent_at: string | null;
  presentation_video_path: string | null;
  submitted_at: string | null;
  /** Sent back with an edit as `base_updated_at`, so a write composed against
   *  a stale copy is refused (409) instead of overwriting another device. */
  updated_at: string;
  educations: Education[];
  languages: CandidateLanguage[];
  documents: CandidateDocument[];
  completeness: Completeness;
};

/** `GET /candidate/profile/preview` — the dossier exactly as a recruiter receives it. */
export type ProfilePreview = {
  visible_to_recruiters: boolean;
  profile: Omit<CandidateProfile, 'completeness'> & {
    language_assessments: LanguageAssessmentResult[];
  };
};
