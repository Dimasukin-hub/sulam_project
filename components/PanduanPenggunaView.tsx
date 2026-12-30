'use client';

import React, { useMemo, useState, useEffect, useRef } from 'react';
import {
  BookOpen,
  Search,
  X,
  XCircle,
  Download,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Maximize2,
  ArrowLeft,
  FileText,
  Layers,
  CheckCircle2,
  Info,
  ShieldCheck,
  Check,
} from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';
import { SULAM_PLAYBOOK } from '@/lib/sulamPlaybookData';
import type { PlaybookChapter, PlaybookDocument, PlaybookSection } from '@/lib/playbookTypes';

function resolvePlaybookAssetUrl(url: string): string {
  if (!url) return url;
  return url.startsWith('/playbook/') ? `/api/sulam${url}` : url;
}

function highlightText(text: string, query: string): React.ReactNode {
  const q = query.trim();
  if (!q) return text;
  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`(${escaped})`, 'gi');
  const chunks = text.split(regex);
  return chunks.map((chunk, i) =>
    i % 2 === 1 ? (
      <mark key={i} className="bg-amber-200 dark:bg-amber-500/40 text-slate-900 dark:text-white rounded px-0.5">
        {chunk}
      </mark>
    ) : (
      <React.Fragment key={i}>{chunk}</React.Fragment>
    )
  );
}

function renderRichText(text: string, highlightQuery?: string): React.ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      const inner = part.slice(2, -2);
      return (
        <strong key={idx} className="font-bold text-slate-900 dark:text-white">
          {highlightQuery ? highlightText(inner, highlightQuery) : inner}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      const inner = part.slice(1, -1);
      return (
        <code
          key={idx}
          className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-emerald-700 dark:text-emerald-300 font-mono text-[11px] font-semibold"
        >
          {highlightQuery ? highlightText(inner, highlightQuery) : inner}
        </code>
      );
    }
    return <React.Fragment key={idx}>{highlightQuery ? highlightText(part, highlightQuery) : part}</React.Fragment>;
  });
}

