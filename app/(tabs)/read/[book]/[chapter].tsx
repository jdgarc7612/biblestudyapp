import { Redirect, useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  ActivityIndicator,
  Animated,
  GestureResponderEvent,
  NativeScrollEvent,
  NativeSyntheticEvent,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import type { ScrollViewInstance, ViewInstance } from "react-native";
import { WHOLE_CHAPTER } from "../../../../lib/study-journal";
import { JournalNudge } from "../../../../components/journal/journal-card";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { SafeAreaView } from "../../../../components/safe-area-view";

import { StudyPanel, type OpenTarget, type StudyTab } from "../../../../components/read/study-panel";
import { VerseActionSheet, type SheetStatus } from "../../../../components/read/verse-action-sheet";
import { ParallelChapter, otherTranslation } from "../../../../components/read/parallel-chapter";
import { useDuo } from "../../../../hooks/use-duo";
import { useStableWindow } from "../../../../hooks/use-stable-window";
import { SettingCard } from "../../../../components/read/setting-card";
import { OpenPassageProvider } from "../../../../components/read/scripture-text";
import { DeepDiveSheet, type DeepDiveTab } from "../../../../components/read/deep-dive-sheet";
import { AskAIChat, type AskAIParams } from "../../../../components/ai/ask-ai-chat";
import { hasDeepDive } from "../../../../data/study/deep-dive";
import { RingPlayer, useLift } from "../../../../components/read/ring-player";
import { AudioSheet } from "../../../../components/read/audio-sheet";
import { pillAreaHeight, setReaderChrome } from "../../../../lib/reader-chrome";
import { ReaderTitlePill } from "../../../../components/read/reader-title-pill";
import {
  closePlayer,
  cueChapter,
  playChapter,
  prefetchTimings,
  readerBlurred,
  readerFocused,
  useAudioBible,
} from "../../../../lib/audio-bible";
import { useContextNote } from "../../../../hooks/use-context-note";
import { useScreenReader } from "../../../../hooks/use-screen-reader";
import { serifFont, serifTitle } from "../../../../constants/fonts";
import { useReadingFont } from "../../../../lib/reading-font";
import {
  BOOKS,
  chapterTitle,
  formatReference,
  getBook,
  parseVerseRangeId,
  useChapter,
  verseRangeId,
  type BookMeta,
  type TranslationId,
  type FoundReference,
} from "../../../../lib/bible";
import { chapterAnswerMarks } from "../../../../lib/ai-answers";
import { activitySummary, verseActivity, type VerseActivityItem } from "../../../../lib/verse-activity";
import { placeHeadings, useChapterHeadings, type ChapterHeading } from "../../../../lib/headings";
import { selectionNoteStatus } from "../../../../lib/notes";
import {
  besideMenuSheetMaxHeight,
  menuChromeHeight,
  placePlayerBesideMenu,
  playFromVerse,
  readBottomInset,
  selectionAfterVerseTap,
  verseMenuSheetMaxHeight,
} from "../../../../lib/read-menu";
import { track } from "../../../../lib/activity";
import { copyText, shareText } from "../../../../lib/share";
import {
  chapterHighlights,
  formatVerseShare,
  HIGHLIGHT_COLORS,
  highlightSwatch,
  isSaved,
  listSaved,
  selectionHighlight,
  type HighlightColor,
} from "../../../../lib/verse-marks";
import { useAppStore } from "../../../../store/useAppStore";
import { BackButton } from "../../../../components/back-button";
import { BookPickerSheet } from "../../../../components/read/book-picker-sheet";
import { ReadingSettingsSheet } from "../../../../components/read/reading-settings";
import { ReflectCard } from "../../../../components/read/reflect-card";
import { ChapterQuickCheck } from "../../../../components/read/quick-check";
import { PlanNextCard } from "../../../../components/read/plan-next-card";
import { planDayFlow, planReadingParams } from "../../../../lib/plans";
import { quickCheckScrollTarget } from "../../../../lib/quick-check";
import { useColorScheme } from "../../../../hooks/use-color-scheme";
import {
  boldStartSegments,
  markReadingResumed,
  readingThemeColors,
  scrollForVerse,
  swipeDirection,
  TEXT_SIZES,
  verseAtScroll,
} from "../../../../lib/reading-prefs";
import { AI_PURPLE } from "../../../../constants/ai";
import { audioVersionFor } from "../../../../constants/audio";
import { READ_ENGAGEMENT_SECONDS } from "../../../../lib/rewards";
import { NudgeButton, NudgeTip } from "../../../../components/nudge-button";
import { useNudgeTip } from "../../../../hooks/use-nudge-tip";
import { nextPlayVisibility, pickChapterLabel, readerPillSlot, READER_BAR_PAD, READER_CLUSTER_GAP, READER_ICON, READER_ICON_GAP } from "../../../../lib/reader-bar";

const BLUE = "#4A6FA5";
const EARTH = "#C19A6B";

// Stops the browser from highlighting text while dragging the action bar on the web.
const NO_SELECT = Platform.OS === "web" ? ({ userSelect: "none" } as object) : undefined;

export async function generateStaticParams(): Promise<{ book: string; chapter: string }[]> {
  return BOOKS.flatMap((b) =>
    Array.from({ length: b.chapters }, (_, i) => ({ book: b.id, chapter: String(i + 1) }))
  );
}

// Native animations where they exist; the web runs them in JS.
const NATIVE_DRIVER = Platform.OS !== "web";
/**
 * Which way the last chapter change went, so the next chapter slides in from that side. Set just
 * before paging and read once by the chapter that opens.
 */
let pagedFrom: "next" | "prev" | null = null;

/** The chapter before/after this one, crossing into the neighbouring book when needed. */
function neighbour(bookId: string, chapter: number, step: 1 | -1) {
  const index = BOOKS.findIndex((b) => b.id === bookId);
  const book = BOOKS[index];
  if (!book) return null;
  const next = chapter + step;
  if (next >= 1 && next <= book.chapters) return { book, chapter: next };
  const other = BOOKS[index + step];
  if (!other) return null;
  return { book: other, chapter: step === 1 ? 1 : other.chapters };
}

export default function ChapterScreen() {
  const { book: bookParam, chapter, v, e, study, w, at, plan, pd } = useLocalSearchParams<{
    book: string;
    chapter: string;
    /** Verse (and optional end verse) to select when the chapter opens. */
    v?: string;
    e?: string;
    /** Opens the study panel on that verse: "words", "1" (cross-references), "book" or "note". */
    study?: string;
    /** With study=words: the Strong's number of the word to open on. */
    w?: string;
    /** Verse to scroll to without selecting it (picking up where you left off). */
    at?: string;
    /** Opened from a plan day (plan id and day number): the end of the reading leads to the day's next one. */
    plan?: string;
    pd?: string;
  }>();
  const book = getBook(bookParam);
  const chapterNum = Number(chapter);
  if (!book || !Number.isInteger(chapterNum) || chapterNum < 1 || chapterNum > book.chapters) {
    return <Redirect href="/read" />;
  }
  const verse = Number(v);
  const endVerse = Number(e);
  const initial =
    Number.isInteger(verse) && verse > 0
      ? { anchor: verse, focus: Number.isInteger(endVerse) && endVerse >= verse ? endVerse : verse }
      : null;
  return (
    <ChapterReader
      key={`${book.id}-${chapterNum}-${v ?? ""}-${e ?? ""}-${at ?? ""}`}
      bookId={book.id}
      chapterNum={chapterNum}
      initialSelection={initial}
      openStudy={!!study && !!initial}
      studyTab={study === "book" ? "book" : study === "note" ? "note" : study === "1" ? "connections" : "words"}
      initialWord={Number(w) > 0 ? Number(w) : undefined}
      resumeVerse={Number.isInteger(Number(at)) && Number(at) > 1 ? Number(at) : undefined}
      planId={plan}
      planDay={Number(pd) || undefined}
    />
  );
}

function ChapterReader({
  bookId,
  chapterNum,
  initialSelection,
  openStudy,
  studyTab: routeTab,
  initialWord: routeWord,
  resumeVerse,
  planId,
  planDay,
}: {
  bookId: string;
  chapterNum: number;
  initialSelection: { anchor: number; focus: number } | null;
  openStudy: boolean;
  studyTab: StudyTab;
  initialWord?: number;
  resumeVerse?: number;
  planId?: string;
  planDay?: number;
}) {
  const router = useRouter();
  const nudgeTip = useNudgeTip("read");
  const dark = useColorScheme() === "dark";
  const readerTextSize = useAppStore((state) => state.readerTextSize);
  const readingTheme = useAppStore((state) => state.readingTheme);
  const ownedReadingThemes = useAppStore((state) => state.ownedReadingThemes);
  const themeColors = readingThemeColors(readingTheme, ownedReadingThemes, dark);
  const textSize = TEXT_SIZES[readerTextSize] ?? TEXT_SIZES[2];
  const boldStart = useAppStore((state) => state.readerBoldStart);
  const readingFont = useReadingFont();
  const screenReader = useScreenReader();
  const [readingOpen, setReadingOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const book = getBook(bookId)!;
  const translation = useAppStore((state) => state.translation);
  const setLastRead = useAppStore((state) => state.setLastRead);
  const chapterData = useChapter(translation, bookId, chapterNum);
  // BSB section headings, shown above the same verse in every translation (lib/headings.ts).
  const headingEntries = useChapterHeadings(bookId, chapterNum);
  const chapterVerses = chapterData.verses;
  // Bold start (Reader settings): each verse split once into plain and bold pieces.
  const boldPieces = useMemo(
    () => (boldStart ? new Map(chapterVerses.map((v) => [v.verse, boldStartSegments(v.text)])) : null),
    [boldStart, chapterVerses]
  );
  const sections = useMemo(() => {
    const placed = placeHeadings(headingEntries, chapterVerses.map((v) => v.verse));
    const out: { headings: ChapterHeading[]; verses: typeof chapterVerses }[] = [];
    for (const v of chapterVerses) {
      const headings = placed.get(v.verse);
      if (headings || out.length === 0) out.push({ headings: headings ?? [], verses: [] });
      out[out.length - 1].verses.push(v);
    }
    return out;
  }, [headingEntries, chapterVerses]);
  // A psalm's opening heading goes above its superscription, as in printed Bibles.
  const headingsAboveTitle = chapterData.title ? (sections[0]?.headings ?? []) : [];
  const contextNote = useContextNote(bookId, chapterNum);
  const deepDiveAvailable = !!contextNote && hasDeepDive(bookId, chapterNum);
  const [deepDiveOpen, setDeepDiveOpen] = useState(false);

  // Where to pick up next time: this chapter, and (once scrolling settles) the verse at the top.
  const lastVerseRef = useRef<number | undefined>(undefined);
  useEffect(() => {
    markReadingResumed();
    const prev = useAppStore.getState().lastRead;
    const sameChapter = prev?.book === bookId && prev.chapter === chapterNum;
    const verse = initialSelection?.anchor ?? resumeVerse ?? (sameChapter ? prev?.verse : undefined);
    lastVerseRef.current = verse;
    setLastRead(verse && verse > 1 ? { book: bookId, chapter: chapterNum, verse } : { book: bookId, chapter: chapterNum });
    // Only when the chapter opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookId, chapterNum, setLastRead]);

  const memoryDeck = useAppStore((state) => state.memoryDeck);
  const addToMemoryDeck = useAppStore((state) => state.addToMemoryDeck);
  const removeFromMemoryDeck = useAppStore((state) => state.removeFromMemoryDeck);
  const logReadEngagement = useAppStore((state) => state.logReadEngagement);

  const engagementLoggedRef = useRef(false);
  const scrollYRef = useRef(0);
  const lastScrollYRef = useRef(0);
  // Scrolling down to read hides the top bar's buttons, the chapter arrows and the tab pill;
  // scrolling up brings them back (lib/reader-bar.ts, nextPlayVisibility).
  const chromeHiddenRef = useRef(false);
  const [chromeHidden, setChromeHiddenState] = useState(false);
  const setChromeHidden = (next: boolean) => {
    if (chromeHiddenRef.current === next) return;
    chromeHiddenRef.current = next;
    setChromeHiddenState(next);
  };
  const [audioSheetOpen, setAudioSheetOpen] = useState(false);
  const [pillSlot, setPillSlot] = useState(0);
  const [titleClipped, setTitleClipped] = useState(false);
  useEffect(() => {
    engagementLoggedRef.current = false;
    const timer = setTimeout(() => {
      engagementLoggedRef.current = true;
      logReadEngagement({ book: bookId, chapter: chapterNum });
    }, READ_ENGAGEMENT_SECONDS * 1000);
    return () => clearTimeout(timer);
  }, [bookId, chapterNum, logReadEngagement]);

  const verseSaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (verseSaveTimer.current) clearTimeout(verseSaveTimer.current);
  }, []);
  const rememberVerse = () => {
    if (verseSaveTimer.current) clearTimeout(verseSaveTimer.current);
    verseSaveTimer.current = setTimeout(() => {
      const verses = chapterVersesRef.current;
      if (!textHeightRef.current || verses.length === 0) return;
      const verse = verseAtScroll(
        scrollYRef.current,
        textTopRef.current,
        textHeightRef.current,
        verses[verses.length - 1].verse
      );
      if (verse === lastVerseRef.current) return;
      lastVerseRef.current = verse;
      setLastRead(verse > 1 ? { book: bookId, chapter: chapterNum, verse } : { book: bookId, chapter: chapterNum });
    }, 1200);
  };

  const handleScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
    scrollYRef.current = contentOffset.y;
    rememberVerse();
    const atEnd = contentOffset.y + layoutMeasurement.height >= contentSize.height - 48;
    if (!engagementLoggedRef.current && contentOffset.y + layoutMeasurement.height >= contentSize.height - 40) {
      engagementLoggedRef.current = true;
      logReadEngagement({ book: bookId, chapter: chapterNum });
    }
    setChromeHidden(!nextPlayVisibility({ shown: !chromeHiddenRef.current, y: contentOffset.y, previousY: lastScrollYRef.current, atEnd }));
    lastScrollYRef.current = contentOffset.y;
  };

  // `anchor` is the first verse tapped; `focus` is the most recently tapped verse.
  // The selected range is always [min(anchor, focus), max(anchor, focus)].
  const [selection, setSelection] = useState<{ anchor: number; focus: number } | null>(initialSelection);
  // sheetOpen: the Study panel. actionsOpen: the bar dragged up into the larger action sheet.
  const [sheetOpen, setSheetOpen] = useState(openStudy);
  const [actionsOpen, setActionsOpen] = useState(false);
  const [status, setStatus] = useState<SheetStatus>(null);
  const statusTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showStatus = (next: SheetStatus) => {
    if (statusTimer.current) clearTimeout(statusTimer.current);
    setStatus(next);
    if (next) statusTimer.current = setTimeout(() => setStatus(null), 2600);
  };
  useEffect(() => () => {
    if (statusTimer.current) clearTimeout(statusTimer.current);
  }, []);
  const { height: windowHeight, width: windowWidth } = useStableWindow();
  // iPhone Duo, open: the chapter on one half and the verse menu and study tools on the other,
  // split at the fold (lib/duo.ts). Null on every other phone.
  const duo = useDuo();
  const split = duo?.split ?? null;
  const insets = useSafeAreaInsets();
  const [paneHeight, setPaneHeight] = useState(0);
  const [columnHeight, setColumnHeight] = useState(0);
  // Open and sideways: a second translation of the chapter shown beside the reader.
  const [parallel, setParallel] = useState<TranslationId | null>(null);
  // Open and sideways, Ask Ora and Go Deeper open in the side panel beside the chapter, and the
  // panel can be hidden so the chapter fills the screen. Anything opened there shows it again.
  const inRow = split === "row";
  const [aiParams, setAiParams] = useState<AskAIParams | null>(null);
  const [aiKey, setAiKey] = useState(0);
  const [paneHidden, setPaneHidden] = useState(false);
  const openAI = (params: AskAIParams) => {
    setAiParams(params);
    setAiKey((k) => k + 1);
    setPaneHidden(false);
  };
  const [deepDiveTab, setDeepDiveTab] = useState<DeepDiveTab>("context");
  const openDeepDive = (tab: DeepDiveTab = "context") => {
    track("go_deeper", `${bookId} ${chapterNum}`);
    setDeepDiveTab(tab);
    setDeepDiveOpen(true);
    if (inRow) setPaneHidden(false);
  };
  useEffect(() => {
    if (sheetOpen || parallel) setPaneHidden(false);
  }, [sheetOpen, parallel]);
  useEffect(() => {
    setDeepDiveOpen(false);
  }, [bookId, chapterNum]);
  // Which tab (and word) the study panel opens on. A context note's "word to notice" sets both.
  const [studyTab, setStudyTab] = useState<StudyTab>(routeTab);
  const [initialWord, setInitialWord] = useState<number | undefined>(routeWord);
  const openStudyPanel = (tab: StudyTab = "words", word?: number) => {
    track("study_panel", `${bookId} ${chapterNum} ${tab}`);
    setStudyTab(tab);
    setInitialWord(word);
    setSheetOpen(true);
  };
  const studyWord = (verseNum: number, word: number) => {
    setSelection({ anchor: verseNum, focus: verseNum });
    openStudyPanel("words", word);
  };

  const verseNotes = useAppStore((state) => state.verseNotes);
  const setLastStudy = useAppStore((state) => state.setLastStudy);
  const studyStart = selection ? Math.min(selection.anchor, selection.focus) : null;
  const studyEnd = selection ? Math.max(selection.anchor, selection.focus) : null;
  useEffect(() => {
    if (sheetOpen && studyStart !== null && studyEnd !== null) {
      setLastStudy({ book: bookId, chapter: chapterNum, start: studyStart, end: studyEnd });
    }
  }, [sheetOpen, studyStart, studyEnd, bookId, chapterNum, setLastStudy]);
  const notedRanges = useMemo(
    () =>
      Object.entries(verseNotes)
        .filter(([, note]) => note.text)
        .map(([id]) => parseVerseRangeId(id))
        .filter((r) => r !== null && r.book === bookId && r.chapter === chapterNum),
    [verseNotes, bookId, chapterNum]
  );

  // Bring a linked verse into view. Verses flow as one paragraph, so this estimates its position
  // from how far through the chapter it is, then leaves a little room above it.
  // Picking up where you left off scrolls the same way, without selecting the verse.
  const scrollRef = useRef<ScrollViewInstance>(null);
  const quickCheckTop = useRef<number | null>(null);
  const keepQuickCheckInView = () => {
    const target = quickCheckScrollTarget(quickCheckTop.current, scrollYRef.current);
    if (target !== null) scrollRef.current?.scrollTo({ y: target, animated: false });
  };
  const textTopRef = useRef(0);
  const textHeightRef = useRef(0);
  const chapterVersesRef = useRef(chapterData.verses);
  chapterVersesRef.current = chapterData.verses;
  const scrolledRef = useRef(false);
  // Set when the text size changes, so the same verse stays at the top after the text reflows.
  const keepVerseRef = useRef<number | null>(null);
  const handleTextLayout = (textHeight: number) => {
    textHeightRef.current = textHeight;
    if (chapterData.verses.length === 0) return;
    const lastVerse = chapterData.verses[chapterData.verses.length - 1].verse;
    if (keepVerseRef.current !== null) {
      const y = scrollForVerse(keepVerseRef.current, textTopRef.current, textHeight, lastVerse);
      keepVerseRef.current = null;
      setTimeout(() => scrollRef.current?.scrollTo({ y, animated: false }), 0);
      return;
    }
    const target = initialSelection?.anchor ?? resumeVerse;
    if (scrolledRef.current || !target) return;
    scrolledRef.current = true;
    const y = scrollForVerse(target, textTopRef.current, textHeight, lastVerse);
    if (y > 80) setTimeout(() => scrollRef.current?.scrollTo({ y, animated: !resumeVerse || !!initialSelection }), 50);
  };
  // From the quick check: select a verse and bring it into view.
  const seeVerse = (verse: number) => {
    setSelection({ anchor: verse, focus: verse });
    const verses = chapterData.verses;
    if (!textHeightRef.current || verses.length === 0) return;
    const y = scrollForVerse(verse, textTopRef.current, textHeightRef.current, verses[verses.length - 1].verse);
    scrollRef.current?.scrollTo({ y, animated: true });
  };
  // The audio Bible (lib/audio-bible.ts). Its player outlasts this screen: paging to another
  // chapter while it plays moves the audio there, and when a chapter ends the screen follows.
  const audioHere = useAudioBible((s) => s.open && s.book === bookId && s.chapter === chapterNum);
  const audioVerse = useAudioBible((s) => (s.open && s.book === bookId && s.chapter === chapterNum ? s.verse : null));
  const audioAdvanced = useAudioBible((s) => s.advanced);
  const focusedRef = useRef(false);
  useFocusEffect(
    useCallback(() => {
      focusedRef.current = true;
      readerFocused();
      // The tab pill floats over the chapter while the reader is open (lib/reader-chrome.ts).
      setReaderChrome({ overlay: true, hidden: false });
      return () => {
        focusedRef.current = false;
        readerBlurred();
        setReaderChrome({ overlay: false, hidden: false });
      };
    }, [])
  );
  useEffect(() => {
    void prefetchTimings(bookId);
    const audio = useAudioBible.getState();
    // Paging chapters, or switching between the BSB and the WEB, moves the player along.
    const same = audio.book === bookId && audio.chapter === chapterNum && audio.version === audioVersionFor(translation);
    if (!audio.open || same) return;
    const sameChapter = audio.book === bookId && audio.chapter === chapterNum;
    const atVerse = sameChapter ? (audio.verse ?? undefined) : undefined;
    if (audio.playing || audio.loading) playChapter(bookId, chapterNum, atVerse);
    else cueChapter(bookId, chapterNum, atVerse);
  }, [bookId, chapterNum, translation]);
  const seenAdvanceRef = useRef(audioAdvanced?.seq ?? 0);
  useEffect(() => {
    if (!audioAdvanced || audioAdvanced.seq === seenAdvanceRef.current) return;
    seenAdvanceRef.current = audioAdvanced.seq;
    if (!focusedRef.current || audioAdvanced.from.book !== bookId || audioAdvanced.from.chapter !== chapterNum) return;
    const { book: nextBook, chapter: nextChapter } = useAudioBible.getState();
    if (!nextBook || !nextChapter) return;
    pagedFrom = "next";
    router.replace({ pathname: "/read/[book]/[chapter]", params: { book: nextBook, chapter: String(nextChapter) } });
  }, [audioAdvanced, bookId, chapterNum, router]);

  // Keep the verse being read in view, unless you've just scrolled yourself. Each section's
  // position is measured; within a section a verse is placed by how much text comes before it.
  const sectionLayoutRef = useRef(new Map<number, { y: number; h: number }>());
  const viewportHeightRef = useRef(0);
  const userScrolledAtRef = useRef(0);
  const verseTop = (verse: number): number | null => {
    for (let si = 0; si < sections.length; si++) {
      const section = sections[si];
      if (!section.verses.some((v) => v.verse === verse)) continue;
      const layout = sectionLayoutRef.current.get(si);
      if (!layout) return null;
      let before = 0;
      let total = 0;
      for (const v of section.verses) {
        if (v.verse < verse) before += v.text.length + 4;
        total += v.text.length + 4;
      }
      return textTopRef.current + layout.y + layout.h * (total ? before / total : 0);
    }
    return null;
  };
  useEffect(() => {
    if (!audioVerse || Date.now() - userScrolledAtRef.current < 4000) return;
    // While a verse is selected its menu is open: hold the chapter still. Following the audio
    // scrolled the selected verse away, and on iPhone Safari a tap on the menu (More) that landed
    // while the chapter was gliding to the next verse could be dropped. Following resumes on the next
    // verse once the selection is cleared.
    if (selection) return;
    const top = verseTop(audioVerse);
    const viewport = viewportHeightRef.current;
    if (top === null || !viewport) return;
    const y = scrollYRef.current;
    if (top >= y + 24 && top <= y + viewport * 0.6) return;
    scrollRef.current?.scrollTo({ y: Math.max(0, top - viewport * 0.22), animated: true });
    // Only when the verse being read changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [audioVerse]);
  const listen = () => {
    if (audioHere) {
      closePlayer();
      return;
    }
    const from = selection ? Math.min(selection.anchor, selection.focus) : undefined;
    if (selection) clearSelection();
    userScrolledAtRef.current = 0;
    playChapter(bookId, chapterNum, from);
  };

  const prevTextSize = useRef(readerTextSize);
  if (prevTextSize.current !== readerTextSize) {
    prevTextSize.current = readerTextSize;
    const verses = chapterData.verses;
    if (textHeightRef.current && verses.length > 0 && scrollYRef.current > 40) {
      keepVerseRef.current = verseAtScroll(
        scrollYRef.current,
        textTopRef.current,
        textHeightRef.current,
        verses[verses.length - 1].verse
      );
    }
  }

  // Highlights and Saved (lib/verse-marks.ts). `savedRanges` below is the Memory deck, not Saved.
  const verseHighlights = useAppStore((state) => state.verseHighlights);
  const savedVerses = useAppStore((state) => state.savedVerses);
  const setVerseHighlight = useAppStore((state) => state.setVerseHighlight);
  const saveVerse = useAppStore((state) => state.saveVerse);
  const unsaveVerse = useAppStore((state) => state.unsaveVerse);
  const setTranslation = useAppStore((state) => state.setTranslation);
  const highlightColors = useMemo(
    () => chapterHighlights(verseHighlights, bookId, chapterNum),
    [verseHighlights, bookId, chapterNum]
  );
  // Ask Ora answers about verses here (lib/ai-answers.ts): a small mark after the last verse asked about.
  const aiAnswers = useAppStore((state) => state.aiAnswers);
  const answerMarks = useMemo(() => chapterAnswerMarks(aiAnswers, bookId, chapterNum), [aiAnswers, bookId, chapterNum]);
  // A tap on any of a verse's marks (Ask Ora, note, bookmark) selects it and opens the sheet on
  // "Your activity" there.
  const [activityFocus, setActivityFocus] = useState<VerseActivityItem["kind"] | null>(null);
  const openVerseActivity = (verse: number, kind: VerseActivityItem["kind"] | null = null) => {
    setSelection({ anchor: verse, focus: verse });
    setActivityFocus(kind);
    setActionsOpen(true);
  };
  // Opening the sheet any other way lists activity newest first, from the top.
  useEffect(() => {
    if (!actionsOpen) setActivityFocus(null);
  }, [actionsOpen]);

  const bookmarkEnds = useMemo(
    () =>
      new Set(
        listSaved(savedVerses)
          .filter((s) => s.book === bookId && s.chapter === chapterNum)
          .map((s) => s.end)
      ),
    [savedVerses, bookId, chapterNum]
  );

  const savedRanges = useMemo(
    () =>
      memoryDeck
        .map((c) => parseVerseRangeId(c.id))
        .filter((r) => r !== null && r.book === bookId && r.chapter === chapterNum),
    [memoryDeck, bookId, chapterNum]
  );

  // Drag the selection bar up to open the action sheet, down to close it (or, when it's already
  // closed, to put the selection away). Works with touch and with a mouse on the web.
  const gestureRef = useRef({ expand: () => {}, collapse: () => {} });
  gestureRef.current = {
    expand: () => setActionsOpen(true),
    collapse: () => {
      if (actionsOpen) setActionsOpen(false);
      else clearSelection();
    },
  };
  const dragResponder = useRef(
    PanResponder.create({
      // Capture phase so this claims the gesture before the nested Pressable's
      // own tap handling does — a plain (bubble-phase) onMoveShouldSetPanResponder
      // never gets consulted once a child Touchable has already claimed the responder.
      onMoveShouldSetPanResponderCapture: (_, gesture) =>
        Math.abs(gesture.dy) > 12 && Math.abs(gesture.dy) > Math.abs(gesture.dx),
      onPanResponderRelease: (_, gesture) => {
        if (gesture.dy < -20) gestureRef.current.expand();
        else if (gesture.dy > 30) gestureRef.current.collapse();
      },
    })
  ).current;

  // Where the last tapped verse sits, so opening the sheet can keep it in view.
  const tapRef = useRef<{ pageY: number; scrollY: number } | null>(null);
  const readerRef = useRef<ViewInstance>(null);
  const keepSelectionInView = () => {
    const tap = tapRef.current;
    if (!actionsOpen || !tap || !readerRef.current) return;
    readerRef.current.measureInWindow((_x, y, _w, h) => {
      const verseY = tap.pageY - (scrollYRef.current - tap.scrollY);
      const overflow = verseY + 36 - (y + h);
      if (overflow > 0) scrollRef.current?.scrollTo({ y: scrollYRef.current + overflow + 16, animated: true });
    });
  };

  const prev = neighbour(bookId, chapterNum, -1);
  const next = neighbour(bookId, chapterNum, 1);
  // Opened from a plan day: at the end of a reading, "next" is the day's next reading (Genesis 4,
  // then Matthew 2, then Psalm 2), not the next chapter of the Bible.
  const flow = planDay ? planDayFlow(planId, planDay, bookId, chapterNum) : null;
  const planNext = flow && !flow.continues ? flow.next : null;

  // Swipe left for the next chapter, right for the previous one. The page follows the finger a
  // little, then the new chapter slides in from that side. Paging replaces this screen, so the
  // back control still returns to wherever you came from (lib/nav-trail.ts).
  const enteringFrom = useRef(pagedFrom).current;
  const slideX = useRef(new Animated.Value(enteringFrom === "next" ? 36 : enteringFrom === "prev" ? -36 : 0)).current;
  const fade = useRef(new Animated.Value(enteringFrom ? 0 : 1)).current;
  useEffect(() => {
    pagedFrom = null;
    if (!enteringFrom) return;
    Animated.parallel([
      Animated.timing(slideX, { toValue: 0, duration: 200, useNativeDriver: NATIVE_DRIVER }),
      Animated.timing(fade, { toValue: 1, duration: 200, useNativeDriver: NATIVE_DRIVER }),
    ]).start();
  }, [enteringFrom, slideX, fade]);

  const goToChapter = (direction: "next" | "prev") => {
    const target = direction === "next" ? next : prev;
    const toPlanNext = direction === "next" && flow && planNext;
    if (!toPlanNext && !target) return;
    // Within a reading of several chapters, keep the plan day so the last chapter can lead on.
    const keepPlan = flow && direction === "next" && flow.continues ? { plan: flow.plan.id, pd: String(flow.day) } : {};
    pagedFrom = direction;
    router.replace({
      pathname: "/read/[book]/[chapter]",
      params: toPlanNext
        ? planReadingParams(planNext.first, flow.plan.id, flow.day)
        : { book: target!.book.id, chapter: String(target!.chapter), ...keepPlan },
    });
  };
  /** From the book picker: the chosen chapter takes this one's place, so back still goes where it did. */
  const openFromPicker = (target: BookMeta, chapter: number) => {
    setPickerOpen(false);
    if (target.id === bookId && chapter === chapterNum) return;
    router.replace({ pathname: "/read/[book]/[chapter]", params: { book: target.id, chapter: String(chapter) } });
  };
  const swipeRef = useRef({ enabled: true, canNext: false, canPrev: false, width: 400, go: (_d: "next" | "prev") => {} });
  swipeRef.current = {
    enabled: !sheetOpen && !actionsOpen && !(deepDiveOpen && !inRow) && !readingOpen && !pickerOpen,
    canNext: !!next || !!planNext,
    canPrev: !!prev,
    width: windowWidth,
    go: goToChapter,
  };
  const springBack = () => {
    Animated.spring(slideX, { toValue: 0, useNativeDriver: NATIVE_DRIVER, bounciness: 4 }).start();
    Animated.timing(fade, { toValue: 1, duration: 120, useNativeDriver: NATIVE_DRIVER }).start();
  };
  const swipeResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_, g) =>
        swipeRef.current.enabled && Math.abs(g.dx) > 18 && Math.abs(g.dx) > Math.abs(g.dy) * 2,
      onPanResponderMove: (_, g) => {
        const { canNext, canPrev } = swipeRef.current;
        const open = g.dx < 0 ? canNext : canPrev;
        slideX.setValue(g.dx * (open ? 0.45 : 0.12));
        if (open) fade.setValue(1 - Math.min(0.35, Math.abs(g.dx) / 900));
      },
      onPanResponderRelease: (_, g) => {
        const { canNext, canPrev, width, go } = swipeRef.current;
        const direction = swipeDirection(g.dx, g.dy, g.vx);
        if (!direction || (direction === "next" ? !canNext : !canPrev)) {
          springBack();
          return;
        }
        Animated.parallel([
          Animated.timing(slideX, {
            toValue: (direction === "next" ? -1 : 1) * Math.min(160, width * 0.3),
            duration: 130,
            useNativeDriver: NATIVE_DRIVER,
          }),
          Animated.timing(fade, { toValue: 0, duration: 130, useNativeDriver: NATIVE_DRIVER }),
        ]).start(() => go(direction));
      },
      onPanResponderTerminate: springBack,
    })
  ).current;

  const handleVersePress = (verseNum: number, event?: GestureResponderEvent) => {
    // Always the verse menu, whether or not the audio player is open. "Play from here" seeks.
    const pageY = event?.nativeEvent?.pageY;
    if (typeof pageY === "number") tapRef.current = { pageY, scrollY: scrollYRef.current };
    const next = selectionAfterVerseTap(selection, verseNum);
    if (!next) {
      clearSelection();
      return;
    }
    setSelection(next);
  };

  const clearSelection = () => {
    setSelection(null);
    setSheetOpen(false);
    setActionsOpen(false);
  };

  const rangeStart = selection ? Math.min(selection.anchor, selection.focus) : null;
  const rangeEnd = selection ? Math.max(selection.anchor, selection.focus) : null;
  // The verse bar's row of actions, or the highlight colors in its place (Highlight opens them).
  const [highlightOpen, setHighlightOpen] = useState(false);
  useEffect(() => setHighlightOpen(false), [bookId, chapterNum, rangeStart, rangeEnd]);

  // Everything already done on the selected verses, for "Your activity" in the sheet.
  const journalEntries = useAppStore((state) => state.journalEntries);
  const studyEntries = useAppStore((state) => state.studyEntries);
  const activity = useMemo(
    () =>
      rangeStart === null || rangeEnd === null
        ? []
        : verseActivity({ aiAnswers, verseNotes, journalEntries, studyEntries, memoryDeck }, bookId, chapterNum, rangeStart, rangeEnd),
    [aiAnswers, verseNotes, journalEntries, studyEntries, memoryDeck, bookId, chapterNum, rangeStart, rangeEnd]
  );
  // Whole-chapter journal entries and studies are listed but don't flag every verse.
  const hasVerseActivity = activity.some((item) => !item.wholeChapter);
  const openActivity = (item: VerseActivityItem) => {
    switch (item.kind) {
      case "answer":
        router.push({ pathname: "/answers/[id]", params: { id: item.id } });
        break;
      case "note":
        openStudyPanel("note");
        break;
      case "journal":
        router.push({ pathname: "/journal/write", params: { id: item.id } });
        break;
      case "study":
        router.push({ pathname: "/journal/entry", params: { id: item.id } });
        break;
      case "memory":
        router.push("/memory");
        break;
    }
  };

  const selectedVerses =
    rangeStart !== null && rangeEnd !== null
      ? chapterData.verses.filter((v) => v.verse >= rangeStart && v.verse <= rangeEnd)
      : [];
  const selectedText = selectedVerses.map((v) => v.text).join(" ");
  const verseReference =
    rangeStart !== null && rangeEnd !== null
      ? formatReference(book.name, chapterNum, rangeStart, rangeEnd)
      : "";
  const cardId =
    rangeStart !== null && rangeEnd !== null
      ? verseRangeId(bookId, chapterNum, rangeStart, rangeEnd)
      : null;
  const isInDeck = cardId ? memoryDeck.some((c) => c.id === cardId) : false;
  const noteStatus =
    rangeStart !== null && rangeEnd !== null
      ? selectionNoteStatus(verseNotes, bookId, chapterNum, rangeStart, rangeEnd)
      : { own: false, count: 0 };

  const selectionColor =
    rangeStart !== null && rangeEnd !== null ? selectionHighlight(highlightColors, rangeStart, rangeEnd) : null;
  const selectionHasHighlight =
    rangeStart !== null && rangeEnd !== null
      ? selectedVerses.some((v) => highlightColors.has(v.verse))
      : false;
  const isSavedSelection = isSaved(savedVerses, cardId);

  const highlightSelection = (color: HighlightColor | null) => {
    if (rangeStart === null || rangeEnd === null) return;
    setVerseHighlight(bookId, chapterNum, rangeStart, rangeEnd, color);
    showStatus(
      color
        ? { tone: "ok", text: `Highlighted ${highlightSwatch(color)?.name.toLowerCase() ?? ""}` }
        : { tone: "ok", text: "Highlight removed" }
    );
  };

  const toggleSaved = () => {
    if (!cardId) return;
    if (isSavedSelection) {
      unsaveVerse(cardId);
      showStatus({ tone: "ok", text: "Bookmark removed" });
    } else {
      saveVerse(cardId, { reference: verseReference, translation, text: selectedText });
      showStatus({ tone: "ok", text: "Bookmarked. Find it next to your notes" });
    }
  };

  const shareMessage = () => formatVerseShare(verseReference, translation, selectedVerses);
  const copySelection = async () => {
    track("verse_share", `${verseReference} copy`);
    const result = await copyText(shareMessage());
    showStatus(
      result === "copied"
        ? { tone: "ok", text: `Copied ${verseReference} (${translation})` }
        : { tone: "error", text: "Couldn't copy here. Try Share instead." }
    );
  };
  const shareSelection = async () => {
    track("verse_share", `${verseReference} share`);
    const result = await shareText(shareMessage());
    if (result === "shared") showStatus({ tone: "ok", text: "Shared" });
    else if (result === "copied") showStatus({ tone: "ok", text: "No share sheet here, so it's copied instead" });
    else if (result === "failed") showStatus({ tone: "error", text: "Couldn't share. Try Copy instead." });
  };

  const goToAI = (autoAsk?: "insights", question?: string) => {
    clearSelection();
    const params = {
      verseRef: verseReference,
      verseText: selectedText,
      translation,
      ...(autoAsk ? { autoAsk } : {}),
      ...(question ? { question } : {}),
    };
    if (inRow) openAI(params);
    else router.push({ pathname: "/ai", params });
  };

  // A draft question for Ask Ora: in the side panel when open sideways, otherwise the Ask Ora tab.
  const askDraft = (draft: string) => {
    if (inRow) openAI({ draft });
    else router.push({ pathname: "/ai", params: { draft } });
  };

  const openPassage = (target: OpenTarget) => {
    setSheetOpen(false);
    router.push({
      pathname: "/read/[book]/[chapter]",
      params: {
        book: target.bookId,
        chapter: String(target.chapter),
        v: String(target.verse),
        ...(target.endVerse && target.endVerse !== target.verse ? { e: String(target.endVerse) } : {}),
        ...(target.study ? { study: target.study } : {}),
        ...(target.word ? { w: String(target.word) } : {}),
      },
    });
  };

  // "Read it in context" from a verse named in Go Deeper, the Setting card or Reflect: a verse in
  // this chapter is selected here; anything else closes the sheets and opens its chapter.
  const openFromStudyText = (ref: FoundReference) => {
    if (ref.book.id === bookId && ref.chapter === chapterNum && ref.verse) {
      if (!inRow) {
        setDeepDiveOpen(false);
        setSheetOpen(false);
      }
      setSelection({ anchor: ref.verse, focus: ref.endVerse ?? ref.verse });
      return true;
    }
    setDeepDiveOpen(false);
    setSheetOpen(false);
    return false;
  };

  const toggleMemoryDeck = (keepSelection = false) => {
    if (!cardId) return;
    if (isInDeck) {
      removeFromMemoryDeck(cardId);
    } else {
      addToMemoryDeck({
        id: cardId,
        verseReference,
        verseText: selectedText,
        translation,
      });
    }
    if (!keepSelection) clearSelection();
  };

  // Where the verse bar goes: under the chapter as on other phones, or in the Duo's side panel.
  // With the panel hidden, or holding a second translation, Ask Ora or Go Deeper, it stays under the chapter.
  // Upright, the compact bar stays under the chapter as on other phones, and Study opens below.
  // Sideways, a verse opens its study in the side panel with the compact bar docked under it,
  // unless the panel is hidden or holds a second translation, Ask Ora or Go Deeper.
  const studyBeside =
    inRow && !paneHidden && !!selection && (sheetOpen || !(parallel || aiParams || deepDiveOpen));
  const barInMain =
    !split ||
    (split === "column" && !(selection && sheetOpen)) ||
    (inRow && (paneHidden || (!studyBeside && (!!parallel || !!aiParams || deepDiveOpen))));
  // The compact bar (pull up for more), under the chapter or under the study beside it.
  const barCompact = barInMain || studyBeside;
  // The tab pill floats over the reader, so the reader pads the home indicator itself.
  const tabBarAtBottom = !duo || duo.tabs === "bottom";
  const bottomInset = readBottomInset(false, insets.bottom);
  // The pill slides away while scrolling down, and while a verse is selected, so it never covers
  // the verse menu or the study tools.
  const pillAway = chromeHidden || !!selection;
  useEffect(() => {
    if (focusedRef.current) setReaderChrome({ hidden: pillAway });
  }, [pillAway]);
  useEffect(() => {
    // Each chapter opens with everything showing.
    setChromeHidden(false);
  }, [bookId, chapterNum]);
  useEffect(() => {
    if (!audioHere) setAudioSheetOpen(false);
  }, [audioHere]);
  // How high the floating play button and arrows sit: above the pill when it shows.
  const liftTarget = tabBarAtBottom && !pillAway ? pillAreaHeight(insets.bottom) - 4 : barInMain && selection ? 0 : bottomInset;
  const lift = useLift(liftTarget);
  const HEADER_HEIGHT = 56;
  const estimatedColumn =
    split === "column"
      ? Math.round(windowHeight / 2 - insets.top)
      : windowHeight;
  const columnH = columnHeight || estimatedColumn;
  const showPlayFromHere = audioHere && !highlightOpen;
  const menuChrome = menuChromeHeight({ audioOpen: showPlayFromHere, hint: !(actionsOpen && barCompact) });
  const playerBesideMenu = placePlayerBesideMenu({
    columnHeight: columnH,
    columnWidth: split === "row" ? Math.round(windowWidth / 2) : windowWidth,
    headerHeight: HEADER_HEIGHT,
    playerHeight: 0,
    menuChrome: menuChromeHeight({ audioOpen: true, hint: true }),
    bottomInset,
    playerOpen: false,
    menuOpen: barInMain && !!selection,
  });
  const sheetMax = playerBesideMenu
    ? besideMenuSheetMaxHeight({
        columnHeight: columnH,
        headerHeight: HEADER_HEIGHT,
        menuChrome,
        bottomInset,
      })
    : verseMenuSheetMaxHeight({
        columnHeight: columnH,
        headerHeight: HEADER_HEIGHT,
        playerHeight: 0,
        menuChrome,
        bottomInset,
        cap: Math.round(windowHeight * 0.45),
      });
  // In the side pane the player is on the other half, so it is not subtracted. Leave the study
  // panel some room above the menu.
  const paneSheetMax = Math.max(0, Math.min(Math.round(paneHeight * 0.45), paneHeight - menuChrome - bottomInset - 120));

  // The chapter arrows float over the text beside the play button, as in YouVersion, so the reader
  // keeps the whole screen. They slide away while scrolling down, and while a verse menu is open.
  const floatNav = !(barInMain && selection);
  const floatingNav = floatNav ? (
    <Animated.View
      pointerEvents={chromeHidden ? "none" : "box-none"}
      accessibilityElementsHidden={chromeHidden}
      importantForAccessibility={chromeHidden ? "no-hide-descendants" : "auto"}
      style={[StyleSheet.absoluteFill, { opacity: chromeHidden ? 0 : 1, transform: [{ translateY: Animated.multiply(lift, -1) }] }]}
    >
      {prev ? (
        <FloatArrow
          side="left"
          onPress={() => goToChapter("prev")}
          label={`Previous chapter, ${chapterTitle(prev.book.name, prev.chapter)}. Or swipe right.`}
          color={themeColors?.accent ?? BLUE}
          background={themeColors ? `${themeColors.background}EB` : dark ? "rgba(28,36,51,0.9)" : "rgba(255,255,255,0.92)"}
        />
      ) : null}
      {next || planNext ? (
        <FloatArrow
          side="right"
          onPress={() => goToChapter("next")}
          label={
            planNext
              ? `Next in today's reading, ${planNext.label}. Or swipe left.`
              : `Next chapter, ${chapterTitle(next!.book.name, next!.chapter)}. Or swipe left.`
          }
          color={themeColors?.accent ?? BLUE}
          background={themeColors ? `${themeColors.background}EB` : dark ? "rgba(28,36,51,0.9)" : "rgba(255,255,255,0.92)"}
        />
      ) : null}
    </Animated.View>
  ) : null;

  const selectionBar = selection ? (
      <View
        className={`border-t border-gray-100 dark:border-gray-800 bg-white dark:bg-gray-900 ${actionsOpen ? "rounded-t-3xl" : ""}`}
        style={[NO_SELECT, actionsOpen ? styles.sheetShadow : null, themeColors ? { backgroundColor: themeColors.background } : null]}
      >
      <View {...dragResponder.panHandlers}>
        {!barCompact ? null : (
        <Pressable
          onPress={() => setActionsOpen((open) => !open)}
          hitSlop={{ top: 6, bottom: 2 }}
          className="items-center pt-2 pb-1 active:opacity-60"
          accessibilityRole="button"
          accessibilityLabel={actionsOpen ? `Hide more actions for ${verseReference}` : `Show more actions for ${verseReference}`}
          accessibilityState={{ expanded: actionsOpen }}
        >
          <View className="rounded-full bg-gray-300 dark:bg-gray-600" style={{ width: 36, height: 4 }} />
        </Pressable>
        )}
      <View className={`flex-row items-center px-4 pb-2.5 ${barCompact ? "pt-1" : "pt-3"}`}>
        <View className="flex-1 flex-row items-baseline mr-2" accessible accessibilityRole="header">
          <Text
            style={serifTitle}
            className="text-[17px] text-gray-900 dark:text-white flex-shrink"
            numberOfLines={1}
            maxFontSizeMultiplier={1.3}
          >
            {verseReference}
          </Text>
          <Text maxFontSizeMultiplier={1.3} className="text-[11px] font-semibold text-gray-400 dark:text-gray-400 ml-2">
            {translation}
          </Text>
        </View>
        <Pressable
          onPress={clearSelection}
          hitSlop={8}
          className="w-7 h-7 rounded-full items-center justify-center bg-[#F4F5F7] dark:bg-[#1C2433] active:opacity-60"
          accessibilityRole="button"
          accessibilityLabel={`Clear selection of ${verseReference}`}
        >
          <Ionicons name="close" size={16} color="#6B7280" />
        </Pressable>
      </View>
      {showPlayFromHere ? (
        <Pressable
          onPress={() => playChapter(bookId, chapterNum, playFromVerse(selection.anchor, selection.focus))}
          accessibilityRole="button"
          accessibilityLabel={`Play from here, ${verseReference}`}
          className={`flex-row items-center mx-3 mb-1 px-3 py-2.5 rounded-2xl active:opacity-70 ${themeColors ? "" : "bg-[#F4F5F7] dark:bg-[#1C2433]"}`}
          style={themeColors ? { backgroundColor: `${themeColors.accent}1F` } : undefined}
        >
          <Ionicons name="play" size={16} color={themeColors?.accent ?? BLUE} style={{ marginLeft: 2 }} />
          <Text
            className="text-[15px] font-semibold text-gray-900 dark:text-white ml-2"
            style={themeColors ? { color: themeColors.text } : undefined}
          >
            Play from here
          </Text>
        </Pressable>
      ) : null}
      {highlightOpen ? (
        <View className="flex-row items-center px-4 pb-1" style={{ gap: 10 }}>
          <Pressable
            onPress={() => setHighlightOpen(false)}
            hitSlop={6}
            className="w-9 h-9 rounded-xl items-center justify-center bg-[#F4F5F7] dark:bg-[#1C2433] active:opacity-60"
            accessibilityRole="button"
            accessibilityLabel={`Back to actions for ${verseReference}`}
          >
            <Ionicons name="chevron-back" size={18} color={BLUE} />
          </Pressable>
          {HIGHLIGHT_COLORS.map((c) => {
            const on = selectionColor === c.id;
            return (
              <Pressable
                key={c.id}
                onPress={() => highlightSelection(c.id)}
                hitSlop={4}
                accessibilityRole="button"
                accessibilityLabel={on ? `${verseReference} is highlighted ${c.name.toLowerCase()}` : `Highlight ${verseReference} ${c.name.toLowerCase()}`}
                accessibilityState={{ selected: on }}
                className="items-center justify-center rounded-full active:opacity-70"
                style={{ width: 34, height: 34, backgroundColor: c.swatch, borderWidth: on ? 3 : 0, borderColor: BLUE }}
              >
                {on ? <Ionicons name="checkmark" size={17} color="#1F2937" /> : null}
              </Pressable>
            );
          })}
          <Pressable
            onPress={() => highlightSelection(null)}
            disabled={!selectionHasHighlight}
            hitSlop={4}
            accessibilityRole="button"
            accessibilityLabel={`Remove highlight from ${verseReference}`}
            accessibilityState={{ disabled: !selectionHasHighlight }}
            className="items-center justify-center rounded-full border border-gray-200 dark:border-gray-700 active:opacity-70"
            style={{ width: 34, height: 34, opacity: selectionHasHighlight ? 1 : 0.35 }}
          >
            <Ionicons name="close" size={17} color="#9CA3AF" />
          </Pressable>
        </View>
      ) : (
      <View className="flex-row px-3 pb-1" style={{ gap: 4 }}>
          <BarAction
            icon={isInDeck ? "albums" : "albums-outline"}
            label={isInDeck ? "In Memory" : "Memorize"}
            color={EARTH}
            onPress={() => toggleMemoryDeck()}
            accessibilityLabel={
              isInDeck ? `Remove ${verseReference} from Memory` : `Add ${verseReference} to Memory`
            }
            accessibilityState={{ selected: isInDeck }}
          />
          <BarAction
            icon={noteStatus.own ? "create" : "create-outline"}
            label={noteStatus.own ? "Edit note" : noteStatus.count ? `Notes · ${noteStatus.count}` : "Note"}
            color={BLUE}
            dot={noteStatus.count > 0}
            onPress={() => openStudyPanel("note")}
            accessibilityLabel={
              noteStatus.own
                ? `Edit your note on ${verseReference}`
                : noteStatus.count
                  ? `Write a note on ${verseReference}. You have ${noteStatus.count} ${noteStatus.count === 1 ? "note" : "notes"} on these verses`
                  : `Write a note on ${verseReference}`
            }
          />
          <BarAction
            icon="chatbubble-ellipses-outline"
            label="Ask"
            color={AI_PURPLE}
            onPress={() => goToAI()}
            accessibilityLabel={`Ask Ora about ${verseReference}`}
          />
          {studyBeside ? null : (
          <BarAction
            icon="school"
            label="Study"
            color={BLUE}
            filled
            onPress={() => openStudyPanel()}
            accessibilityLabel={`Study ${verseReference}: original words, cross-references, context`}
          />
          )}
          <BarAction
            icon="brush-outline"
            label="Highlight"
            color={BLUE}
            swatch={highlightSwatch(selectionColor)?.swatch}
            onPress={() => setHighlightOpen(true)}
            accessibilityLabel={
              selectionColor
                ? `Highlight ${verseReference}. Highlighted ${highlightSwatch(selectionColor)?.name.toLowerCase() ?? ""} now`
                : `Highlight ${verseReference}`
            }
          />
          {barCompact ? (
          <BarAction
            icon="ellipsis-horizontal"
            label={actionsOpen ? "Less" : "More"}
            color={BLUE}
            dot={hasVerseActivity}
            onPress={() => setActionsOpen((open) => !open)}
            accessibilityLabel={
              actionsOpen
                ? `Hide more actions for ${verseReference}`
                : hasVerseActivity
                  ? `More for ${verseReference}: compare, bookmark, copy, share, and your activity`
                  : `More for ${verseReference}: compare, bookmark, copy and share`
            }
            accessibilityState={{ selected: actionsOpen }}
          />
          ) : null}
      </View>
      )}
      {actionsOpen && barCompact ? null : (
        <Text
          maxFontSizeMultiplier={1.3}
          className={`text-[12px] text-center px-4 pt-1 pb-3 ${status && !(actionsOpen || !barCompact) ? (status.tone === "ok" ? "text-green-700 dark:text-green-400" : "text-red-600 dark:text-red-400") : "text-gray-500 dark:text-gray-400"}`}
          accessibilityLiveRegion="polite"
        >
          {status && !(actionsOpen || !barCompact)
            ? status.text
            : highlightOpen
              ? "Pick a color, or tap the back arrow for the other actions."
              : studyBeside
                ? "Tap another verse to add it to the selection."
                : "Study opens the original words, cross-references and context."}
        </Text>
      )}
      </View>
      {(actionsOpen || !barCompact) && cardId && rangeStart !== null && rangeEnd !== null ? (
        <VerseActionSheet
          reference={verseReference}
          translation={translation}
          bookId={bookId}
          chapter={chapterNum}
          start={rangeStart}
          end={rangeEnd}
          saved={isSavedSelection}
          status={status}
          maxHeight={!barCompact || studyBeside ? paneSheetMax : sheetMax}
          onToggleSave={toggleSaved}
          onCopy={copySelection}
          onShare={shareSelection}
          onReadIn={setTranslation}
          activity={activity}
          activitySummary={activitySummary(activity)}
          onOpenActivity={openActivity}
          focus={activityFocus}
          onCompare={split === "row" ? () => setParallel(otherTranslation(translation)) : undefined}
        />
      ) : null}
      </View>
  ) : null;

  const renderStudyPanel = (inline: boolean, beside = false) =>
    selection && cardId && rangeStart !== null && rangeEnd !== null ? (
        <StudyPanel
          visible={sheetOpen || beside}
          onClose={() => setSheetOpen(false)}
          hideClose={beside}
          bookId={bookId}
          chapter={chapterNum}
          start={rangeStart}
          end={rangeEnd}
          noteId={cardId}
          reference={verseReference}
          text={selectedText}
          translation={translation}
          isInDeck={isInDeck}
          onToggleDeck={() => toggleMemoryDeck(true)}
          onInsights={() => goToAI("insights")}
          onAsk={(question) => goToAI(undefined, question)}
          onOpen={openPassage}
          onJournal={(studyId) => {
            setSheetOpen(false);
            router.push({
              pathname: "/journal/entry",
              params: studyId
                ? { id: studyId }
                : { book: bookId, chapter: String(chapterNum), start: String(rangeStart), end: String(rangeEnd) },
            });
          }}
          initialTab={studyTab}
          initialWord={initialWord}
          inline={inline}
          bottomInset={inline ? bottomInset : insets.bottom}
        />
    ) : null;

  // Go Deeper: a slide-up sheet, or in the side panel when open sideways. In the panel it stays
  // open while a word or verse it points to is studied in the chapter beside it.
  const renderDeepDive = (inline: boolean) =>
    deepDiveAvailable && contextNote ? (
      <DeepDiveSheet
        inline={inline}
        visible={deepDiveOpen}
        initialTab={deepDiveTab}
        onClose={() => setDeepDiveOpen(false)}
        bookId={bookId}
        chapter={chapterNum}
        reference={chapterTitle(book.name, chapterNum)}
        title={contextNote.title}
        onWord={(v, s) => {
          if (!inline) setDeepDiveOpen(false);
          studyWord(v, s);
        }}
        onVerse={(v) => {
          if (!inline) setDeepDiveOpen(false);
          setSelection({ anchor: v, focus: v });
        }}
        onPersonalize={() => {
          if (!inline) setDeepDiveOpen(false);
          askDraft(
            `Help me apply ${chapterTitle(book.name, chapterNum)} (${contextNote.title}) to my own life. Here's what's going on for me: `,
          );
        }}
      />
    ) : null;

  // iPhone Duo, open: the half beside the chapter. Sideways it is always there; upright it opens
  // below the fold when a verse is studied, so reading keeps the full screen otherwise.
  const studyInPane = !!selection && sheetOpen;
  const paneShown = (inRow && !paneHidden) || (split === "column" && studyInPane);
  const aiShown = inRow && !!aiParams && !studyBeside;
  const mainStyle = !paneShown
    ? { flex: 1 }
    : split === "row"
      ? { width: Math.round(windowWidth / 2 - (duo?.tabs === "left" ? duo.railWidth : 0)) }
      : { height: Math.round(windowHeight / 2 - insets.top) };
  // Sideways the panel stays mounted while hidden, so an Ask Ora chat keeps its place.
  const pane = paneShown || inRow ? (
    <View
      onLayout={(e) => setPaneHeight(e.nativeEvent.layout.height)}
      className="flex-1 bg-gray-50 dark:bg-gray-800/40 border-gray-100 dark:border-gray-800"
      style={[split === "row" ? { borderLeftWidth: 1 } : { borderTopWidth: 1 }, paneShown ? null : { display: "none" }]}
    >
      {inRow && aiParams ? (
        <View style={[{ flex: 1 }, aiShown ? null : { display: "none" }]}>
          <AskAIChat
            key={aiKey}
            embedded
            params={aiParams}
            onClose={() => setAiParams(null)}
            onReference={(ref) => {
              if (ref.book.id !== bookId || ref.chapter !== chapterNum || !ref.verse) return false;
              setSelection({ anchor: ref.verse, focus: ref.endVerse ?? ref.verse });
              return true;
            }}
          />
        </View>
      ) : null}
      {aiShown ? null : studyBeside ? (
        <View style={{ flex: 1, paddingBottom: bottomInset }}>
          <View style={{ flex: 1, minHeight: 0 }}>{renderStudyPanel(true, true)}</View>
          {selectionBar}
        </View>
      ) : studyInPane ? (
        renderStudyPanel(true)
      ) : inRow && deepDiveOpen && deepDiveAvailable && contextNote ? (
        renderDeepDive(true)
      ) : parallel && split === "row" ? (
        <ParallelChapter
          translation={parallel}
          reading={translation}
          bookId={bookId}
          chapter={chapterNum}
          title={chapterTitle(book.name, chapterNum)}
          start={rangeStart}
          end={rangeEnd}
          onPick={setParallel}
          onVerse={(v) => setSelection({ anchor: v, focus: v })}
          onClose={() => setParallel(null)}
        />
      ) : (
        <ScrollView automaticallyAdjustKeyboardInsets contentContainerStyle={{ padding: 24 }}>
          <Text className="text-xs font-semibold tracking-wide uppercase text-brand-earth mb-1">Study</Text>
          <Text style={{ fontFamily: serifFont }} className="text-2xl text-gray-900 dark:text-white mb-2">
            {chapterTitle(book.name, chapterNum)}
          </Text>
          <Text className="text-[15px] leading-6 text-gray-600 dark:text-gray-300 mb-5">
            Tap a verse to study it here: original words, cross references, context and your notes, with the chapter still open beside it.
          </Text>
          <View style={{ gap: 8 }}>
            <PaneAction
              icon="git-compare-outline"
              label="Read side by side"
              detail="This chapter in another translation"
              onPress={() => setParallel(otherTranslation(translation))}
            />
            {deepDiveAvailable ? (
              <PaneAction
                icon="compass-outline"
                label="Go Deeper"
                detail="Setting, background and themes"
                onPress={() => openDeepDive()}
              />
            ) : null}
            <PaneAction
              icon="sparkles"
              label="Ask about this chapter"
              detail="Every verse Ora cites opens in your Bible"
              color={AI_PURPLE}
              onPress={() => askDraft(`About ${chapterTitle(book.name, chapterNum)}: `)}
            />
          </View>
        </ScrollView>
      )}
    </View>
  ) : null;

  // ── One verse, as the chapter text draws it ──────────────────
  const readingTextStyle = {
    fontFamily: readingFont.fontFamily,
    fontSize: textSize.fontSize,
    lineHeight: textSize.lineHeight,
    ...(themeColors ? { color: themeColors.text } : null),
  };

  const verseLook = (verse: number) => {
    const noted = notedRanges.some((r) => r && verse === r.end);
    // In the Memory deck (earth wash), not the Saved list.
    const inMemory = savedRanges.some((r) => r && verse >= r.start && verse <= r.end);
    const highlight = highlightSwatch(highlightColors.get(verse));
    const bookmarked = bookmarkEnds.has(verse);
    const answerIds = answerMarks.get(verse);
    const inSelection = rangeStart !== null && rangeEnd !== null && verse >= rangeStart && verse <= rangeEnd;
    const memoryMark = !!highlight && inMemory && !inSelection;
    return {
      noted,
      bookmarked,
      answerIds,
      inSelection,
      memoryMark,
      hasMarks: memoryMark || noted || bookmarked || !!answerIds,
      style: inSelection
        ? { backgroundColor: "#4A6FA533" }
        : audioVerse === verse
          ? { backgroundColor: `${themeColors?.accent ?? BLUE}2B` }
          : highlight
            ? { backgroundColor: highlight.wash }
            : inMemory
              ? { backgroundColor: "#C19A6B33" }
              : undefined,
    };
  };

  const verseBody = (v: { verse: number; text: string }) => (
    <>
      <Text
        className="font-bold text-brand-earth"
        style={{ fontSize: Math.round(textSize.fontSize * 0.67), ...(themeColors ? { color: themeColors.accent } : null) }}
      >
        {v.verse}{" "}
      </Text>
      {boldPieces?.get(v.verse)?.map((piece, i) =>
        i % 2 ? (
          <Text key={i} style={readingFont.boldStyle}>
            {piece}
          </Text>
        ) : (
          piece
        )
      ) ?? v.text}
    </>
  );

  const verseMarks = (verse: number, look: ReturnType<typeof verseLook>, standalone: boolean) => (
    <>
      {look.memoryMark ? (
        <VerseMark standalone={standalone} label="In Memory. Show your activity on this verse" onPress={() => openVerseActivity(verse, "memory")}>
          <Ionicons name="albums" size={14} color={EARTH} />
        </VerseMark>
      ) : null}
      {look.noted ? (
        <VerseMark standalone={standalone} label="You have a note here. Show your activity on this verse" onPress={() => openVerseActivity(verse, "note")}>
          <Text className="text-brand-blue" style={{ fontSize: 14 }}>✎</Text>
        </VerseMark>
      ) : null}
      {look.bookmarked ? (
        <VerseMark standalone={standalone} label="Saved. Show your activity on this verse" onPress={() => openVerseActivity(verse)}>
          <Ionicons name="bookmark" size={14} color={BLUE} />
        </VerseMark>
      ) : null}
      {look.answerIds ? (
        <VerseMark
          standalone={standalone}
          label={
            look.answerIds.length === 1
              ? "Show your Ask Ora answer on this verse"
              : `Show your ${look.answerIds.length} Ask Ora answers on this verse`
          }
          onPress={() => openVerseActivity(verse, "answer")}
        >
          <Ionicons name="sparkles" size={14} color={AI_PURPLE} />
        </VerseMark>
      ) : null}
    </>
  );

  const iconCount = 3 + (inRow ? 1 : 0);
  const barGuess = inRow ? Math.round(windowWidth / 2 - (duo?.tabs === "left" ? duo.railWidth : 0)) : windowWidth;
  const slot = pillSlot || readerPillSlot(barGuess, iconCount);
  const fullTitle = chapterTitle(book.name, chapterNum);
  const shortTitle = chapterTitle(book.short, chapterNum);
  const fittedTitle = pickChapterLabel(fullTitle, shortTitle, slot);
  const visibleTitle = titleClipped && fittedTitle === fullTitle ? shortTitle : fittedTitle;
  useEffect(() => {
    setTitleClipped(false);
  }, [fittedTitle, slot]);
  const listenLabel = selection
    ? "Listen to this chapter, from the selected verse"
    : "Listen to this chapter";

  return (
    <OpenPassageProvider onOpen={openFromStudyText}>
    <SafeAreaView
      className="flex-1 bg-white dark:bg-gray-900"
      style={themeColors ? { backgroundColor: themeColors.background } : undefined}
      edges={["top"]}
    >
      <View style={{ flex: 1, flexDirection: split === "row" ? "row" : "column" }}>
      <View
        style={mainStyle}
        onLayout={(e) => {
          const h = Math.round(e.nativeEvent.layout.height);
          setColumnHeight((prev) => (prev === h ? prev : h));
        }}
      >
      {chromeHidden && !selection ? (
        <Pressable
          onPress={() => setChromeHidden(false)}
          accessibilityRole="button"
          accessibilityLabel={`${fullTitle}, ${translation}. Show the reader's buttons.`}
          className="items-center justify-center border-b border-gray-100 dark:border-gray-800"
          style={[{ height: 34 }, themeColors ? { borderBottomColor: `${themeColors.accent}33` } : null]}
        >
          <Text
            className="text-[13px] font-semibold text-gray-800 dark:text-gray-100"
            style={themeColors ? { color: themeColors.text } : undefined}
          >
            {visibleTitle}
            <Text className="text-gray-400"> · </Text>
            {translation}
          </Text>
        </Pressable>
      ) : (
      <View
        className={`flex-row items-center ${inRow ? "py-1.5" : "py-2.5"} border-b border-gray-100 dark:border-gray-800`}
        style={[
          { paddingHorizontal: READER_BAR_PAD, gap: READER_CLUSTER_GAP },
          themeColors ? { borderBottomColor: `${themeColors.accent}33` } : null,
        ]}
      >
        <View style={{ flexShrink: 0 }}>
          <BackButton fallback="/read" pills tint={themeColors?.accent} className="" />
        </View>
        <View
          style={{ flex: 1, minWidth: 0, alignItems: "center" }}
          onLayout={(e) => {
            const w = Math.round(e.nativeEvent.layout.width);
            setPillSlot((prev) => (prev === w ? prev : w));
          }}
        >
          <ReaderTitlePill
            title={visibleTitle}
            spoken={fullTitle}
            onChooseChapter={() => setPickerOpen(true)}
            onClip={visibleTitle === fullTitle ? () => setTitleClipped(true) : undefined}
            themeColors={themeColors}
          />
        </View>
        <View className="flex-row items-center" style={{ flexShrink: 0, gap: READER_ICON_GAP }}>
          <NudgeButton book={bookId} chapter={chapterNum} />
          {inRow ? (
            <Pressable
              onPress={() => setPaneHidden((hidden) => !hidden)}
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel={paneHidden ? "Show study panel" : "Hide study panel"}
              accessibilityState={{ expanded: !paneHidden }}
              className={`w-9 h-9 rounded-full items-center justify-center active:opacity-60 ${themeColors ? "" : "bg-gray-100 dark:bg-gray-800"}`}
              style={themeColors ? { backgroundColor: `${themeColors.accent}1F` } : undefined}
            >
              <Ionicons
                name={paneHidden ? "browsers-outline" : "browsers"}
                size={18}
                color={themeColors?.accent ?? BLUE}
              />
            </Pressable>
          ) : null}
          <Pressable
            onPress={() => {
              if (!audioHere) listen();
              setAudioSheetOpen(true);
            }}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel={audioHere ? "Audio controls: speed, verses and stop" : "Listen to this chapter, with audio controls"}
            className={`w-9 h-9 rounded-full items-center justify-center active:opacity-60 ${themeColors ? "" : "bg-gray-100 dark:bg-gray-800"}`}
            style={themeColors ? { backgroundColor: `${themeColors.accent}${audioHere ? "40" : "1F"}` } : audioHere ? { backgroundColor: dark ? "#4A6FA540" : "#4A6FA526" } : undefined}
          >
            <Ionicons name={audioHere ? "volume-high" : "volume-high-outline"} size={18} color={themeColors?.accent ?? BLUE} />
          </Pressable>
          <Pressable
            onPress={() => setReadingOpen(true)}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel="Reader settings: text size, font, theme and reading aids"
            className={`w-9 h-9 rounded-full items-center justify-center active:opacity-60 ${themeColors ? "" : "bg-gray-100 dark:bg-gray-800"}`}
            style={themeColors ? { backgroundColor: `${themeColors.accent}1F` } : undefined}
          >
            <Ionicons name="settings-outline" size={18} color={themeColors?.accent ?? BLUE} />
          </Pressable>
        </View>
      </View>
      )}
      {nudgeTip.open ? (
        <View style={{ alignItems: "flex-end", paddingRight: READER_BAR_PAD + 2 * READER_ICON + READER_ICON_GAP + (inRow ? READER_ICON + READER_ICON_GAP : 0) + READER_ICON_GAP, zIndex: 30 }}>
          <NudgeTip
            align="end"
            onDismiss={nudgeTip.dismiss}
            onOpen={() => {
              nudgeTip.dismiss();
              router.push({ pathname: "/nudge", params: { book: bookId, chapter: String(chapterNum) } });
            }}
          />
        </View>
      ) : null}

      <View
        ref={readerRef}
        className="flex-1"
        style={{ minHeight: 0 }}
        onLayout={keepSelectionInView}
        onTouchStart={() => {
          if (nudgeTip.open) nudgeTip.dismiss();
        }}
        {...swipeResponder.panHandlers}
      >
      <Animated.View style={{ flex: 1, opacity: fade, transform: [{ translateX: slideX }] }}>
      <ScrollView automaticallyAdjustKeyboardInsets
        ref={scrollRef}
        // A comfortable line for Scripture on wide screens (about 65 characters), centered. On the
        // Duo open sideways the text uses the whole column, as in YouVersion, with room at the end
        // for the floating arrows.
        contentContainerStyle={{
          paddingHorizontal: inRow ? 20 : 24,
          paddingTop: inRow ? 14 : 24,
          paddingBottom: floatNav ? liftTarget + 90 : 24,
          width: "100%",
          maxWidth: inRow ? undefined : 680,
          alignSelf: "center",
        }}
        showsVerticalScrollIndicator={false}
        onScroll={handleScroll}
        onScrollBeginDrag={() => {
          userScrolledAtRef.current = Date.now();
          if (nudgeTip.open) nudgeTip.dismiss();
        }}
        onLayout={(ev) => (viewportHeightRef.current = ev.nativeEvent.layout.height)}
        scrollEventThrottle={32}
      >
        {/* The chapter's name is in the top bar's pill, so the page opens straight on the text. */}
        {headingsAboveTitle.length > 0 ? (
          <View>
            {headingsAboveTitle.map((h, i) => (
              <SectionHeading key={`${h.verse}-${i}`} heading={h} tight />
            ))}
          </View>
        ) : null}
        {chapterData.title ? (
          <Text
            style={{ fontFamily: serifFont }}
            className="text-base italic text-gray-500 dark:text-gray-400 mt-2 mb-2 leading-6"
          >
            {chapterData.title}
          </Text>
        ) : null}
        {contextNote ? (
          <SettingCard
            note={contextNote}
            bookId={bookId}
            onWord={studyWord}
            places
            themeText={themeColors?.text}
            onGoDeeper={
              deepDiveAvailable
                ? () => openDeepDive()
                : undefined
            }
          />
        ) : null}
        <View className="h-4" onLayout={(ev) => (textTopRef.current = ev.nativeEvent.layout.y)} />
        {chapterData.loading ? (
          <View className="py-16 items-center">
            <ActivityIndicator color="#4A6FA5" />
          </View>
        ) : chapterData.error ? (
          <View className="py-16 items-center">
            <Text className="text-base text-gray-500 dark:text-gray-400 mb-4 text-center">
              This chapter didn&apos;t load. Check your connection and try again.
            </Text>
            <Pressable
              onPress={chapterData.retry}
              className="rounded-xl px-5 py-2.5 active:opacity-80"
              style={{ backgroundColor: "#4A6FA5" }}
            >
              <Text className="text-sm font-semibold text-white">Try again</Text>
            </Pressable>
          </View>
        ) : (
        <View onLayout={(ev) => handleTextLayout(ev.nativeEvent.layout.height)}>
          {sections.map((section, si) => {
            const headings = si === 0 && headingsAboveTitle.length > 0 ? [] : section.headings;
            return (
              <View
                key={section.verses[0]?.verse ?? si}
                onLayout={(ev) => sectionLayoutRef.current.set(si, { y: ev.nativeEvent.layout.y, h: ev.nativeEvent.layout.height })}
              >
                {headings.map((h, i) => (
                  <SectionHeading key={`${h.verse}-${i}`} heading={h} tight={si === 0 || i > 0} />
                ))}
        {screenReader ? (
          // VoiceOver and TalkBack: one verse per stop, so a swipe lands on a single verse and a
          // double tap selects it. The marks follow as their own buttons.
          <View>
            {section.verses.map((v) => {
              const look = verseLook(v.verse);
              return (
                <View key={v.verse} className="mb-2">
                  <Text
                    accessible
                    accessibilityRole="button"
                    accessibilityLabel={`Verse ${v.verse}. ${v.text}`}
                    accessibilityState={{ selected: look.inSelection }}
                    onPress={(ev) => handleVersePress(v.verse, ev)}
                    style={[readingTextStyle, look.style]}
                    className="text-gray-900 dark:text-gray-100"
                  >
                    {verseBody(v)}
                  </Text>
                  {look.hasMarks ? (
                    <View className="flex-row" style={{ gap: 4 }}>
                      {verseMarks(v.verse, look, true)}
                    </View>
                  ) : null}
                </View>
              );
            })}
          </View>
        ) : (
        <Text style={readingTextStyle} className="text-gray-900 dark:text-gray-100">
          {section.verses.map((v) => {
            const look = verseLook(v.verse);
            return (
              <Text
                key={v.verse}
                onPress={(ev) => handleVersePress(v.verse, ev)}
                style={look.style}
                // The web can't tell when a screen reader is on, so each verse is always its own
                // checkable stop there; the text still flows as one paragraph.
                {...(Platform.OS === "web"
                  ? {
                      accessibilityRole: "checkbox" as const,
                      accessibilityLabel: `Verse ${v.verse}. ${v.text}`,
                      accessibilityState: { checked: look.inSelection },
                    }
                  : null)}
              >
                {verseBody(v)}
                {verseMarks(v.verse, look, false)}{" "}
              </Text>
            );
          })}
        </Text>
        )}
              </View>
            );
          })}
        </View>
        )}
        {!chapterData.loading && !chapterData.error && (
          <>
            {flow && !flow.continues && <PlanNextCard flow={flow} dark={dark} themeColors={themeColors} />}
            <ChapterQuickCheck
              key={`${bookId}-${chapterNum}`}
              bookId={bookId}
              bookName={book.id === "psalms" ? "Psalm" : book.name}
              chapter={chapterNum}
              dark={dark}
              themeColors={themeColors}
              onSeeVerse={seeVerse}
              onMeasure={(top) => { quickCheckTop.current = top; }}
              onStepChange={keepQuickCheckInView}
            />
            <ReflectCard
              key={`reflect-${bookId}-${chapterNum}`}
              book={bookId}
              chapter={chapterNum}
              dark={dark}
              theme={themeColors}
              fontSize={textSize.fontSize}
              onGoDeeper={deepDiveAvailable ? () => openDeepDive("application") : undefined}
            />
            <JournalNudge
              passage={{ book: bookId, chapter: chapterNum, start: 1, end: WHOLE_CHAPTER }}
              label={`Journal about ${book.short} ${chapterNum}`}
              className="mt-10"
            />
            <Text className="text-[11px] text-gray-300 dark:text-gray-400 mt-8">
              {translation} · Public domain
            </Text>
          </>
        )}
      </ScrollView>
      </Animated.View>
      {selection && actionsOpen && barInMain ? (
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={() => setActionsOpen(false)}
          accessibilityRole="button"
          accessibilityLabel={`Hide extra actions for ${verseReference}`}
        />
      ) : null}
      {floatingNav}
      <RingPlayer
        playing={audioHere}
        label={listenLabel}
        onStart={listen}
        lift={lift}
        color={themeColors?.accent ?? BLUE}
        track={themeColors ? `${themeColors.accent}33` : dark ? "#2D3748" : "#E5E7EB"}
        background={themeColors ? `${themeColors.background}F2` : dark ? "rgba(31,41,55,0.96)" : "rgba(255,255,255,0.97)"}
      />
      </View>

      {barInMain && selection ? <View style={{ paddingBottom: bottomInset }}>{selectionBar}</View> : null}
      </View>
      {pane}
      </View>

      <AudioSheet
        visible={audioSheetOpen && audioHere}
        onClose={() => setAudioSheetOpen(false)}
        title={chapterTitle(book.name, chapterNum)}
        themeColors={themeColors}
        dark={dark}
      />
      <ReadingSettingsSheet visible={readingOpen} onClose={() => setReadingOpen(false)} dark={dark} />
      <BookPickerSheet
        visible={pickerOpen}
        current={{ book, chapter: chapterNum }}
        onClose={() => setPickerOpen(false)}
        onSelect={openFromPicker}
      />

      {inRow ? null : renderDeepDive(false)}

      {split ? null : renderStudyPanel(false)}
    </SafeAreaView>
    </OpenPassageProvider>
  );
}

