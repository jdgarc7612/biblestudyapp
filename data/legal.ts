/**
 * Privacy Policy and Terms of Use, in plain language.
 *
 * Keep the published policy aligned with the app’s actual practices. Review whenever
 * data collection, sharing, retention, or deletion changes.
 * Set LEGAL_DRAFT back to true to show the Draft badge while making big changes.
 */

export const LEGAL_DRAFT = false;
export const LEGAL_UPDATED = "December 31, 2026";
export const CONTACT_EMAIL = "hello@omeora.com";
/** Who runs Omeora. */
export const OPERATOR = "Ziptrics Digital LLC (operated by Josh Garcia)";

export interface LegalSection {
  heading: string;
  /** Paragraphs. A line starting with "• " is shown as a bullet. */
  body: string[];
}

const contactLine = () =>
  CONTACT_EMAIL
    ? `Questions or requests? Email ${CONTACT_EMAIL}, or use Send feedback in Profile.`
    : "Questions or requests? Use Send feedback in Profile and we'll get back to you if you leave a way to reach you.";

export const PRIVACY: LegalSection[] = [
  {
    heading: "The short version",
    body: [
      "Omeora is a Bible study app. We collect as little as we can, we never sell your information, and there are no ads. This policy covers the Omeora app. The public website and its early-access signup have a separate privacy notice.",
    ],
  },
  {
    heading: "If you use Omeora without an account",
    body: [
      "Your reading progress, notes, guided study answers, study journal entries, journal entries, prayers, nudges, Reflect answers and saved Live It steps, memory verses, streaks and Ask Ora conversations are saved only on your device (or in your browser). Those saved copies stay on your device. If you use Ask Ora or another AI feature, the request is processed as explained below. Clearing the app's data or your browser's site data erases your local copy.",
    ],
  },
  {
    heading: "If you make an account",
    body: [
      "We keep your email address so you can sign in. If other sign-in methods become available and you choose one, we receive the account details that provider shares with us.",
      "We keep a copy of your study so it follows you to any device:",
      "• your notes, guided study answers, study journal entries, and your journal entries, prayers, nudges, Reflect answers and saved Live It steps",
      "• your memory verses and review schedule",
      "• your reading and guided study progress, streaks, badges and tokens",
      "• your settings, such as your first name and preferred translation",
      "• your Ask Ora answers and the questions that led to them, so you can find them again",
      "We also count how many free Ask Ora questions you've used each day, to apply the daily limit.",
    ],
  },
  {
    heading: "Friends and studying together",
    body: [
      "Friends are optional. If you choose a username, other people can find you by searching for that exact username. Nobody can find you by your email, and search shows only usernames.",
      "Your friends, people who send you a friend request, and people in a study group with you see your username and the name you chose for friends.",
      "If you upload a profile photo, we store it so it can be displayed with your profile. Its image address is public; someone with that address can view the image. You can remove your photo in Omeora.",
      "When you do a guided study with a group, its members see which days you've finished, the answers you choose to share with the group, and the prayer requests you add. Your other answers, notes and journal stay private.",
      "If you turn on Share my activity, your friends can see your highlights, the guided study days you finish and the verses you add to memorize from the last 30 days. Older activity may remain stored even when it is no longer shown. Never your notes, answers, journal, prayers, nudges, Reflect answers or Live It steps. Turning sharing off removes those shared activity records.",
      "If you block someone, they can't find you, send you requests or join a study with you, and they aren't told. If you report someone, we keep the report, including the username at the time, the reason, the reported words and any note, for moderation and abuse prevention. Account references are removed if the associated account is deleted, but the report itself and copies sent to our moderation inbox may remain. Reports do not currently have a fixed automatic expiration.",
      "If you add an About line, your friends see it. If you add your birthday, nobody else ever sees it. We use it only to keep Circles in one age group and to ask a parent's OK for anyone under 18.",
    ],
  },
  {
    heading: "Rooted Together: private and linked studies",
    body: [
      "You can use Rooted Together without linking accounts. Your own study progress, private weekly commitments and answers are stored like other guided study data: on your device, and synced to your account if you sign in.",
      "If linked study is available and you both choose to use it, we store the two accounts' identifiers, the invitation and link status and dates, shared weekly completion and its date, and any commitment either of you explicitly saves as shared. We also store revision numbers to prevent conflicting changes. Only the two linked accounts can see and change this shared study in the app. Either person can complete or reopen a week for both, or change or clear the shared commitment. We do not import or share your earlier private progress, notes, private commitments or personal nudges.",
      "You can unlink at any time. Unlinking, blocking, removing each other as friends, or deleting either account removes the shared study and its commitments from the active database. Neither account can retrieve them afterward; a screen already open may show its last loaded copy until it refreshes or reconnects. Each person's separate private study data stays with their own account unless that account is deleted. A new link starts a fresh study and needs consent again. We cannot remove copies someone has independently made outside Omeora. Information separately submitted in a report may be retained for review, as described above.",
      "Shared commitments are not sent to Ask Ora, included in activity analytics or added to the friends feed. Daily connection questions and date ideas do not record separate completion or require written responses.",
    ],
  },
  {
    heading: "Your church",
    body: [
      "Choosing a church is optional. If you pick one, we keep the choice with your account to provide church features. It may reveal your religious affiliation. If you choose to show yourself on its page, other members can see your username and name there and send you a friend request. You can hide yourself or leave the church anytime.",
      "When you add a church, we keep its name, address, place on the map and website. Church places on the map come from OpenStreetMap, and looking up a city sends what you typed to OpenStreetMap's search.",
      "If you claim a church page as staff, we keep the email you used and send it a code. Staff see the church's leaders and staff list and can add a logo. Church logos are intended for display on the church page and can be viewed by people who have the image address.",
    ],
  },
  {
    heading: "Circles",
    body: [
      "Everyone in a circle sees the check-ins and prayer requests shared in it, and who has checked in that week. Nothing from a circle shows anywhere else. If you leave a circle, what you shared there is deleted.",
      "If someone under 18 asks to join a circle, we keep the parent or guardian email they enter and send that person a private link to say OK or no. The parent sees the circle's name, who's in it and its commitments, never what anyone shares.",
    ],
  },
  {
    heading: "How you use Omeora",
    body: [
      "When you're signed in, we record which screens and features you use, such as opening a chapter, a Setting card or Go Deeper, asking AI, or finishing a memory review, with the time, the book and chapter, and your device type. We use it only to see what's helpful and improve the app.",
      "We never record the text of your notes, your Ask Ora questions or answers, your guided study answers, your study journal, or your journal entries, prayers, nudges, Reflect answers or saved Live It steps this way. A nudge reminder's words aren't recorded here either. Only Josh can see this activity, and it's deleted with your account.",
    ],
  },
  {
    heading: "Google Analytics",
    body: [
      "In the web app at app.omeora.com, we use Google Analytics to understand which screens and features people use. The app reports page paths and selected actions such as signing up, adding a memory verse, finishing a memory review or playing a verse aloud. Google sees your IP address and browser details, as it does for any site it measures.",
      "Our app's analytics code does not include your email, name, account ID, notes, prayers, nudges, Reflect answers, Live It steps, journal entries or AI conversations in the events it sends. The app does not use Google Analytics for ads. The native iPhone and Android apps don't use Google Analytics. Analytics data is retained according to the settings and retention rules for Google Analytics; deleting your app account does not erase separately collected analytics.",
    ],
  },
  {
    heading: "Cookies",
    body: [
      "The web app uses cookies and browser storage to keep you signed in and to save study data on your device when you don't have an account. It uses a separate cookie called omeora_consent to remember your analytics choice for one year.",
      "When Google Analytics runs in the web app, it uses cookies such as _ga. The web app uses your browser's time zone to decide whether to show its analytics prompt, and sets Google Analytics storage to off by default for the EU, EEA, UK and Switzerland. If the app shows the prompt, it waits for your choice before loading Google Analytics. For other visitors, analytics can start unless declined.",
      "In the web app, use Change your cookie choice at the end of this page to update your preference. You can also block cookies in your browser.",
    ],
  },
  {
    heading: "Ask Ora",
    body: [
      "When you ask a question, we send it, the verse you're asking about (if any) and the last few messages of that conversation to Anthropic, the company that makes the Claude AI model, so it can write an answer. When you ask for a hint in a study, we send the passage and what you've written on that step. When you tap Reflect with AI, we send the passage and the answers you wrote for that study or plan day. When you tap Suggest verses on a journal entry, we send that entry's text and the verse it's tied to, if any. Nothing else from your journal is sent. Requests pass through our server, which doesn't keep a copy.",
      "Anthropic processes these requests under its commercial terms, which don't allow it to train its models on them. It may keep them for a limited time for safety and abuse monitoring. Please don't put private details about yourself or others in a question.",
    ],
  },
  {
    heading: "Feedback",
    body: [
      "When you send feedback, we keep your message, the screen you were on, your app version and device type, and, if you're signed in, a link to your account. If you're not signed in and add an email for a reply, we keep that too.",
    ],
  },
  {
    heading: "If a screen crashes",
    body: [
      "If a screen crashes, we keep the error message, the screen and your app version so we can fix it, along with your device type and, if you're signed in, a link to your account. Nothing you've written is included.",
    ],
  },
  {
    heading: "Reminders for nudges and saved steps",
    body: [
      "If you pick a time to come back to a nudge, we store that time so we can send a reminder. When Show what I wrote in the notification is on, we also store the short reminder line (what you wrote, or a line you edit) so it can be the notification. When that switch is off, the line isn't stored. We don't store how it went, or a history of old reminders.",
      "The reminder passes through Expo and then Apple or Google on the iPhone and Android apps, or through web push in the browser, to reach your device. It can show on your lock screen. With the switch off, the notification only says to open your nudge, and your words aren't stored for it.",
      "Live It steps you saved earlier work the same way. If you set a reminder for one, we store the scheduled time; the notification never shows the step’s words or passage. Your steps and edits aren’t sent to Ora.",
      "Turning that switch off clears the line from reminders that haven't been sent yet. A stored line is also deleted when you remove the reminder, delete the nudge, or delete your account.",
    ],
  },
  {
    heading: "Who helps us run Omeora",
    body: [
      "• Supabase stores accounts, synced study, usage activity, profile photos and feedback.",
      "• Resend sends church staff codes, parent OKs, early-access emails and moderation alerts. Moderation alerts include the report content for review.",
      "• OpenStreetMap shows church places and maps, and finds the city you type.",
      "• Cloudflare runs our Ask Ora server. It sees your IP address, which we use only to slow down floods of requests.",
      "• Anthropic writes Ask Ora answers, study hints, reflections and verse suggestions.",
      "• For services used to host the public website or manage early access, see the separate website privacy notice.",
      "• Google Analytics measures activity in the web app.",
      "• Apple or Google may provide account details if we offer their sign-in methods and you choose to use one.",
      "• Expo, Apple and Google deliver reminder notifications on the phone apps. Web push delivers them in the browser.",
      "These services handle information to provide their respective features. We also share information when you choose to share it in Omeora or when legally required. We never sell your information.",
    ],
  },
  {
    heading: "Deleting your data",
    body: [
      "You can delete your account in Profile → Account and privacy → Delete account. Successful deletion removes your account, email, profile, profile photos, tester invite-list email, synced study data, private notes, prayers, nudges, reading and memory progress, your own shared posts and answers, and other account-associated data from our active systems, including your account's linked Rooted Together records. It clears study data from the device where you delete it. It can't be undone.",
      "Newer app versions remove your profile photos before deleting your account. If cleanup cannot finish, the app asks you to try again. Older versions may temporarily leave a photo accessible until our scheduled cleanup removes it.",
      "Some information is retained separately:",
      "• Moderation reports, including the reason, reported text and username at the time, are retained for review and abuse prevention without a fixed automatic expiry. The deleted account's link is removed. Copies sent to our moderation inbox may also remain.",
      "• Groups, circles and churches you created can remain if other people use them, without your creator account reference. Church logos uploaded by church staff stay with the church page.",
      "• Website early-access signups are separate from your app account and its tester invite-list entry. We remove these signups after 30 days from invitation or closure of early access, or after 12 months from signup, whichever comes first, through a daily cleanup. See the website privacy notice for details. Signed-out feedback and error reports may not be linked to your account; contact us if you want those records removed.",
      "• Outside services may retain information separately: Anthropic may retain AI requests for a limited time for safety checks; Google Analytics data from the web app follows its retention settings and rules; Resend retains email delivery logs under its own retention practices. Support messages may also remain in our email systems.",
      "Our current database hosting plan does not include automatic scheduled backups. Infrastructure logs are normally retained for about one day. We will update this notice if our retention practices change.",
      "If you can't sign in, email hello@omeora.com from your account's email address. We may ask you to verify account ownership. We aim to complete verified deletion requests within 30 days. You can find the instructions on our account deletion page.",
    ],
  },
  {
    heading: "Children",
    body: [
      "Omeora isn't designed for children under 13, and we don't knowingly collect information from them. If you believe a child has made an account, contact us and we'll delete it.",
    ],
  },
  {
    heading: "Changes and contact",
    body: [
      "If we change what we collect, we'll update this page and the date at the top, and tell you in the app for anything significant.",
      contactLine(),
    ],
  },
];

