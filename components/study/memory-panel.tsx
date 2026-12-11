import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, Switch, Text, TextInput, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";

import { serifFont } from "../../constants/fonts";
import { getPack, MEMORY_PACKS, STARTER_PACK_IDS, type MemoryPack } from "../../data/study/memory-packs";
import { localDateString } from "../../lib/date";
import {
  buildReviewQueue,
  canStitch,
  cardStatus,
  deckSummary,
  isDue,
  newRemainingToday,
  nextLearningReviewAt,
  passageMembers,
  practiceDays,
  sortDeck,
  verseSpan,
  type CardStatus,
  type MemoryCard,
} from "../../lib/memory";
import { challengeProgress, type MemoryChallenge } from "../../lib/memory-challenge";
import { memberCardsFor } from "../../lib/memory-text";
import { daysUntil, formatWaitSpoken } from "../../lib/srs";
import { useColorScheme } from "../../hooks/use-color-scheme";
import { useAppStore } from "../../store/useAppStore";
import { CARD, GrowChips, GrowList, GrowRow, SEPARATOR, SquareIcon, UpNextCard } from "../grow/ui";
import { METHODS, methodLabel } from "../memory/methods";
import { Sheet } from "../memory/sheet";

const BLUE = "#4A6FA5";
const EARTH = "#C19A6B";
/** Verses shown before "Show all". */
const SHOWN = 6;

type Filter = "all" | "due" | "new" | "secure" | string;

