import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Dimensions, Keyboard, Platform, Pressable, ScrollView, Text, TextInput, View, useWindowDimensions } from "react-native";
import { Modal } from "../duo-modal";
import Ionicons from "@expo/vector-icons/Ionicons";

import { serifFont } from "../../constants/fonts";
import { keyboardLiftFromFrame, sheetLift, studySheetFrame } from "../../lib/read-menu";
import { getBookIntro } from "../../data/study/book-intros";
import type { ContextNote } from "../../data/study/context-notes";
import { useContextNote } from "../../hooks/use-context-note";
import { formatReference, getBook, type TranslationId } from "../../lib/bible";
import { notesCovering } from "../../lib/notes";
import { studiesCovering } from "../../lib/study-journal";
import {
  useCrossReferences,
  useCrossReferenceText,
  type CrossReference,
} from "../../lib/cross-references";
import { useAppStore } from "../../store/useAppStore";
import { WordStudy } from "./word-study";
import { AI_PURPLE } from "../../constants/ai";
import { WhyNote } from "../ui/why-note";
import { ScriptureText } from "./scripture-text";

const BLUE = "#4A6FA5";
const EARTH = "#C19A6B";
const SHOWN_AT_FIRST = 5;
/** How long after typing stops a note draft is saved. */
const NOTE_AUTOSAVE_MS = 400;

export type StudyTab = "words" | "connections" | "book" | "note";

export interface OpenTarget {
  bookId: string;
  chapter: number;
  verse: number;
  endVerse?: number;
  /** Open the study panel there too: "words", "1" (cross-references), "book" or "note". */
  study?: "words" | "1" | "book" | "note";
  /** With study "words": the Strong's number of the word to open on. */
  word?: number;
}

interface Props {
  visible: boolean;
  onClose: () => void;
  /** No close button: the verse bar beside it closes the verse (the Duo's side panel). */
  hideClose?: boolean;
  bookId: string;
  chapter: number;
  start: number;
  end: number;
  noteId: string;
  reference: string;
  text: string;
  translation: TranslationId;
  isInDeck: boolean;
  onToggleDeck: () => void;
  onInsights: () => void;
  onAsk: (question?: string) => void;
  onOpen: (target: OpenTarget) => void;
  /** Starts a study of this passage, or opens one (by id) written on it before. */
  onJournal: (studyId?: string) => void;
  initialTab?: StudyTab;
  initialWord?: number;
  /** iPhone Duo, open: shown in the side panel beside the chapter instead of as a sheet. */
  inline?: boolean;
  /** Space under the sheet for the home indicator. The keyboard replaces this while it is open. */
  bottomInset?: number;
}

/**
 * How far the keyboard covers the bottom of the window. Android already shrinks the window.
 * On the web, iOS Safari often scrolls the visual viewport instead of shrinking it (sheetLift).
 */
