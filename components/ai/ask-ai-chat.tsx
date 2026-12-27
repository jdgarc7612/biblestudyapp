import { useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import type { ScrollViewInstance, TextInputInstance } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { SafeAreaView } from "../../components/safe-area-view";

import { NOTE_RESULT_TEXT, useAddAnswerToNote } from "../../components/ai/answer-actions";
import { FormattedText } from "../../components/ai/formatted-text";
import { serifFont, serifTitle } from "../../constants/fonts";
import { CARD, KICKER, SEPARATOR, SquareIcon } from "../grow/ui";
import { OraLockup } from "./ora-lockup";
import { AI_DAILY_QUESTION_LIMIT, isLiveAiConfigured } from "../../lib/ai-config";
import { dailyQuestionLimit } from "../../lib/study-journal";
import { EXTRA_QUESTION_COST } from "../../lib/rewards";
import { askStudyCompanion } from "../../lib/ai-client";
import { answerPassage, listAnswers } from "../../lib/ai-answers";
import { isTranslationId, type FoundReference } from "../../lib/bible";
import { localDateString } from "../../lib/date";
import { generateInsightRequestPrompt, VerseContext } from "../../lib/mock-ai";
import { useAppStore } from "../../store/useAppStore";
import { BackButton } from "../../components/back-button";
import { AI_PURPLE } from "../../constants/ai";

const TOPIC_PROMPTS = [
  { label: "Anxiety", prompt: "What does the Bible say about anxiety?" },
  { label: "Identity", prompt: "What does the Bible say about identity?" },
  { label: "Forgiveness", prompt: "What does the Bible say about forgiveness?" },
  { label: "Salvation", prompt: "What does the Bible say about salvation?" },
  { label: "Hope", prompt: "What does the Bible say about hope?" },
  { label: "Gratitude", prompt: "What does the Bible say about gratitude?" },
];

const STARTER_PROMPTS = [
  "Where should I start reading the Bible?",
  "Explain John 3:16 like I'm new to this.",
];

function makeId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export type AskAIParams = {
    verseRef?: string;
    verseText?: string;
    autoAsk?: string;
    translation?: string;
    /** A question to ask straight away (from Home's study prompts or the study panel). */
    question?: string;
    /** A question to put in the box for the reader to finish and send (Go Deeper's "Personalize with AI"). */
    draft?: string;
};

/**
 * The Ask Ora chat. The Ask Ora tab shows it full screen; on an open iPhone Duo held sideways the
 * Read screen shows it in the side panel (embedded), beside the chapter. Both share one chat.
 */
export function AskAIChat({
  params,
  embedded = false,
  onClose,
  onReference,
}: {
  params: AskAIParams;
  embedded?: boolean;
  /** Embedded only: closes the panel's chat. */
  onClose?: () => void;
  /** Embedded only: handle a tapped reference in place (e.g. select it in the open chapter). Return true if handled. */
  onReference?: (ref: FoundReference) => boolean;
}) {
  const router = useRouter();

  const chatMessages = useAppStore((state) => state.chatMessages);
  const addChatMessage = useAppStore((state) => state.addChatMessage);
  const recordAiQuestionAsked = useAppStore((state) => state.recordAiQuestionAsked);
  const setAiQuestionsUsedToday = useAppStore((state) => state.setAiQuestionsUsedToday);
  const claimOnboardingBonus = useAppStore((state) => state.claimOnboardingBonus);
  const aiFreeQuestionsAskedToday = useAppStore((state) => state.aiFreeQuestionsAskedToday);
  const aiFreeQuestionsAskedTodayDate = useAppStore((state) => state.aiFreeQuestionsAskedTodayDate);
  const savedTranslation = useAppStore((state) => state.translation);
  const aiStudyBonusDate = useAppStore((state) => state.aiStudyBonusDate);
  const aiShopBonusDate = useAppStore((state) => state.aiShopBonusDate);
  const aiAnswers = useAppStore((state) => state.aiAnswers);
  const recordAiAnswer = useAppStore((state) => state.recordAiAnswer);
  const setAiAnswerSaved = useAppStore((state) => state.setAiAnswerSaved);
  const addToNote = useAddAnswerToNote();
  const [answerStatus, setAnswerStatus] = useState<{ id: string; text: string } | null>(null);
  const historyCount = listAnswers(aiAnswers).length;

  const [input, setInput] = useState("");
  const [isThinking, setIsThinking] = useState(false);
  const [activeContext, setActiveContext] = useState<VerseContext | null>(null);
  const [failed, setFailed] = useState<{
    message: string;
    question: string;
    context: VerseContext | null;
  } | null>(null);
  const handledParamsKey = useRef<string | null>(null);
  const scrollRef = useRef<ScrollViewInstance>(null);

  const today = localDateString();
  const freeAskedToday =
    aiFreeQuestionsAskedTodayDate === today ? aiFreeQuestionsAskedToday : 0;
  // A finished Study journal entry adds a question for the day (lib/study-journal.ts).
  // So does an extra question bought in the Rewards Shop.
  const dailyLimit = dailyQuestionLimit(AI_DAILY_QUESTION_LIMIT, aiStudyBonusDate, today, aiShopBonusDate);
  const studyBonusToday = aiStudyBonusDate === today;
  const shopBonusToday = aiShopBonusDate === today;
  const bonusNote =
    studyBonusToday && shopBonusToday
      ? " (1 for finishing a study, 1 from the shop)"
      : studyBonusToday
        ? " (1 for finishing a study)"
        : shopBonusToday
          ? " (1 from the shop)"
          : "";
  const questionsLeft = Math.max(0, dailyLimit - freeAskedToday);
  const canSend = questionsLeft > 0 && !isThinking;
  const translation =
    params.translation && isTranslationId(params.translation) ? params.translation : savedTranslation;

  const openReference = (ref: FoundReference) => {
    if (onReference?.(ref)) return;
    router.push({
      pathname: "/read/[book]/[chapter]",
      params: {
        book: ref.book.id,
        chapter: String(ref.chapter),
        ...(ref.verse ? { v: String(ref.verse), e: String(ref.endVerse ?? ref.verse) } : {}),
      },
    });
  };

  /**
   * Asks the study companion. The question only counts against today's limit once an
   * answer comes back, so a dropped connection never costs anyone a question.
   */
  const ask = async (question: string, context: VerseContext | null) => {
    setIsThinking(true);
    setFailed(null);
    // Everything said so far, so follow-up questions keep their meaning.
    const history = useAppStore
      .getState()
      .chatMessages.slice(0, -1)
      .map((m) => ({ role: m.role, content: m.content }));
    const result = await askStudyCompanion({
      question,
      context: context ?? undefined,
      translation,
      history,
    });
    if (result.ok) {
      // Kept in history straight away, so it's there to come back to (and synced when signed in).
      const id = makeId();
      const passage = answerPassage(question, context?.reference);
      recordAiAnswer(id, {
        question,
        answer: result.answer,
        reference: passage?.reference,
        rangeId: passage?.rangeId,
        translation,
      });
      addChatMessage({
        id,
        role: "assistant",
        content: result.answer,
        createdAt: new Date().toISOString(),
        answerId: id,
      });
      // Signed in: the account's count is the one that matters, wherever else it was used today.
      if (result.remaining !== undefined) {
        setAiQuestionsUsedToday(Math.max(0, dailyLimit - result.remaining));
      } else {
        recordAiQuestionAsked();
      }
      claimOnboardingBonus("firstAiQuestion");
    } else {
      if (result.limitReached) setAiQuestionsUsedToday(dailyLimit);
      setFailed({ message: result.message, question, context });
    }
    setIsThinking(false);
  };

  const sendMessage = (content: string, contextOverride?: VerseContext | null) => {
    const trimmed = content.trim();
    if (!trimmed || !canSend) return;

    const context = contextOverride !== undefined ? contextOverride : activeContext;

    addChatMessage({
      id: makeId(),
      role: "user",
      content: trimmed,
      verseReference: context?.reference,
      createdAt: new Date().toISOString(),
    });
    setInput("");
    void ask(trimmed, context);
  };

  const retry = () => {
    if (!failed || questionsLeft === 0) return;
    void ask(failed.question, failed.context);
  };

  const handledDraft = useRef<string | null>(null);
  const inputRef = useRef<TextInputInstance>(null);
  useEffect(() => {
    if (!params.draft || handledDraft.current === params.draft) return;
    handledDraft.current = params.draft;
    setInput(params.draft);
    const timer = setTimeout(() => inputRef.current?.focus(), 300);
    return () => clearTimeout(timer);
  }, [params.draft]);

  useEffect(() => {
    if (!params.question && (!params.verseRef || !params.verseText)) return;
    const key = `${params.verseRef ?? ""}-${params.autoAsk ?? ""}-${params.question ?? ""}`;
    if (handledParamsKey.current === key) return;
    handledParamsKey.current = key;

    const context: VerseContext | null =
      params.verseRef && params.verseText ? { reference: params.verseRef, text: params.verseText } : null;
    if (context) setActiveContext(context);
    if (params.question) {
      sendMessage(params.question, context);
    } else if (context && params.autoAsk === "insights") {
      sendMessage(generateInsightRequestPrompt(context.reference), context);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.verseRef, params.verseText, params.autoAsk, params.question]);


  const isEmpty = chatMessages.length === 0;

  return (
    <Shell embedded={embedded}>
      <KeyboardAvoidingView
        className="flex-1"
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        keyboardVerticalOffset={90}
      >
        {/* No title: the empty screen opens with Ora's name, and a conversation needs none. */}
        <View
          className={`flex-row items-center justify-between px-5 py-3 ${
            isEmpty ? "" : "border-b border-gray-100 dark:border-gray-800"
          }`}
        >
          <View className="flex-row items-center shrink">
            {embedded ? null : <BackButton onlyAfterLink className="-ml-1 mr-3" />}
          </View>
          <View className="flex-row items-center" style={{ gap: 16 }}>
            {chatMessages.length > 0 && (
              <Pressable
                onPress={() => {
                  useAppStore.getState().clearChat();
                  setActiveContext(null);
                  setFailed(null);
                }}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Start a new chat. Your answers stay in History."
                className="flex-row items-center active:opacity-60"
              >
                <Ionicons name="add-circle-outline" size={16} color="#9CA3AF" />
                <Text className="text-xs font-semibold text-gray-400 dark:text-gray-400 ml-1">New chat</Text>
              </Pressable>
            )}
            {historyCount > 0 && (
              <Pressable
                onPress={() => router.push("/answers")}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={`History, ${historyCount} answers`}
                className="flex-row items-center active:opacity-60"
              >
                <Ionicons name="time-outline" size={16} color="#4A6FA5" />
                <Text className="text-xs font-semibold text-brand-blue dark:text-blue-300 ml-1">History</Text>
              </Pressable>
            )}
            {embedded && onClose ? (
              <Pressable
                onPress={onClose}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel="Close Ask Ora"
                className="active:opacity-60"
              >
                <Ionicons name="close" size={20} color="#9CA3AF" />
              </Pressable>
            ) : null}
          </View>
        </View>

        {isEmpty ? (
          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 4, paddingBottom: 16 }}
            keyboardShouldPersistTaps="handled"
          >
            <View className="mb-5">
              <OraLockup />
            </View>
            <Text style={serifTitle} className="text-[21px] leading-7 text-gray-900 dark:text-white text-center mb-2 px-2">
              {"Hi, I’m Ora. Ask me anything about Scripture."}
            </Text>
            <Text className="text-[15px] leading-6 text-gray-500 dark:text-gray-400 text-center mb-7 px-2">
              Every verse Ora cites opens right in your Bible, so you can check it. No question is
              too basic.
            </Text>

            <Text className={`${KICKER} mb-2 px-1`}>Or try asking</Text>
            <View className={`${CARD} overflow-hidden mb-7`}>
              {STARTER_PROMPTS.map((prompt, i) => (
                <View key={prompt}>
                  {i > 0 ? <View className={`${SEPARATOR} ml-[58px]`} /> : null}
                  <Pressable
                    onPress={() => sendMessage(prompt)}
                    disabled={!canSend}
                    style={{ opacity: canSend ? 1 : 0.4 }}
                    accessibilityRole="button"
                    className="flex-row items-center pl-4 pr-3.5 py-3 active:opacity-70"
                  >
                    <View className="mr-3">
                      <SquareIcon icon="chatbubble-ellipses" color="purple" />
                    </View>
                    <Text className="text-[15px] leading-5 text-gray-900 dark:text-gray-100 flex-1 pr-2">{prompt}</Text>
                    <Ionicons name="chevron-forward" size={15} color="#9CA3AF" />
                  </Pressable>
                </View>
              ))}
            </View>

            <Text className={`${KICKER} mb-2 px-1`}>Topics to explore</Text>
            <View className="flex-row flex-wrap" style={{ gap: 8 }}>
              {TOPIC_PROMPTS.map(({ label, prompt }) => (
                <Pressable
                  key={label}
                  onPress={() => sendMessage(prompt)}
                  disabled={!canSend}
                  accessibilityRole="button"
                  className="rounded-full px-4 py-2 bg-[#F4F5F7] dark:bg-[#1C2433] active:opacity-70"
                  style={{ opacity: canSend ? 1 : 0.4 }}
                >
                  <Text className="text-[14px] font-semibold text-gray-700 dark:text-gray-200">{label}</Text>
                </Pressable>
              ))}
            </View>
          </ScrollView>
        ) : (
          <ScrollView
            ref={scrollRef}
            style={{ flex: 1 }}
            contentContainerStyle={{ paddingHorizontal: 20, paddingVertical: 16, gap: 12 }}
            onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}
          >
            {chatMessages.map((item) => {
              const isUser = item.role === "user";
              const kept = item.answerId ? aiAnswers[item.answerId] : undefined;
              const bubble = (
                <View
                  key={item.id}
                  className="max-w-[85%] rounded-2xl px-4 py-3"
                  style={{
                    alignSelf: isUser ? "flex-end" : "flex-start",
                    backgroundColor: isUser ? "#4A6FA5" : "#F9FAFB",
                    borderBottomRightRadius: isUser ? 4 : 16,
                    borderBottomLeftRadius: isUser ? 16 : 4,
                  }}
                >
                  {isUser ? (
                    <Text className="text-base text-white">{item.content}</Text>
                  ) : (
                    <FormattedText
                      text={item.content}
                      className="text-base text-gray-900 dark:text-gray-900"
                      style={{ lineHeight: 22 }}
                      onReferencePress={openReference}
                      translation={translation}
                    />
                  )}
                </View>
              );
              if (isUser || !kept || kept.deleted || !item.answerId) return bubble;
              const answerId = item.answerId;
              const status = answerStatus?.id === answerId ? answerStatus.text : null;
              return (
                <View key={item.id} style={{ alignSelf: "stretch" }}>
                  {bubble}
                  <View className="flex-row items-center mt-1.5 ml-1" style={{ gap: 18 }}>
                    <Pressable
                      onPress={() => {
                        setAiAnswerSaved(answerId, !kept.saved);
                        setAnswerStatus({ id: answerId, text: kept.saved ? "Removed from Saved" : "Saved to My notes" });
                      }}
                      hitSlop={8}
                      accessibilityRole="button"
                      accessibilityLabel={kept.saved ? "Remove this answer from Saved" : "Save this answer"}
                      className="flex-row items-center active:opacity-60"
                    >
                      <Ionicons name={kept.saved ? "bookmark" : "bookmark-outline"} size={14} color="#4A6FA5" />
                      <Text className="text-xs font-semibold text-brand-blue dark:text-blue-300 ml-1">
                        {kept.saved ? "Saved" : "Save"}
                      </Text>
                    </Pressable>
                    {kept.rangeId ? (
                      <Pressable
                        onPress={() =>
                          setAnswerStatus({
                            id: answerId,
                            text: NOTE_RESULT_TEXT[addToNote(kept)](kept.reference ?? "this verse"),
                          })
                        }
                        hitSlop={8}
                        accessibilityRole="button"
                        accessibilityLabel={`Add this answer to your note on ${kept.reference ?? "this verse"}`}
                        className="flex-row items-center active:opacity-60"
                      >
                        <Ionicons name="create-outline" size={14} color="#9CA3AF" />
                        <Text className="text-xs font-semibold text-gray-500 dark:text-gray-400 ml-1">Add to note</Text>
                      </Pressable>
                    ) : null}
                    {status ? (
                      <Text accessibilityLiveRegion="polite" className="text-xs text-gray-400 dark:text-gray-400 flex-shrink">
                        {status}
                      </Text>
                    ) : null}
                  </View>
                </View>
              );
            })}
            {isThinking && (
              <View className="self-start max-w-[85%] rounded-2xl rounded-bl-md px-4 py-3 bg-gray-50 dark:bg-gray-800">
                <Text className="text-sm text-gray-400 dark:text-gray-400">
                  Searching the Scriptures…
                </Text>
              </View>
            )}
            {failed && !isThinking && (
              <View
                className="self-start max-w-[85%] rounded-2xl px-4 py-3"
                style={{ backgroundColor: "#C19A6B1A", borderBottomLeftRadius: 4 }}
              >
                <Text className="text-sm text-gray-700 dark:text-gray-200 mb-2">{failed.message}</Text>
                <Pressable onPress={retry} hitSlop={8} className="self-start active:opacity-60">
                  <Text className="text-sm font-semibold text-brand-blue">Try again</Text>
                </Pressable>
              </View>
            )}
            {!isLiveAiConfigured && (
              <Text className="text-[11px] text-gray-300 dark:text-gray-400 text-center mt-2">
                Preview answers. Full answers arrive once the study companion is switched on.
              </Text>
            )}
          </ScrollView>
        )}

        {activeContext && (
          <View className="flex-row items-center mx-5 mb-2 px-3 py-2 rounded-xl bg-brand-earth/10">
            <Ionicons name="bookmark" size={14} color="#C19A6B" />
            <Text
              style={{ fontFamily: serifFont }}
              className="flex-1 text-xs text-gray-600 dark:text-gray-300 ml-2"
              numberOfLines={1}
            >
              {activeContext.reference}
            </Text>
            <Pressable onPress={() => setActiveContext(null)} hitSlop={8}>
              <Ionicons name="close" size={14} color="#9CA3AF" />
            </Pressable>
          </View>
        )}

        {questionsLeft === 0 ? (
          <View className="flex-row items-center mx-5 mb-2 px-3 py-2.5 rounded-xl bg-brand-earth/10">
            <Ionicons name="hourglass-outline" size={14} color="#C19A6B" />
            <Text className="flex-1 text-xs text-gray-600 dark:text-gray-300 ml-2">
              That&apos;s all {dailyLimit} of today&apos;s questions. You get{" "}
              {AI_DAILY_QUESTION_LIMIT} more tomorrow, and the Bible is always open in the meantime.
              {studyBonusToday ? "" : " Finishing a study in Grow adds one more today."}
              {shopBonusToday ? "" : ` You can also buy 1 extra with ${EXTRA_QUESTION_COST} tokens in the Rewards Shop.`}
            </Text>
          </View>
        ) : (
          questionsLeft < dailyLimit && (
            <Text className="text-[11px] text-gray-400 dark:text-gray-400 mx-5 mb-1.5">
              {questionsLeft} of {dailyLimit} free questions left today
              {bonusNote}
            </Text>
          )
        )}

        <View className="px-5 pt-1 pb-3">
          <View
            className="flex-row items-end rounded-2xl border bg-gray-50 dark:bg-gray-800 pl-3.5 pr-1.5"
            style={{ borderColor: `${AI_PURPLE}66`, opacity: questionsLeft > 0 ? 1 : 0.6 }}
          >
            <Ionicons name="sparkles" size={17} color={AI_PURPLE} style={{ marginBottom: 13 }} />
            <TextInput
              ref={inputRef}
              value={input}
              onChangeText={setInput}
              placeholder={questionsLeft > 0 ? "Ask Ora a question…" : "Come back tomorrow for more questions"}
              placeholderTextColor="#9CA3AF"
              multiline
              // On the web a multiline box starts two lines tall; one line lines it up with the button.
              {...(Platform.OS === "web" ? ({ rows: 1 } as object) : {})}
              editable={questionsLeft > 0}
              accessibilityLabel="Ask Ora a question"
              className="flex-1 text-gray-900 dark:text-gray-100 ml-2.5 py-3"
              // Same as the Home ask box: a plain size, no line height, zero letter spacing, so the
              // iPhone app doesn't spread the letters out.
              style={{ maxHeight: 100, fontSize: 16, letterSpacing: 0 }}
            />
            <Pressable
              onPress={() => sendMessage(input)}
              disabled={input.trim().length === 0 || !canSend}
              accessibilityLabel="Send"
              className="w-9 h-9 rounded-xl items-center justify-center mb-1.5 ml-1 active:opacity-80"
              style={{ backgroundColor: input.trim().length > 0 && canSend ? AI_PURPLE : "#9CA3AF33" }}
            >
              <Ionicons name="arrow-up" size={18} color={input.trim().length > 0 && canSend ? "#FFFFFF" : "#9CA3AF"} />
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Shell>
  );
}

function Shell({ embedded, children }: { embedded: boolean; children: React.ReactNode }) {
  if (embedded) return <View className="flex-1">{children}</View>;
  return (
    <SafeAreaView className="flex-1 bg-white dark:bg-gray-900" edges={["top"]}>
      {children}
    </SafeAreaView>
  );
}