function collectChapterPlainText(ch: PlaybookChapter): string {
  const pieces: string[] = [ch.title, ch.summary];
  for (const s of ch.sections) {
    if (s.title) pieces.push(s.title);
    for (const list of [s.intro, s.beforeStart, s.steps, s.results, s.notes]) {
      if (list) pieces.push(...list);
    }
  }
  return pieces.join(' ').replace(/\*\*|`/g, '');
}

function buildSnippet(text: string, query: string): string {
  const clean = text.trim();
  const idx = clean.toLowerCase().indexOf(query.toLowerCase());
  if (idx === -1) return clean.slice(0, 160) + (clean.length > 160 ? '...' : '');
  const start = Math.max(0, idx - 55);
  const end = Math.min(clean.length, idx + query.length + 95);
  return `${start > 0 ? '...' : ''}${clean.slice(start, end)}${end < clean.length ? '...' : ''}`;
}

export default function PanduanPenggunaView({ doc = SULAM_PLAYBOOK }: { doc?: PlaybookDocument }) {
  useAuth();

  const [selectedRoleTab, setSelectedRoleTab] = useState<string>('all');
  const [selectedTopicId, setSelectedTopicId] = useState<string>(doc.chapters[0]?.id || '');
  const [showFullGuide, setShowFullGuide] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [openedFromSearch, setOpenedFromSearch] = useState<boolean>(false);
  const [isTopicOpen, setIsTopicOpen] = useState<boolean>(false);
  const [lightboxImage, setLightboxImage] = useState<{ src: string; caption: string } | null>(null);
  const topicDropdownRef = useRef<HTMLDivElement>(null);

  const visibleChapters = useMemo(() => {
    if (selectedRoleTab === 'all') return doc.chapters;
    return doc.chapters.filter((ch) => ch.roleTabIds.includes(selectedRoleTab));
  }, [doc.chapters, selectedRoleTab]);

  useEffect(() => {
    if (visibleChapters.length > 0 && !visibleChapters.some((c) => c.id === selectedTopicId)) {
      setSelectedTopicId(visibleChapters[0].id);
    }
  }, [visibleChapters, selectedTopicId]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLightboxImage(null);
        setIsTopicOpen(false);
      }
    };
    const onClickOutside = (e: MouseEvent) => {
      if (topicDropdownRef.current && !topicDropdownRef.current.contains(e.target as Node)) {
        setIsTopicOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onClickOutside);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onClickOutside);
    };
  }, []);

  const activeRoleMeta = useMemo(
    () => doc.roles.find((r) => r.id === selectedRoleTab) || doc.roles[0],
    [doc.roles, selectedRoleTab]
  );

  const resolvedIntroParagraph = useMemo(() => {
    if (selectedRoleTab === 'all') {
      return doc.introParagraph;
    }
    if (activeRoleMeta?.introParagraph) {
      return activeRoleMeta.introParagraph;
    }
    const menus = activeRoleMeta?.accessibleMenus || [];
    if (menus.length === 0) {
      return doc.introParagraph;
    }
    const formatted =
      menus.length === 1
        ? menus[0]
        : `${menus.slice(0, -1).join(', ')}, dan ${menus[menus.length - 1]}`;
    return doc.introParagraph.replace(/—yaitu\s+[^.]+\./, `—yaitu ${formatted}.`);
  }, [doc.introParagraph, activeRoleMeta, selectedRoleTab]);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return visibleChapters
      .map((ch, idx) => {
        const fullText = collectChapterPlainText(ch);
        if (!fullText.toLowerCase().includes(q)) return null;
        return {
          chapter: ch,
          displayNumber: idx + 1,
          snippet: buildSnippet(fullText, q),
        };
      })
      .filter((x): x is { chapter: PlaybookChapter; displayNumber: number; snippet: string } => Boolean(x));
  }, [visibleChapters, searchQuery]);

  const activeTopicIndex = Math.max(
    0,
    visibleChapters.findIndex((c) => c.id === selectedTopicId)
  );
  const activeChapter = visibleChapters[activeTopicIndex] || visibleChapters[0];
  const isShowingSearchList = Boolean(searchQuery.trim()) && !openedFromSearch && !showFullGuide;

  const renderSection = (sec: PlaybookSection, q?: string) => (
    <div key={sec.id} className="space-y-4 pt-4 first:pt-0 border-t first:border-t-0 border-slate-100 dark:border-slate-800">
      {sec.title && (
        <h3 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white tracking-tight">
          {sec.number ? `${sec.number} ` : ''}
          {q ? highlightText(sec.title, q) : sec.title}
        </h3>
      )}

      {sec.intro &&
        sec.intro.map((p, i) => (
          <p key={i} className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {renderRichText(p, q)}
          </p>
        ))}

      {sec.beforeStart && sec.beforeStart.length > 0 && (
        <div className="rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800/60 p-4 space-y-2">
          <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
            <Info className="w-4 h-4" />
            <span>Sebelum memulai</span>
          </div>
          <ul className="space-y-1.5 text-sm text-slate-700 dark:text-slate-300 list-disc pl-5">
            {sec.beforeStart.map((item, i) => (
              <li key={i} className="leading-relaxed">
                {renderRichText(item, q)}
              </li>
            ))}
          </ul>
        </div>
      )}

      {sec.steps && sec.steps.length > 0 && (
        <div className="space-y-2">
          <p className="text-sm font-extrabold text-slate-900 dark:text-white">
            {sec.stepsTitle || 'Cara menggunakan:'}
          </p>
          <ol className="space-y-2 text-sm text-slate-700 dark:text-slate-300 list-decimal pl-5">
            {sec.steps.map((step, i) => (
              <li key={i} className="leading-relaxed pl-1">
                {renderRichText(step, q)}
              </li>
            ))}
          </ol>
        </div>
      )}

      {sec.results && sec.results.length > 0 && (
        <div className="rounded-2xl bg-teal-50/70 dark:bg-teal-950/30 border border-teal-200/80 dark:border-teal-800/60 p-4 space-y-2">
          <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-teal-800 dark:text-teal-300">
            <CheckCircle2 className="w-4 h-4" />
            <span>Hasil</span>
          </div>
          <ul className="space-y-1.5 text-sm text-slate-700 dark:text-slate-300 list-disc pl-5">
            {sec.results.map((res, i) => (
              <li key={i} className="leading-relaxed">
                {renderRichText(res, q)}
              </li>
            ))}
          </ul>
        </div>
      )}

      {sec.screenshots && sec.screenshots.length > 0 && (
        <div className="grid grid-cols-1 gap-5 pt-2">
          {sec.screenshots.map((shot, idx) => {
            const imgSrc = resolvePlaybookAssetUrl(shot.src);
            return (
              <figure key={idx} className="space-y-2">
                <button
                  type="button"
                  onClick={() => setLightboxImage({ src: imgSrc, caption: shot.caption })}
                  className={`group relative rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 overflow-hidden shadow-xs hover:shadow-md transition-all cursor-zoom-in block ${
                    shot.variant === 'mobile' ? 'w-full max-w-xs mx-auto' : 'w-full'
                  }`}
                  title="Klik untuk memperbesar gambar"
                >
                  <img
                    src={imgSrc}
                    alt={shot.caption}
                    className="w-full h-auto object-contain mx-auto"
                  />
                  <span className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900/75 text-white text-[11px] font-semibold opacity-0 group-hover:opacity-100 transition-opacity">
                    <Maximize2 className="w-3 h-3" />
                    <span>Perbesar</span>
                  </span>
                </button>
                <figcaption className="text-xs text-center text-slate-500 dark:text-slate-400 font-medium">
                  {shot.caption}
                </figcaption>
              </figure>
            );
          })}
        </div>
      )}
    </div>
  );

  return (
    <div className="w-full space-y-4">
      {/* Banner Header Panduan */}
      <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
                  Panduan Pengguna
                </h1>
                <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                  {doc.version}
                </span>
              </div>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                {doc.title} - {doc.subtitle}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setShowFullGuide((prev) => !prev);
                setOpenedFromSearch(false);
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                showFullGuide
                  ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white'
                  : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>{showFullGuide ? 'Mode per Halaman' : 'Lihat panduan lengkap'}</span>
            </button>

            <a
              href={resolvePlaybookAssetUrl(doc.pdfDownloadUrl)}
              download={doc.pdfFileName}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Unduh PDF</span>
            </a>
          </div>
        </div>

        {/* Tab Peran */}
        <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-2">
            {doc.roles.map((r) => {
              const isActive = r.id === selectedRoleTab;
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => {
                    setSelectedRoleTab(r.id);
                    setOpenedFromSearch(false);
                    setIsTopicOpen(false);
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                    isActive
                      ? 'bg-emerald-600 text-white border-emerald-600 shadow-2xs'
                      : 'bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                  }`}
                >
                  {r.label}
                </button>
              );
            })}
          </div>
          {activeRoleMeta && (
            <div className="space-y-1.5">
              <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span>{activeRoleMeta.description}</span>
              </p>
              {activeRoleMeta.accessibleMenus && activeRoleMeta.accessibleMenus.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pl-5">
                  <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                    Menu yang dapat diakses:
                  </span>
                  {activeRoleMeta.accessibleMenus.map((menuLabel) => (
                    <span
                      key={menuLabel}
                      className="text-[11px] font-semibold px-2 py-0.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800/70"
                    >
                      {menuLabel}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Cari Panduan & Dropdown Halaman */}
        <div className="grid grid-cols-1 md:grid-cols-[1fr_320px] gap-3 pt-1">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setOpenedFromSearch(false);
              }}
              aria-label="Cari panduan"
              className="w-full pl-10 pr-9 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setOpenedFromSearch(false);
                }}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                aria-label="Hapus pencarian"
              >
                <XCircle className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="relative" ref={topicDropdownRef}>
            <button
              type="button"
              onClick={() => setIsTopicOpen((prev) => !prev)}
              aria-label="Daftar halaman panduan"
              aria-expanded={isTopicOpen}
              className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100/70 dark:hover:bg-slate-700/70 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500 cursor-pointer transition-colors"
            >
              <span className="truncate">{activeChapter?.title || ''}</span>
              <ChevronDown
                className={`w-4 h-4 text-slate-500 shrink-0 transition-transform duration-200 ${
                  isTopicOpen ? 'rotate-180 text-emerald-600' : ''
                }`}
              />
            </button>

            {isTopicOpen && (
              <div className="absolute right-0 left-0 top-full mt-1.5 z-40 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl py-1.5 max-h-72 overflow-y-auto animate-in fade-in zoom-in-95 duration-150">
                {visibleChapters.map((ch) => {
                  const isSel = ch.id === selectedTopicId;
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => {
                        setSelectedTopicId(ch.id);
                        setShowFullGuide(false);
                        setOpenedFromSearch(false);
                        setIsTopicOpen(false);
                      }}
                      className={`w-full flex items-center justify-between gap-2 px-3.5 py-2 text-left text-xs sm:text-sm transition-colors cursor-pointer ${
                        isSel
                          ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-bold'
                          : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 font-medium'
                      }`}
                    >
                      <span className="truncate">{ch.title}</span>
                      {isSel && <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Konten Utama */}
      {isShowingSearchList ? (
        <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
            <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
              Hasil pencarian untuk &ldquo;{searchQuery}&rdquo; ({searchResults.length} halaman)
            </h2>
          </div>
          {searchResults.length === 0 ? (
            <div className="py-10 text-center space-y-2 text-slate-500 dark:text-slate-400">
              <FileText className="w-8 h-8 mx-auto text-slate-300 dark:text-slate-600" />
              <p className="text-sm font-semibold">Tidak ada halaman yang cocok dengan kata kunci tersebut.</p>
              <p className="text-xs">Coba kata kunci lain atau pilih tab &ldquo;Semua Peran&rdquo;.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {searchResults.map(({ chapter, displayNumber, snippet }) => (
                <button
                  key={chapter.id}
                  type="button"
                  onClick={() => {
                    setSelectedTopicId(chapter.id);
                    setOpenedFromSearch(true);
                  }}
                  className="w-full text-left p-4 rounded-2xl border border-slate-200 dark:border-slate-800 hover:border-emerald-400 dark:hover:border-emerald-600 hover:bg-emerald-50/40 dark:hover:bg-emerald-950/20 transition-all cursor-pointer space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-extrabold text-slate-900 dark:text-white">
                      {displayNumber}. {highlightText(chapter.title, searchQuery)}
                    </span>
                    {selectedRoleTab !== 'all' &&
                      chapter.accessByRoleTab?.[selectedRoleTab] &&
                      chapter.accessByRoleTab[selectedRoleTab] !== 'Semua Peran' && (
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 shrink-0">
                        {chapter.accessByRoleTab[selectedRoleTab]}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {highlightText(snippet, searchQuery)}
                  </p>
                </button>
              ))}
            </div>
          )}
        </div>
      ) : showFullGuide ? (
        <div className="space-y-4">
          <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-6 shadow-xs space-y-3">
            <h2 className="text-lg font-black text-slate-900 dark:text-white">{doc.title}</h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{resolvedIntroParagraph}</p>
          </div>
          {visibleChapters.map((ch, idx) => (
            <article
              key={ch.id}
              className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-6 shadow-xs space-y-5"
            >
              <div className="border-b border-slate-100 dark:border-slate-800 pb-4 flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white">
                    {idx + 1}. {ch.title}
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">{ch.summary}</p>
                </div>
                {selectedRoleTab !== 'all' &&
                  ch.accessByRoleTab?.[selectedRoleTab] &&
                  ch.accessByRoleTab[selectedRoleTab] !== 'Semua Peran' && (
                  <span className="text-xs font-bold px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                    {ch.accessByRoleTab[selectedRoleTab]}
                  </span>
                )}
              </div>
              <div className="space-y-6">{ch.sections.map((sec) => renderSection(sec, searchQuery.trim() || undefined))}</div>
            </article>
          ))}
        </div>
      ) : (
        activeChapter && (
          <article className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-6 shadow-xs space-y-5">
            {openedFromSearch && searchQuery.trim() && (
              <button
                type="button"
                onClick={() => setOpenedFromSearch(false)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Kembali ke hasil pencarian</span>
              </button>
            )}

            <div className="border-b border-slate-100 dark:border-slate-800 pb-4 flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white">
                  {activeTopicIndex + 1}. {activeChapter.title}
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">{activeChapter.summary}</p>
              </div>
              {selectedRoleTab !== 'all' &&
                activeChapter.accessByRoleTab?.[selectedRoleTab] &&
                activeChapter.accessByRoleTab[selectedRoleTab] !== 'Semua Peran' && (
                <span className="text-xs font-bold px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                  {activeChapter.accessByRoleTab[selectedRoleTab]}
                </span>
              )}
            </div>

            <div className="space-y-6">
              {activeChapter.sections.map((sec) => renderSection(sec, openedFromSearch ? searchQuery.trim() : undefined))}
            </div>

            {/* Navigasi Sebelumnya / Berikutnya */}
            <div className="pt-5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
              <button
                type="button"
                disabled={activeTopicIndex <= 0}
                onClick={() => {
                  const prev = visibleChapters[activeTopicIndex - 1];
                  if (prev) setSelectedTopicId(prev.id);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Sebelumnya</span>
              </button>

              <span className="text-xs font-semibold text-slate-400">
                Halaman {activeTopicIndex + 1} dari {visibleChapters.length}
              </span>

              <button
                type="button"
                disabled={activeTopicIndex >= visibleChapters.length - 1}
                onClick={() => {
                  const next = visibleChapters[activeTopicIndex + 1];
                  if (next) setSelectedTopicId(next.id);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-bold text-white cursor-pointer transition-colors"
              >
                <span>Berikutnya</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </article>
        )
      )}

      {/* Modal Lightbox Gambar */}
      {lightboxImage && (
        <div
          className="fixed inset-0 z-[100] bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in"
          onClick={() => setLightboxImage(null)}
        >
          <div
            className="relative max-w-5xl w-full bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-3 sm:p-4 shadow-2xl space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 px-1">
              <p className="text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-200">{lightboxImage.caption}</p>
              <button
                type="button"
                onClick={() => setLightboxImage(null)}
                className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
                aria-label="Tutup gambar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
              <img src={lightboxImage.src} alt={lightboxImage.caption} className="w-full max-h-[80vh] object-contain mx-auto" />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