const STATUS_STYLE: Record<CardStatus, { label: string; color: string }> = {
  due: { label: "Due", color: EARTH },
  new: { label: "New", color: BLUE },
  learning: { label: "Learning", color: "#7C8DB5" },
  growing: { label: "Growing", color: "#6B7280" },
  secure: { label: "Secure", color: "#15803D" },
};

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Memory in the Grow tab: today's review up next, your verses, collections, together, progress. */
export function MemoryPanel({ now }: { now: Date }) {
  const router = useRouter();
  const memoryDeck = useAppStore((s) => s.memoryDeck);
  const memoryLists = useAppStore((s) => s.memoryLists);
  const memoryChallenges = useAppStore((s) => s.memoryChallenges);
  const memoryMethod = useAppStore((s) => s.memoryMethod);
  const setMemoryMethod = useAppStore((s) => s.setMemoryMethod);
  const hapticOnMistake = useAppStore((s) => s.hapticOnMistake);
  const setHapticOnMistake = useAppStore((s) => s.setHapticOnMistake);
  const dark = useColorScheme() === "dark";
  const streak = useAppStore((s) => s.currentMemoryStreak);
  const createMemoryList = useAppStore((s) => s.createMemoryList);

  const [filter, setFilter] = useState<Filter>("all");
  const [allVerses, setAllVerses] = useState(false);
  const [morePacks, setMorePacks] = useState(false);
  const [methodOpen, setMethodOpen] = useState(false);
  const [menuFor, setMenuFor] = useState<MemoryCard | null>(null);
  const [newListOpen, setNewListOpen] = useState(false);

  const waitingUntil = nextLearningReviewAt(memoryDeck, now);
  const dueCount = memoryDeck.filter((c) => isDue(c, now)).length;
  const newLeft = newRemainingToday(memoryDeck, now);
  const queueSize = buildReviewQueue(memoryDeck, now).length;
  const lists = Object.entries(memoryLists).filter(([, l]) => !l.deleted);
  const challenges = Object.values(memoryChallenges)
    .filter((c) => !c.left)
    .sort((a, b) => b.createdAt - a.createdAt);

  const sorted = sortDeck(memoryDeck, now);
  const shown = sorted.filter((c) => {
    if (filter === "all") return true;
    if (filter === "due") return cardStatus(c, now) === "due";
    if (filter === "new") return cardStatus(c, now) === "new";
    if (filter === "secure") return cardStatus(c, now) === "secure";
    return c.collections.includes(filter);
  });
  const visible = allVerses ? shown : shown.slice(0, SHOWN);

  const openCollection = (id: string) => router.push({ pathname: "/memory/collection/[id]", params: { id } });
  const practice = (params: Record<string, string> = {}) =>
    router.push({ pathname: "/memory/review", params: { mode: "practice", ...params } });
  const findVerse = () => router.push("/read");
  const inDeck = (id: string) => memoryDeck.filter((c) => c.collections.includes(id)).length;

  if (memoryDeck.length === 0) {
    return (
      <View>
        <UpNextCard
          context="Start memorizing"
          title="Hide God's word in your heart, a verse at a time."
          line="Tap any verse while reading and choose Memorize. Omeora walks you through learning it, then brings it back just before you'd forget."
          action="Find a verse in Read"
          onAction={findVerse}
        />
        <GrowList label="Or start with a collection">
          {STARTER_PACK_IDS.map((id) => (
            <PackRow key={id} pack={getPack(id)!} inDeck={0} onPress={() => openCollection(id)} />
          ))}
        </GrowList>
        <GrowList label="More collections">
          {MEMORY_PACKS.filter((p) => !STARTER_PACK_IDS.includes(p.id)).map((pack) => (
            <PackRow key={pack.id} pack={pack} inDeck={0} onPress={() => openCollection(pack.id)} />
          ))}
        </GrowList>
        <GrowList label="Memorize together">
          <GrowRow
            color="earth"
            icon="people-outline"
            title="Have a code from family or friends?"
            sub="Join their challenge"
            onPress={() => router.push("/memory/join")}
          />
        </GrowList>
      </View>
    );
  }

  const filters = [
    { id: "all", label: "All" },
    { id: "due", label: "Due" },
    { id: "new", label: "New" },
    { id: "secure", label: "Secure" },
    ...[
      ...lists.map(([id, l]) => ({ id, label: l.name })),
      ...challenges.map((c) => ({ id: c.id, label: c.name })),
      ...MEMORY_PACKS.map((p) => ({ id: p.id, label: p.title })),
    ].filter((c) => memoryDeck.some((card) => card.collections.includes(c.id))),
  ];
  const packsIn = MEMORY_PACKS.filter((p) => inDeck(p.id) > 0);
  const packsOut = MEMORY_PACKS.filter((p) => inDeck(p.id) === 0);

  return (
    <View>
      {queueSize > 0 ? (
        <UpNextCard
          context={`${plural(memoryDeck.length, "verse")}${streak > 0 ? ` · ${streak}-day streak` : ""}`}
          title={dueCount > 0 ? `${plural(dueCount, "verse")} to review` : `${plural(newLeft, "new verse")} to learn`}
          line={
            dueCount > 0 && newLeft > 0
              ? `Plus ${newLeft} new to learn. A few minutes keeps them fresh.`
              : "A few minutes keeps them fresh."
          }
          action={dueCount > 0 ? "Review" : "Learn"}
          onAction={() => router.push("/memory/review")}
        />
      ) : (
        <UpNextCard
          context={`${plural(memoryDeck.length, "verse")}${streak > 0 ? ` · ${streak}-day streak` : ""}`}
          title="All caught up"
          line={waitingUntil !== null && localDateString(new Date(waitingUntil)) === localDateString(now)
            ? `Nothing is due right now. Next review in ${formatWaitSpoken(now, new Date(waitingUntil).toISOString())}.`
            : "Nothing is due. You can practice anytime."}
          action="Practice anyway"
          onAction={() => practice()}
          link="Add a verse"
          onLink={findVerse}
        />
      )}

      <GrowList
        label={`Your verses · ${memoryDeck.length}`}
        action="+ Add"
        onAction={findVerse}
        note={memoryDeck.length > 4 ? <GrowChips items={filters} value={filter} onChange={(f) => { setFilter(f); setAllVerses(false); }} /> : null}
      >
        {visible.map((card) => {
          const due = isDue(card, now);
          return (
            <DeckRow key={card.id} card={card} now={now} inList reviewOnPress={due} onMenu={() => setMenuFor(card)}
              onPress={() => due
                ? router.push({ pathname: "/memory/review", params: { mode: "review", ids: card.id } })
                : practice({ ids: card.id })} />
          );
        })}
        {shown.length === 0 ? <GrowRow color="earth"
            icon="albums-outline" title="No verses here yet" sub="Try another filter" /> : null}
        {shown.length > SHOWN ? (
          <GrowRow
            color="earth"
            icon={allVerses ? "chevron-up" : "chevron-down"}
            title={allVerses ? "Show fewer" : `Show all ${shown.length}`}
            onPress={() => setAllVerses((v) => !v)}
          />
        ) : null}
      </GrowList>

      <GrowList label="Collections" action="+ New list" onAction={() => setNewListOpen(true)}>
        {lists.map(([id, list]) => (
          <GrowRow
            key={id}
            icon="bookmark-outline"
            title={list.name}
            sub={`Your list · ${plural(inDeck(id), "verse")}`}
            onPress={() => openCollection(id)}
          />
        ))}
        {packsIn.map((pack) => (
          <PackRow key={pack.id} pack={pack} inDeck={inDeck(pack.id)} onPress={() => openCollection(pack.id)} />
        ))}
        {(morePacks || packsIn.length + lists.length === 0 ? packsOut : []).map((pack) => (
          <PackRow key={pack.id} pack={pack} inDeck={0} onPress={() => openCollection(pack.id)} />
        ))}
        {!morePacks && packsOut.length > 0 && packsIn.length + lists.length > 0 ? (
          <GrowRow color="earth"
            icon="library-outline" title="More collections" sub={`${packsOut.length} to choose from`} onPress={() => setMorePacks(true)} />
        ) : null}
      </GrowList>

      <GrowList label="Memorize together" action="Join with a code" onAction={() => router.push("/memory/join")}>
        {challenges.length > 0 ? (
          challenges.map((c) => (
            <ChallengeRow
              key={c.id}
              challenge={c}
              deck={memoryDeck}
              onPress={() => router.push({ pathname: "/memory/challenge", params: { id: c.id } })}
            />
          ))
        ) : (
          <GrowRow color="earth"
            icon="people-outline" title="Memorize with family or a small group" sub="Open a collection and choose Memorize together" />
        )}
      </GrowList>

      <GrowList label="Your progress">
        <ProgressCard deck={memoryDeck} streak={streak} />
      </GrowList>

      <GrowList label="Settings">
        <GrowRow color="earth"
            icon="options-outline" title="Default method" sub={methodLabel(memoryMethod)} onPress={() => setMethodOpen(true)} />
        <GrowRow
          color="earth"
            icon="pulse-outline"
          title="Vibrate on mistakes"
          sub="A light pulse when an answer is wrong"
          onPress={() => setHapticOnMistake(!hapticOnMistake)}
          accessibilityLabel={`Vibrate on mistakes, ${hapticOnMistake ? "on" : "off"}. A light pulse when an answer is wrong.`}
          right={
            <Switch
              value={hapticOnMistake}
              onValueChange={setHapticOnMistake}
              trackColor={{ false: dark ? "#374151" : "#D1D5DB", true: "#4A6FA5" }}
              thumbColor="#FFFFFF"
              {...({ activeThumbColor: "#FFFFFF" } as object)}
              accessibilityLabel="Vibrate on mistakes"
            />
          }
        />
        <GrowRow
          color="earth"
            icon="notifications-outline"
          title="Reminders"
          sub="A reminder on days with verses due"
          onPress={() => router.push("/reminders")}
        />
      </GrowList>

      <Sheet
        visible={methodOpen}
        title="Default method"
        subtitle="Extra practice starts here. Reviews start with Flashcard, and you can switch to a cue if you need one."
        onClose={() => setMethodOpen(false)}
        options={METHODS.map((m) => ({
          key: m.id,
          label: m.label,
          sub: m.sub,
          icon: m.icon,
          selected: (memoryMethod === "type" ? "flashcard" : memoryMethod) === m.id,
          onPress: () => {
            setMemoryMethod(m.id);
            setMethodOpen(false);
          },
        }))}
      />
      <CardMenu card={menuFor} onClose={() => setMenuFor(null)} />
      <NewListSheet
        visible={newListOpen}
        onClose={() => setNewListOpen(false)}
        onCreate={(name) => {
          const id = createMemoryList(name);
          setNewListOpen(false);
          openCollection(id);
        }}
      />
    </View>
  );
}