const styles = StyleSheet.create({
  sheetShadow: {
    shadowColor: "#000",
    shadowOpacity: 0.08,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: -4 },
    elevation: 12,
  },
});

/** One action on the verse selection bar: an icon with a short word under it, so nothing is a guess. */
function BarAction({
  icon,
  label,
  color,
  onPress,
  accessibilityLabel,
  accessibilityState,
  dot = false,
  filled = false,
  swatch,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  color: string;
  onPress: () => void;
  accessibilityLabel: string;
  accessibilityState?: { selected?: boolean };
  dot?: boolean;
  filled?: boolean;
  /** The selection's highlight color, shown as a small dot on the tile. */
  swatch?: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={{ top: 6, bottom: 6 }}
      className="flex-1 items-center active:opacity-60"
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={accessibilityState}
    >
      <View
        className={`w-full items-center justify-center rounded-xl ${filled ? "" : "bg-[#F4F5F7] dark:bg-[#1C2433]"}`}
        style={{ height: 40, maxWidth: 56, ...(filled ? { backgroundColor: color } : null) }}
      >
        <Ionicons name={icon} size={19} color={filled ? "#FFFFFF" : color} />
        {dot || swatch ? (
          <View
            style={{
              position: "absolute",
              top: 6,
              right: 8,
              width: swatch ? 9 : 7,
              height: swatch ? 9 : 7,
              borderRadius: 5,
              backgroundColor: swatch ?? EARTH,
            }}
          />
        ) : null}
      </View>
      <Text
        maxFontSizeMultiplier={1.2}
        numberOfLines={1}
        className="text-[11px] font-semibold text-gray-600 dark:text-gray-300 mt-1"
        style={filled || color === AI_PURPLE ? { color } : undefined}
      >
        {label}
      </Text>
    </Pressable>
  );
}

