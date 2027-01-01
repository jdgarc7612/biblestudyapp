import { ROOTED_TOGETHER_PLAN } from "./rooted-together";
import { BIG_QUESTIONS_PLAN } from "./plan-big-questions";
import { JESUS_THREAD_PLAN } from "./plan-jesus-thread";

/**
 * Guided studies: short multi-day reading plans, bundled with the app (no AI or network per day).
 * Each day is one passage (or a few whole chapters) plus two reflection questions.
 *
 * Drafted with Claude for Josh to review. The questions stay close to the text and leave the
 * answering to the reader; anything doctrinal follows the plain reading of the passage.
 */

export interface PlanReading {
  book: string;
  chapter: number;
  /** Leave out start/end for the whole chapter. */
  start?: number;
  end?: number;
}

export interface PlanDay {
  title: string;
  readings: PlanReading[];
  questions: string[];
  /**
   * Question-led studies only (30 Big Questions): a short answer from the day's passages, one
   * paragraph per string, shown before the reading. The day's title is the question.
   */
  answer?: string[];
}

export interface StudyPlan {
  id: string;
  title: string;
  /** Who it suits, shown as a small tag. */
  tag: string;
  summary: string;
  /** Additional discovery terms (public editorial metadata only). */
  searchTerms?: string[];
  icon: "heart" | "flame" | "leaf" | "footsteps" | "sunny";
  /** Existing plans default to daily. Weekly plans reuse the persisted session ordinals. */
  cadence?: "daily" | "weekly";
  days: PlanDay[];
  /**
   * "reading" is a plain reading plan (like a Bible in a year): each day is a few passages to
   * read and mark done, with no questions. Guided studies leave this out.
   */
  kind?: "study" | "reading";
  /** A dated plan: day 1 falls on this date (YYYY-MM-DD) and each day opens on its own date. */
  startDate?: string;
  /** Kept out of the study library, search and badges; it opens from its link or an invite. */
  unlisted?: boolean;
  /** Where the plan comes from, shown on its page, with an optional link to the source. */
  credit?: { text: string; url?: string; linkLabel?: string };
  /**
   * The plan's own podcast, linked after each day's readings (never embedded). `youtube` is the
   * channel; a day's link searches that channel for "Day N", since episodes come out daily.
   */
  podcast?: { youtube: string; spotify?: string; apple?: string };
}

const ch = (book: string, chapter: number): PlanReading => ({ book, chapter });
const vv = (book: string, chapter: number, start: number, end: number): PlanReading => ({ book, chapter, start, end });