function useKeyboardLift(): number {
  const [lift, setLift] = useState(0);
  useEffect(() => {
    if (Platform.OS === "web") {
      if (typeof window === "undefined" || !window.visualViewport) return;
      const vv = window.visualViewport;
      const update = () => setLift(sheetLift(window.innerHeight, vv.height, vv.offsetTop));
      update();
      vv.addEventListener("resize", update);
      vv.addEventListener("scroll", update);
      return () => {
        vv.removeEventListener("resize", update);
        vv.removeEventListener("scroll", update);
      };
    }
    // After the keyboard is up, so the tap that opened it is not cancelled mid-press.
    // Android may have already shrunk the window; keyboardLiftFromFrame returns 0 then.
    const show = Keyboard.addListener("keyboardDidShow", (e) => {
      const windowH = Dimensions.get("window").height;
      setLift(keyboardLiftFromFrame(windowH, e.endCoordinates.screenY, e.endCoordinates.height));
    });
    const hide = Keyboard.addListener("keyboardDidHide", () => setLift(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return lift;
}

/** The Reader's study panel: the verse, quick actions, and three ways to go deeper. */
export function StudyPanel(props: Props) {
  // The live window, not the keyboard-latched one. The Duo layout ignores a keyboard shrink so
  // this sheet is not rebuilt; the sheet itself still has to sit in the height that's left.
  const { height } = useWindowDimensions();
  const lift = useKeyboardLift();
  const [tab, setTab] = useState<StudyTab>(props.initialTab ?? "words");
  const book = getBook(props.bookId)!;
  const intro = getBookIntro(props.bookId);
  const verseNotes = useAppStore((s) => s.verseNotes);
  const noteCount = notesCovering(verseNotes, props.bookId, props.chapter, props.start, props.end).length;
  const studyEntries = useAppStore((s) => s.studyEntries);
  const pastStudy = studiesCovering(studyEntries, props.bookId, props.chapter, props.start, props.end)[0];

  useEffect(() => {
    if (props.visible) setTab(props.initialTab ?? "words");
  }, [props.visible, props.initialTab]);

  const contextNote = useContextNote(props.bookId, props.chapter, props.start, props.end);
  const tabs: { id: StudyTab; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
    { id: "words", label: book.testament === "NT" ? "Greek" : "Hebrew", icon: "language-outline" },
    { id: "connections", label: "Cross-refs", icon: "git-network-outline" },
    { id: "book", label: "Context", icon: "compass-outline" },
    { id: "note", label: noteCount ? `Notes · ${noteCount}` : "Notes", icon: "create-outline" },
  ];

  // The note field is NOT in this scroll view. Focusing a field inside it scrolled the sheet
  // back to the top (keyboard avoidance, and iOS Safari on a fixed sheet) and the keyboard closed.
  const scrollContent = (
            <>
              <View className="flex-row items-center justify-between mb-2">
                <Text className="text-xs font-semibold tracking-wide uppercase text-brand-earth">
                  Study
                </Text>
                {props.hideClose ? null : (
                  <Pressable onPress={props.onClose} hitSlop={10} accessibilityLabel={props.inline ? "Back to the verse menu" : "Close"}>
                    <Ionicons name="close" size={22} color="#9CA3AF" />
                  </Pressable>
                )}
              </View>
              <Text className="text-lg font-bold text-gray-900 dark:text-white mb-2">
                {props.reference}
              </Text>
              <Text
                style={{ fontFamily: serifFont }}
                className="text-base leading-7 text-gray-800 dark:text-gray-200 mb-5"
                numberOfLines={tab === "words" ? 2 : 8}
              >
                “{props.text}”
              </Text>

              <View className="flex-row mb-6" style={{ gap: 8 }}>
                <ActionButton
                  icon="sparkles"
                  label="Insights"
                  color={AI_PURPLE}
                  onPress={props.onInsights}
                  accessibilityLabel={`Get AI insights on ${props.reference}`}
                />
                <ActionButton
                  icon="chatbubble-ellipses"
                  label="Ask Ora"
                  color={AI_PURPLE}
                  onPress={() => props.onAsk()}
                  accessibilityLabel={`Ask Ora about ${props.reference}`}
                />
                <ActionButton
                  icon={props.isInDeck ? "albums" : "albums-outline"}
                  label={props.isInDeck ? "In Memory" : "Memorize"}
                  color={EARTH}
                  onPress={props.onToggleDeck}
                  accessibilityLabel={
                    props.isInDeck ? `Remove ${props.reference} from Memory` : `Add ${props.reference} to Memory`
                  }
                  selected={props.isInDeck}
                />
              </View>

              <Pressable
                onPress={() => props.onJournal()}
                accessibilityRole="button"
                accessibilityLabel={`Study ${props.reference} step by step`}
                className="flex-row items-center rounded-2xl px-4 py-3 mb-2 bg-brand-blue/10 dark:bg-brand-blue/20 active:opacity-70"
              >
                <Ionicons name="create-outline" size={18} color={BLUE} />
                <View className="flex-1 ml-3">
                  <Text className="text-[15px] font-semibold text-gray-900 dark:text-white">Study this passage</Text>
                  <Text className="text-xs text-gray-500 dark:text-gray-400">SOAP, listen and pray, or inductive</Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color={BLUE} />
              </Pressable>
              {pastStudy ? (
                <Pressable onPress={() => props.onJournal(pastStudy.id)} hitSlop={6} className="flex-row items-center self-start mb-5 active:opacity-60">
                  <Ionicons name={pastStudy.finishedAt ? "checkmark-circle" : "ellipse-outline"} size={13} color={EARTH} />
                  <Text className="text-xs font-semibold text-brand-blue dark:text-blue-300 ml-1.5">
                    {pastStudy.finishedAt ? "Read your study of" : "Continue your study of"} {pastStudy.reference}
                  </Text>
                </Pressable>
              ) : (
                <View className="h-3" />
              )}

              <View
                className="flex-row rounded-2xl bg-gray-100 dark:bg-gray-800 p-1 mb-5"
                accessibilityRole="tablist"
              >
                {tabs.map((t) => {
                  const active = t.id === tab;
                  return (
                    <Pressable
                      key={t.id}
                      onPress={() => setTab(t.id)}
                      accessibilityRole="tab"
                      accessibilityState={{ selected: active }}
                      className={`flex-1 flex-row items-center justify-center rounded-xl py-2 ${
                        active ? "bg-white dark:bg-gray-700" : ""
                      }`}
                      style={active ? { shadowColor: "#000", shadowOpacity: 0.06, shadowRadius: 4, shadowOffset: { width: 0, height: 1 } } : undefined}
                    >
                      <Ionicons name={t.icon} size={14} color={active ? BLUE : "#9CA3AF"} />
                      <Text
                        numberOfLines={1}
                        className={`text-xs font-semibold ml-1 ${
                          active ? "text-brand-blue dark:text-blue-300" : "text-gray-500 dark:text-gray-400"
                        }`}
                      >
                        {t.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {tab === "words" && (
                <WordStudy
                  bookId={props.bookId}
                  chapter={props.chapter}
                  start={props.start}
                  end={props.end}
                  reference={props.reference}
                  translation={props.translation}
                  initialWord={props.initialWord}
                  onOpen={props.onOpen}
                  onAsk={props.onAsk}
                />
              )}
              {tab === "connections" && (
                <CrossReferences
                  bookId={props.bookId}
                  chapter={props.chapter}
                  start={props.start}
                  end={props.end}
                  reference={props.reference}
                  translation={props.translation}
                  onOpen={props.onOpen}
                  onAsk={props.onAsk}
                />
              )}
              {tab === "book" && contextNote && (
                <ContextNoteView note={contextNote} reference={props.reference} onAsk={props.onAsk} onWord={(v, s) => props.onOpen({ bookId: props.bookId, chapter: props.chapter, verse: v, study: "words", word: s })} />
              )}
              {tab === "book" && intro && (
                <BookIntroView
                  showHeading={!!contextNote}
                  bookId={props.bookId}
                  onOpen={props.onOpen}
                  onAsk={props.onAsk}
                />
              )}
              {tab === "note" && (
                <OtherNotes
                  noteId={props.noteId}
                  bookId={props.bookId}
                  chapter={props.chapter}
                  start={props.start}
                  end={props.end}
                  onOpen={props.onOpen}
                />
              )}
            </>
  );

  const noteField =
    tab === "note" ? (
      <NoteEditor
        noteId={props.noteId}
        reference={props.reference}
        inset={props.inline ? 20 : 24}
        compact={lift > 0}
      />
    ) : null;

  const scroller = (
    <ScrollView
      style={{ flex: 1, minHeight: 0 }}
      contentContainerStyle={{
        paddingHorizontal: props.inline ? 20 : 24,
        paddingTop: props.inline ? 16 : 8,
        paddingBottom: 18,
      }}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      {scrollContent}
    </ScrollView>
  );

  if (props.inline) {
    if (!props.visible) return null;
    const tight = lift > 0 && tab === "note";
    return (
      <View className="flex-1" style={{ paddingBottom: props.bottomInset ?? 0 }}>
        {/* Kept mounted so the note field (the next sibling) is not remounted when this hides. */}
        <View style={tight ? { display: "none" } : { flex: 1 }}>{scroller}</View>
        {noteField}
      </View>
    );
  }

  const pad = lift > 0 ? lift : (props.bottomInset ?? 0);
  const frame = studySheetFrame(height, pad);
  return (
    <Modal visible={props.visible} transparent animationType="slide" onRequestClose={props.onClose}>
      <View className="flex-1">
        <Pressable
          style={{ height: frame.top, backgroundColor: "#00000066" }}
          onPress={props.onClose}
          accessibilityRole="button"
          accessibilityLabel="Close"
        />
        <View
          className="bg-white dark:bg-gray-900 rounded-t-3xl"
          style={{ height: frame.height, width: "100%", maxWidth: 720, alignSelf: "center" }}
        >
          <View className="items-center pt-3 pb-1">
            <View className="w-10 h-1 rounded-full bg-gray-200 dark:bg-gray-700" />
          </View>
          {scroller}
          {noteField}
        </View>
      </View>
    </Modal>
  );
}

function ActionButton({
  icon,
  label,
  onPress,
  accessibilityLabel,
  selected,
  color = BLUE,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  accessibilityLabel: string;
  selected?: boolean;
  color?: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={selected === undefined ? undefined : { selected }}
      className="flex-1 flex-row items-center justify-center rounded-2xl py-3 active:opacity-70"
      style={{ backgroundColor: `${color}1A`, borderWidth: 1, borderColor: `${color}40` }}
    >
      <Ionicons name={icon} size={16} color={color} />
      <Text className="text-sm font-semibold ml-1.5" style={{ color }}>
        {label}
      </Text>
    </Pressable>
  );
}

function CrossReferences(props: {
  bookId: string;
  chapter: number;
  start: number;
  end: number;
  reference: string;
  translation: TranslationId;
  onOpen: (t: OpenTarget) => void;
  onAsk: (question?: string) => void;
}) {
  const { refs, loading, error } = useCrossReferences(props.bookId, props.chapter, props.start, props.end);
  const [expanded, setExpanded] = useState(false);
  const shown = expanded ? refs : refs.slice(0, SHOWN_AT_FIRST);

  if (loading) {
    return (
      <View className="py-8 items-center">
        <ActivityIndicator color={BLUE} />
      </View>
    );
  }
  if (error || refs.length === 0) {
    return (
      <Text className="text-sm text-gray-500 dark:text-gray-400 py-4 leading-5">
        {error
          ? "Cross-references didn't load. Check your connection and try again."
          : "No cross-references for this verse yet. Try a neighbouring verse, or ask how it fits the wider Bible."}
      </Text>
    );
  }

  return (
    <View>
      <WhyNote label="Why these passages?" className="mb-3">
        Scripture explains Scripture. These passages speak to the same words, people or truths.
      </WhyNote>
      <View style={{ gap: 8 }}>
        {shown.map((ref) => (
          <CrossReferenceRow key={ref.label} reference={ref} translation={props.translation} onOpen={props.onOpen} />
        ))}
      </View>
      {refs.length > SHOWN_AT_FIRST && (
        <Pressable onPress={() => setExpanded((e) => !e)} className="py-3 items-center active:opacity-60">
          <Text className="text-sm font-semibold text-brand-blue dark:text-blue-300">
            {expanded ? "Show fewer" : `Show all ${refs.length}`}
          </Text>
        </Pressable>
      )}
      <Pressable
        onPress={() =>
          props.onAsk(
            `How do passages like ${refs
              .slice(0, 3)
              .map((r) => r.label)
              .join(", ")} help me understand ${props.reference}?`
          )
        }
        className="flex-row items-center justify-center rounded-2xl py-3 mt-1 active:opacity-70"
        style={{ backgroundColor: `${BLUE}12` }}
      >
        <Ionicons name="sparkles" size={14} color={AI_PURPLE} />
        <Text className="text-sm font-semibold text-brand-blue dark:text-blue-300 ml-1.5">
          Ask how these connect
        </Text>
      </Pressable>
      <Text className="text-[11px] text-gray-300 dark:text-gray-400 mt-4">
        Cross-references from OpenBible.info (CC BY), based on the Treasury of Scripture Knowledge.
      </Text>
    </View>
  );
}

function CrossReferenceRow({
  reference,
  translation,
  onOpen,
}: {
  reference: CrossReference;
  translation: TranslationId;
  onOpen: (t: OpenTarget) => void;
}) {
  const text = useCrossReferenceText(reference, translation);
  return (
    <Pressable
      onPress={() =>
        onOpen({
          bookId: reference.book.id,
          chapter: reference.chapter,
          verse: reference.verse,
          endVerse: reference.endChapter === reference.chapter ? reference.endVerse : undefined,
        })
      }
      className="flex-row items-start rounded-2xl border border-gray-100 dark:border-gray-800 px-4 py-3 active:opacity-70"
    >
      <View className="flex-1">
        <Text className="text-sm font-semibold text-brand-blue dark:text-blue-300 mb-0.5">
          {reference.label}
        </Text>
        {text === null ? (
          <View className="h-4 w-3/4 rounded bg-gray-100 dark:bg-gray-800 mt-1" />
        ) : (
          <Text
            style={{ fontFamily: serifFont }}
            className="text-[15px] leading-6 text-gray-700 dark:text-gray-300"
            numberOfLines={3}
          >
            {text}
          </Text>
        )}
      </View>
      <Ionicons name="chevron-forward" size={16} color="#D1D5DB" style={{ marginTop: 2, marginLeft: 8 }} />
    </Pressable>
  );
}

function ContextNoteView({
  note,
  reference,
  onAsk,
  onWord,
}: {
  note: ContextNote;
  reference: string;
  onAsk: (question?: string) => void;
  onWord: (verse: number, strongs: number) => void;
}) {
  return (
    <View className="mb-6">
      <Text className="text-xs font-semibold uppercase tracking-wide text-gray-400 dark:text-gray-400 mb-1">
        Setting
      </Text>
      <Text style={{ fontFamily: serifFont }} className="text-xl leading-8 text-gray-900 dark:text-white mb-2">
        {note.title}
      </Text>
      <ScriptureText
        text={note.setting}
        here={{ bookId: note.book, chapter: note.chapter }}
        className="text-[15px] leading-6 text-gray-600 dark:text-gray-300 mb-4"
      />
      {note.words.length > 0 && (
        <View className="flex-row flex-wrap mb-4" style={{ gap: 6 }}>
          {note.words.map((w) => (
            <Pressable
              key={`${w.v}-${w.s}`}
              onPress={() => onWord(w.v, w.s)}
              className="flex-row items-center rounded-full px-3 py-1.5 active:opacity-70"
              style={{ backgroundColor: `${EARTH}22` }}
            >
              <Ionicons name="language-outline" size={12} color="#8A6A44" />
              <Text className="text-xs font-semibold ml-1" style={{ color: "#8A6A44" }}>
                {w.note.split(",")[0].split(" ")[0]} · v. {w.v}
              </Text>
            </Pressable>
          ))}
        </View>
      )}
      <Pressable
        onPress={() => onAsk(`What was the historical and cultural setting of ${reference}, and how does it help me understand the passage?`)}
        className="flex-row items-center justify-center rounded-2xl py-3 active:opacity-70"
        style={{ backgroundColor: `${BLUE}12` }}
      >
        <Ionicons name="sparkles" size={14} color={AI_PURPLE} />
        <Text className="text-sm font-semibold text-brand-blue dark:text-blue-300 ml-1.5">Ask more about the setting</Text>
      </Pressable>
    </View>
  );
}

function BookIntroView({
  bookId,
  onOpen,
  onAsk,
  showHeading,
}: {
  showHeading?: boolean;
  bookId: string;
  onOpen: (t: OpenTarget) => void;
  onAsk: (question?: string) => void;
}) {
  const book = getBook(bookId)!;
  const intro = getBookIntro(bookId)!;
  const [kc, kv] = intro.keyVerse;
  const facts: [string, string][] = [
    ["Written by", intro.author],
    ["When", intro.written],
    ["First readers", intro.audience],
  ];
  return (
    <View>
      {showHeading ? (
        <Text className="text-xs font-semibold uppercase tracking-wide text-gray-400 dark:text-gray-400 mb-1 pt-5 border-t border-gray-100 dark:border-gray-800">
          About {book.name}
        </Text>
      ) : null}
      <Text
        style={{ fontFamily: serifFont }}
        className="text-xl leading-8 text-gray-900 dark:text-white mb-3"
      >
        {intro.theme}
      </Text>
      <Text className="text-[15px] leading-6 text-gray-600 dark:text-gray-300 mb-5">{intro.summary}</Text>
      <View className="rounded-2xl bg-gray-50 dark:bg-gray-800 px-4 py-2 mb-5">
        {facts.map(([label, value], i) => (
          <View
            key={label}
            className={`py-2.5 ${i < facts.length - 1 ? "border-b border-gray-100 dark:border-gray-700" : ""}`}
          >
            <Text className="text-xs font-semibold uppercase tracking-wide text-gray-400 dark:text-gray-400 mb-0.5">
              {label}
            </Text>
            <Text className="text-sm text-gray-800 dark:text-gray-200">{value}</Text>
          </View>
        ))}
      </View>
      <Text className="text-xs font-semibold uppercase tracking-wide text-gray-400 dark:text-gray-400 mb-2">
        Big themes
      </Text>
      <View className="flex-row flex-wrap mb-5" style={{ gap: 6 }}>
        {intro.themes.map((t) => (
          <View key={t} className="rounded-full px-3 py-1.5" style={{ backgroundColor: `${EARTH}22` }}>
            <Text className="text-xs font-semibold" style={{ color: "#8A6A44" }}>
              {t}
            </Text>
          </View>
        ))}
      </View>
      <View className="flex-row" style={{ gap: 8 }}>
        <Pressable
          onPress={() => onOpen({ bookId, chapter: kc, verse: kv })}
          className="flex-1 flex-row items-center justify-center rounded-2xl py-3 active:opacity-70"
          style={{ backgroundColor: `${BLUE}12` }}
        >
          <Ionicons name="key-outline" size={14} color={BLUE} />
          <Text className="text-sm font-semibold text-brand-blue dark:text-blue-300 ml-1.5">
            Key verse: {formatReference(book.name, kc, kv).replace(`${book.name} `, `${book.short} `)}
          </Text>
        </Pressable>
        <Pressable
          onPress={() => onAsk(`Give me an overview of the book of ${book.name}: its structure, main message and how it points to Christ.`)}
          className="flex-row items-center justify-center rounded-2xl px-4 py-3 active:opacity-70"
          style={{ backgroundColor: `${BLUE}12` }}
          accessibilityLabel={`Ask Ora about ${book.name}`}
        >
          <Ionicons name="sparkles" size={14} color={AI_PURPLE} />
          <Text className="text-sm font-semibold text-brand-blue dark:text-blue-300 ml-1.5">Ask</Text>
        </Pressable>
      </View>
    </View>
  );
}

function NoteEditor({
  noteId,
  reference,
  inset,
  compact,
}: {
  noteId: string;
  reference: string;
  inset: number;
  /** Keyboard is covering the side panel: a shorter field, already at the top of what's visible. */
  compact: boolean;
}) {
  const saved = useAppStore((s) => s.verseNotes[noteId]?.text ?? "");
  const saveVerseNote = useAppStore((s) => s.saveVerseNote);
  const signedIn = useAppStore((s) => !!s.syncedUserId);
  const [draft, setDraft] = useState(saved);
  const dirty = draft.trim() !== saved;
  const draftRef = useRef(draft);
  draftRef.current = draft;

  // A different selection is a different note. Typing must not carry over.
  useEffect(() => {
    setDraft(useAppStore.getState().verseNotes[noteId]?.text ?? "");
  }, [noteId]);

  // Save a moment after typing stops, so a refresh or a closed tab never loses the draft.
  useEffect(() => {
    if (!dirty) return;
    const timer = setTimeout(() => saveVerseNote(noteId, reference, draft), NOTE_AUTOSAVE_MS);
    return () => clearTimeout(timer);
  }, [draft, dirty, noteId, reference, saveVerseNote]);

  // And when the panel closes or the tab changes, for anything typed in the last moment.
  useEffect(() => {
    return () => {
      saveVerseNote(noteId, reference, draftRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [noteId]);

  return (
    <View
      className="border-t border-gray-100 dark:border-gray-800 pt-3 pb-3"
      style={{ paddingHorizontal: inset, flexShrink: 0 }}
    >
      {compact ? null : (
        <Text className="text-sm text-gray-500 dark:text-gray-400 mb-3 leading-5">
          What stands out? A question, a prayer, how it connects to your life.
        </Text>
      )}
      <TextInput
        value={draft}
        onChangeText={setDraft}
        multiline
        placeholder={`My note on ${reference}`}
        placeholderTextColor="#9CA3AF"
        textAlignVertical="top"
        accessibilityLabel={`Note on ${reference}`}
        className="rounded-2xl border border-gray-200 dark:border-gray-700 px-4 py-3 text-base text-gray-900 dark:text-gray-100"
        style={{ minHeight: compact ? 88 : 130, fontFamily: serifFont, lineHeight: 24 }}
      />
      <View className="flex-row items-center justify-between mt-3">
        <Text className="text-xs text-gray-400 dark:text-gray-400 flex-1 mr-3">
          {dirty
            ? "Saving…"
            : signedIn
              ? "Saved to your account."
              : "Saved on this device. Sign in to keep it everywhere."}
        </Text>
        <Pressable
          onPress={() => saveVerseNote(noteId, reference, draft)}
          disabled={!dirty}
          className="rounded-xl px-5 py-2.5 active:opacity-80"
          style={{ backgroundColor: dirty ? BLUE : "#E5E7EB" }}
        >
          <Text className="text-sm font-semibold" style={{ color: dirty ? "#FFFFFF" : "#9CA3AF" }}>
            {dirty ? "Save" : saved ? "Saved" : "Save"}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

function OtherNotes({
  noteId,
  bookId,
  chapter,
  start,
  end,
  onOpen,
}: {
  noteId: string;
  bookId: string;
  chapter: number;
  start: number;
  end: number;
  onOpen: (t: OpenTarget) => void;
}) {
  const verseNotes = useAppStore((s) => s.verseNotes);
  const others = notesCovering(verseNotes, bookId, chapter, start, end).filter((n) => n.id !== noteId);
  if (others.length === 0) return null;
  return (
    <View className="mt-2">
      <Text className="text-xs font-semibold uppercase tracking-wide text-gray-400 dark:text-gray-400 mb-2">
        Your other notes on these verses
      </Text>
      <View style={{ gap: 8 }}>
        {others.map((n) => (
          <Pressable
            key={n.id}
            onPress={() => onOpen({ bookId: n.book, chapter: n.chapter, verse: n.start, endVerse: n.end, study: "note" })}
            className="rounded-2xl bg-gray-50 dark:bg-gray-800 px-4 py-3 active:opacity-70"
          >
            <Text className="text-xs font-semibold text-brand-blue dark:text-blue-300 mb-1">{n.reference}</Text>
            <Text className="text-sm leading-5 text-gray-700 dark:text-gray-300" numberOfLines={3}>
              {n.text}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}
