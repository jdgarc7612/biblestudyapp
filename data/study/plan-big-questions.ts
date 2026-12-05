import type { PlanReading, StudyPlan } from "./plans";

/**
 * 30 Big Questions: a 30-day guided study on real-life questions and how the Bible answers them.
 * Each day's title is the question; `answer` is a short answer drawn from that day's passages,
 * shown before the reading. Quotations are from the BSB.
 *
 * Drafted with Claude for Josh and a pastor to review. Answers keep to what the passages plainly
 * say and to historic, Apostles' Creed orthodoxy; where faithful Christians differ, they stay
 * general rather than take a side.
 */

const ch = (book: string, chapter: number): PlanReading => ({ book, chapter });
const vv = (book: string, chapter: number, start: number, end: number): PlanReading => ({ book, chapter, start, end });

export const BIG_QUESTIONS_PLAN: StudyPlan = {
  id: "big-questions",
  title: "30 Big Questions",
  tag: "Big questions",
  summary:
    "Thirty real-life questions, from Is God real? to What happens when we die?, and what the Bible says about each one.",
  icon: "footsteps",
  days: [
    {
      title: "Is God real?",
      readings: [vv("psalms", 19, 1, 4), vv("romans", 1, 18, 20), vv("acts", 17, 24, 28)],
      answer: [
        "The Bible never sets out to prove that God exists. It starts from the fact that he does (Genesis 1:1), and it says the evidence is all around us. \"The heavens declare the glory of God\" (Psalm 19:1), and Paul says God's eternal power and divine nature are clearly seen in what he has made (Romans 1:20).",
        "But the Bible's answer is bigger than an argument. Paul told the thinkers of Athens that God made us to seek him, \"though He is not far from each one of us\" (Acts 17:27). God isn't hiding. He wants to be found, and he showed himself most clearly in Jesus (John 1:18).",
      ],
      questions: [
        "What in creation or in your own life makes you think there is more than what we can see?",
        "Paul says God is not far from any of us (Acts 17:27). What would change if you really believed that today?",
      ],
    },
    {
      title: "What is God like?",
      readings: [vv("exodus", 34, 5, 7), vv("1john", 4, 7, 12)],
      answer: [
        "When Moses asked to see God's glory, God described himself: compassionate and gracious, slow to anger, abounding in loving devotion and faithfulness, forgiving, and yet just, never pretending evil doesn't matter (Exodus 34:6-7). That is God's own self-portrait, and the rest of the Bible keeps coming back to it.",
        "John sums it up in three words: \"God is love\" (1 John 4:8). That love isn't a vague feeling. God showed it by sending his Son as the atoning sacrifice for our sins (v. 10). He is holy and good, and he moves toward us.",
      ],
      questions: [
        "Which part of God's description of himself in Exodus 34:6-7 is hardest for you to believe? Why?",
        "Where did your picture of God come from, and how does it compare with what you read today?",
      ],
    },
    {
      title: "Can I trust the Bible?",
      readings: [vv("luke", 1, 1, 4), vv("2peter", 1, 16, 21), vv("2timothy", 3, 14, 17)],
      answer: [
        "The Bible's writers say they weren't passing on myths. Luke carefully investigated what eyewitnesses handed down (Luke 1:1-4), and Peter wrote, \"we were eyewitnesses of His majesty\" (2 Peter 1:16). These are real people writing about real places and events, and many of their details have been confirmed by history and archaeology.",
        "The Bible also claims to be more than a good record. \"All Scripture is God-breathed\" (2 Timothy 3:16), written by people as they were carried along by the Holy Spirit (2 Peter 1:21). Trust in it grows the way trust in a person does: by spending time with it and finding it true.",
      ],
      questions: [
        "What questions or doubts do you have about the Bible? Write them down. They're worth asking.",
        "Paul says Scripture equips us for every good work (2 Timothy 3:17). How could it shape an ordinary day for you?",
      ],
    },
    {
      title: "Who is Jesus, really?",
      readings: [vv("john", 1, 1, 14), vv("colossians", 1, 15, 20)],
      answer: [
        "Most people agree Jesus was a real man and a great teacher. The Bible says he is far more. John opens his Gospel saying the Word was with God and was God, and that this Word became flesh and lived among us (John 1:1, 14). Paul calls him \"the image of the invisible God,\" the one through whom all things were created (Colossians 1:15-16).",
        "Jesus is fully God and fully human. He didn't just point the way to God. He is God come close, so that we could see what God is like and be brought back to him through the cross (Colossians 1:20).",
      ],
      questions: [
        "If Jesus is who John says he is, what does that mean for how you treat his words?",
        "John says the Word became flesh and lived among us. Why does it matter that God came as a real human?",
      ],
    },
    {
      title: "Did Jesus really rise from the dead?",
      readings: [vv("1corinthians", 15, 1, 8), vv("1corinthians", 15, 12, 20)],
      answer: [
        "Christianity stands or falls on this. Paul says that if Christ has not been raised, \"your faith is futile\" (1 Corinthians 15:17). He wasn't afraid to be checked, either. He listed people who saw the risen Jesus, including more than five hundred at once, most of them still alive to be asked (vv. 5-8).",
        "The tomb was empty. Disciples who had run away were suddenly willing to die for what they'd seen. The church grew fast in the very city where Jesus was buried. The resurrection means death is not the end, and that Jesus is who he said he was (Romans 1:4).",
      ],
      questions: [
        "Why do you think Paul made the resurrection so central (v. 17)? What would be lost without it?",
        "If Jesus really rose, what fear or hopelessness in your life does that speak to?",
      ],
    },
    {
      title: "Why is the world so broken?",
      readings: [vv("genesis", 3, 1, 13), vv("romans", 8, 18, 23)],
      answer: [
        "God made a good world (Genesis 1:31). The brokenness came when people chose their own wisdom over God's word (Genesis 3:6). That first rebellion broke our relationship with God, and with it our relationships with each other and with creation itself. Sin entered the world, and death through sin (Romans 5:12).",
        "So the world is not the way it was meant to be, and neither are we. But the Bible doesn't stop there. Paul says the whole creation groans as if in the pains of childbirth, waiting to be set free (Romans 8:21-22). Brokenness is real, and it is not permanent.",
      ],
      questions: [
        "Where do you see the effects of Genesis 3 in the world, and in your own heart?",
        "Paul compares creation's pain to labor pains (Romans 8:22). How is that different from pain that means nothing?",
      ],
    },
    {
      title: "If God is good, why do we suffer?",
      readings: [vv("john", 11, 32, 44), vv("2corinthians", 4, 16, 18), vv("psalms", 34, 17, 18)],
      answer: [
        "The Bible doesn't give one tidy answer to every hurt, and it never pretends pain is small. Some suffering comes from living in a broken world, some from other people's choices, and some is a mystery we won't understand this side of heaven. But we are given something better than an explanation.",
        "At Lazarus's grave, minutes before he raised him, \"Jesus wept\" (John 11:35). \"The LORD is near to the brokenhearted\" (Psalm 34:18). God doesn't watch from a distance. He entered our suffering on the cross. And Paul, who was beaten, shipwrecked and imprisoned, could still call his troubles light and momentary next to the glory to come (2 Corinthians 4:17).",
      ],
      questions: [
        "Jesus knew he would raise Lazarus, yet he still wept. What does that tell you about how he feels about your pain?",
        "Is there suffering you need to bring honestly to God today? Write it as a prayer if you like.",
      ],
    },
    {
      title: "Am I good enough for God?",
      readings: [vv("romans", 3, 21, 26), vv("ephesians", 2, 1, 10)],
      answer: [
        "No one is, and that's where the good news begins. \"All have sinned and fall short of the glory of God\" (Romans 3:23). We tend to grade ourselves against other people, but God's standard is his own perfect goodness, and none of us comes close.",
        "That's why the gospel is grace. \"It is by grace you have been saved through faith,\" not by works (Ephesians 2:8-9). You don't earn your way to God. He gives his righteousness to everyone who believes in Jesus (Romans 3:22).",
      ],
      questions: [
        "Who do you tend to compare yourself with to feel good enough? What does Romans 3:23 do to that comparison?",
        "Why do you think it's so hard to accept a gift you can't earn?",
      ],
    },
    {
      title: "Why did Jesus have to die?",
      readings: [vv("isaiah", 53, 4, 6), vv("mark", 10, 42, 45), vv("romans", 5, 6, 11)],
      answer: [
        "Sin isn't a small mistake. It's rebellion against a holy God, and it deserves judgment. Because God is just, he can't simply look the other way. Because God is love, he won't leave us to it. At the cross, his justice and his love meet.",
        "Centuries before Jesus, Isaiah wrote that the servant would be pierced for our transgressions, and that the LORD would lay on him the iniquity of us all (Isaiah 53:5-6). Jesus came \"to give His life as a ransom for many\" (Mark 10:45). He took the penalty we owed, so we could be brought back to God. And he did it \"while we were still sinners\" (Romans 5:8).",
      ],
      questions: [
        "Read Isaiah 53:5-6 and put your own name in it. How does that change how it reads?",
        "Christ died for us while we were still sinners, not after we cleaned up (Romans 5:8). What does that say about how God sees you?",
      ],
    },
    {
      title: "How can I know I'm saved?",
      readings: [vv("1john", 5, 9, 13), vv("john", 10, 27, 30), vv("romans", 8, 35, 39)],
      answer: [
        "John wrote his letter \"so that you may know that you have eternal life\" (1 John 5:13). Being sure isn't arrogance. It rests on what Jesus has done and promised, not on how strong your feelings are on a given day. \"Whoever has the Son has life\" (v. 12).",
        "Jesus said no one will snatch his sheep out of his hand (John 10:28), and Paul says nothing in all creation can separate us from the love of God in Christ (Romans 8:39). Real faith shows itself over time in a changed life, but your security rests on his grip, not yours.",
      ],
      questions: [
        "Do you base your confidence with God on how you feel or on what he has said? What happens on a bad day?",
        "Read John 10:28-29 slowly. Whose grip is your salvation resting on?",
      ],
    },
    {
      title: "Can God forgive anything I've done?",
      readings: [vv("psalms", 103, 8, 14), vv("1timothy", 1, 12, 16), vv("1john", 1, 5, 9)],
      answer: [
        "Paul had hunted down Christians, and he called himself the worst of sinners. Yet he says that is exactly why he was shown mercy: so his life would show Jesus' patience to everyone who would believe (1 Timothy 1:15-16). No one is too far gone.",
        "\"If we confess our sins, He is faithful and just to forgive us our sins and to cleanse us from all unrighteousness\" (1 John 1:9). All of it. \"As far as the east is from the west, so far has He removed our transgressions from us\" (Psalm 103:12). Forgiven sin isn't held over you. It's gone.",
      ],
      questions: [
        "Is there something you've done that you secretly believe is beyond forgiveness? What does 1 John 1:9 say about it?",
        "Feeling forgiven and being forgiven aren't always the same. Which do you trust more, your feelings or God's promise?",
      ],
    },
    {
      title: "Am I enough?",
      readings: [vv("psalms", 139, 13, 16), vv("2corinthians", 12, 7, 10), vv("1john", 3, 1, 2)],
      answer: [
        "The world gives two answers: you're enough just as you are, or you'll be enough once you do more. The Bible gives a third. On your own you're not enough, and you don't have to be. Paul begged God to take away a weakness, and God answered, \"My grace is sufficient for you, for My power is perfected in weakness\" (2 Corinthians 12:9).",
        "Your worth was never yours to earn. God knit you together (Psalm 139:13), and in Christ you are called a child of God (1 John 3:1). You don't have to prove yourself to him. You can rest in being loved.",
      ],
      questions: [
        "Where do you most feel the pressure to be enough: work, school, looks, relationships, faith? Be honest.",
        "How would your day look different if you lived from God's love instead of for it?",
      ],
    },
    {
      title: "What is my purpose?",
      readings: [vv("matthew", 22, 34, 40), vv("micah", 6, 6, 8), vv("matthew", 5, 13, 16)],
      answer: [
        "Jesus boiled it down to two commands: love the Lord your God with all your heart, soul and mind, and love your neighbor as yourself (Matthew 22:37-39). That is the purpose of every human life, whatever your job, age or stage.",
        "Purpose isn't mainly something far off that you have to discover. It's how you live today: act justly, love mercy and walk humbly with your God (Micah 6:8), and let your light shine so others see God's goodness (Matthew 5:16). Bigger callings tend to grow out of everyday faithfulness.",
      ],
      questions: [
        "If loving God and loving people is your purpose, where could you live that out in the next 24 hours?",
        "Do you feel pressure to find one big purpose? How does Micah 6:8 change that pressure?",
      ],
    },
    {
      title: "Why do I keep doing what I don't want to do?",
      readings: [vv("romans", 7, 15, 25), vv("romans", 8, 1, 4), vv("1corinthians", 10, 12, 13)],
      answer: [
        "You're in good company. Paul wrote, \"For what I want to do, I do not do. But what I hate, I do\" (Romans 7:15). Even after we trust Christ, sin still pulls at us. The struggle itself is a sign the Spirit is at work, because you now want something different.",
        "Paul's answer isn't to try harder. It's a person: \"Thanks be to God, through Jesus Christ our Lord!\" (7:25). There is now no condemnation for those in Christ (8:1), and God provides a way out with every temptation (1 Corinthians 10:13). Bring the struggle into the light, to God and to a trusted Christian friend (James 5:16).",
      ],
      questions: [
        "What is one pattern you keep falling back into? What usually happens right before it?",
        "God promises a way out with every temptation (1 Corinthians 10:13). What might the way out look like for you?",
      ],
    },
    {
      title: "What do I do with anxiety?",
      readings: [vv("philippians", 4, 4, 9), vv("matthew", 6, 25, 34), vv("1peter", 5, 6, 7)],
      answer: [
        "The Bible takes anxiety seriously and doesn't shame you for it. Peter says, \"Cast all your anxiety on Him, because He cares for you\" (1 Peter 5:7). Paul says to bring everything to God in prayer, with thanksgiving, and the peace of God will guard your heart and mind (Philippians 4:6-7).",
        "Jesus points to the birds and the flowers: your Father knows what you need (Matthew 6:32). Trusting him is often a daily, even hourly, choice. And getting help from a doctor or counselor isn't a lack of faith. God often works through the people he puts around us.",
      ],
      questions: [
        "What are you anxious about right now? Write it down, then turn it into a prayer, as Philippians 4:6 says.",
        "Paul says to dwell on whatever is true, honorable and lovely (v. 8). What thoughts feed your worry, and what could replace them?",
      ],
    },
    {
      title: "Does God see me when I feel alone?",
      readings: [vv("genesis", 16, 7, 13), vv("psalms", 139, 1, 12), vv("hebrews", 13, 5, 6)],
      answer: [
        "Hagar was a slave, mistreated and running away into the desert, about as alone as a person can be. There the angel of the LORD found her, and she gave God a new name: \"You are the God who sees me\" (Genesis 16:13).",
        "David wrote that there is nowhere he could go from God's presence, not even the darkness (Psalm 139:7-12). And God promises, \"Never will I leave you, never will I forsake you\" (Hebrews 13:5). Loneliness is real, and God made us for each other too. But you are never unseen by him.",
      ],
      questions: [
        "When do you feel most unseen? What would it mean to know God sees you there?",
        "Who is one person you could reach out to this week, because you need company or because they might?",
      ],
    },
    {
      title: "Why does God feel far away?",
      readings: [ch("psalms", 13), vv("psalms", 42, 1, 5)],
      answer: [
        "David prayed, \"How long, O LORD? Will You forget me forever?\" (Psalm 13:1). The Bible is full of faithful people who felt God was distant. Those feelings don't mean you've lost your faith. They're part of the honest prayers God put in Scripture for us to pray.",
        "Feelings change, but God doesn't. Psalm 13 starts in despair and ends in trust in God's loving devotion (vv. 5-6). The writer of Psalm 42 talks to his own soul: \"Why are you downcast, O my soul?... Put your hope in God\" (v. 5). When God feels far, keep talking to him. He is closer than he feels.",
      ],
      questions: [
        "Have you ever felt God was far away? What was happening in your life then?",
        "Psalm 13 moves from complaint to trust in six verses. Try writing your own: tell God how it feels, then what you know is true.",
      ],
    },
    {
      title: "Does prayer actually change anything?",
      readings: [vv("matthew", 7, 7, 11), vv("james", 5, 13, 18), vv("matthew", 26, 36, 42)],
      answer: [
        "Jesus taught us to ask, seek and knock, because our Father loves to give good gifts to his children (Matthew 7:7-11). James says the prayer of a righteous person has great power, and points to Elijah, \"a man just like us\" (James 5:16-17). Prayer isn't a ritual. It's talking with a Father who listens and acts.",
        "Sometimes God answers yes, sometimes not yet, and sometimes with something better than we asked for. Jesus himself asked for the cup to pass, then prayed, \"Yet not as I will, but as You will\" (Matthew 26:39). Prayer changes things, and it changes us.",
      ],
      questions: [
        "What do you find hardest about prayer: knowing what to say, staying focused, or wondering if it matters?",
        "Jesus prayed honestly and then surrendered (Matthew 26:39). What would it look like to pray that way about something you're facing?",
      ],
    },
    {
      title: "How does God speak to me?",
      readings: [vv("hebrews", 1, 1, 3), vv("psalms", 119, 97, 105), vv("john", 16, 12, 15)],
      answer: [
        "God has spoken most clearly in his Son (Hebrews 1:1-2), and everything we need to know Jesus and follow him is in Scripture. That's why the psalmist calls God's word \"a lamp to my feet and a light to my path\" (Psalm 119:105). The main way God speaks to you today is through the Bible.",
        "Jesus promised the Holy Spirit would guide his followers into all truth (John 16:13). The Spirit helps you understand Scripture, brings it to mind and stirs your conscience. Any impression you think is from God can be tested against his word, and wise believers around you can help.",
      ],
      questions: [
        "When has a passage of Scripture seemed to speak right into what you were going through?",
        "How could you make more room in your week to listen to God through his word?",
      ],
    },
    {
      title: "How do I know God's will for my life?",
      readings: [vv("proverbs", 3, 5, 6), vv("romans", 12, 1, 2), vv("james", 1, 5, 6)],
      answer: [
        "Much of God's will is already written down: that we love him, love others, grow in holiness and give thanks in every circumstance (1 Thessalonians 5:16-18). Paul says that as your mind is renewed, you will be able to test and approve what God's will is (Romans 12:2). Knowing his will starts with knowing him.",
        "For big decisions, like a job, a move or who to marry, God promises wisdom to anyone who asks (James 1:5). Trust him, seek wise counsel, use the mind he gave you, and take the next faithful step. He will make your paths straight (Proverbs 3:6), often one step at a time.",
      ],
      questions: [
        "Is there a decision you're facing? What do you already know God wants, even if you don't know the details?",
        "Proverbs 3:5 says not to lean on your own understanding. Where are you tempted to rely only on your own plans?",
      ],
    },
    {
      title: "Can I doubt and still have faith?",
      readings: [vv("mark", 9, 17, 27), vv("john", 20, 24, 29), vv("jude", 1, 20, 22)],
      answer: [
        "A desperate father once said to Jesus, \"I do believe; help my unbelief!\" (Mark 9:24). Jesus didn't turn him away. He healed his son. Thomas refused to believe until he saw for himself, and Jesus came back for him and showed him his wounds (John 20:27).",
        "Doubt isn't the opposite of faith. Hiding from your questions is. Bring them to God and to his word, and talk them through with believers you trust. Jude tells the church to \"have mercy on those who doubt\" (Jude 22). Faith that has wrestled often comes out stronger.",
      ],
      questions: [
        "What doubts or questions have you been afraid to say out loud? Write one down.",
        "The father in Mark 9 brought his doubt to Jesus instead of hiding it. What would that look like for you?",
      ],
    },
    {
      title: "Why do I need a church?",
      readings: [vv("acts", 2, 42, 47), vv("1corinthians", 12, 12, 27), vv("hebrews", 10, 23, 25)],
      answer: [
        "Following Jesus was never meant to be a solo project. The first Christians devoted themselves to the apostles' teaching, to fellowship, to breaking bread and to prayer (Acts 2:42). Paul says believers are one body with many parts, and every part is needed (1 Corinthians 12:27).",
        "Church is where you're known, encouraged and stretched, and where your gifts help others (Hebrews 10:24-25). No church is perfect, because every church is full of forgiven sinners. If you've been hurt by one, that pain is real. But the answer isn't going it alone. It's finding a healthy church family that points you to Jesus.",
      ],
      questions: [
        "What has your experience of church been like? What do you hope it could be?",
        "Paul says every part of the body is needed. What might you have to give to a church family?",
      ],
    },
    {
      title: "How do I forgive someone who hurt me?",
      readings: [vv("matthew", 18, 21, 35), vv("romans", 12, 17, 21), vv("ephesians", 4, 31, 32)],
      answer: [
        "Jesus told a story about a servant forgiven a debt he could never repay, who then choked a fellow servant over a small one (Matthew 18:23-35). Our forgiveness of others flows from God's forgiveness of us: forgive each other \"just as in Christ God forgave you\" (Ephesians 4:32).",
        "Forgiving doesn't mean what happened was okay, that you have to trust the person again, or that you should stay somewhere unsafe. It means letting go of your right to get even and leaving justice to God (Romans 12:19). It's often a process, and you can ask God for help with it every day.",
      ],
      questions: [
        "Is there someone you're finding it hard to forgive? What would letting go of your right to get even look like?",
        "How does remembering how much God has forgiven you change how you see the person who hurt you?",
      ],
    },
    {
      title: "What is God's design for sex and marriage?",
      readings: [vv("genesis", 2, 18, 25), vv("1corinthians", 6, 18, 20), vv("hebrews", 13, 4, 4)],
      answer: [
        "Sex isn't something shameful in the Bible. God created it, and it's good. In the beginning he made man and woman for each other, and in marriage the two become one flesh (Genesis 2:24). Jesus pointed back to this design (Matthew 19:4-6), and Scripture keeps sex within the lifelong covenant of marriage between a husband and a wife (Hebrews 13:4).",
        "Paul says your body is a temple of the Holy Spirit, bought at a price (1 Corinthians 6:19-20). God's boundaries are for our good, not to spoil our joy. If you carry regret here, you're not disqualified. In Christ there is full forgiveness and a fresh start (1 John 1:9).",
      ],
      questions: [
        "Where have you picked up your ideas about sex and relationships? How do they compare with what you read today?",
        "Why do you think God places sex inside the commitment of marriage? What does that protect?",
      ],
    },
    {
      title: "Will more money make me happy?",
      readings: [vv("matthew", 6, 19, 24), vv("1timothy", 6, 6, 10), vv("1timothy", 6, 17, 19)],
      answer: [
        "Money isn't evil, but \"the love of money is the root of all kinds of evil\" (1 Timothy 6:10). Jesus said we cannot serve both God and money (Matthew 6:24). Whatever we treasure gets our heart, and earthly treasure never satisfies for long.",
        "Paul says \"godliness with contentment is great gain\" (1 Timothy 6:6). Real security comes from God, who richly provides us with everything to enjoy, and generosity loosens money's grip on us (vv. 17-18). The question isn't how much you have, but whether it has you.",
      ],
      questions: [
        "Be honest: what do you think a bit more money would fix in your life?",
        "What is one way you could practice generosity or contentment this week?",
      ],
    },
    {
      title: "Is Jesus really the only way?",
      readings: [vv("john", 14, 1, 7), vv("acts", 4, 8, 12), vv("1timothy", 2, 3, 6)],
      answer: [
        "Jesus said, \"I am the way and the truth and the life. No one comes to the Father except through Me\" (John 14:6). Peter said salvation exists in no one else (Acts 4:12). That sounds narrow, but every faith makes claims. Jesus is the one who claimed to be God and backed it up by rising from the dead.",
        "It's also wide open. God wants all people to be saved (1 Timothy 2:4), and the way to him isn't a ladder of good deeds but a person who welcomes anyone who comes. If you wonder about those who never heard, trust that the Judge of all the earth will do what is right (Genesis 18:25), and remember that this is why Jesus sends us to tell others (Romans 10:14).",
      ],
      questions: [
        "Why do you think the claim that Jesus is the only way feels offensive to many people today?",
        "If Jesus really is the way to the Father, who in your life might need to hear about him?",
      ],
    },
    {
      title: "What happens when we die?",
      readings: [vv("1thessalonians", 4, 13, 18), vv("2corinthians", 5, 1, 8), vv("philippians", 1, 21, 23)],
      answer: [
        "For those who belong to Jesus, death is not the end. Paul says being away from the body means being at home with the Lord (2 Corinthians 5:8). That's why he could say, \"to live is Christ, and to die is gain\" (Philippians 1:21). Believers go to be with Christ.",
        "And that isn't the final chapter. When Jesus returns, the dead in Christ will be raised, with new resurrection bodies (1 Thessalonians 4:16; 1 Corinthians 15:42-44). So Christians still grieve, but not like those who have no hope (1 Thessalonians 4:13).",
      ],
      questions: [
        "How do you usually think about death? Does it bring fear, curiosity, or something else?",
        "Paul says we grieve, but with hope (1 Thessalonians 4:13). How is that different from not grieving at all?",
      ],
    },
    {
      title: "Is hell real?",
      readings: [vv("matthew", 10, 26, 31), vv("john", 3, 16, 21), vv("2peter", 3, 8, 9)],
      answer: [
        "Jesus spoke about hell more than anyone else in the Bible, and he spoke about it as real (Matthew 10:28). Because God is just, evil will not have the last word, and those who reject him will be shut out from his presence and all his goodness.",
        "But that isn't the heart of the story. God sent his Son not to condemn the world, but to save it (John 3:17). He is patient, not wanting anyone to perish but everyone to come to repentance (2 Peter 3:9). The warning is real so that the invitation of grace is taken seriously.",
      ],
      questions: [
        "Why do you think Jesus, who is full of love, warned so often about judgment?",
        "2 Peter 3:9 says God is patient. How does that shape the way you think about people who don't yet know him?",
      ],
    },
    {
      title: "Will everything ever be made right?",
      readings: [vv("revelation", 21, 1, 7), vv("revelation", 22, 1, 5)],
      answer: [
        "Yes. The Bible ends where it began, with God living among his people in a renewed creation. John saw a new heaven and a new earth, and heard that God \"will wipe away every tear from their eyes,\" and there will be no more death, mourning, crying or pain (Revelation 21:4).",
        "This isn't floating on clouds. It's this world made new: \"Behold, I make all things new\" (21:5). Every wrong set right, every loss restored, and the curse of Genesis 3 lifted for good (22:3). That hope gives us strength to keep going now.",
      ],
      questions: [
        "Which promise in Revelation 21:1-7 means the most to you right now? Why?",
        "How could the hope of everything being made new change the way you face a hard day?",
      ],
    },
    {
      title: "What does following Jesus look like every day?",
      readings: [vv("luke", 9, 23, 25), vv("matthew", 11, 28, 30), vv("john", 15, 4, 11)],
      answer: [
        "Jesus' invitation is simple and costly: deny yourself, take up your cross daily, and follow him (Luke 9:23). It's daily, not a one-time decision. And it's also an invitation to rest: \"Come to Me, all you who are weary and burdened, and I will give you rest\" (Matthew 11:28).",
        "Following Jesus means staying close to him, which he calls remaining in him (John 15:4). Read his word, pray, belong to a church, love the people in front of you, and keep bringing your questions to him. Every one of these 30 questions has led back to him, and he'll walk with you into whatever comes next.",
      ],
      questions: [
        "Looking back over these 30 days, which question or answer has stayed with you most?",
        "What is one daily habit that would help you stay close to Jesus? Who could you invite to go deeper with you?",
      ],
    },
  ],
};