export const STUDY_PLANS: StudyPlan[] = [
  {
    id: "meet-jesus-john",
    title: "Meet Jesus in John",
    tag: "Great first plan",
    summary:
      "Seven scenes from John's Gospel, written so that readers would believe Jesus is the Christ and have life in his name.",
    icon: "sunny",
    days: [
      {
        title: "The Word became flesh",
        readings: [vv("john", 1, 1, 18)],
        questions: [
          "John calls Jesus the Word, who was with God and was God. What does that tell you about who Jesus is?",
          "Verse 12 speaks of receiving him and becoming children of God. What does receiving Jesus look like?",
        ],
      },
      {
        title: "Born again",
        readings: [vv("john", 3, 1, 21)],
        questions: [
          "Nicodemus was a respected teacher, yet Jesus said he needed a new birth. Why can't religious effort alone give us new life?",
          "Put John 3:16 in your own words. Which part stands out to you today?",
        ],
      },
      {
        title: "Living water",
        readings: [vv("john", 4, 1, 42)],
        questions: [
          "Jesus crossed social lines to talk with this woman. What does that show about who he came for?",
          "What thirst in your own life do you try to satisfy apart from God?",
        ],
      },
      {
        title: "The bread of life",
        readings: [vv("john", 6, 25, 51)],
        questions: [
          "The crowd wanted another miracle, and Jesus offered himself. What do you tend to want from God more than God himself?",
          "What does it mean to come to Jesus and believe in him (v. 35)?",
        ],
      },
      {
        title: "The good shepherd",
        readings: [vv("john", 10, 1, 18)],
        questions: [
          "List what the good shepherd does for the sheep in this passage. Which one do you most need right now?",
          "Jesus lays down his life of his own accord (v. 18). Why does that matter?",
        ],
      },
      {
        title: "The resurrection and the life",
        readings: [vv("john", 11, 17, 44)],
        questions: [
          "Jesus wept even though he knew he would raise Lazarus. What does that tell you about how he sees your grief?",
          "Jesus asked Martha whether she believed him (v. 26). How would you answer?",
        ],
      },
      {
        title: "He is risen",
        readings: [ch("john", 20)],
        questions: [
          "Thomas moved from doubt to “My Lord and my God!” What helps you move from questions to trust?",
          "John says he wrote so that you may believe and have life (v. 31). Where are you in that journey?",
        ],
      },
    ],
  },
  {
    id: "first-steps",
    title: "First Steps of Faith",
    tag: "New to faith",
    summary:
      "The basics of following Jesus in one week: grace, who Jesus is, assurance, prayer, Scripture, church and the Holy Spirit.",
    icon: "footsteps",
    days: [
      {
        title: "Saved by grace",
        readings: [vv("ephesians", 2, 1, 10)],
        questions: [
          "What were we like before God made us alive (vv. 1-3)?",
          "Verses 8-9 say salvation is a gift, not something we earn. Why is that good news?",
        ],
      },
      {
        title: "Who Jesus is",
        readings: [vv("colossians", 1, 15, 23)],
        questions: [
          "List everything this passage says about Jesus.",
          "What has Jesus done to bring us back to God (vv. 20-22)?",
        ],
      },
      {
        title: "You can know",
        readings: [vv("1john", 5, 1, 13)],
        questions: [
          "John wrote so that believers may know they have eternal life (v. 13). What gives that confidence?",
          "How does this passage describe what it means to believe in Jesus?",
        ],
      },
      {
        title: "Learning to pray",
        readings: [vv("matthew", 6, 5, 15)],
        questions: [
          "What does Jesus warn against in prayer, and what does he invite instead?",
          "Pray through the Lord's Prayer slowly, one line at a time. Which line stood out?",
        ],
      },
      {
        title: "God's Word",
        readings: [vv("2timothy", 3, 14, 17)],
        questions: [
          "What does Paul say Scripture is able to do (vv. 15-17)?",
          "What small habit could help you read the Bible each day?",
        ],
      },
      {
        title: "Life together",
        readings: [vv("acts", 2, 36, 47)],
        questions: [
          "What did the first believers devote themselves to (v. 42)?",
          "Which of those practices would help you grow most right now?",
        ],
      },
      {
        title: "Walking by the Spirit",
        readings: [vv("galatians", 5, 16, 26)],
        questions: [
          "Compare the works of the flesh with the fruit of the Spirit. What stands out to you?",
          "Which fruit of the Spirit would you like to ask God to grow in you?",
        ],
      },
    ],
  },
  BIG_QUESTIONS_PLAN,
  JESUS_THREAD_PLAN,
  {
    id: "psalms-of-comfort",
    title: "Psalms of Comfort",
    tag: "For hard days",
    summary: "Seven psalms to pray when life feels heavy, each one pointing to God's care, presence and faithfulness.",
    icon: "leaf",
    days: [
      {
        title: "The Lord is my shepherd",
        readings: [ch("psalms", 23)],
        questions: [
          "Which line of this psalm do you most need to believe today?",
          "David says God is with him even in the darkest valley. Where do you need to know God is with you?",
        ],
      },
      {
        title: "Whom shall I fear?",
        readings: [ch("psalms", 27)],
        questions: [
          "What fears does David name, and what does he set against them?",
          "Verse 14 says to wait for the Lord. What does waiting on God look like for you right now?",
        ],
      },
      {
        title: "Taste and see",
        readings: [ch("psalms", 34)],
        questions: [
          "The Lord is near to the brokenhearted (v. 18). How does that change the way you bring your pain to God?",
          "Write down one way you have seen God's goodness this week.",
        ],
      },
      {
        title: "Be still",
        readings: [ch("psalms", 46)],
        questions: [
          "The psalm pictures the earth shaking, yet God is our refuge. What feels unsteady in your life?",
          "What does it mean to be still and know that he is God (v. 10)?",
        ],
      },
      {
        title: "Under his wings",
        readings: [ch("psalms", 91)],
        questions: [
          "Which picture of God's protection in this psalm speaks to you most?",
          "Believers still face hard things. How do you hold that together with the promises of this psalm?",
        ],
      },
      {
        title: "My help comes from the Lord",
        readings: [ch("psalms", 121)],
        questions: [
          "Where do you usually look first for help?",
          "God neither slumbers nor sleeps. What does it mean to you that he never stops watching over you?",
        ],
      },
      {
        title: "Fully known",
        readings: [ch("psalms", 139)],
        questions: [
          "How does it feel to be completely known by God?",
          "David ends by asking God to search his heart (vv. 23-24). Pray those verses for yourself today.",
        ],
      },
    ],
  },
  {
    id: "sermon-on-the-mount",
    title: "The Sermon on the Mount",
    tag: "Go deeper",
    summary: "Jesus' best-known teaching on life in God's kingdom, in five readings from Matthew 5 to 7.",
    icon: "flame",
    days: [
      {
        title: "The Beatitudes",
        readings: [vv("matthew", 5, 1, 16)],
        questions: [
          "Who does Jesus call blessed? How is that different from what the world calls blessed?",
          "What does it mean to be salt and light where you live?",
        ],
      },
      {
        title: "A deeper righteousness",
        readings: [vv("matthew", 5, 17, 48)],
        questions: [
          "Jesus says he came to fulfill the Law, not abolish it. What does that mean?",
          "Jesus moves from actions to the heart: anger, lust, love for enemies. Which one challenges you most?",
        ],
      },
      {
        title: "Devotion in secret",
        readings: [vv("matthew", 6, 1, 18)],
        questions: [
          "Why does Jesus care about the motives behind giving, praying and fasting?",
          "What would it look like to do something good this week that only God sees?",
        ],
      },
      {
        title: "Do not worry",
        readings: [vv("matthew", 6, 19, 34)],
        questions: [
          "Where is your treasure right now?",
          "What does seeking first God's kingdom (v. 33) look like when you are anxious?",
        ],
      },
      {
        title: "Building on the rock",
        readings: [ch("matthew", 7)],
        questions: [
          "What does Jesus teach about judging others (vv. 1-5)?",
          "The wise person hears Jesus' words and does them. What is one thing from this sermon you will put into practice?",
        ],
      },
    ],
  },
  {
    id: "romans-7-days",
    title: "Romans in 7 Days",
    tag: "Go deeper",
    summary:
      "Paul's fullest explanation of the gospel, a few chapters a day: sin, grace, faith, life in the Spirit, and how the good news shapes everyday life.",
    icon: "heart",
    days: [
      {
        title: "Everyone needs the gospel",
        readings: [ch("romans", 1), ch("romans", 2)],
        questions: [
          "Paul says he is not ashamed of the gospel (1:16). Why might someone be tempted to be ashamed of it?",
          "How does chapter 2 challenge people who think they are better than others?",
        ],
      },
      {
        title: "Made right by faith",
        readings: [ch("romans", 3), ch("romans", 4)],
        questions: [
          "All have sinned, and are justified freely by his grace (3:23-24). What does justified mean here?",
          "Why does Paul use Abraham as his example of faith?",
        ],
      },
      {
        title: "Peace with God, new life",
        readings: [ch("romans", 5), ch("romans", 6)],
        questions: [
          "List what we have because we are justified by faith (5:1-11).",
          "Paul asks whether we should keep sinning so that grace may increase. How does he answer, and why?",
        ],
      },
      {
        title: "Life in the Spirit",
        readings: [ch("romans", 7), ch("romans", 8)],
        questions: [
          "Where do you recognize the struggle Paul describes in chapter 7?",
          "Romans 8 begins with no condemnation and ends with nothing able to separate us from God's love. Which promise do you need most today?",
        ],
      },
      {
        title: "God keeps his promises",
        readings: [ch("romans", 9), ch("romans", 10), ch("romans", 11)],
        questions: [
          "These chapters are hard. What do they teach about God's mercy and his faithfulness to his promises?",
          "How does Paul's praise in 11:33-36 shape the way we handle hard questions?",
        ],
      },
      {
        title: "A living sacrifice",
        readings: [ch("romans", 12), ch("romans", 13)],
        questions: [
          "What would offering yourself as a living sacrifice (12:1) look like this week?",
          "Pick one command from chapter 12 to practice today. Which one, and how?",
        ],
      },
      {
        title: "Welcome one another",
        readings: [ch("romans", 14), ch("romans", 15), ch("romans", 16)],
        questions: [
          "How should Christians treat each other on disputed matters, according to chapter 14?",
          "Paul ends with a long list of names. What does that say about the church?",
        ],
      },
    ],
  },
  {
    id: "big-story",
    title: "The Big Story of the Bible",
    tag: "New to faith",
    summary:
      "From creation to the new creation in seven readings, so you can see how the whole Bible fits together and points to Jesus.",
    icon: "footsteps",
    days: [
      {
        title: "In the beginning",
        readings: [ch("genesis", 1)],
        questions: [
          "What does this chapter show about God, and about people made in his image (vv. 26-28)?",
          "God called what he made very good (v. 31). How does that change the way you see the world and yourself?",
        ],
      },
      {
        title: "Everything breaks",
        readings: [ch("genesis", 3)],
        questions: [
          "How did the serpent twist God's words (vv. 1-5)? Where do you hear the same doubts about God's goodness today?",
          "Even in judgment, God promised one who would crush the serpent and clothed Adam and Eve (vv. 15, 21). What does that show about his heart?",
        ],
      },
      {
        title: "A promise to Abraham",
        readings: [vv("genesis", 12, 1, 9), vv("genesis", 15, 1, 6)],
        questions: [
          "God promised that all the families of the earth would be blessed through Abraham (12:3). Why does that matter for you?",
          "Abraham believed God, and it was counted to him as righteousness (15:6). What does trusting a promise look like before you can see it?",
        ],
      },
      {
        title: "Saved by the lamb",
        readings: [vv("exodus", 12, 1, 13)],
        questions: [
          "What protected each household on the night of judgment (vv. 12-13)?",
          "Paul calls Jesus our Passover lamb (1 Corinthians 5:7). How does this night help you understand the cross?",
        ],
      },
      {
        title: "A King forever",
        readings: [vv("2samuel", 7, 8, 17)],
        questions: [
          "God promised David a house, a kingdom and a throne forever (v. 16). Why could no ordinary king fulfill that?",
          "The angel applies this promise to Jesus in Luke 1:32-33. What does it mean for you to call Jesus King?",
        ],
      },
      {
        title: "The promise kept",
        readings: [vv("luke", 24, 13, 35)],
        questions: [
          "Jesus showed them how all the Scriptures pointed to him (v. 27). Looking back over this week, where did you see him?",
          "Their hearts burned as he opened the Scriptures (v. 32). When has God's Word affected you like that?",
        ],
      },
      {
        title: "All things new",
        readings: [vv("revelation", 21, 1, 7)],
        questions: [
          "What will be gone in the new creation (v. 4), and who will be there with his people (v. 3)?",
          "How does knowing where the story ends change the way you live in the middle of it?",
        ],
      },
    ],
  },
  {
    id: "mark-servant-king",
    title: "Mark: Following the Servant King",
    tag: "Read a whole book",
    summary:
      "The shortest Gospel in eight days, two chapters a day: who Jesus is, why he came, and what it means to follow him.",
    icon: "footsteps",
    days: [
      {
        title: "The kingdom is near",
        readings: [ch("mark", 1), ch("mark", 2)],
        questions: [
          "Mark moves fast, one scene right after another. What does Jesus do first, and what does that tell you about his mission?",
          "Jesus called fishermen and ate with tax collectors. Why does the kind of people he calls encourage you?",
        ],
      },
      {
        title: "Ears to hear",
        readings: [ch("mark", 3), ch("mark", 4)],
        questions: [
          "In the parable of the soils (4:1-20), which soil describes your heart lately?",
          "The disciples asked, \"Who is this, that even the wind and the sea obey him?\" (4:41). How would you answer?",
        ],
      },
      {
        title: "Power and compassion",
        readings: [ch("mark", 5), ch("mark", 6)],
        questions: [
          "Jairus and the woman who touched Jesus' cloak both came to him desperate (5:21-43). What need do you bring to him like that?",
          "Jesus had compassion on the crowd because they were like sheep without a shepherd (6:34). How does that shape the way you see people around you?",
        ],
      },
      {
        title: "Who do you say I am?",
        readings: [ch("mark", 7), ch("mark", 8)],
        questions: [
          "Peter called Jesus the Christ (8:29), then pushed back when Jesus spoke of the cross. Why was that so hard to accept?",
          "What would denying yourself and taking up your cross look like for you this week (8:34)?",
        ],
      },
      {
        title: "The last will be first",
        readings: [ch("mark", 9), ch("mark", 10)],
        questions: [
          "The disciples argued about who was the greatest (9:33-37). Where does that same desire show up in you?",
          "Jesus came to serve and to give his life as a ransom for many (10:45). What does that verse tell you about why he came?",
        ],
      },
      {
        title: "The King comes to Jerusalem",
        readings: [ch("mark", 11), ch("mark", 12)],
        questions: [
          "Jesus cleared the temple because it had stopped being a house of prayer (11:15-17). What does this show he cares about in worship?",
          "Of the two great commandments (12:28-34), which is harder for you to live right now, and why?",
        ],
      },
      {
        title: "Watch and pray",
        readings: [ch("mark", 13), ch("mark", 14)],
        questions: [
          "In Gethsemane Jesus prayed, \"Not what I will, but what you will\" (14:36). Where do you need to pray that?",
          "Peter promised never to fall away, then denied Jesus three times. What does his failure teach you about your own strength?",
        ],
      },
      {
        title: "He has risen",
        readings: [ch("mark", 15), ch("mark", 16)],
        questions: [
          "The centurion said, \"Truly this man was the Son of God!\" (15:39). What in Mark's account of the cross moves you most?",
          "The angel said, \"Go, tell his disciples and Peter\" (16:7). Why do you think Peter was named?",
        ],
      },
    ],
  },
  {
    id: "james-faith-works",
    title: "James: Faith That Works",
    tag: "Faith in practice",
    summary:
      "One chapter a day through James, a short, practical letter about trials, words, wealth, prayer and faith that shows up in real life.",
    icon: "flame",
    days: [
      {
        title: "Trials and wisdom",
        readings: [ch("james", 1)],
        questions: [
          "James says to count trials as joy because of what they produce (vv. 2-4). What might God be growing in you through something hard right now?",
          "What is the difference between hearing the word and doing it (vv. 22-25)? Name one thing you've heard and not yet done.",
        ],
      },
      {
        title: "No favorites",
        readings: [ch("james", 2)],
        questions: [
          "James warns against treating the rich better than the poor (vv. 1-9). Where might you show favoritism without noticing?",
          "James says faith without works is dead (v. 17), and Paul says we are saved by faith, not works (Ephesians 2:8-9). How do the two fit together?",
        ],
      },
      {
        title: "The power of words",
        readings: [ch("james", 3)],
        questions: [
          "James compares the tongue to a small fire that sets a forest ablaze (vv. 5-6). When have words, yours or someone else's, done that?",
          "What does wisdom from above look like (vv. 17-18)? Which quality do you most want God to grow in you?",
        ],
      },
      {
        title: "Draw near to God",
        readings: [ch("james", 4)],
        questions: [
          "What does James say causes fights and quarrels among us (vv. 1-3)?",
          "\"Draw near to God, and he will draw near to you\" (v. 8). What is one way you can draw near this week?",
        ],
      },
      {
        title: "Patience and prayer",
        readings: [ch("james", 5)],
        questions: [
          "James points to the farmer waiting for rain (vv. 7-8). What are you waiting on God for?",
          "Elijah was a man just like us, yet his prayers were powerful (vv. 16-18). What does that encourage you to pray about?",
        ],
      },
    ],
  },
  {
    id: "genesis-beginnings",
    title: "Genesis 1-12: Beginnings",
    tag: "Go deeper",
    summary:
      "The opening chapters of the Bible in seven readings: creation, the fall, the flood, Babel and the call of Abram, and why they matter for everything after.",
    icon: "leaf",
    days: [
      {
        title: "Made by God",
        readings: [ch("genesis", 1), ch("genesis", 2)],
        questions: [
          "God creates by speaking and calls what he makes good. What does that tell you about who he is?",
          "In chapter 2 God forms the man, gives him work and makes a partner for him. What do these details say about what people were made for?",
        ],
      },
      {
        title: "Hiding from God",
        readings: [ch("genesis", 3)],
        questions: [
          "After they sinned, Adam and Eve hid and blamed (vv. 8-13). Where do you see those same instincts in yourself?",
          "God came looking and asked, \"Where are you?\" (v. 9). What does it mean that God pursues people who hide from him?",
        ],
      },
      {
        title: "Cain and Abel",
        readings: [ch("genesis", 4)],
        questions: [
          "God warned Cain that sin was crouching at the door (v. 7). What does that picture teach about temptation?",
          "Cain asked, \"Am I my brother's keeper?\" (v. 9). How does the rest of Scripture answer him?",
        ],
      },
      {
        title: "Noah",
        readings: [vv("genesis", 6, 5, 22)],
        questions: [
          "What did God see in the world, and how did he feel about it (vv. 5-6)?",
          "Noah did all that God commanded (v. 22). What makes obeying God hard when the people around you aren't?",
        ],
      },
      {
        title: "A promise in the clouds",
        readings: [vv("genesis", 8, 20, 22), vv("genesis", 9, 1, 17)],
        questions: [
          "God makes a covenant with Noah and every living creature (9:8-17). Why do you think he binds himself with a promise?",
          "What does the rainbow tell you about God's patience with the world, and with you?",
        ],
      },
      {
        title: "Babel",
        readings: [vv("genesis", 11, 1, 9)],
        questions: [
          "The builders wanted to make a name for themselves (v. 4). Where do you see that desire today, in the world or in you?",
          "Compare this with God's promise to make Abram's name great (12:2). What is the difference?",
        ],
      },
      {
        title: "The call of Abram",
        readings: [vv("genesis", 12, 1, 9)],
        questions: [
          "God told Abram to go without telling him where (vv. 1, 4). What would it take for you to trust God like that?",
          "How does God's promise to bless all the families of the earth (v. 3) answer the story of chapters 3 to 11?",
        ],
      },
    ],
  },
  {
    id: "learning-to-pray",
    title: "Learning to Pray",
    tag: "Grow closer",
    summary:
      "Seven passages on prayer, from the prayer Jesus taught to the prayer he prayed for you, each with room to actually pray.",
    icon: "heart",
    days: [
      {
        title: "Teach us to pray",
        readings: [vv("luke", 11, 1, 13)],
        questions: [
          "The disciples asked Jesus to teach them to pray. What would you most like to learn about prayer?",
          "Jesus says the Father gives the Holy Spirit to those who ask him (v. 13). What does that tell you about God's heart toward you?",
        ],
      },
      {
        title: "Pour out your heart",
        readings: [ch("psalms", 62)],
        questions: [
          "David says to pour out your heart before God (v. 8). What would that sound like for you today?",
          "What does David keep telling his own soul about God (vv. 1-2, 5-7)?",
        ],
      },
      {
        title: "When you've failed",
        readings: [ch("psalms", 51)],
        questions: [
          "David doesn't excuse his sin. What does he ask God for?",
          "What kind of sacrifice does God not despise (v. 17)? Bring him that today.",
        ],
      },
      {
        title: "Prayer instead of worry",
        readings: [vv("philippians", 4, 4, 9)],
        questions: [
          "What does Paul tell us to do with anxiety (v. 6), and what does God promise in return (v. 7)?",
          "Why do you think Paul includes thanksgiving? Name three things you can thank God for right now.",
        ],
      },
      {
        title: "Keep asking, humbly",
        readings: [vv("luke", 18, 1, 14)],
        questions: [
          "Jesus told the parable of the persistent widow so we would always pray and not lose heart (v. 1). What have you stopped praying about?",
          "How do the Pharisee and the tax collector pray differently (vv. 9-14)? Which prayer sounds more like yours?",
        ],
      },
      {
        title: "When you don't know what to say",
        readings: [vv("romans", 8, 26, 30)],
        questions: [
          "What does the Spirit do when we don't know what to pray (vv. 26-27)?",
          "God works all things together for good for those who love him (v. 28). How does that shape the way you pray about hard things?",
        ],
      },
      {
        title: "Jesus prays for you",
        readings: [ch("john", 17)],
        questions: [
          "In verse 20 Jesus prays for those who will believe through the disciples' word, and that includes you. What does he ask for?",
          "What does Jesus' prayer teach you about how to pray for other people?",
        ],
      },
    ],
  },
  {
    id: "peace-anxious-hearts",
    title: "Peace for Anxious Hearts",
    tag: "For hard days",
    summary:
      "Seven passages for when worry won't let go, each pointing you to the God who cares for you and is with you in the storm.",
    icon: "leaf",
    days: [
      {
        title: "Come to me",
        readings: [vv("matthew", 11, 25, 30)],
        questions: [
          "Who does Jesus invite, and what does he promise them (v. 28)?",
          "What would it look like to take his yoke instead of carrying your burden alone?",
        ],
      },
      {
        title: "Jesus in the storm",
        readings: [vv("mark", 4, 35, 41)],
        questions: [
          "The disciples asked, \"Teacher, don't you care that we are perishing?\" (v. 38). Have you ever felt that way?",
          "Jesus was in the boat the whole time. What storm do you need to remember he is in with you?",
        ],
      },
      {
        title: "Do not fear",
        readings: [vv("isaiah", 41, 8, 13)],
        questions: [
          "List the reasons God gives not to fear (v. 10). Which one do you most need today?",
          "God tells his people, \"I have chosen and not rejected you\" (v. 9). How does belonging to God answer fear?",
        ],
      },
      {
        title: "Let not your hearts be troubled",
        readings: [vv("john", 14, 1, 27)],
        questions: [
          "Jesus said these words the night before the cross. Why does that make them easier to trust?",
          "How is the peace Jesus gives different from the peace the world gives (v. 27)?",
        ],
      },
      {
        title: "Cast your cares",
        readings: [vv("1peter", 5, 6, 11)],
        questions: [
          "Peter links humbling yourself with casting your anxieties on God (vv. 6-7). Why might those go together?",
          "God cares for you (v. 7). Name one worry and hand it to him in prayer today.",
        ],
      },
      {
        title: "A quiet soul",
        readings: [ch("psalms", 131)],
        questions: [
          "David compares his soul to a weaned child with its mother (v. 2). What does that kind of calm trust look like?",
          "David chose not to concern himself with matters too lofty for him (v. 1). What are you trying to carry that belongs to God?",
        ],
      },
      {
        title: "Nothing can separate us",
        readings: [vv("romans", 8, 31, 39)],
        questions: [
          "List what Paul says cannot separate us from God's love (vv. 38-39). Which one do you fear most?",
          "\"If God is for us, who can be against us?\" (v. 31). How does that answer the fear behind your worry?",
        ],
      },
    ],
  },
  {
    id: "forgiven-forgiving",
    title: "Forgiven and Forgiving",
    tag: "Grow closer",
    summary:
      "A week on how much God has forgiven us, and how that grace makes it possible to forgive the people who have hurt us.",
    icon: "heart",
    days: [
      {
        title: "The joy of being forgiven",
        readings: [ch("psalms", 32)],
        questions: [
          "What happened to David while he kept silent about his sin (vv. 3-4)?",
          "What changed when he confessed (v. 5)? Is there anything you need to bring to God today?",
        ],
      },
      {
        title: "The father runs",
        readings: [vv("luke", 15, 11, 32)],
        questions: [
          "How does the father respond when his son comes home (v. 20)? What does that tell you about God?",
          "Which son do you relate to more right now, and why?",
        ],
      },
      {
        title: "If we confess",
        readings: [vv("1john", 1, 5, 10), vv("1john", 2, 1, 2)],
        questions: [
          "What does God promise to do when we confess our sins (1:9)?",
          "What does it mean that Jesus is our advocate with the Father (2:1)?",
        ],
      },
      {
        title: "Seventy-seven times",
        readings: [vv("matthew", 18, 21, 35)],
        questions: [
          "Compare what the servant was forgiven with what he was owed. What is Jesus' point?",
          "Is there someone you're still holding a debt against? Tell God about it honestly.",
        ],
      },
      {
        title: "You meant it for evil",
        readings: [vv("genesis", 50, 15, 21)],
        questions: [
          "Why were Joseph's brothers afraid after their father died (v. 15)?",
          "How did seeing God's purpose help Joseph forgive (v. 20)?",
        ],
      },
      {
        title: "Father, forgive them",
        readings: [vv("luke", 23, 32, 43)],
        questions: [
          "Jesus prayed for the people crucifying him (v. 34). What does that show about the forgiveness he offers?",
          "What did the criminal ask for, and what did Jesus promise him (vv. 42-43)?",
        ],
      },
      {
        title: "As the Lord forgave you",
        readings: [vv("colossians", 3, 12, 17)],
        questions: [
          "Paul says to forgive as the Lord forgave you (v. 13). How does remembering your own forgiveness make forgiving others possible?",
          "Forgiving doesn't mean pretending it didn't hurt. What is one step toward forgiveness you could take, with God's help?",
        ],
      },
    ],
  },
  {
    id: "who-god-says",
    title: "Who God Says You Are",
    tag: "New to faith",
    summary:
      "Seven passages on your identity in Christ: chosen, forgiven, made new, adopted as God's child and called his friend.",
    icon: "sunny",
    days: [
      {
        title: "Chosen and loved",
        readings: [vv("ephesians", 1, 3, 14)],
        questions: [
          "List every blessing Paul says believers have in Christ. Which one surprises you?",
          "Paul keeps saying all of this is to the praise of God's glory (vv. 6, 12, 14). Why do you think he repeats it?",
        ],
      },
      {
        title: "A new creation",
        readings: [vv("2corinthians", 5, 14, 21)],
        questions: [
          "What does it mean to be a new creation (v. 17)? What old thing are you still living from?",
          "Verse 21 describes a great exchange. Put it in your own words.",
        ],
      },
      {
        title: "Not a slave but a child",
        readings: [vv("galatians", 4, 1, 7)],
        questions: [
          "What is the difference between living as a slave and living as God's son or daughter?",
          "What does it mean to call God \"Abba, Father\" (v. 6)?",
        ],
      },
      {
        title: "No condemnation",
        readings: [vv("romans", 8, 1, 17)],
        questions: [
          "\"There is now no condemnation for those who are in Christ Jesus\" (v. 1). Where do you still feel condemned, and what does this verse say about it?",
          "What does the Spirit testify with our spirit (v. 16)?",
        ],
      },
      {
        title: "God's own people",
        readings: [vv("1peter", 2, 4, 10)],
        questions: [
          "List the names Peter gives God's people (vv. 9-10). Which one do you most need to believe today?",
          "According to verse 9, why has God made us his people?",
        ],
      },
      {
        title: "Abide in me",
        readings: [vv("john", 15, 1, 17)],
        questions: [
          "What does it mean to abide in Jesus, and what happens when we don't (vv. 4-6)?",
          "Jesus calls his disciples friends (v. 15). How does being his friend change the way you relate to him?",
        ],
      },
      {
        title: "Hidden with Christ",
        readings: [vv("colossians", 3, 1, 11)],
        questions: [
          "Where does Paul tell us to set our minds, and why (vv. 1-3)?",
          "Paul says to put off the old self (vv. 5-9). What does your new identity in Christ ask you to put off?",
        ],
      },
    ],
  },
  ...(ROOTED_TOGETHER_PLAN ? [ROOTED_TOGETHER_PLAN] : []),
];
