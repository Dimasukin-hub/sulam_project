export interface PlaybookRoleTab {
  id: string;
  label: string;
  description: string;
  matchedRoles: string[];
  accessibleMenus?: string[];
  introParagraph?: string;
}

export interface PlaybookScreenshot {
  src: string;
  caption: string;
  variant?: 'desktop' | 'mobile';
}

export interface PlaybookSection {
  id: string;
  number?: string;
  title?: string;
  intro?: string[];
  beforeStart?: string[];
  stepsTitle?: string;
  steps?: string[];
  results?: string[];
  notesTitle?: string;
  notes?: string[];
  screenshots?: PlaybookScreenshot[];
}

export interface PlaybookChapter {
  id: string;
  number: string;
  title: string;
  summary: string;
  /** Role tab IDs where this chapter is relevant ('all' is always included). */
  roleTabIds: string[];
  /** Optional per-role-tab access badge label. */
  accessByRoleTab?: Record<string, string>;
  sections: PlaybookSection[];
}

export interface PlaybookDocument {
  portal: 'gorong_gorong' | 'sulam';
  unitLabel: string;
  title: string;
  subtitle: string;
  version: string;
  accentHex: string;
  pdfFileName: string;
  pdfDownloadUrl: string;
  introParagraph: string;
  roles: PlaybookRoleTab[];
  chapters: PlaybookChapter[];
}

