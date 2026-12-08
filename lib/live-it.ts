import { getBook, formatReference } from "./bible";
import type { JournalVerse } from "./journal";

export interface LiveItSuggestion {
  id: string;
  text: string;
  verse: JournalVerse;
}

type Draft = [book: string, chapter: number, letter: string, start: number, end: number, text: string];

// Written in context, not generated. One free, doable response, never a directive from God.
// Prayer, gratitude and attention are as welcome as action. Keep published IDs stable.
const drafts: Draft[] = [
  ["luke", 10, "a", 33, 34, "Notice someone who seems to be carrying something heavy today. Offer a kind word or a few minutes to listen."],
  ["john", 13, "a", 14, 15, "Do one small, unseen job for someone at home or at work, and don't mention it."],
  ["psalms", 46, "a", 10, 10, "Take two quiet minutes with your phone out of reach, and let \"Be still, and know that I am God\" be all you say."],
  ["matthew", 6, "a", 9, 13, "Pray the Lord's Prayer slowly once today, and pause on the line that's hardest to say."],
  ["matthew", 6, "b", 26, 26, "Name one worry as you pray, then take one small step you can take today."],
  ["philippians", 4, "a", 6, 6, "Tonight, tell God three things you're thankful for, and say them out loud or write them down."],
  ["romans", 12, "a", 14, 14, "Think of someone who has hurt you, and pray one honest sentence for their good."],
  ["james", 1, "a", 19, 19, "In your next conversation, let the other person finish completely before you reply."],
  ["proverbs", 15, "a", 1, 1, "The next time things get tense, take one slow breath and answer more softly than you feel."],
  ["1corinthians", 13, "a", 4, 4, "Choose patience once today, in a line, with a child, or with a slow driver, and let it be a small gift."],
  ["ephesians", 4, "a", 32, 32, "Is there a small hurt you're still carrying? Tell God you're ready to begin letting it go."],
  ["luke", 15, "a", 20, 20, "If there's someone you've drifted from and it feels safe, consider a short, kind hello. If not, simply pray for them by name."],
  ["john", 15, "a", 5, 5, "Reread Jesus’ words about the vine and branches. Ask him to help you depend on him in one part of your day."],
  ["psalms", 23, "a", 1, 3, "Sit somewhere calm for five minutes and thank the Shepherd for one way he has led you this year."],
  ["ruth", 2, "a", 15, 16, "Look for one way to make someone's work lighter today, with a hand or a bit of your time, and don't make a fuss about it."],
  ["psalms", 121, "a", 1, 2, "Look up from your to-do list for a minute and name one way God has helped you this week."],
  ["mark", 4, "a", 39, 41, "Bring one thing that feels out of your control to Jesus in prayer, and leave it with him for tonight."],
  ["galatians", 6, "a", 2, 2, "If it feels safe, ask someone how they’re really doing and listen without trying to fix it. Or pray for what they’re carrying."],
  ["1thessalonians", 5, "a", 16, 18, "Thank God, out loud or on paper, for one ordinary thing that's part of today."],
];

export const LIVE_IT_SUGGESTIONS: readonly LiveItSuggestion[] = drafts.map(([book, chapter, letter, start, end, text]) => ({
  id: `${book}-${chapter}-${letter}`,
  text,
  verse: { book, chapter, start, end, reference: formatReference(getBook(book)!.name, chapter, start, end) },
}));

const byId = new Map(LIVE_IT_SUGGESTIONS.map((step) => [step.id, step]));
const byChapter = new Map<string, LiveItSuggestion[]>();
for (const step of LIVE_IT_SUGGESTIONS) {
  const key = `${step.verse.book}:${step.verse.chapter}`;
  const list = byChapter.get(key) ?? [];
  list.push(step);
  byChapter.set(key, list);
}

export function liveItForChapter(book: string, chapter: number): readonly LiveItSuggestion[] {
  return byChapter.get(`${book}:${chapter}`) ?? [];
}

export function getLiveItSuggestion(id: string | undefined): LiveItSuggestion | undefined {
  return id ? byId.get(id) : undefined;
}

export const LIVE_IT_TEXT_LIMIT = 300;