/**
 * A BSB section heading above its verse: quiet, not selectable, and not part of any verse.
 * `tight` drops the space above when it opens the text or follows another heading.
 */
function SectionHeading({ heading, tight = false }: { heading: ChapterHeading; tight?: boolean }) {
  if (heading.level === 0) {
    return (
      <Text
        accessibilityRole="header"
        style={NO_SELECT}
        className={`text-xs font-semibold uppercase tracking-widest text-brand-earth ${tight ? "mt-1" : "mt-6"} mb-1`}
      >
        {heading.text}
      </Text>
    );
  }
  const sub = heading.level === 2;
  return (
    <Text
      accessibilityRole="header"
      style={NO_SELECT}
      className={
        sub
          ? `text-sm font-semibold text-gray-500 dark:text-gray-400 ${tight ? "mt-1" : "mt-4"} mb-1`
          : `text-base font-semibold text-gray-800 dark:text-gray-200 ${tight ? "mt-1" : "mt-7"} mb-1.5`
      }
    >
      {heading.text}
    </Text>
  );
}

/**
 * A small mark after a verse (Ask Ora, note, bookmark, Memory). It sits inline in the verse's text.
 * Its tap area is at least 32 px wide: padding on the web, and on phones (where inline text can't
 * take padding) a wider space on each side of the icon.
 */