export const TERMS: LegalSection[] = [
  {
    heading: "Welcome",
    body: [
      "These terms cover your use of Omeora, the Bible study app and website. By using Omeora you agree to them. If you don't agree, please don't use the app.",
    ],
  },
  {
    heading: "A study aid, not a replacement",
    body: [
      "Omeora is meant to help you read, study and understand the Bible. Scripture itself is the final word. Omeora isn't a substitute for your church, your pastor, or professional counsel for medical, legal, financial or mental health needs.",
    ],
  },
  {
    heading: "About Ask Ora",
    body: [
      "Ask Ora answers are written by an AI model. They aim to be faithful to Scripture, but they can be incomplete or wrong. Check what you read against the Bible, and talk to your pastor about anything that matters.",
      "Free accounts get a limited number of questions each day. We may change limits or features as Omeora grows.",
    ],
  },
  {
    heading: "Your account and your content",
    body: [
      "Keep your sign-in secure and use an email you control. You're responsible for what happens under your account.",
      "Your notes and answers belong to you. You let us store and sync them only so Omeora can show them back to you. What you write stays private to you unless you choose to share an answer or prayer request with a study group, or explicitly save a shared commitment in a linked Rooted Together study. You let Omeora store and show that shared commitment to your linked spouse; either of you can edit or clear it or unlink.",
    ],
  },
  {
    heading: "Friends, study groups and circles",
    body: [
      "Be kind. Usernames, names, About lines, church pages, check-ins, shared answers, shared commitments and prayer requests must not be offensive, hateful, sexual, threatening or meant to impersonate someone. You can block or report people using the app's Friends tools. We review reports to keep the community safe.",
      "We may remove content, change a username, or suspend accounts that break these rules.",
    ],
  },
  {
    heading: "Please don't",
    body: [
      "• misuse or try to break Omeora, its servers or its limits",
      "• use Ask Ora to create anything harmful, hateful or unlawful",
      "• harass, bully or spam other people, or share anything offensive with friends or study groups",
      "• copy Omeora's own study content (book introductions, notes, plans) to sell or republish",
      "We may suspend accounts that do these things.",
    ],
  },
  {
    heading: "Bible text and sources",
    body: [
      "Omeora’s audio narration is AI-generated from the Berean Standard Bible. It is not Berean’s official recording.",
      "The Berean Standard Bible and World English Bible texts are dedicated to the public domain. Rights in the King James Version can vary by country. Original-language data comes from the Berean interlinear (public domain) and STEPBible lexicons (CC BY 4.0). Cross-references come from OpenBible.info (CC BY). Place locations come from OpenBible.info's Bible Geocoding Data (CC BY 4.0), and maps are drawn from Natural Earth (public domain).",
    ],
  },
  {
    heading: "No guarantees",
    body: [
      "We work hard to keep Omeora accurate and available, but it's provided as it is, without warranties. As far as the law allows, we aren't liable for losses that come from using it. Signing in lets your study sync across devices, but please keep your own copy of anything you can't lose.",
    ],
  },
  {
    heading: "Changes and contact",
    body: [
      "We may update these terms. When we do, we'll change the date at the top, and tell you in the app for anything significant. Using Omeora after a change means you accept it. You can stop using Omeora and delete your account anytime.",
      contactLine(),
    ],
  },
];