/** How the deck is doing and the last week of practice, inside the Your progress list. */
function ProgressCard({ deck, streak }: { deck: MemoryCard[]; streak: number }) {
  const longest = useAppStore((s) => s.longestMemoryStreak);
  const now = new Date();
  const summary = deckSummary(deck, now);
  const days = practiceDays(deck, 7, now);
  const today = localDateString(now);
  const practiced = days.filter((d) => d.count > 0).length;
  return (
    <View className="px-4 pt-4 pb-4">
      <View className="flex-row">
        <ProgressStat value={summary.due} label="Due" color={EARTH} />
        <ProgressStat value={summary.learning} label="Learning" color="#7C8DB5" />
        <ProgressStat value={summary.secure} label="Secure" color="#15803D" />
      </View>
      {summary.new > 0 && (
        <Text className="text-xs text-gray-500 dark:text-gray-400 text-center mt-2">
          {`and ${summary.new} new ${summary.new === 1 ? "verse" : "verses"} waiting to be learned`}
        </Text>
      )}
      <View className={`${SEPARATOR} my-4`} />
      <View className="flex-row items-baseline justify-between">
        <Text className="text-[13px] font-semibold text-gray-800 dark:text-gray-100">Last 7 days</Text>
        <Text className="text-xs text-gray-500 dark:text-gray-400">
          {streak > 0 ? `${streak}-day streak` : "No streak yet"}
          {longest > streak ? ` · best ${longest}` : ""}
        </Text>
      </View>
      <View
        className="flex-row justify-between mt-3"
        accessible
        accessibilityLabel={`Practiced on ${practiced} of the last 7 days. ${streak > 0 ? `${streak} day streak.` : ""}`}
      >
        {days.map((d) => {
          const on = d.count > 0;
          const isToday = d.date === today;
          const weekday = new Date(`${d.date}T12:00:00`).toLocaleDateString(undefined, { weekday: "narrow" });
          return (
            <View key={d.date} className="items-center" style={{ width: 34 }}>
              <View
                className="w-7 h-7 rounded-full items-center justify-center"
                style={on ? { backgroundColor: BLUE } : { borderWidth: 1.5, borderColor: "#9CA3AF66", borderStyle: "dashed" }}
              >
                {on && <Ionicons name="checkmark" size={14} color="#FFFFFF" />}
              </View>
              <Text className={`text-[11px] mt-1 ${isToday ? "font-bold text-gray-900 dark:text-white" : "text-gray-500 dark:text-gray-400"}`}>
                {isToday ? "Today" : weekday}
              </Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

function ProgressStat({ value, label, color }: { value: number; label: string; color: string }) {
  return (
    <View className="flex-1 items-center" accessible accessibilityLabel={`${value} ${label}`}>
      <Text className="text-2xl font-bold text-gray-900 dark:text-white">{value}</Text>
      <View className="flex-row items-center mt-0.5">
        <View className="w-1.5 h-1.5 rounded-full mr-1.5" style={{ backgroundColor: color }} />
        <Text className="text-xs text-gray-500 dark:text-gray-400">{label}</Text>
      </View>
    </View>
  );
}

function PackRow({ pack, inDeck, onPress }: { pack: MemoryPack; inDeck: number; onPress: () => void }) {
  const total = pack.byVerse ? `${pack.passages[0].end - pack.passages[0].start + 1} verses` : `${pack.passages.length} verses`;
  return (
    <GrowRow
      color="earth"
            icon={pack.icon}
      title={pack.title}
      sub={inDeck > 0 ? `${inDeck} in your verses · ${pack.summary}` : `${total} · ${pack.summary}`}
      onPress={onPress}
      accessibilityLabel={`${pack.title} collection. ${pack.summary} ${inDeck > 0 ? `${inDeck} in your verses.` : ""}`}
    />
  );
}

function ChallengeRow({ challenge, deck, onPress }: { challenge: MemoryChallenge; deck: MemoryCard[]; onPress: () => void }) {
  const p = challengeProgress(challenge, deck);
  const summary = `${p.secure} of ${p.total} secure${p.due > 0 ? ` · ${p.due} due` : ""}`;
  return (
    <GrowRow
      color="earth"
            icon="people-outline"
      title={challenge.name}
      sub={`${challenge.role === "started" ? "You started it" : "Joined from a code"} · ${summary}`}
      onPress={onPress}
      accessibilityLabel={`${challenge.name}, memorizing together. Your progress: ${summary}`}
    />
  );
}

export function statusText(card: MemoryCard, now: Date = new Date()): string {
  const status = cardStatus(card, now);
  if (status === "due" || status === "new") return STATUS_STYLE[status].label;
  const days = daysUntil(card.srs, now);
  const when = days <= 0 ? "later today" : days === 1 ? "tomorrow" : `in ${days} days`;
  return `${STATUS_STYLE[status].label} · next ${when}`;
}

export function DeckRow({
  card,
  onPress,
  onMenu,
  inList,
  now = new Date(),
  reviewOnPress = false,
}: {
  card: MemoryCard;
  onPress: () => void;
  onMenu: () => void;
  /** Inside a Grow list: no card of its own, with the list's round icon. */
  inList?: boolean;
  now?: Date;
  reviewOnPress?: boolean;
}) {
  const status = cardStatus(card, now);
  const style = STATUS_STYLE[status];
  return (
    <View className={`flex-row items-center ${inList ? "" : CARD}`}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`${card.verseReference}, ${card.translation}. ${statusText(card, now)}. ${reviewOnPress ? "Review this verse" : "Practice this verse"}`}
        className={`flex-1 pl-4 py-3 active:opacity-70 ${inList ? "flex-row items-center" : ""}`}
      >
        {inList && (
          <View className="mr-3">
            <SquareIcon icon="albums-outline" color="earth" />
          </View>
        )}
        <View className={inList ? "flex-1" : ""}>
          <View className="flex-row items-center">
            <Text className="text-[15px] font-semibold text-gray-900 dark:text-white">{card.verseReference}</Text>
            <Text className="text-[11px] font-semibold text-gray-400 dark:text-gray-400 ml-1.5">{card.translation}</Text>
          </View>
          <Text style={{ fontFamily: serifFont }} className="text-[14px] text-gray-600 dark:text-gray-300 mt-1" numberOfLines={1}>
            {card.verseText}
          </Text>
          <View className="flex-row items-center mt-1.5">
            <View className="w-1.5 h-1.5 rounded-full mr-1.5" style={{ backgroundColor: style.color }} />
            <Text className="text-[11px] font-semibold" style={{ color: style.color }}>
              {statusText(card, now)}
            </Text>
          </View>
        </View>
      </Pressable>
      <Pressable
        onPress={onMenu}
        accessibilityRole="button"
        accessibilityLabel={`More for ${card.verseReference}`}
        hitSlop={8}
        className="px-4 py-5 active:opacity-60"
      >
        <Ionicons name="ellipsis-horizontal" size={18} color="#9CA3AF" />
      </Pressable>
    </View>
  );
}

/** Practice, open in Read, add to a list, or remove (with a confirm step). */
export function CardMenu({ card, onClose }: { card: MemoryCard | null; onClose: () => void }) {
  const router = useRouter();
  const memoryLists = useAppStore((s) => s.memoryLists);
  const memoryDeck = useAppStore((s) => s.memoryDeck);
  const addManyToMemoryDeck = useAppStore((s) => s.addManyToMemoryDeck);
  const setCardCollections = useAppStore((s) => s.setCardCollections);
  const removeFromMemoryDeck = useAppStore((s) => s.removeFromMemoryDeck);
  const live = useAppStore((s) => (card ? s.memoryDeck.find((c) => c.id === card.id) : undefined));
  const [view, setView] = useState<"main" | "lists" | "confirm">("main");

  const close = () => {
    setView("main");
    onClose();
  };
  if (!card) return null;
  const lists = Object.entries(memoryLists).filter(([, l]) => !l.deleted);
  const collections = live?.collections ?? card.collections;
  const long = canStitch(card);
  const missingVerses = long && passageMembers(card, memoryDeck).length < verseSpan(card);

  if (view === "lists") {
    return (
      <Sheet
        visible
        title="Add to a list"
        subtitle={lists.length ? card.verseReference : "Make a list first with New list on Memory."}
        onClose={close}
        options={lists.map(([id, l]) => {
          const on = collections.includes(id);
          return {
            key: id,
            label: l.name,
            icon: on ? "bookmark" : "bookmark-outline",
            selected: on,
            onPress: () => setCardCollections(card.id, on ? collections.filter((c) => c !== id) : [...collections, id]),
          };
        })}
      />
    );
  }

  if (view === "confirm") {
    return (
      <Sheet
        visible
        title={`Remove ${card.verseReference}?`}
        subtitle="Its review history goes with it. You can add the verse again any time."
        onClose={close}
        options={[
          {
            key: "remove",
            label: "Remove from my verses",
            icon: "trash-outline",
            destructive: true,
            onPress: () => {
              removeFromMemoryDeck(card.id);
              close();
            },
          },
          { key: "keep", label: "Keep it", icon: "close", onPress: close },
        ]}
      />
    );
  }

  return (
    <Sheet
      visible
      title={card.verseReference}
      subtitle={statusText(live ?? card)}
      onClose={close}
      options={[
        {
          key: "practice",
          label: "Practice this verse",
          sub: "Won't change its schedule",
          icon: "play-circle-outline",
          onPress: () => {
            close();
            router.push({ pathname: "/memory/review", params: { mode: "practice", ids: card.id } });
          },
        },
        ...(long
          ? [
              {
                key: "order",
                label: "Practice in order",
                sub: "Each verse, then the whole passage",
                icon: "git-merge-outline" as const,
                onPress: () => {
                  close();
                  router.push({ pathname: "/memory/review", params: { mode: "practice", passage: card.id } });
                },
              },
            ]
          : []),
        ...(missingVerses
          ? [
              {
                key: "verses",
                label: "Add each verse too",
                sub: "Learn it one verse at a time as well",
                icon: "list-outline" as const,
                onPress: () => {
                  close();
                  void memberCardsFor(live ?? card).then((cards) => addManyToMemoryDeck(cards)).catch(() => {});
                },
              },
            ]
          : []),
        {
          key: "read",
          label: "Open in Read",
          icon: "book-outline",
          onPress: () => {
            close();
            router.push({
              pathname: "/read/[book]/[chapter]",
              params: { book: card.book, chapter: String(card.chapter), v: String(card.start), ...(card.end !== card.start ? { e: String(card.end) } : {}) },
            });
          },
        },
        { key: "lists", label: "Add to a list", icon: "bookmark-outline", onPress: () => setView("lists") },
        { key: "remove", label: "Remove", icon: "trash-outline", destructive: true, onPress: () => setView("confirm") },
      ]}
    />
  );
}

export function NewListSheet({
  visible,
  onClose,
  onCreate,
  title = "New list",
  initial = "",
  action = "Create list",
}: {
  visible: boolean;
  onClose: () => void;
  onCreate: (name: string) => void;
  title?: string;
  initial?: string;
  action?: string;
}) {
  const [name, setName] = useState(initial);
  const ok = name.trim().length > 0;
  return (
    <Sheet visible={visible} title={title} subtitle="Group verses your way, like “Verses for this season”." onClose={onClose}>
      <TextInput
        value={name}
        onChangeText={setName}
        placeholder="List name"
        placeholderTextColor="#9CA3AF"
        autoFocus
        maxLength={40}
        accessibilityLabel="List name"
        onSubmitEditing={() => ok && onCreate(name)}
        className="mt-3 rounded-2xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 px-4 py-3 text-base text-gray-900 dark:text-white"
      />
      <Pressable
        onPress={() => ok && onCreate(name)}
        disabled={!ok}
        accessibilityRole="button"
        accessibilityLabel={action}
        accessibilityState={{ disabled: !ok }}
        className="rounded-2xl bg-brand-blue py-3.5 items-center mt-4 active:opacity-80"
        style={{ opacity: ok ? 1 : 0.4 }}
      >
        <Text className="text-base font-semibold text-white">{action}</Text>
      </Pressable>
    </Sheet>
  );
}