function VerseMark({
  label,
  onPress,
  children,
  standalone = false,
}: {
  label: string;
  onPress: () => void;
  children: ReactNode;
  /** Its own button below the verse (screen reader layout) rather than inline in the text. */
  standalone?: boolean;
}) {
  if (standalone) {
    return (
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={label}
        className="items-center justify-center active:opacity-60"
        style={{ minWidth: 44, minHeight: 44 }}
      >
        {children}
      </Pressable>
    );
  }
  return (
    <Text
      onPress={(ev) => {
        // Don't also select (or unselect) the verse underneath: the web passes the click up.
        ev?.stopPropagation?.();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={label}
      className="text-xs"
      style={Platform.OS === "web" ? ({ paddingHorizontal: 9, paddingVertical: 6, cursor: "pointer" } as object) : undefined}
    >
      {Platform.OS === "web" ? " " : "\u2003"}
      {children}
      {Platform.OS === "web" ? null : "\u2002"}
    </Text>
  );
}

/** A row in the Duo side panel's starting view. */
function PaneAction({
  icon,
  label,
  detail,
  color = "#4A6FA5",
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  detail: string;
  color?: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${detail}`}
      className="flex-row items-center rounded-2xl px-4 py-3 bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 active:opacity-70"
    >
      <Ionicons name={icon} size={18} color={color} />
      <View className="flex-1 ml-3">
        <Text className="text-[15px] font-semibold text-gray-900 dark:text-white">{label}</Text>
        <Text className="text-xs text-gray-500 dark:text-gray-400">{detail}</Text>
      </View>
      <Ionicons name="chevron-forward" size={16} color={color} />
    </Pressable>
  );
}

/** A round chapter arrow floating at the bottom corner of the reader (iPhone Duo, open sideways). */
function FloatArrow({
  side,
  onPress,
  label,
  color,
  background,
}: {
  side: "left" | "right";
  onPress: () => void;
  label: string;
  color: string;
  background: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      className="items-center justify-center rounded-full active:opacity-70"
      style={[
        { position: "absolute", bottom: 14, [side]: 16, width: 44, height: 44, backgroundColor: background },
        styles.sheetShadow,
      ]}
    >
      <Ionicons name={side === "left" ? "chevron-back" : "chevron-forward"} size={20} color={color} />
    </Pressable>
  );
}
