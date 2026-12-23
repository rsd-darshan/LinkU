import type { VoiceArchetype } from "./data";
import { EMOJIS } from "./data";

export function pick<T>(rng: () => number, arr: readonly T[]): T {
  return arr[Math.floor(rng() * arr.length)];
}
export function pickN<T>(rng: () => number, arr: readonly T[], n: number): T[] {
  const pool = [...arr];
  const out: T[] = [];
  for (let i = 0; i < n && pool.length > 0; i++) {
    const idx = Math.floor(rng() * pool.length);
    out.push(pool[idx]);
    pool.splice(idx, 1);
  }
  return out;
}
export function chance(rng: () => number, p: number): boolean {
  return rng() < p;
}

/** Deterministic PRNG (mulberry32) so a given seed always reproduces the same run. */
export function makeRng(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SHORTHAND: [RegExp, string][] = [
  // Negative lookaheads keep these off "you're"/"you'll"/"you've"/"you'd" — an apostrophe
  // counts as a word boundary, so a bare \byou\b would otherwise fire inside the contraction
  // and leave a broken hybrid like "u're" that no real person types.
  [/\byou'(?:re|ll|ve|d)\b/gi, "ur"], [/\byou\b(?!')/gi, "u"], [/\byour\b(?!')/gi, "ur"],
  [/\bare\b/gi, "r"], [/\bbecause\b/gi, "bc"], [/\bright now\b/gi, "rn"],
  [/\bhonestly\b/gi, "ngl"], [/\bfor real\b/gi, "fr fr"], [/\bI don't know\b/gi, "idk"],
  [/\bto be honest\b/gi, "tbh"], [/\bin my opinion\b/gi, "imo"], [/\bprobably\b/gi, "prob"],
  [/\bkind of\b/gi, "kinda"], [/\bsort of\b/gi, "sorta"], [/\bgoing to\b/gi, "gonna"],
  [/\bwant to\b/gi, "wanna"], [/\bgot to\b/gi, "gotta"], [/\bpeople\b/gi, "ppl"],
  [/\bbefore\b/gi, "b4"], [/\bplease\b/gi, "pls"], [/\bwith\b/gi, "w/"],
  [/\bliterally\b/gi, "lit"], [/\bthough\b/gi, "tho"], [/\bokay\b/gi, "ok"],
  [/\bagainst\b/gi, "against"], [/\bwhatever\b/gi, "whatevs"], [/\bseriously\b/gi, "srsly"],
];

/**
 * "mood" gates the signature-phrase tail in applyVoice: a contrarian/analytical catchphrase
 * ("counterpoint", "the data suggests") reads as a non-sequitur bolted onto a congrats or
 * condolence comment, so those moods skip generic tail injection entirely — callers instead
 * bake a coherent closer into their own fragment pools. "argumentative" mood pulls from a
 * dedicated contrarian-tail pool instead of persona flavor, since anyone can get salty in an
 * argument regardless of their usual voice.
 */
export type CommentMood = "neutral" | "argumentative" | "celebratory" | "consoling" | "curious" | "supportive";

/** Ends a fragment with a period unless it already ends in terminal punctuation — avoids
 * "?."/"!." artifacts when joining a fragment that already ends in "?" or "!". */
function terminate(text: string): string {
  return /[.?!]$/.test(text) ? text : `${text}.`;
}

/**
 * Real people don't write grammatically clean sentences when posting/texting: no
 * capitalization discipline, loose/missing punctuation, run-ons, shorthand — but not every
 * single person does this to the same degree every single time. Apostrophe-dropping and
 * capitalization discipline are probabilistic per message (weighted by tone/typoRate), not a
 * platform-wide constant, so the corpus doesn't read as uniformly generated.
 */
export function applyVoice(rng: () => number, voice: VoiceArchetype, text: string, mood: CommentMood = "neutral"): string {
  const formalish = voice.tone === "formal" || voice.tone === "analytical";
  const apostropheStripChance = formalish ? 0.3 : 0.85;
  let out = chance(rng, apostropheStripChance) ? text.replace(/'/g, "") : text;

  // Formal/analytical personas sometimes keep full original casing; when they do, leave it
  // untouched rather than lowercasing just the first letter — partial-casing mangles
  // embedded proper nouns (e.g. "UCLA" becoming "uCLA").
  const keepsCaps = formalish;
  if (!keepsCaps || chance(rng, 0.6)) {
    out = out.toLowerCase();
  }

  if (chance(rng, 0.55 + voice.typoRate)) {
    out = out.replace(/\.\s+(?=[a-z])/g, " and ");
  }
  out = out.replace(/,(\s+)/g, (m, ws) => (chance(rng, 0.4) ? ws : m));
  if (chance(rng, 0.45)) {
    out = out.replace(/\.+$/, "");
  } else if (chance(rng, 0.25)) {
    out = out.replace(/\.+$/, "...");
  }

  const shorthandChance = 0.15 + voice.slangRate * 0.5;
  for (const [pattern, replacement] of SHORTHAND) {
    if (chance(rng, shorthandChance)) out = out.replace(pattern, replacement);
  }

  if (chance(rng, 0.12 + voice.typoRate * 0.3)) {
    out = out.replace(/\b(so|really|very|literally)\b/i, (m) => m + m.slice(-1).repeat(2 + Math.floor(rng() * 3)));
  }

  if (chance(rng, voice.typoRate * 0.6) && out.length > 6) {
    // Code-point aware (not raw UTF-16 index) so this never bisects a surrogate-pair emoji
    // baked into a fragment pool — a split pair is invalid UTF-16 and breaks downstream
    // JSON serialization.
    const chars = [...out];
    if (chars.length > 6) {
      const i = 1 + Math.floor(rng() * (chars.length - 2));
      chars.splice(i, 1);
      out = chars.join("");
    }
  }

  if (chance(rng, voice.emojiRate)) {
    out = `${out} ${pick(rng, EMOJIS)}`;
  }

  // Only "neutral" gets a generic persona-flavor tail. Every other mood's fragment pools
  // (celebratory, consoling, curious, supportive, argumentative) already compose a complete,
  // tonally-matched statement on their own — stacking a second generic tail on top of
  // already-argumentative text reads as repeating the same objection twice.
  if (mood === "neutral" && chance(rng, 0.3)) {
    out = `${out} ${pick(rng, voice.signaturePhrases)}`;
  }

  return out.replace(/\s{2,}/g, " ").trim();
}

/**
 * Post titles from real casual posters aren't properly capitalized either — this is a
 * lighter touch than applyVoice (titles are short, so no run-on merging), just the
 * lowercase-by-default + dropped-apostrophe + loose-punctuation treatment.
 */
export function casualizeTitle(rng: () => number, voice: VoiceArchetype, title: string): string {
  let out = title.replace(/'/g, "").replace(/\.$/, "");
  const keepsCaps = voice.tone === "formal" || voice.tone === "analytical";
  if (!keepsCaps || chance(rng, 0.55)) {
    out = out.toLowerCase();
  }
  return out;
}

// --- Post generation -------------------------------------------------------

const POST_OPENERS = [
  "Anyone else dealing with", "Quick question about", "Just wanted to share my experience with",
  "PSA for anyone applying to", "Been thinking a lot about", "Unpopular opinion but",
  "Does anyone have advice on", "So this happened during my", "Update on my",
  "Genuinely curious how others handle", "Hot take:", "Rant incoming about",
  "Small win today —", "Struggling with", "Finally figured out", "Ok I need to vent about",
  "Does this happen to anyone else —", "Slightly embarrassed to ask but", "Real talk about",
];

const TOPIC_SUBJECTS: Record<string, string[]> = {
  academics: [
    "balancing a heavy course load", "office hours actually being useful", "group projects with unequal effort",
    "picking electives outside my major", "switching majors this late", "whether GPA even matters that much",
    "the curve in intro STEM classes", "professors who don't respond to email", "study groups that fell apart",
    "finals week burnout", "research opportunities as an underclassman", "double majoring workload",
  ],
  admissions: [
    "supplement essays taking forever", "waitlist anxiety", "whether to do early decision",
    "financial aid packages varying so much", "interview prep for top schools", "recommendation letter etiquette",
    "how much extracurriculars actually matter", "demonstrated interest being real or not",
    "transfer applications being harder than freshman ones", "the wait after submitting apps",
  ],
  campus_life: [
    "dorm life honestly being rough", "dining hall food discourse", "finding your people freshman year",
    "clubs that turned out to be a waste of time", "greek life pressure", "commuting vs living on campus",
    "roommate conflicts", "campus events nobody attends", "the walk to 8am classes in winter",
  ],
  career: [
    "internship recruiting starting way too early", "networking feeling fake", "career fairs being hit or miss",
    "whether to do a masters right after undergrad", "cold emailing alumni", "imposter syndrome in interviews",
    "unpaid internships still being a thing", "choosing between a big company and a startup offer",
  ],
  mentorship: [
    "finding a mentor in my field", "a session that actually changed my approach", "how to ask better questions in mentor calls",
    "paying for mentorship being worth it or not", "mentors who just don't get back to you",
  ],
  wellbeing: [
    "burnout creeping in around midterms", "actually taking a mental health day", "sleep schedule being wrecked",
    "comparing myself to everyone else's highlight reel", "homesickness as an international student",
    "finding balance between work and having a life",
  ],
};

const POST_TAKES = [
  "Curious what worked for other people.", "Would love some honest perspectives.",
  "Not looking for sympathy, just want to know I'm not the only one.",
  "Feel free to disagree, genuinely want other views.", "Open to being told I'm overthinking this.",
  "Sharing in case it helps someone else going through the same thing.",
  "Would appreciate any concrete advice, not just 'it gets better.'",
  "Mostly just needed to get this off my chest.", "Happy to answer questions if anyone's in a similar spot.",
  "No idea if this is normal or if I'm just being dramatic.", "Tell me I'm not crazy for feeling this way.",
];

const POST_ASIDES = [
  "might be overthinking this but who knows.", "could just be a me problem honestly.",
  "maybe im just tired and its getting to me.", "not trying to be dramatic about it, just tired.",
  "could be way off base here, genuinely not sure.", "might just need to vent tbh.",
];

export function buildPost(rng: () => number, voice: VoiceArchetype, major: string): { title: string; body: string } {
  const categories = Object.keys(TOPIC_SUBJECTS);
  const category = pick(rng, categories);
  const subject = pick(rng, TOPIC_SUBJECTS[category]);
  const opener = pick(rng, POST_OPENERS);
  const take = pick(rng, POST_TAKES);

  const titleCore = `${opener} ${subject}`;
  const title = casualizeTitle(rng, voice, titleCore);

  const bodySentences: string[] = [];
  bodySentences.push(applyVoice(rng, voice, `${titleCore}${chance(rng, 0.4) ? ` as a ${major} student` : ""}.`));
  if (voice.verbosity !== "terse") {
    bodySentences.push(
      applyVoice(
        rng,
        voice,
        chance(rng, 0.5)
          ? "It's been on my mind for a few weeks now and I haven't really talked to anyone about it."
          : "I've asked around but everyone seems to have a different take on it."
      )
    );
  }
  if (voice.verbosity === "verbose") {
    bodySentences.push(
      applyVoice(rng, voice, "For context, this is my second year and things have gotten more intense than I expected.")
    );
  }
  if (chance(rng, 0.3)) bodySentences.push(applyVoice(rng, voice, pick(rng, POST_ASIDES)));
  bodySentences.push(applyVoice(rng, voice, take));

  return { title, body: bodySentences.join(" ") };
}

// --- Comment / reply generation --------------------------------------------
//
// Real comment sections aren't just agreement and advice — a meaningful share of real
// replies are dismissive, jealous, gatekeeping, blunt, or outright arguing with each other.
// Each stance below is built from independently-drawn fragments (reaction + optional
// elaboration + optional closer) rather than one fixed sentence, so the combinatorial space
// stays large even sampled hundreds of thousands of times.

const AGREE_REACTIONS = [
  "same here honestly", "this is so real", "yep, felt this exact thing", "couldn't agree more",
  "you're definitely not alone in this", "this resonates a lot", "100% relate", "felt this in my soul",
  "not me reading this and nodding the whole time", "this is literally my life right now",
];
const AGREE_ELABORATIONS = [
  "went through almost the exact same thing last semester", "genuinely thought i was the only one",
  "glad someone finally said it", "been trying to explain this to people for weeks",
  "this needed to be said honestly", "im in the same boat and it's exhausting",
];

const ADVICE_OPENERS = ["What worked for me was", "One thing that helped:", "My advice would be to", "Honestly just try", "In my experience,", "If it helps,", "Not to sound like a broken record but"];
const ADVICE_CORE = [
  "talking to your advisor directly instead of waiting it out",
  "blocking out specific hours instead of trying to wing it",
  "asking upperclassmen who've been through it already",
  "not comparing your timeline to everyone else's",
  "just emailing and following up once, politely",
  "starting way earlier than feels necessary",
  "taking a step back for a day before deciding anything",
  "finding one person going through the same thing and checking in regularly",
  "writing it all down before you talk to anyone about it",
  "giving yourself permission to not have it figured out yet",
];
const ADVICE_HEDGES = ["at least that's my take.", "worked for me, might not for you though.", "no guarantees but worth trying.", "your mileage may vary obviously."];

const QUESTIONS = [
  "How did you end up handling it?", "Did it get better over time?", "What ended up working for you?",
  "Is this a first-year thing or does it keep happening?", "Have you brought it up with anyone yet?",
  "Wait how long has this been going on?", "Did you try talking to anyone about it first?",
  "How are you holding up with it now?", "Is it just you or is everyone dealing with this?",
  "Did anyone actually help you figure it out?", "What made you finally post about it?",
  "Has it happened more than once?", "Do you think it'll get easier next semester?",
  "Are you doing okay with all this?", "What would you even tell someone else going through it?",
  "Did you already try the obvious stuff?", "Is there a specific thing that set this off?",
  "How long did it take you to notice the pattern?", "Did talking about it here actually help at all?",
  "Would you even do anything differently looking back?",
];
const QUESTION_LEAD_INS = [
  "genuinely curious —", "wait,", "ok but", "not to pry but", "random question —", "",
];

const REACTIONS_LOW_EFFORT = [
  "lol same", "real", "fr fr", "this", "felt this", "big mood", "not this again lol",
  "ok this is a callout", "the way i felt this in my chest", "😭😭 same", "💀 too real",
  "no bc same", "this you?", "wait this is literally me", "ok why is this so accurate",
  "screaming", "not me relating to this way too hard", "this ate", "say less",
  "the accuracy is unreal", "im deceased", "no bc why is this so real",
  "ok i felt that", "yeah this checks out", "couldnt have said it better",
];

const DISMISSIVE = [
  "ok but is this really that deep", "not to be that person but this happens to literally everyone",
  "yall really post about anything huh", "this is kind of a non issue ngl",
  "genuinely dont think this is as big a deal as ur making it", "eh, seen worse",
  "this is just normal college stuff tbh, not sure why its a whole post",
  "kind of a reach but ok", "not everything needs a whole post lol",
];

const HOSTILE_ARGUE_OPENERS = [
  "gonna be real, this take is kind of bad", "hard disagree, and its not close",
  "found the person who's never actually dealt with this", "yeah no, this isnt it",
  "this aint it chief", "respectfully this makes no sense",
  "not sure who told you this but they were wrong", "this is such a reach honestly",
  "this take is actually embarrassing", "did you think about this for more than five seconds",
  "imagine being this confidently wrong", "you really typed this out and hit post huh",
  "this is the kind of take that ages like milk", "not reading all that, youre wrong though",
  "cope harder honestly", "this aint it and you know it",
];
const HOSTILE_ARGUE_FOLLOWUPS = [
  "you're kind of proving my point without realizing it", "this just isnt how it actually works though",
  "i mean this respectfully but you're wrong here", "ok but did you even think this through",
  "this is a hot take and not in a good way", "genuinely dont know where this take came from",
  "you sound like you've never had to actually deal with this", "found the person who peaked in high school",
  "the fact that you think this is a hot take is the real issue", "imagine typing this with your whole chest",
  "this is genuinely one of the worst takes ive seen on here", "somebody clearly needed the attention today",
  "the confidence here is not backed up by anything youve said",
];

export function buildComment(rng: () => number, voice: VoiceArchetype, isReply: boolean): string {
  // Weighted stance roll — replies skew more contrarian, top-level comments skew more supportive.
  const roll = rng();
  const weights = isReply
    ? [["agree", 0.15], ["advice", 0.15], ["curious", 0.1], ["reaction", 0.1], ["dismissive", 0.15], ["hostile", 0.35]] as const
    : [["agree", 0.28], ["advice", 0.2], ["curious", 0.14], ["reaction", 0.16], ["dismissive", 0.13], ["hostile", 0.09]] as const;
  let cumulative = 0;
  let stance: string = weights[0][0];
  for (const [name, weight] of weights) {
    cumulative += weight;
    if (roll < cumulative) { stance = name; break; }
  }

  let text: string;
  let mood: CommentMood = "neutral";

  switch (stance) {
    case "agree": {
      const parts = [pick(rng, AGREE_REACTIONS)];
      if (chance(rng, 0.5)) parts.push(pick(rng, AGREE_ELABORATIONS));
      if (voice.verbosity !== "terse" && chance(rng, 0.4)) parts.push(pick(rng, QUESTIONS));
      text = terminate(parts.join(". "));
      mood = "supportive";
      break;
    }
    case "advice": {
      const parts = [`${pick(rng, ADVICE_OPENERS)} ${pick(rng, ADVICE_CORE)}.`];
      if (chance(rng, 0.4)) parts.push(pick(rng, ADVICE_HEDGES));
      text = parts.join(" ");
      mood = "supportive";
      break;
    }
    case "curious": {
      const leadIn = pick(rng, QUESTION_LEAD_INS);
      const parts = [leadIn ? `${leadIn} ${pick(rng, QUESTIONS)}` : pick(rng, QUESTIONS)];
      if (chance(rng, 0.35)) parts.push(pick(rng, AGREE_REACTIONS) + ".");
      text = parts.join(" ");
      mood = "curious";
      break;
    }
    case "reaction": {
      text = pick(rng, REACTIONS_LOW_EFFORT);
      mood = "neutral";
      break;
    }
    case "dismissive": {
      const parts = [pick(rng, DISMISSIVE)];
      if (chance(rng, 0.3)) parts.push(pick(rng, ADVICE_HEDGES));
      text = terminate(parts.join(", "));
      mood = "argumentative";
      break;
    }
    default: {
      const parts = [pick(rng, HOSTILE_ARGUE_OPENERS) + "."];
      if (chance(rng, 0.6)) parts.push(pick(rng, HOSTILE_ARGUE_FOLLOWUPS) + ".");
      text = parts.join(" ");
      mood = "argumentative";
    }
  }

  return applyVoice(rng, voice, text, mood);
}

/**
 * A short escalating disagreement thread: a contrarian/dismissive root comment, a pushback
 * reply, and sometimes a third person piling on either side. Returns items in insertion
 * order with parentIndex pointing at an earlier item in the same array (null = top-level),
 * so a caller can create the root row first and thread the rest off its real DB id.
 */
export function buildArgumentThread(
  rng: () => number,
  voices: VoiceArchetype[]
): { body: string; parentIndex: number | null }[] {
  const rootStance = chance(rng, 0.5) ? DISMISSIVE : HOSTILE_ARGUE_OPENERS;
  const root = applyVoice(rng, voices[0], pick(rng, rootStance) + ".", "argumentative");
  const pushback = applyVoice(
    rng,
    voices[1 % voices.length],
    `${pick(rng, HOSTILE_ARGUE_OPENERS)}. ${pick(rng, HOSTILE_ARGUE_FOLLOWUPS)}.`,
    "argumentative"
  );
  const thread: { body: string; parentIndex: number | null }[] = [
    { body: root, parentIndex: null },
    { body: pushback, parentIndex: 0 },
  ];
  if (chance(rng, 0.5)) {
    const thirdVoice = voices[2 % voices.length];
    const pilesOnOriginal = chance(rng, 0.5);
    const body = pilesOnOriginal
      ? applyVoice(rng, thirdVoice, `${pick(rng, DISMISSIVE)}, ${pick(rng, HOSTILE_ARGUE_FOLLOWUPS)}.`, "argumentative")
      : applyVoice(rng, thirdVoice, `${pick(rng, AGREE_REACTIONS)}, ${pick(rng, ADVICE_HEDGES)}`, "supportive");
    thread.push({ body, parentIndex: pilesOnOriginal ? 0 : 1 });
  }
  return thread;
}

// --- Direct messages --------------------------------------------------------

const DM_OPENERS = [
  "Hey! Saw your profile", "Hi, congrats on connecting", "Hey, quick question",
  "Hello! I noticed we're both into", "Hi there, hope this isn't random but",
];
const DM_BODIES = [
  "would love to hear how you approached your applications.",
  "do you have any advice for someone earlier in the process?",
  "are you free for a quick call sometime this week?",
  "thanks for accepting, excited to swap notes.",
  "how's the semester treating you so far?",
  "I'm working on something similar, mind if I ask a few questions?",
];

export function buildDm(rng: () => number, voice: VoiceArchetype): string {
  return applyVoice(rng, voice, `${pick(rng, DM_OPENERS)} — ${pick(rng, DM_BODIES)}`);
}

// --- Reviews -----------------------------------------------------------------

const REVIEW_POSITIVE = [
  "Really helpful session, gave me concrete next steps instead of vague advice.",
  "Patient and clearly knows the process well. Would book again.",
  "Helped me completely rethink my essay approach in one call.",
  "Answered every question I had, even the ones I felt silly asking.",
  "Direct and honest feedback, exactly what I needed.",
];
const REVIEW_MIXED = [
  "Good advice overall, session ran a bit short though.",
  "Solid session but felt a little generic in places.",
  "Helpful but I wish we'd gone deeper on my specific situation.",
];

export function buildReview(rng: () => number, rating: number): string {
  return rating >= 4 ? pick(rng, REVIEW_POSITIVE) : pick(rng, REVIEW_MIXED);
}

// --- Channel naming ----------------------------------------------------------

export function buildChannelName(rng: () => number, base: string, suffix: string | null): string {
  return suffix ? `${base} ${suffix}` : base;
}

export function slugifyChannel(name: string, dedupeSuffix?: number): string {
  const base = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return dedupeSuffix ? `${base}-${dedupeSuffix}` : base;
}

// --- University-channel posts: alumni voice ------------------------------------

const ALUMNI_OPENERS = [
  "Graduated from {uni} a few years back and", "Miss {uni} some days, ngl —",
  "Random {uni} nostalgia post:", "Since a couple people asked in DMs —",
  "PSA for anyone starting at {uni} soon:", "Looking back on my time at {uni},",
  "Alum here.", "{uni} grad checking in —", "Was just reminiscing about {uni} and",
  "Someone asked me about {uni} today and it got me thinking —", "Real talk from a {uni} alum:",
];
const ALUMNI_TOPICS = [
  "the workload freshman year almost broke me but it gets so much more manageable",
  "picking a major was way less permanent than it felt at the time",
  "office hours were the single most underused resource on campus",
  "the friendships mattered more than any single class in the end",
  "I wish I'd taken more risks with electives outside my major",
  "the career center was more useful than I gave it credit for at the time",
  "imposter syndrome was real freshman year but basically everyone felt it",
  "the research opportunities were there if you just asked",
  "I'd tell my freshman self to worry less about the GPA and more about actually learning",
  "the alumni network has genuinely opened doors years later",
  "the food discourse never stopped, still hear about it from current students",
  "the winters were rougher than any brochure prepared me for",
];
const ALUMNI_OFFERS = [
  "Happy to answer questions if anyone's applying or just got in.",
  "AMA about the program, campus, or what comes after — happy to help.",
  "If anyone wants an honest read on the school, feel free to ask.",
  "Always happy to talk to prospective students, just reach out.",
  "Let me know if you want the unfiltered version of what it's actually like there.",
];

export function buildAlumniPost(rng: () => number, voice: VoiceArchetype, uni: string, major: string): { title: string; body: string } {
  const opener = pick(rng, ALUMNI_OPENERS).replace("{uni}", uni);
  const topic = pick(rng, ALUMNI_TOPICS);
  const title = casualizeTitle(rng, voice, `${opener} ${topic}`.slice(0, 180));
  const sentences = [applyVoice(rng, voice, `${opener} ${topic}.`)];
  if (voice.verbosity !== "terse") {
    sentences.push(applyVoice(rng, voice, `Studied ${major} there and it shaped a lot of how I think about my field now.`));
  }
  sentences.push(applyVoice(rng, voice, pick(rng, ALUMNI_OFFERS)));
  return { title, body: sentences.join(" ") };
}

// --- University-channel posts: applicant voice ----------------------------------

const APPLICANT_OPENERS = [
  "Applying to {uni} this cycle and", "Does anyone have insight into {uni}'s",
  "Freaking out about my {uni} supplement —", "Chances thread: {uni} with my stats, be honest —",
  "Anyone else waiting on {uni} decisions right now?", "Genuine question about {uni}:",
  "Just submitted my {uni} application and", "{uni} is my top choice and",
  "Trying to decide if I should apply ED to {uni} —", "Can anyone who goes to {uni} speak to",
  "Ok {uni} people, real question —", "Slightly panicking about {uni} rn —",
];
const APPLICANT_TOPICS = [
  "the supplement essay prompt this year, it's oddly specific",
  "the admit rate feels impossible to plan around",
  "whether the acceptance rate for my intended major is actually lower than the general one",
  "how much demonstrated interest actually factors in",
  "the interview process, since I can't find much about it online",
  "whether it's worth visiting campus before deciding",
  "how competitive the specific program I want is",
  "financial aid and whether it's realistic for international applicants",
  "the vibe of the school beyond just rankings",
  "whether class rank matters as much as everyone says",
  "how much legacy actually matters there",
  "whether it's worth it to email the admissions office directly",
];
const APPLICANT_CLOSERS = [
  "Any insight from current students or alumni would mean a lot.",
  "Trying not to spiral but the waiting is rough.",
  "Would love to hear from anyone who's actually been through this.",
  "No sympathy needed, just want real answers if anyone has them.",
  "Appreciate anyone who takes the time to respond.",
  "Not trying to be that person but I need to know.",
];

export function buildApplicantPost(rng: () => number, voice: VoiceArchetype, uni: string): { title: string; body: string } {
  const opener = pick(rng, APPLICANT_OPENERS).replace("{uni}", uni);
  const topic = pick(rng, APPLICANT_TOPICS);
  const title = casualizeTitle(rng, voice, `${opener} ${topic}`.slice(0, 180));
  const sentences = [applyVoice(rng, voice, `${opener} ${topic}.`)];
  if (voice.verbosity !== "terse") {
    sentences.push(applyVoice(rng, voice, `${uni} is one of my top choices so this feels like a big deal.`));
  }
  sentences.push(applyVoice(rng, voice, pick(rng, APPLICANT_CLOSERS)));
  return { title, body: sentences.join(" ") };
}

// --- Alumni <-> applicant comment exchange ---------------------------------------

const ALUMNI_REPLY_TO_APPLICANT = [
  "Current/former student here — happy to give you the honest answer:",
  "I went through this exact thing, feel free to DM me too, but short version:",
  "As an alum, I'd say", "Can speak to this since I went there —",
];
const ALUMNI_REPLY_CORE = [
  "it's more manageable than it looks from the outside, just start early",
  "the stats you see online are averages, context matters more than people think",
  "the program is legit but it's what you make of it, not the name",
  "demonstrated interest mattered less for me than people online claim",
  "the interview is low-stakes, they're mostly just seeing if you're a real person",
  "financial aid was more generous than I expected going in",
  "honestly the rankings discourse online is way more dramatic than the actual experience",
];
const APPLICANT_REPLY_COMMISERATE = [
  "Same boat, the waiting is brutal.", "Following this because I have the exact same question.",
  "Also applying here, good luck to both of us.", "This is exactly what I needed to see today, thank you.",
  "The anxiety is so real, glad I'm not alone in this.",
];

export function buildAlumniReply(rng: () => number, voice: VoiceArchetype): string {
  return applyVoice(rng, voice, `${pick(rng, ALUMNI_REPLY_TO_APPLICANT)} ${pick(rng, ALUMNI_REPLY_CORE)}.`, "supportive");
}
export function buildApplicantReply(rng: () => number, voice: VoiceArchetype): string {
  return applyVoice(rng, voice, pick(rng, APPLICANT_REPLY_COMMISERATE), "supportive");
}

// --- "Applying to X" pre-decision post (earlier in the narrative arc) -------------

const PRE_DECISION_OPENERS = [
  "Submitted my application to {uni} and now the wait begins",
  "Just hit submit on {uni} — no more editing the essay at 2am",
  "{uni} application is officially in", "Sent off my {uni} app today",
  "Down to just waiting on {uni} now, everything else is submitted",
  "{uni} app is in, send help",
];
const PRE_DECISION_CLOSERS = [
  "trying not to check the portal every five minutes but failing",
  "if anyone else is waiting on this one lmk, would be nice to not do this alone",
  "genuinely dont know what im going to do with myself until decisions come out",
  "already rewatching my supplement in my head wondering if i said too much",
  "at peace with it now, whatever happens happens (this is a lie i am not at peace)",
];

export function buildPreDecisionPost(rng: () => number, voice: VoiceArchetype, uni: string): { title: string; body: string } {
  const opener = pick(rng, PRE_DECISION_OPENERS).replace("{uni}", uni);
  const closer = pick(rng, PRE_DECISION_CLOSERS);
  const title = casualizeTitle(rng, voice, opener);
  const body = applyVoice(rng, voice, `${opener}. ${closer}.`, "curious");
  return { title, body };
}

// --- Decision-day posts: "I got into X" ----------------------------------------

const ACCEPT_OPENERS = [
  "I GOT INTO {uni}", "im in.", "{uni} said yes", "cant believe im typing this but i got into {uni}",
  "checked the portal and im officially going to {uni}", "{uni} class of 2030 lets go",
  "IM SCREAMING {uni} accepted me", "well it happened, {uni} said yes",
];
const ACCEPT_BODY = [
  "still shaking, refreshed the portal like fifty times today",
  "cried in the middle of class ngl, worth it",
  "months of waiting and it was worth every second",
  "called my parents before i even finished reading the letter",
  "genuinely didnt think this was going to happen",
  "screamed so loud my roommate thought something was wrong",
  "still processing this honestly, feels unreal",
];
export function buildDecisionPost(rng: () => number, voice: VoiceArchetype, uni: string, outcome: DecisionOutcome): { title: string; body: string } {
  const pools = outcome === "ACCEPTED"
    ? { openers: ACCEPT_OPENERS, body: ACCEPT_BODY, mood: "celebratory" as CommentMood }
    : outcome === "WAITLISTED"
      ? { openers: WAITLIST_OPENERS, body: WAITLIST_BODY, mood: "consoling" as CommentMood }
      : { openers: REJECT_OPENERS, body: REJECT_BODY, mood: "consoling" as CommentMood };
  const opener = pick(rng, pools.openers).replace("{uni}", uni);
  const bodyCore = pick(rng, pools.body);
  const title = casualizeTitle(rng, voice, opener);
  const body = applyVoice(rng, voice, `${opener}. ${bodyCore}.`, pools.mood);
  return { title, body };
}
const WAITLIST_OPENERS = [
  "{uni} waitlisted me", "got waitlisted at {uni}, not the answer i wanted but not a no either",
  "{uni} update: im on the waitlist", "well {uni} said maybe", "{uni} decision: waitlist, so thats a thing now",
];
const WAITLIST_BODY = [
  "trying to stay hopeful but also trying to move on and commit somewhere else",
  "does anyone know how often waitlist spots actually open up",
  "not the news i wanted but at least its not a rejection",
  "writing the letter of continued interest tonight",
  "in this weird limbo where i dont know what to plan for",
];
const REJECT_OPENERS = [
  "{uni} said no", "well thats a rejection from {uni}", "{uni} decision is in and it wasnt what i hoped",
  "didnt get into {uni}, gonna be sad about it for a day and then move on", "{uni} rejected me, so that happened",
];
const REJECT_BODY = [
  "stings but honestly there are other schools that will be just as good for me",
  "not gonna pretend this doesnt hurt but im gonna be okay",
  "onto the next one i guess, this wasnt the only option",
  "thanks to everyone in this channel who helped me through the process either way",
  "gonna let myself be sad about it today and figure out the rest tomorrow",
];

export type DecisionOutcome = "ACCEPTED" | "WAITLISTED" | "REJECTED";

// --- Decision-post comments: real reaction variety, not just congratulations ---------
//
// Real decision-post comment sections have genuine congrats, but also curiosity, jealousy,
// gatekeeping/prestige snark, blunt "this is basically a no" realism, and people who are just
// dismissive about the whole thing. Each outcome below rolls a weighted stance and composes
// from independent fragment pools so exact-duplicate comments become rare even at scale.

const ACCEPT_HYPE = ["LETS GOOOO congrats", "congrats!! all that work paid off", "yesss congratulations, see you on campus", "AHHH CONGRATS", "no way, congrats!!"];
const ACCEPT_WARM = ["so happy for you, you earned this", "knew you were gonna get in", "amazing news, so proud of you", "this made my day, congrats", "genuinely so happy reading this"];
const ACCEPT_QUESTIONS = ["did u commit yet", "ed or rd for this one", "are u gonna visit before deciding", "what made u pick this one", "did u end up getting aid"];
const ACCEPT_JEALOUS = ["omg congrats... not gonna lie kinda jealous but happy for u fr", "congrats, trying not to be salty rn but congrats fr", "so happy for u, also wanna cry a little for myself lol"];
const ACCEPT_SNARK = ["ok but was it need blind admission or", "not to be that person but was this legacy", "congrats but is the debt actually worth it long term", "{uni} is kind of overrated ngl but congrats"];

const WAITLIST_SUPPORT = ["waitlist isnt a no, sending good vibes", "hoping it turns into a yes for you", "rooting for you, keep us posted", "still holding out hope for you on this one"];
const WAITLIST_PRACTICAL = ["did u send a letter of continued interest yet", "how many people do they even take off the waitlist normally", "the letter of continued interest actually does help sometimes, worth a shot"];
const WAITLIST_BLUNT = ["ngl waitlist is basically a soft no, dont get ur hopes up too much", "waitlists are mostly just schools protecting their yield stats imo", "historically not many schools take a lot off the waitlist so"];
const WAITLIST_INDIFFERENT = ["oof, rip", "thats rough honestly", "well thats annoying", "limbo is the worst place to be ngl"];

const REJECT_CONSOLE = [
  "im so sorry, their loss honestly", "sending you a hug, youre going to end up somewhere great",
  "one school doesnt define you, proud of you for putting yourself out there",
  "rejection sucks but you handled it with a lot of grace", "genuinely feel for you, this one stings",
  "so sorry, you deserved better than a form letter", "sending you all the good energy right now",
  "hate that this happened to you, you worked so hard for this",
];
const REJECT_BLUNT = [
  "ngl admissions this year was brutal for literally everyone, not just you",
  "the acceptance rates this cycle were genuinely insane, dont take it personally",
  "so many qualified people got rejected everywhere this year",
  "this cycle was rough across the board, i promise its not a reflection on you",
  "the numbers this year were just brutal, everyone i know got at least one rejection",
];
const REJECT_NEXT = [
  "onto the next one, this wasnt the only option", "you're gonna end up exactly where youre supposed to be",
  "seriously this is not the end of the story for you", "this closes one door but there are so many more open",
  "give it a week and youll feel better about the other options, promise",
];
const REJECT_COLD = ["its just a ranking, dont let it get to u too much", "should have applied ed honestly, rd is brutal everywhere", "one rejection doesnt really mean that much in the long run tbh"];
const REJECT_SOLIDARITY = ["same happened to me, we ball", "got rejected too, misery loves company i guess", "welcome to the club unfortunately, im right there with you"];

// --- Genuine question posts: designed to draw real answers, including from current students ---

const QUESTION_TOPICS = [
  "is doing a masters right after undergrad actually worth it or just delaying the real world",
  "why does everyone act like state schools cant compete with private schools",
  "is greek life actually worth the money or just paying for friends",
  "do professors actually read the ratemyprofessor reviews or do they just not care",
  "is unpaid research experience actually worth it for grad school apps",
  "why is nobody talking about how much 'free' financial aid still leaves you paying",
  "is double majoring actually impressive to employers or just extra stress for nothing",
  "current students — is the honors college actually worth the extra work",
  "does anyone actually end up using their college major after graduating",
  "is study abroad actually life changing or just an expensive vacation",
  "why does everyone gatekeep which internships are 'worth it'",
  "is it just me or did the whole college ranking obsession get out of hand",
  "do employers actually care what school you went to after your first job",
  "is a gap year before college actually a good idea or does it just make it harder to go back",
  "why is nobody honest about how lonely freshman year can be",
  "is joining every club freshman year actually helpful or just resume padding",
  "current students at big state schools — do you actually get lost in the crowd or is that overblown",
  "is taking out loans for a 'dream school' actually worth it over a cheaper option",
  "why does everyone pretend internship recruiting isnt insanely competitive now",
  "is the whole 'find your passion' advice actually realistic or just naive",
];
const QUESTION_CLOSERS = [
  "genuinely want real answers, not just the standard advice.",
  "asking because im trying to actually decide, not just curious.",
  "tired of getting the same vague answer from everyone.",
  "would love to hear from people who actually went through it.",
  "not looking for the polite answer, want the honest one.",
  "feels like nobody wants to say the real answer out loud.",
];

export function buildQuestionPost(rng: () => number, voice: VoiceArchetype, major: string): { title: string; body: string } {
  const topic = pick(rng, QUESTION_TOPICS);
  const closer = pick(rng, QUESTION_CLOSERS);
  const title = casualizeTitle(rng, voice, topic.charAt(0).toUpperCase() + topic.slice(1));
  const bodySentences = [applyVoice(rng, voice, `${topic}?`, "curious")];
  if (voice.verbosity !== "terse" && chance(rng, 0.4)) {
    bodySentences.push(applyVoice(rng, voice, `asking as a ${major} student but curious what everyone thinks.`, "curious"));
  }
  bodySentences.push(applyVoice(rng, voice, closer, "curious"));
  return { title, body: bodySentences.join(" ") };
}

// --- Current-student replies: grounded, direct, identifies itself as someone actually enrolled now ---

const CURRENT_STUDENT_OPENERS = [
  "current student here —", "im actually at {uni} right now and", "currently a student there, and honestly",
  "im living this rn so —", "as someone actually enrolled right now,", "current student, can confirm",
  "im there rn, so take this for what its worth —",
];
const CURRENT_STUDENT_TAKES = [
  "its way more nuanced than people online make it sound",
  "honestly it depends more on the person than the school",
  "its true, but not for the reasons people assume",
  "its overblown online but theres some truth to it",
  "nobody talks about this enough but yeah, its real",
  "its not as deep as this thread is making it out to be",
  "genuinely surprised more people dont bring this up",
  "can confirm its exactly like that, wish someone told me freshman year",
  "its more of a mixed bag than either side of this thread wants to admit",
];

export function buildCurrentStudentReply(rng: () => number, voice: VoiceArchetype, uni?: string): string {
  const opener = pick(rng, CURRENT_STUDENT_OPENERS).replace("{uni}", uni ?? "this school");
  const take = pick(rng, CURRENT_STUDENT_TAKES);
  return applyVoice(rng, voice, `${opener} ${take}.`, "neutral");
}

// --- Hot-take posts: inflammatory-but-not-hateful opinions designed to start real arguments ---

const HOT_TAKE_OPENERS = [
  "Unpopular opinion:", "Hot take:", "Im gonna get hate for this but", "Controversial but true:",
  "Say what you want but", "This might be a hot take but", "No one wants to hear this but",
];
const HOT_TAKE_CLAIMS = [
  "greek life is just paying for friends and calling it tradition",
  "if your parents paid for college in full you dont get to complain about student debt",
  "legacy admissions should just be banned, theres no defending it",
  "unpaid internships shouldnt be allowed to exist in 2026",
  "online degrees are just as legitimate and people gatekeeping them are insecure",
  "gen ed requirements are a waste of tuition money for most majors",
  "if you needed a study abroad semester to 'find yourself' you werent ready for college",
  "professors who take a week to reply to emails shouldnt be allowed to complain about deadlines",
  "the whole 'ivy league or bust' mentality is genuinely embarrassing at this point",
  "networking is just nepotism with better pr",
  "most college rankings are basically paid advertising at this point",
  "if you can afford to not work during college you have no idea what real stress is",
  "half these 'prestigious' clubs are just resume padding with extra steps",
  "grad school right after undergrad is usually just avoiding the real world",
  "state schools prepare you better for real jobs than half these private schools do",
];

export function buildHotTakePost(rng: () => number, voice: VoiceArchetype): { title: string; body: string } {
  const opener = pick(rng, HOT_TAKE_OPENERS);
  const claim = pick(rng, HOT_TAKE_CLAIMS);
  const titleCore = `${opener} ${claim}`;
  const title = casualizeTitle(rng, voice, titleCore.slice(0, 180));
  const bodySentences = [applyVoice(rng, voice, `${opener} ${claim}.`, "argumentative")];
  if (voice.verbosity !== "terse") {
    bodySentences.push(
      applyVoice(rng, voice, "fight me in the comments if you disagree, genuinely want to hear the other side.", "argumentative")
    );
  }
  return { title, body: bodySentences.join(" ") };
}

export function buildDecisionComment(rng: () => number, voice: VoiceArchetype, outcome: DecisionOutcome, uni?: string): string {
  const roll = rng();
  let text: string;
  let mood: CommentMood;

  if (outcome === "ACCEPTED") {
    if (roll < 0.3) { text = pick(rng, ACCEPT_HYPE); mood = "celebratory"; }
    else if (roll < 0.55) { text = pick(rng, ACCEPT_WARM); mood = "celebratory"; }
    else if (roll < 0.7) { text = `${pick(rng, ACCEPT_WARM)}, ${pick(rng, ACCEPT_QUESTIONS)}`; mood = "curious"; }
    else if (roll < 0.85) { text = pick(rng, ACCEPT_JEALOUS); mood = "neutral"; }
    else { text = pick(rng, ACCEPT_SNARK).replace("{uni}", uni ?? "this school"); mood = "argumentative"; }
  } else if (outcome === "WAITLISTED") {
    if (roll < 0.4) { text = pick(rng, WAITLIST_SUPPORT); mood = "supportive"; }
    else if (roll < 0.65) { text = pick(rng, WAITLIST_PRACTICAL); mood = "curious"; }
    else if (roll < 0.85) { text = pick(rng, WAITLIST_BLUNT); mood = "argumentative"; }
    else { text = pick(rng, WAITLIST_INDIFFERENT); mood = "neutral"; }
  } else {
    if (roll < 0.35) { text = pick(rng, REJECT_CONSOLE); mood = "consoling"; }
    else if (roll < 0.55) { text = pick(rng, REJECT_NEXT); mood = "consoling"; }
    else if (roll < 0.72) { text = pick(rng, REJECT_BLUNT); mood = "neutral"; }
    else if (roll < 0.88) { text = pick(rng, REJECT_SOLIDARITY); mood = "neutral"; }
    else { text = pick(rng, REJECT_COLD); mood = "argumentative"; }
  }

  return applyVoice(rng, voice, text, mood);
}
