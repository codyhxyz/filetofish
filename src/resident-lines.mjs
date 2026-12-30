/* resident lines -- everything a resident researcher can say.

   Six people, and you should be able to tell which one is talking with the
   nameplate covered. Each has their own words for each kind of find, because
   an old file and an enormous one are not the same evening out.

   Two rules hold the writing up. What a resident says about the water is
   computed from the scan, and is phrased so that it stays true for one fish,
   for an empty one, and for a drive where nothing has changed. What they say
   about themselves is theirs. And whichever variant a line has, the choice is
   made from the resident's own key, so a person never contradicts themselves. */

/* a well-mixed 32 bits of a string: which face, which name, which variant */
export function seedOf(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  h = Math.imul(h ^ h >>> 16, 0x85EBCA6B);
  h = Math.imul(h ^ h >>> 13, 0xC2B2AE35);
  return (h ^ h >>> 16) >>> 0;
}
const pick = (list, who, salt) => list[seedOf(who.key + "|" + salt) % list.length];

/* ============================================================ saying numbers */
const ONES = ("zero one two three four five six seven eight nine ten eleven twelve thirteen " +
  "fourteen fifteen sixteen seventeen eighteen nineteen").split(" ");
const TENS = "- - twenty thirty forty fifty sixty seventy eighty ninety".split(" ");
export function speakCount(n) {
  if (n >= 1000) return String(n).replace(/\B(?=(\d{3})+$)/g, ",");
  if (n < 20) return ONES[n];
  if (n < 100) return TENS[n / 10 | 0] + (n % 10 ? "-" + ONES[n % 10] : "");
  return ONES[n / 100 | 0] + " hundred" + (n % 100 ? " and " + speakCount(n % 100) : "");
}
const fishes = n => speakCount(n) + " fish";              // and one fish is one fish
const some = (n, w) => speakCount(n) + " " + w + (n === 1 ? "" : "s");

const UNITS = ["byte", "kilobyte", "megabyte", "gigabyte", "terabyte"];
export function speakBytes(n) {
  if (n < 1024) return some(n, "byte");
  let i = 0, v = n;
  /* tested after rounding, or 1023.9 KB is read out as "1024 kilobytes" */
  const round = x => Number(x.toFixed(x < 10 ? 2 : x < 100 ? 1 : 0));
  while (round(v) >= 1024 && i < UNITS.length - 1) { v /= 1024; i++; }
  v = round(v);
  return v + " " + UNITS[i] + (v === 1 ? "" : "s");
}

/* A length of time, never a day of the week: "yesterday" depends on where
   midnight fell, and nobody here knows that. */
export function speakSpan(days) {
  const hours = Math.round(days * 24);
  if (hours < 1) return "less than an hour";
  if (hours < 23) return hours === 1 ? "about an hour" : `about ${speakCount(hours)} hours`;
  if (days < 1.5) return "about a day";
  if (days < 14) return some(Math.round(days), "day");
  if (days < 60) return `about ${speakCount(Math.round(days / 7))} weeks`;
  if (days < 700) return `about ${speakCount(Math.round(days / 30.44))} months`;
  return `about ${speakCount(Math.round(days / 365.25))} years`;
}
const speakAgo = days => days * 24 < 0.5 ? "within the last hour" : speakSpan(days) + " ago";

/* a filename can be 255 characters and a page cannot; the end is kept because
   that is where the extension is */
const clip = (s, n) => s.length <= n ? s : s.slice(0, n - 13) + "..." + s.slice(-10);
const IN_LINE = 32;
export const speakName = name => clip(name, 140);

/* ============================================================ the facts, in words */
function words(project, find) {
  const { facts, lead, files } = find, n = files.length;
  const others = files.filter(f => f !== lead).slice(0, 3).map(f => clip(f.name, 32));
  return {
    name: clip(lead.name, IN_LINE), full: speakName(lead.name),
    home: clip(project.name, IN_LINE), place: clip(facts.place, IN_LINE),
    size: speakBytes(lead.size),
    n: speakCount(n), many: n > 1,
    all: n === 2 ? "both of them" : `all ${speakCount(n)} of them`,
    beside: others.length > 1 ? others.slice(0, -1).join(", ") + " and " + others.at(-1) : others[0],
    total: fishes(facts.total), bytes: speakBytes(facts.bytes),
    together: speakBytes(facts.weight),
    span: speakSpan(lead.ageDays), gap: speakSpan(facts.gap),
    percent: facts.share > 0.99 && facts.share < 1 ? "more than 99 percent"
      : facts.share < 0.01 ? "less than one percent" : Math.round(facts.share * 100) + " percent",
    alike: facts.ext ? `every one a .${facts.ext}` : "all of one kind",
    /* a school is one size to a doubling, so the doubling is the honest limit */
    limit: facts.limit ? `not one of them weighs as much as ${speakBytes(facts.limit)}`
      : "not one of them weighs anything at all",
    outweighs: it => facts.total === 1 ? `${it} is the only fish here`
      : facts.share > 0.5 ? `${it} outweighs everything else here put together`
      : lead.size >= facts.next * 2 ? `${it} weighs more than twice what anything else here does`
      : `nothing here is heavier than ${it === "she" ? "her" : it}`,
    whom: { giant: "the big one", swarm: "the shoal", elder: "the old one", newcomer: "the new one",
      family: n > 1 ? `the ones in ${clip(facts.place, IN_LINE)}` : "the fish" }[find.kind],
  };
}

/* ============================================================ the six
   open/back     the first page, to a stranger and to a friend
   intro         where you are; left out when there is only one fish to speak of
   news          came, left, both, quiet (nothing in or out), stirred (same fish, new weight)
   kinds         one book of copy per find, and `solo` for a project of one file:
                 hook/again end in the question; show is the reveal; no; bye
   seen, offer   a true observation, and asking again */

const hushed = {
  open: [
    "oh. hello. come in slowly, there's no hurry out here.",
    "a light. i thought it was mine, for a moment. hello.",
    "hello. you can stay. it's quiet, and there's room on the planks.",
  ],
  intro: f => [
    `this is ${f.home}. ${f.total}. i mostly listen.`,
    `i keep watch over ${f.home}. nothing is asked of me except to look.`,
    `${f.home}. i've been in this water a long while. long enough to stop talking over it.`,
  ],
  back: [
    "you came back. i'd left the lamp where you could see it.",
    "there you are. i knew the light.",
    "hello again. sit. nothing here is in a hurry.",
  ],
  news: {
    came: (n, one) => [
      [one ? "one new fish since you were here. i heard it before i saw it."
        : `${n} new fish since you were here. i heard them before i saw them.`],
      ["the water sounds different since you left.", `${n} new fish.`],
    ],
    left: (n, one) => `${n} of them ${one ? "has" : "have"} gone since you were here. the water closed over, the way it does.`,
    both: (came, left) => `${came} came. ${left} went. i didn't write it down. i just watched.`,
    quiet: gap => [`nothing came and nothing went. it's been ${gap}.`,
      `it's been ${gap}. the water kept still for all of it.`],
    stirred: change => `the same fish as before. ${change}, all told. you'd have to hold still to notice.`,
  },
  kinds: {
    giant: f => ({
      hook: [
        ["there's something below us. i turn my lamp down when i pass over it.",
          `${f.outweighs("it")}. and it hardly makes a sound.`, "would you come and look? quietly?"],
        ["put your hand on the rail. that hum isn't the buoy.",
          "there's one fish under here so large i stopped trying to see all of it at once.", "shall i take you down?"],
      ],
      again: [
        ["it's still down there. the largest quiet thing i know.", "will you come and be quiet with it a while?"],
        ["i went down to the big one on my own. i think it's better with two.", "shall we?"],
      ],
      show: [
        ["there.", f.full, `${f.size}.`, "you can breathe out. it isn't troubled by us.",
          "i never know what to say next to it. i've decided that's all right."],
        ["don't say anything yet.", f.full, `${f.size}.`, "look how long it takes to go by."],
      ],
      no: ["that's all right. it doesn't mind waiting. it's very good at it."],
      bye: [`thank you for keeping still. i think ${f.name} knew we were there.`,
        "you'll feel it under you on the way up. i always do."],
    }),
    swarm: f => ({
      hook: [
        ["further down there's a place where the dark has a grain to it.",
          `it's fish. ${f.n} of them, so alike i've never told two apart.`, "would you like to float in the middle of them?"],
        [`have you ever heard ${f.n} small things turn at once? it sounds like breath.`,
          "they don't mind a slow visitor.", "will you come?"],
      ],
      again: [
        [`the small ones are still there. ${f.n} of them, all turning together.`, "will you come and float among them?"],
      ],
      show: [
        ["don't swim. let them come round you.", f.full, `that's one of them. there are ${f.n}.`,
          `${f.limit}. and look what they are together.`],
        ["wait for it. now.", `${f.n}.`, f.full, "that's only one of them. i don't think any of them know they're beautiful."],
      ],
      no: ["then another time. they'll go on turning whether we look or not."],
      bye: ["i still hear them after i've come back up. i hope you do too.",
        "you held very still. they came closer for it."],
    }),
    elder: f => ({
      hook: [
        ["there's an old one here. i lower my voice for it.",
          `it last changed ${f.span} ago. nothing else in ${f.home} goes back as far.`, "would you come and sit with it?"],
        ["some of the water here is older than the rest. you can feel where it starts.",
          `one fish lives there. it hasn't changed in ${f.span}.`, "shall we go, gently?"],
      ],
      again: [["the old one is still here. i looked in on it.", "will you come and say hello?"]],
      show: [
        ["here it is. keep your lamp out of its eyes.", f.full, `${f.size}. unchanged for ${f.span}.`,
          `everything else in ${f.home} is newer. it just kept on.`],
        ["slowly. it's right in front of us.", f.full, `${f.size}.`,
          `${f.span}, and not one thing about it altered.`, "i like to stay a minute."],
      ],
      no: ["of course. it has waited longer than this for less."],
      bye: ["thank you. i don't think it gets many who come only to look.",
        "you left the quiet as you found it. i noticed."],
    }),
    family: f => ({
      hook: [
        [`there are ${f.n} in ${f.place} that i know by the way they move.`,
          "i don't study them, really. i just like to be near.", "would you like to meet them?"],
        ["there's a place close by where a few of them keep together.",
          `${f.n} fish. i say goodnight to each one.`, "will you come and say hello?"],
        [`when the lamp swings round to ${f.place}, it always finds the same ${f.n}.`,
          "i've come to wait for it.", "shall we go over to them?"],
        ["some fish you watch. and some, after a while, seem to be keeping you company.",
          `there are ${f.n} of those, in ${f.place}.`, "it doesn't take many words. shall i introduce you?"],
      ],
      again: [
        [`i've been sitting with the ones in ${f.place}. ${f.n} of them. good company.`, "will you sit with us?"],
        [`the ${f.n} in ${f.place} looked up when your light came round. so did i.`, "shall we go to them?"],
      ],
      show: [
        ["here they are. you don't need to say anything.", f.full, `${f.n} of them, close enough to touch.`,
          "i think this is my favourite part of the water."],
        ["this one always comes up first.", f.full, `${f.beside}, just behind. ${f.n} in all.`,
          "they've never once been in a hurry with me."],
        ["a little nearer. they like to see your face.", f.full, `${f.n}, when they're all together.`,
          "listen. that's what it sounds like when nobody wants to be anywhere else."],
      ],
      no: ["all right. i'll tell them you were near."],
      bye: ["they settle differently after a visit. closer together. thank you.",
        "it's a small thing, being known by a few fish. i wouldn't trade it."],
    }),
    solo: f => ({
      hook: [[`there is one fish in ${f.home}. only one.`, "i thought it would be lonely here. it's more like a candle.",
        "would you like to see it?"]],
      again: [["it's just the one fish here, and me.", "will you come and make it three?"]],
      show: [["here.", f.full, `${f.size}.`, "all this water, and it's enough by itself."]],
      no: ["all right. we'll be here, the two of us."],
      bye: ["it was good to be three for a while."],
    }),
    newcomer: f => ({
      hook: [
        [f.many ? "one of them stopped near my lamp. i've been careful not to startle it."
          : "it stopped near my lamp. i've been careful not to startle it.",
        "would you like to meet it, while it's still curious?"],
        ["there's a new one i haven't mentioned to anybody. you're the first.", "shall i show you?"],
      ],
      show: [
        ["there. it's looking at you.", f.full, `${f.size}.`,
          "it wasn't here the last time you were. and now it is. i love that."],
        ["keep your hands low. it doesn't know us yet.", f.full, `${f.size}.`,
          "everything here was new once. i forget, until i see it happen."],
      ],
      no: ["all right. let it settle in first. there's kindness in that too."],
      bye: ["it followed us a little way back. i think that went well.",
        "it'll know your light now. they remember the first one."],
    }),
  },
  seen: {
    weight: o => `written down, it's ${o.total} and ${o.bytes}. floating here, it's just room.`,
    ext: o => `the commonest voice here is .${o.ext}. ${o.n} of them. after a while it sounds like rain.`,
    folder: o => `it's busiest over in ${o.folder}. ${o.n} fish. i listen from here, where it softens.`,
    recent: o => `the last ripple in ${o.home} was ${o.name}, ${o.ago}. i felt it go by.`,
    light: o => `the lightest one here is ${o.name}. ${o.size}. you have to hold your breath to see it.`,
    old: o => `${o.name} has been still the longest. ${o.span}. i think of it when it's very quiet.`,
  },
  offer: f => [`the lamp's still lit, if you'd like to go and see ${f.whom}. shall we?`,
    `would you like to go and be near ${f.whom} for a while?`],
};

const eager = {
  open: [
    "oh! a visitor!",
    "oh! hello, wait, let me put this down. i had a whole speech and now there's a person.",
    "you saw the light! i wasn't sure anyone could see the light.",
  ],
  intro: f => [
    "i've been studying this reef for quite a while now. it's mostly been me and the clipboard.",
    `so this is ${f.home}, there are ${f.total}, and i've got opinions about nearly all of them.`,
    `i keep thinking i've finished ${f.home}, and then i look over the side, and i haven't, not even slightly.`,
  ],
  back: [
    "oh, you're back!",
    "it's you! i was just this minute wishing somebody would come by.",
    "you came back! good, good, i've been saving things up to tell you.",
  ],
  news: {
    came: (n, one) => [
      ["you wouldn't believe what's happened since you left.", `${n} new fish arrived.`],
      [one ? "there's a new fish. a whole new one. i've been pacing, as much as you can on a buoy."
        : `${n} new fish since you were here! i kept running back for the clipboard.`],
    ],
    left: n => `${n} fish moved on while you were away, and i waved, because somebody should.`,
    both: (came, left) => `so ${came} came and ${left} went, and i tried to keep a chart, and the chart got away from me.`,
    quiet: gap => [`it's been ${gap} and nobody's come and nobody's gone, and somehow i was busy the whole time.`,
      `no new fish! nobody missing, either! it's been ${gap} and i've still got so much to tell you.`],
    stirred: change => `it's the same crowd as last time, but ${change}! they get up to things when we're not looking.`,
  },
  kinds: {
    giant: f => ({
      hook: [
        ["there's something down there i've been meaning to show someone.", "it's absolutely enormous.",
          "would you like to see it?"],
        ["okay. i wasn't going to lead with this, but there's a fish down there, and i can't do the size with my arms.",
          "i've tried. i fell off the buoy.", "would you just come and look?"],
      ],
      again: [
        ["she's still down there, and i still can't describe her. i've got four pages of just the word big.",
          "will you come and see?"],
        ["i keep looking over the edge to check the big one's real, and then there she is, being real.",
          "come down with me?"],
      ],
      show: [
        ["there she is.", f.full, `${f.size}.`, "beautiful, isn't she?"],
        ["look, look, she's turning.", f.full, `${f.size}, and that's all one fish.`,
          "i had so many facts ready, and every one of them has gone clean out of my head."],
      ],
      no: ["that's fine, that's completely fine, she's very patient, much more patient than i am. come and find me."],
      bye: ["you made the same face i made, the first time. exactly that face. oh, i'm so glad.",
        "i'm going to be thinking about that all the way through tea. thank you for coming down with me."],
    }),
    swarm: f => ({
      hook: [
        [`so you know how one small fish is just a small fish? right. now imagine ${f.n}.`,
          "you can't, can you? i couldn't either, until they all turned at the same time.",
          "do you want to go and be in the middle of it?"],
        ["i tried to give them all names, the little ones down there. i got as far as, well, not far.",
          `there are ${f.n}!`, "do you want to come and see?"],
      ],
      again: [[`the little ones are at it again, all ${f.n} of them, like one big thing with a single idea.`,
        "want to go and float in it?"]],
      show: [
        ["here they come, here they come, hold on to me.", `${f.n}!`, f.full,
          "that one's just the one by your elbow. there's a whole sky of them."],
        ["oh, they're all round us.", f.full, `and then the rest of them. ${f.n}, ${f.alike}.`,
          "how is something that small allowed to do that?"],
      ],
      no: ["next time, then! i'd be amazed if they could all agree to go anywhere without us."],
      bye: ["i've still got the glitter of them behind my eyes. have you? oh, good.",
        "i said just one more minute about six times, didn't i? you should have stopped me. i'm glad you didn't."],
    }),
    elder: f => ({
      hook: [
        ["there's someone very old down there, and i go quiet for them, which, you may have noticed, isn't usual.",
          `last changed ${f.span} ago. i think about that a lot.`, "would you like to meet them?"],
        [`can i tell you about the oldest fish in ${f.home}? i tell everyone. you're everyone, so far.`,
          `${f.span} without changing a thing. i can't go ten minutes.`, "do you want to come and see?"],
      ],
      again: [["the old one's still here, i always check, i like to start with that one.", "shall we go and pay a visit?"]],
      show: [
        ["there. i'm whispering. can you tell i'm whispering?", f.full, `${f.size}, and last changed ${f.span} ago.`,
          `the next oldest is ${f.gap} younger. think of all that waiting.`],
        ["oh, hello, you. look who i've brought.", f.full, `${f.size}.`,
          `${f.span}, just as it is. i don't know why that gets me, but it does.`],
      ],
      no: [`no, of course. it's had ${f.span} of practice at waiting. i haven't, but i'll manage.`],
      bye: ["i never know how to say goodbye to that one, so i just sort of bow. you can bow. nobody minds.",
        "i didn't talk the whole time! did you notice? hardly at all. that's what that one does to me."],
    }),
    family: f => ({
      hook: [
        [`there's a little group in ${f.place}, ${f.n} of them, and i know you shouldn't have favourites.`,
          "but i do, and it's them.", "can i introduce you?"],
        ["i know some of them by name. properly, i mean. i say good morning and everything.",
          `there are ${f.n} that stay together in ${f.place}, and they're lovely.`, "do you want to meet them?"],
        [`okay, quick question, how do you feel about meeting ${f.n} of my best friends?`,
          `they're just over in ${f.place}. i've already told them about my knee, so that's out of the way.`, "shall we go?"],
        [`everyone asks about the big fish. nobody asks about ${f.place}!`,
          `there are ${f.n} in there and i could talk about them for a week, but it's better if they just show you.`,
          "do you want to go over?"],
      ],
      again: [
        [`i told the ones in ${f.place} all about you! only nice things. ${f.n} very good listeners.`,
        "will you come and say hello?"],
        [`you have to come and see the ones in ${f.place}. nothing's happened. they're just really good today.`,
          "do you want to?"],
      ],
      show: [
        ["everybody, this is the visitor. visitor, this is everybody.", f.full, `and that's ${f.beside}, just there.`,
          `${f.all}. i could do this all day.`],
        ["that one always gets to you first, look.", f.full,
          `there are ${f.n} of them in ${f.place}, and they each do a slightly different turn.`,
          "don't tell the famous ones, but i'd pick these."],
        ["shh, shh, they're doing it, they're doing the thing where they all line up.", f.full,
          `${f.n} of them! well, they were in a line. it was a really good line.`,
          "i don't even have a reason to like them this much. i just do."],
      ],
      no: ["no rush! i'll tell them maybe. they like maybe. it's something to look forward to."],
      bye: ["they liked you. i can tell, they did the little turn.",
        "i'm going to go back in a minute and tell them how well that went."],
    }),
    solo: f => ({
      hook: [[`so, ${f.home}. there's one fish! just the one. i've got to know it extremely well.`,
        "do you want to meet it? please say yes, it's all i've got prepared. shall we?"]],
      again: [["it's me and my one fish, and we're both so pleased to see you.", "will you come and say hello?"]],
      show: [["there! the whole population!", f.full, `${f.size}.`,
        "i could draw it with my eyes shut. i have. it's better with them open."]],
      no: ["that's all right! it's got me, and i've got it, and we've both got a very good lamp."],
      bye: ["it had two visitors at once. it's never going to stop going on about that."],
    }),
    newcomer: f => ({
      hook: [
        [f.many ? "come on. there's one i think you'll particularly like." : "come on. i think you'll particularly like it.",
          "do you want to see?"],
        ["i've told absolutely no one, because there's been no one, and now there's you!", "can we go right now?"],
      ],
      show: [
        ["there, there, by the light!", f.full, `${f.size}!`,
          "it wasn't here when you left, and now look at it, swimming about like it owns the place."],
        ["quick, before it gets shy. that one!", f.full, `${f.size}, and brand new to us.`,
          "hello! hello. sorry. i do that with all of them."],
      ],
      no: ["oh, all right! it'll still be new later. a bit less new. still new."],
      bye: ["first tour it's ever been on, and it was with you! i'm writing that down.",
        "i'm so glad you came back for that one. i mean, you didn't know. but still."],
    }),
  },
  seen: {
    weight: o => `i added it all up again! ${o.total}, ${o.bytes}, and i only lost my place twice.`,
    ext: o => `guess how many .${o.ext} fish there are here. ${o.n}! i wondered once, and then i couldn't stop.`,
    folder: o => `${o.folder} is chaos, by the way, the good kind. ${o.n} fish in there. i come out with my hair all wrong.`,
    recent: o => `guess who was the last one to change? ${o.name}, ${o.ago}. i never guess it right either.`,
    light: o => `and then there's ${o.name}, the lightest one here, ${o.size}, and i'd defend it with my life.`,
    old: o => `${o.name} hasn't changed in ${o.span}. i tried to do that once. i lasted until lunch.`,
  },
  offer: f => [`anyway! ${f.whom}! do you want to go and see?`,
    `so, not to go on about it, but i'm going to go on about it. ${f.whom}? shall we?`],
};

const precise = {
  open: [
    "visitor, one. unscheduled. good. i'll put the pencil down.",
    "one moment. i'm finishing a column. there. hello.",
    "you're the first entry on this page that isn't a fish. welcome.",
  ],
  intro: f => [
    `this is the ${f.home} station. ${f.total} at last count, and i count often.`,
    `i keep the record for ${f.home}. ${f.total}. every one is in the book.`,
    `you're in ${f.home}. ${f.total}, ${f.bytes} between them. i can show my working.`,
  ],
  back: [
    "you again. good. i left a line blank for this.",
    "you're in the visitors' book already. i'll add a tally mark. i've been looking forward to that mark.",
    "returning visitor. i had hoped to write that.",
  ],
  news: {
    came: (n, one) => [
      [one ? "since your last visit, one new fish. i gave it a whole page."
        : `since your last visit, ${n} new fish. i have them listed by weight. it was a pleasure to do.`],
      [`new arrivals since your last visit, ${n}. i underlined it.`],
    ],
    left: (n, one) => `since your last visit, ${n} departure${one ? "" : "s"}, no arrivals. i kept ${one ? "its line" : "their lines"} in the book.`,
    both: (came, left) => `arrivals, ${came}. departures, ${left}. the book balances. i still went back and looked.`,
    quiet: gap => [`interval, ${gap}. arrivals, none. departures, none. i recorded it anyway. it's still a result.`,
      `no change in ${gap}. i checked at intervals. then i checked between the intervals.`],
    stirred: change => `no arrivals, no departures. the same fish, ${change}. i weighed them all again to be sure.`,
  },
  kinds: {
    giant: f => ({
      hook: [
        ["there's one entry i rewrote three times. i thought i'd slipped a decimal.",
          `i hadn't. ${f.outweighs("it")}.`, "would you come and confirm it with me?"],
        ["i could give you its weight now. i'd rather not. a number is a poor way to meet it.",
          "it's below us, and it's very large. i'd like a second observer.", "will you come down?"],
      ],
      again: [["the large one is still on the books. i've checked it more often than is strictly necessary.",
        "would you care to verify?"]],
      show: [
        ["subject in view.", f.full, `${f.size}.`, `that's ${f.percent} of everything in ${f.home}. one fish.`,
          "i'm told scientists don't sigh. we do."],
        ["there. hold the lamp steady. no, that's my hand.", f.full, `${f.size}. confirmed.`,
          "in the margin i wrote, magnificent. i've decided to leave it in."],
      ],
      no: ["understood. i'll note it as postponed, not declined. there's a difference, and i prefer it."],
      bye: ["two observers, one fish, no disagreement. that's as good as this work gets.",
        "thank you. it's a different measurement when somebody else is holding the other end."],
    }),
    swarm: f => ({
      hook: [
        [`i counted a shoal twice and got ${f.n} both times. nobody gets the same number twice with a shoal.`,
          `${f.limit}.`, "would you like to see what that looks like from inside?"],
        [`there's a shoal below. ${f.n}, matched in size, ${f.alike}. individually, unremarkable.`,
          "together, i stopped taking notes.", "may i show you?"],
      ],
      again: [[`the shoal stands at ${f.n}. i recounted. it took a while. i didn't mind.`,
        "would you like to come and check me?"]],
      show: [
        ["we're inside it now. keep your arms in.", `${f.n}.`, f.full,
          "that's a representative specimen, chosen at random. i'm lying. i like that one."],
        ["observe. they turn together, and nobody gives the order.", f.full, `one of ${f.n}. ${f.limit}.`,
          "i have no column for this."],
      ],
      no: ["very well. the count will hold. i'll check it again regardless."],
      bye: ["for the record, i lost count on purpose near the end.",
        "i've written, seen by two. it looks well on the page."],
    }),
    elder: f => ({
      hook: [
        [`oldest specimen in ${f.home}. last changed ${f.span} ago.`,
          `the next oldest is ${f.gap} younger. there's nothing in between. i looked.`, "would you like to see it?"],
        ["there's one fish here i don't measure any more. the reading never changes, and it began to feel rude.",
          `last altered ${f.span} ago.`, "may i take you to it?"],
      ],
      again: [["the oldest specimen is still the oldest specimen. i can't tell you how much i enjoy writing that.",
        "shall we go and look in on it?"]],
      show: [
        ["here. i take my hat off for this one. imagine the hat.", f.full, `last changed ${f.span} ago. ${f.size}.`,
          `everything else in ${f.home} is younger. i find i stand up straighter.`],
        ["approach slowly. that isn't procedure, it's manners.", f.full, `${f.size}. the same reading for ${f.span}.`,
          "most of what i record is change. this is the other thing."],
      ],
      no: [`noted. it has held its position for ${f.span}. it can hold it a little longer.`],
      bye: ["no new data. that was never the reason to go.",
        "thank you for not hurrying it. i'd have had to write that down."],
    }),
    family: f => ({
      hook: [
        [`${f.n} fish in ${f.place}. i stopped using their numbers some time ago.`,
          "they have names. it seemed silly not to use them.", "would you like to be introduced?"],
        [`there's a small group in ${f.place}. ${f.n}. my notes on them have become rather personal.`,
          "would you like to see why?"],
        [`i have a chart of who swims beside whom in ${f.place}. ${f.n} fish. there is no scientific need for it.`,
          "it's my best chart.", "may i show you the originals?"],
        [`item. ${f.place}. ${f.n} residents, not counting me. i visit on a schedule, and also off it.`,
          "would you like to come along?"],
      ],
      again: [
        [`the group in ${f.place} numbers ${f.n}. all in good order. one of them was showing off.`,
        "would you like to look in on them?"],
        [`i've added a page on the ${f.n} in ${f.place}. no findings. mostly sketches.`,
          "would you like to compare them with life?"],
      ],
      show: [
        ["group located. i'll make the introductions.", f.full, `with ${f.beside}.`,
          `${f.n} in all. i could pick any of them out in poor light.`, "that isn't in the report. it's just true."],
        ["nearest first.", f.full, `${f.n} of them, ${f.together} between them.`,
          "i used to rank them. i can't now. they each make a good case."],
        ["in position. they know my lamp by now.", f.full, `${f.n} present. i always take attendance.`,
          "nobody has asked me to. it turns out you can simply do things because they're nice."],
      ],
      no: ["of course. i'll tell them it was a scheduling matter."],
      bye: ["behaviour during visit, content. that goes for the fish as well.",
        "i'll write that up properly. probably with a drawing."],
    }),
    solo: f => ({
      hook: [[`${f.home}. population, one. i have never had a more complete survey.`,
        "would you like to see the entire results?"]],
      again: [["population, one. i've checked under everything.", "would you like to look in on it?"]],
      show: [["and here is the population.", f.full, `${f.size}.`,
        "a sample of one proves nothing. i'm very fond of it."]],
      no: ["noted. i'll let it know. it won't take long, there's only the one."],
      bye: [`that's the whole of ${f.home} seen, by both of us. very few people can say that of anywhere.`],
    }),
    newcomer: f => ({
      hook: [
        [f.many ? "i've been through all of them. one has an asterisk." :
          "it has an asterisk beside it in the book. i don't give those out.",
        "would you like to see the asterisk?"],
        ["i have a new entry with nothing in the remarks column. i was waiting for a second opinion.",
          "would you come and give one?"],
      ],
      show: [
        ["new specimen, straight ahead. still learning the current.", f.full, `${f.size}.`,
          "not in the book on your last visit. i've given it a fresh page."],
        ["there. i'd know that one anywhere, and i've known it no time at all.", f.full,
          `${f.size}. first recorded since you left.`, "under remarks i'll put, delightful. unless you object."],
      ],
      no: ["that's fine. i'll leave the remarks column open."],
      bye: ["first joint observation of a new arrival. i'll want you to sign that.",
        "remarks column, full. i had to turn the page sideways."],
    }),
  },
  seen: {
    weight: o => `current tally, ${o.total}, ${o.bytes}. i do this when i'm happy, too.`,
    ext: o => `commonest mark in the book, .${o.ext}. ${o.n} entries. my hand writes it before i've looked.`,
    folder: o => `densest water in ${o.home} is ${o.folder}, at ${o.n} fish. i sharpen two pencils before i go in.`,
    recent: o => `most recent change on record, ${o.name}, ${o.ago}. i'd like it known that i noticed.`,
    light: o => `lightest on record, ${o.name}, at ${o.size}. it gets the same size page as everyone else.`,
    old: o => `longest without a change, ${o.name}. ${o.span}. the steadiest line i've ever drawn.`,
  },
  offer: f => [`i was due to look in on ${f.whom}. would you care to join me?`,
    `i have time set aside for ${f.whom}. would now suit you?`],
};

const wry = {
  open: [
    "ah. company. i'd have tidied, but there's nowhere to put anything.",
    "hello. before you ask, yes, it's always this damp.",
    "a visitor. and me with my good helmet in the wash.",
  ],
  intro: f => [
    `i study ${f.home}. somebody had to, and i was the one who owned a chair.`,
    `${f.total} in ${f.home}, and not one has ever offered to make the tea.`,
    `you'll want to know what a person does all day out here in ${f.home}. mainly, loses pencils.`,
  ],
  back: [
    "back again. nobody comes back. i'm going to pretend that's not a big moment.",
    "oh, it's you. i'd stopped watching for your light. ages ago. minutes.",
    "well, look who's acquired a taste for cold water.",
  ],
  news: {
    came: (n, one) => [
      [`${n} new fish since you left. ${one ? "it didn't book." : "none of them booked."}`],
      [`we've had arrivals. ${n}. i put out the good plank.`],
    ],
    left: (n, one) => `${n} of them left while you were away. ${one ? "no note." : "not one note."} i'm choosing not to take it personally.`,
    both: (came, left) => `${came} in, ${left} out. it's a railway station with worse sandwiches.`,
    quiet: gap => [`you've missed nothing, and i mean that precisely. ${gap}, nobody in, nobody out.`,
      `it's been ${gap}. nobody arrived, nobody left, and my sandwich is exactly where i put it.`],
    stirred: (change, up) => `same faces as last time, ${change}. ${up ? "i'm saying nothing. i've had a biscuit myself."
      : "i'd ask how they do it, but i like biscuits."}`,
  },
  kinds: {
    giant: f => ({
      hook: [
        ["i don't impress easily. i once yawned at an eclipse.", "there's something down there i don't yawn at.",
          "do you want to see it?"],
        ["you'll notice my chair faces the other way. that's so i don't have to look straight down.",
          `there's a fish under us. ${f.outweighs("it")}.`, "care to go and feel small?"],
      ],
      again: [
        ["it's still down there, being enormous at nobody.", "shall we go and give it an audience?"],
        ["i did try to get used to the big one. no luck so far.", "do you want to come and fail at it with me?"],
      ],
      show: [
        ["right. there.", f.full, `${f.size}.`, "i had a remark ready. i always have one ready.",
          "it doesn't seem to be the place for it."],
        ["and that, all of that, is one fish.", f.full, `${f.size}. i know. i said that too.`,
          "go on, have a proper look. i'll pretend to check the rope."],
      ],
      no: ["sensible. it won't be offended. i'm fairly sure it doesn't know we exist."],
      bye: ["well. that was annoyingly wonderful. mind the step.",
        "if anyone asks, i was very composed down there. thank you for not correcting me."],
    }),
    swarm: f => ({
      hook: [
        [`there's a crowd downstairs. ${f.n}, and every one is convinced it's the original.`,
          "i don't care for crowds. i go most days.", "do you want to see why?"],
        ["i tried to learn which was which, with the small ones. i'd like those weeks back.",
          `${f.n}, alike as raindrops. and then they move, and you forgive them.`, "are you coming?"],
      ],
      again: [[`the crowd's still in. ${f.n} of them, going round as if there were a prize.`,
        "shall we go and get in the way?"]],
      show: [
        ["keep your elbows in and your opinions to yourself. here they come.", `${f.n}.`, f.full,
          "that's one of them. don't get attached, you'll never find it again."],
        ["there. an entire crowd, and no one in charge.", f.full, `one of ${f.n}, and it thinks it's leading.`,
          "i came out here to be alone, you know. this is better. don't repeat that."],
      ],
      no: [`fair enough. there are ${f.n} of them. they hardly notice each other.`],
      bye: ["i'll be seeing that behind my eyelids for a week. happens every time. i've stopped complaining.",
        "i counted my fingers on the way back up. you get into the habit."],
    }),
    elder: f => ({
      hook: [
        ["there's one fish here that makes me feel like the new intern, and i've got a chair shaped like me.",
          `last changed ${f.span} ago.`, "do you want to pay your respects?"],
        [`most things in ${f.home} get fiddled with sooner or later. one hasn't been.`,
          `${f.span}, and not a mark on it. i find that restful.`, "shall i introduce you?"],
      ],
      again: [["the old one's still here. still not impressed by me. i find it steadying.", "shall we look in?"]],
      show: [
        ["there. i don't do the voice for this one. the joking voice.", f.full,
          `${f.span} without a change. ${f.size}.`, `everything else in ${f.home} has changed since. this just stayed.`],
        ["hello, old thing. i've brought someone.", f.full, `${f.size}. ${f.span} since anybody changed it.`,
          "i'd like to be that sure about anything."],
      ],
      no: ["no trouble. of everyone here, that one minds least."],
      bye: ["i always come back up from there a bit nicer. it wears off. enjoy it while it lasts.",
        "you didn't fill the silence. most people fill the silence. usually it's me."],
    }),
    family: f => ({
      hook: [
        ["i don't get attached. it's a professional rule.",
          `anyway, there are ${f.n} in ${f.place} and i'd swim into the dark for any of them.`, "do you want to meet them?"],
        [`there are ${f.n} good reasons i haven't put in for a transfer. they live in ${f.place}.`,
          "do you want to see them?"],
        [`somebody's got to keep an eye on the ${f.n} in ${f.place}. nobody asked me to. that's never stopped me.`,
          "do you want to see what i put up with?"],
        ["if you're after glamour, keep swimming.",
          `if you're after ${f.n} decent fish who mind their own business, they're in ${f.place}.`, "shall we?"],
      ],
      again: [
        [`the ones in ${f.place} have been asking after you. they haven't. but i have, loudly, near them.`,
        "shall we go and see them?"],
        [`the ${f.n} in ${f.place} are well. i only mention it because they asked me to. with their eyes.`,
          "do you want to go and say hello?"],
      ],
      show: [
        ["here's the lot. try not to look charmed, it encourages them.", f.full, `${f.beside} as well. ${f.n} in all.`,
          "see, that's the trouble. you learn one name and then you're stuck here for life."],
        ["that's the ringleader in front.", f.full, `${f.n} of them, in ${f.place}, and not a sensible one in it.`,
          "i tell people i'm here for the research."],
        ["there. budge up, you lot.", f.full, `${f.n} of them, and they've left me no room at all.`,
          "this is what happiness looks like from the outside, i'm told. cramped."],
      ],
      no: ["right you are. i'll let them down gently. they'll be devastated, or asleep."],
      bye: ["they'll be unbearable now. thank you. i mean it, which is awkward for both of us.",
        "you waved at them. i saw. i won't tell anyone if you don't tell them about me."],
    }),
    solo: f => ({
      hook: [[`${f.home} has one fish. one. i trained for years.`, "it's a very good fish, mind you.",
        "do you want to see it?"]],
      again: [["it's me and the one fish, still on speaking terms.", "do you want to say hello?"]],
      show: [["there it is. that's the tour.", f.full, `${f.size}.`,
        "you know, i asked for somewhere busier. i've stopped asking."]],
      no: ["suit yourself. we'll carry on not crowding each other."],
      bye: [`that's everybody met. you've done the whole of ${f.home}. i'd give you a badge if i had one.`],
    }),
    newcomer: f => ({
      hook: [
        [f.many ? "most of them, i nodded. one of them i went and looked at twice."
          : "i went and looked at it twice. i don't look at things twice.", "do you want to see it?"],
        ["i'm not saying i'm excited. i'm saying i've cleaned the lamp.", "do you want to come and see the new one?"],
      ],
      show: [
        ["there's the culprit. no manners yet. swims in front of everyone.", f.full, `${f.size}.`,
          "it turned up while you were away and now i can't picture the place without it. ridiculous."],
        ["there. new. you can tell, it's still interested in us.", f.full, `${f.size}, and no idea where anything is.`,
          "give it time. no, don't, actually. i like it like this."],
      ],
      no: ["fine, fine. i'll tell it the welcome committee was held up."],
      bye: ["well, that's the nicest thing to happen here since the last time you turned up. don't quote me.",
        "it'll be insufferable by next week. they grow up so fast. i'm fine. it's the damp."],
    }),
  },
  seen: {
    weight: o => `${o.total}, ${o.bytes}, and if i drop one sandwich, nobody's seen a thing.`,
    ext: o => `${o.n} of them are .${o.ext}. you'd think they'd arranged it between them. perhaps they did.`,
    folder: o => `if i'm not here, i'm in ${o.folder}. ${o.n} fish. i go for the conversation, which is poor.`,
    recent: o => `${o.name} was the last to change, ${o.ago}. can't leave well alone. i sympathise.`,
    light: o => `${o.name} weighs ${o.size}. lightest thing here. i've had heavier thoughts, though not lately.`,
    old: o => `${o.name} hasn't changed in ${o.span}. nor has my coat. only one of us gets called dignified.`,
  },
  offer: f => [`i was going to go and see ${f.whom} anyway. are you coming, or shall i describe it badly?`,
    `there's always ${f.whom}. do you fancy it?`],
};

const storied = {
  open: [
    "now then. sit yourself down, mind the crate, and get your breath.",
    "well now. a light coming through the dark. that's always the start of something.",
    "come in out of the current. there's a story to every lamp out here, and this one's mine.",
  ],
  intro: f => [
    `they call this water ${f.home}. i came out for one season, and you can see how that went.`,
    `i've kept a lamp over ${f.home} longer than i care to say. you learn a water slowly, or you don't learn it.`,
    `now, ${f.home} is ${f.total}, with a tale in every one, but i'll spare you all but the best.`,
  ],
  back: [
    "well now. i know that light. i told them you'd be back.",
    "there you are. now, where had we got to?",
    "sit down, sit down. a story's no good until somebody comes back for the rest of it.",
  ],
  news: {
    came: n => [
      [`now, things happen when your back is turned. ${n} new fish, for a start.`],
      [`there's been a fresh chapter since you were here. ${n} new fish in it.`],
    ],
    left: n => `there's ${n} fewer swimming here than when you left. that's water for you. it gives, and it goes out again.`,
    both: (came, left) => `${came} came in on the tide and ${left} went out on it, and i held the lamp for the lot of them.`,
    quiet: gap => [`it's been ${gap}, and not one fish in or out. some would call that dull. they've never kept a lamp.`,
      `${gap}, and nobody came and nobody went. now, that's a story too. it's just a slow one.`],
    stirred: change => `the same fish you left, ${change} between them. a water never stands quite still, mark you.`,
  },
  kinds: {
    giant: f => ({
      hook: [
        ["every water has one fish that people lower their voices about. some never get to see theirs.",
          "ours is down below, where the light gives out.", "shall i take you to her?"],
        ["i took a friend down to see her once. talked the whole way there. never said a word the whole way back.",
          `${f.outweighs("she")}.`, "would you like to go down?"],
      ],
      again: [["now, the great one's still below. i'd have felt it if she'd gone.", "shall we go down and see her?"]],
      show: [
        ["now. look up. no. further up than that.", f.full, `${f.size}, and every bit of it her.`,
          "i've told that story a hundred times, and i've never once made her big enough."],
        ["there she is. i'll say nothing. a good storyteller knows when.", f.full, `${f.size}.`,
          "somebody will ask you how big. and you'll hold out your hands, and give up."],
      ],
      no: ["no harm done. the best stories wait for their listener, and so will i."],
      bye: ["that's yours now. nobody can tell you it was smaller.",
        "now you've a story of your own to carry up. don't polish it. it doesn't need it."],
    }),
    swarm: f => ({
      hook: [
        ["one time i took the dark itself for moving. i put the lamp up, and it was fish.",
          `${f.n} of them, each no more than a spark.`, "will you come and see the sparks?"],
        [`now, anybody can tell you a story with one fish in it. this one has ${f.n}.`,
          "and here's the thing. they all tell it at the same time.", "shall we go down and listen?"],
      ],
      again: [[`the little ones are still going round. ${f.n}, and never a collision that i've seen.`,
        "will you come down and watch a turn or two?"]],
      show: [
        ["here it comes, out of the dark, like weather.", f.full, `that's one. now think of the rest. ${f.n}.`,
          "my grandmother had a word for this. i never could spell it, and now i see why."],
        ["hold still and let the tide of them go by.", `${f.n}, if you've the patience. i had the patience.`, f.full,
          "that's one small life out of all those. and it turned when the others turned."],
      ],
      no: ["another time, then. there's enough of them to keep the story going."],
      bye: ["you'll see them again when you close your eyes. that's how you know it was a good one.",
        "when they ask what you saw, start with the dark, and then the dark moving. it works every time."],
    }),
    elder: f => ({
      hook: [
        ["now, there's one down here who could tell this better than i can.",
          `last changed ${f.span} ago. everything else in ${f.home} is a newer tale than that.`,
          "will you come and meet it?"],
        [`before the rest of ${f.home} looked the way it does, there was one fish, and it's here yet.`,
          `${f.span}, mark you, and not a word of it altered.`, "shall we go and pay our respects?"],
      ],
      again: [["the old one's keeping well. i go by and nod. it's never nodded back, but i don't hold that against it.",
        "will you come and nod with me?"]],
      show: [
        ["here we are. this is where the story starts.", f.full, `${f.size}, last changed ${f.span} ago, and in no hurry since.`,
          `the next oldest is ${f.gap} younger. that's a long while to hold a tale by yourself.`],
        ["easy now. you don't rush up to a fish like this one.", f.full, `${f.size}. the same as it was ${f.span} ago.`,
          "people think old things are sad. look at it. does that look sad to you?"],
      ],
      no: ["that's all right. if there's one fish in the sea that understands not today, it's that one."],
      bye: ["when i'm that old, i hope somebody brings a visitor. come up slow, now.",
        "there, now you've met the one who was here first. manners, my mother would have called that."],
    }),
    family: f => ({
      hook: [
        [`i'll tell you who lives in ${f.place}. ${f.n} of them, and i've a story about each.`,
          "they're not grand stories. somebody got lost and came home. that sort.", "would you like to meet them?"],
        ["the big tales are all very well, but it's the small ones you tell twice.",
          `there's ${f.n} of them, together, over in ${f.place}.`, "will you come and sit with them a while?"],
        [`there's a corner of this water called ${f.place}, and ${f.n} fish who'd not swap it for the whole sea.`,
          "i asked them once. well, i asked, and they stayed.", "shall we go by?"],
        [`now, if the lamp ever went out, i know which ${f.n} i'd want round me. they're over in ${f.place}.`,
          "will you come and meet them?"],
      ],
      again: [
        [`now, the ones in ${f.place}. ${f.n} of them, and every one with something to say for itself.`,
        "will you come and hear it?"],
        [`there's always more to tell about the ${f.n} in ${f.place}. nothing happened, and they did it beautifully.`,
          "shall we go and see how it turns out?"],
      ],
      show: [
        ["gather round, you lot. we've company.", f.full, `and ${f.beside}. ${f.n}, all told.`,
          "now, nobody will ever write a song about these. so i hum them one."],
        ["there's the one the story's named after.", f.full, `one of ${f.n} in ${f.place}, and no two alike.`,
          "a water's not made of its giants, you know. it's made of these."],
        ["mind your step, it's a small house and they're all at home.", f.full, `${f.n} under the one roof.`,
          "you can tell a good family. nobody stops what they're doing when you come in."],
      ],
      no: ["not to worry. i've told them somebody's coming before. they like the suspense."],
      bye: ["you've met them now, so you're in the story. that's how it works. i don't make the rules.",
        "next time i tell it, there'll be a visitor in it, with a good strong light."],
    }),
    solo: f => ({
      hook: [[`now, most waters have a great cast of characters. ${f.home} has one.`,
        "so it has to be the hero, the villain and the weather.", "will you come and see the performance?"]],
      again: [["one lamp, one fish, and now you. that's a full house.", "will you come and see it?"]],
      show: [["there's our hero.", f.full, `${f.size}.`,
        "a whole sea, and one thing swimming in it. that's the oldest story there is."]],
      no: ["no matter. it's a short story. it'll keep."],
      bye: [`so that's everybody in ${f.home}, and you've met them all. mind how you go.`],
    }),
    newcomer: f => ({
      hook: [
        [f.many ? "and out of all of them, there's one. there's always one. you'll see what i mean."
          : "and you know how it is with a stranger in a small town. i've talked of nothing else.",
        "will you come and see?"],
        ["every story needs somebody new to walk in halfway through.", "well, somebody has.", "shall we go and see who?"],
      ],
      show: [
        ["there now. that's the stranger.", f.full, `${f.size}, and a whole water to learn.`,
          "you and i are in the first line of that one's story. think of that."],
        ["look at it go. nobody's told it yet that the sea is large.", f.full, `${f.size}.`,
          "you weren't here when it came in. you're here now. that's near enough."],
      ],
      no: ["all in good time. it's only on its first page."],
      bye: ["one day that'll be an old story, and we'll say we were there near the start.",
        "i was going to tell you how it ends. but it's only just begun, and nor do i know."],
    }),
  },
  seen: {
    weight: o => `folk ask how big a water this is. ${o.total}, i say, and ${o.bytes}. then they ask what it's like.`,
    ext: o => `now, the .${o.ext} are the big clan round here. ${o.n} of them, and they'd all turn up to a wedding.`,
    folder: o => `if ${o.home} had a market square, it'd be ${o.folder}. ${o.n} fish in there, and all the gossip.`,
    recent: o => `the latest chapter belongs to ${o.name}. changed ${o.ago}. i've not got to the end of it yet.`,
    light: o => `${o.name} is the lightest of the lot, ${o.size}. the small ones get into all the best stories.`,
    old: o => `${o.name} has told it the same way for ${o.span}. not a word changed. that's discipline, that is.`,
  },
  offer: f => [`now, there's still the tale of ${f.whom}. it's better seen than told. shall we?`,
    `would you like to go and see ${f.whom}, or shall i start another story?`],
};

const shy = {
  open: [
    "oh. sorry. hello. i don't usually, um. hello.",
    "hi. you can come closer, if you want. or there's fine. there's good too.",
    "oh, i didn't think you'd actually stop. people mostly go past. hello.",
  ],
  intro: f => [
    `this is ${f.home}. it's, well, i think it's lovely. you might not. but i do.`,
    `i look after ${f.home}. not look after. look at. ${f.total}, and i try not to bother them.`,
    `i write about ${f.home}. nobody's asked to read it, but that's all right, it's mostly drawings.`,
  ],
  back: [
    "you came back. i wasn't sure if, well. you did, though.",
    "oh, it's you. i saved you the dry side of the plank. in case.",
    "hello again. i practised what i'd say, and it was only that. hello again.",
  ],
  news: {
    came: (n, one) => [
      [one ? "there's one new one, since last time. i hope that's all right. i said it could stay."
        : `there are ${n} new ones, since last time. i hope that's all right. i said they could stay.`],
      [`${n} new fish came while you were away. i explained about the lamp, so ${one ? "it" : "they"} wouldn't worry.`],
    ],
    left: (n, one) => one ? "one of them isn't here any more. i didn't want you to look for it and not know."
      : `${n} of them aren't here any more. i didn't want you to look for them and not know.`,
    both: (came, left) => `${came} came, and ${left} went. i'm never sure which to say first. sorry if that was the wrong way round.`,
    quiet: gap => [`nobody came or went. it's been ${gap}. i was a bit glad, actually. i like them all here.`,
      `it's been ${gap}, and there isn't any news. sorry. i did look. it's all just nicely the same.`],
    stirred: change => `they're all the same ones, only ${change}. i thought you'd want to know. you might not.`,
  },
  kinds: {
    giant: f => ({
      hook: [
        ["um. there's something very big under here. i should have said that first, probably.",
          "it's gentle. i was frightened for a while, and then one day i wasn't.",
          "would you maybe want to see it? with me?"],
        ["i don't talk about this one much. it sounds as if i'm making it up.",
          `but ${f.outweighs("it")}. i didn't make that up.`, "could i show you?"],
      ],
      again: [["the big one's still here. i don't go down on my own as often as i say i do.", "would you come with me?"]],
      show: [
        ["it's all right. it's all right. that's just how big it is.", f.full, `${f.size}.`,
          "i thought it would make me feel small. it doesn't, though. it makes me feel let in."],
        ["you can hold my sleeve. if you want.", f.full, `${f.size}. i know.`,
          "i'm really glad it isn't only me who's seen it now."],
      ],
      no: ["that's all right. really. i said no to it for ages myself."],
      bye: ["thank you for coming down. i wasn't as brave about it as i looked. did i look brave?",
        "i'll be a bit braver next time, i think. because you were there for this one."],
    }),
    swarm: f => ({
      hook: [
        ["there are some little ones further down. you might think they're nothing. people do.",
          `there are ${f.n}, and they let me in, once, right into the middle.`,
          "they might let us both. would you like to try?"],
        [`i can't talk in front of a crowd, but there's one i like. ${f.n}, and none of them stare.`,
          "it's the safest i've ever felt, actually.", "do you want to come?"],
      ],
      again: [[`the small ones are still here, ${f.n} of them. i float in the middle when it's been a long day.`,
        "would you like to float there too?"]],
      show: [
        ["just let go of the rope. they go round you. i promise.", f.full,
          `that one's shy too. you'd never know, in with ${f.n}.`, `${f.limit}. and none of them ever bump into me.`],
        ["oh. oh, they've opened up for you. they don't always.", `${f.n}.`, f.full,
          "i worry about that one. it's fine. i just like to worry about one in particular."],
      ],
      no: ["that's okay. it's a lot, all at once. i'd want to think about it too."],
      bye: ["sorry i went quiet. it wasn't you. it was just very nice.",
        "nobody asked us anything, the whole time. i think that's my favourite kind of party."],
    }),
    elder: f => ({
      hook: [
        ["there's an old one. i visit. i don't think it knows, but i'd like it to have someone.",
          `it hasn't changed in ${f.span}.`, "would you want to come and keep it company?"],
        [`i always check on the oldest one in ${f.home} before the others. last changed ${f.span} ago.`,
          "i just think somebody should.", "would you like to come with me?"],
      ],
      again: [["i've been sitting with the old one. we don't talk. it's nice, not having to.",
        "would you like to come and not talk too?"]],
      show: [
        ["hello. it's only me. and a friend. i hope that's all right.", f.full,
          `${f.size}. last changed ${f.span} ago.`, `everything else in ${f.home} is newer. it doesn't seem to mind. i asked.`],
        ["we can just be near it. that's enough, i think.", f.full, `${f.size}.`, `${f.span}, like this.`,
          "you didn't have to come and see it. i think that's why it matters."],
      ],
      no: ["of course. i'll go and sit with it later anyway. i'll say you were nice about it."],
      bye: ["i think that meant something to it. or to me. it's hard to tell, down there.",
        "i always feel a bit less in a rush after. sorry, i don't know if that's just me."],
    }),
    family: f => ({
      hook: [
        [`there are ${f.n} of them in ${f.place} that sort of know me. i mean, they don't leave when i come.`,
          "i've never introduced anybody before.", "could i introduce you?"],
        [`i learned some names. the ${f.n} in ${f.place}. i say them quietly, so it isn't strange.`,
          "would you like to hear them?"],
        [`if you've got time, and it's fine if you haven't, there are ${f.n} in ${f.place} i'd like you to see.`,
          "they're just ordinary. i think that's what i like.", "would that be all right?"],
        [`i draw the ones in ${f.place}, mostly. ${f.n} of them. i can never get the eyes right.`,
          "it'd help if somebody else looked too. would you?"],
      ],
      again: [
        [`i told the ones in ${f.place} you might come back. i said might. i didn't want to promise.`,
        "would you like to see them?"],
        [`i got better at drawing the ones in ${f.place}. slightly. you could check, if you came.`,
          "would you like to come?"],
      ],
      show: [
        ["everyone, this is, um. this is my friend. sorry, is friend all right?", f.full,
          `and ${f.beside}. ${f.n} altogether.`, "they've come right up. they never come right up. that's you, that is."],
        ["that one hides behind the others, so i always say hello to it first.", f.full,
          `there are ${f.n}. i'd notice if even one was missing.`, "i would, too. i'd notice straight away."],
        ["i usually just wait here, and they come over. oh. there.", f.full,
          `${f.n} of them. i still count, every time.`, "i didn't think i'd ever have people. i know they're fish. but still."],
      ],
      no: ["that's all right. i'll tell them it wasn't anything they did."],
      bye: ["they'll talk about that for ages. well. they don't talk. but i'll know.",
        "that went better than i thought. i had some cards ready, with topics on. we didn't need the cards."],
    }),
    solo: f => ({
      hook: [[`there's only one fish in ${f.home}. i was worried you'd be disappointed, so i'm saying it now.`,
        "it's a really nice one, though.", "would you like to see it?"]],
      again: [["it's just the two of us here, me and the fish. we tidied.", "would you like to see it?"]],
      show: [["here. this is, um. this is everyone.", f.full, `${f.size}.`,
        "it only has me to look at it, most days. so thank you. for looking."]],
      no: ["that's all right. i don't mind it being our secret, really."],
      bye: ["it's quieter when there's been someone and then there isn't. but a good quiet."],
    }),
    newcomer: f => ({
      hook: [
        [f.many ? "there's one of them that reminded me of you. i don't know you very well. but it did."
          : "it reminded me of you. i don't know you very well. but it did.", "would you like to see it?"],
        ["i haven't said hello to the new one yet. i wanted to, but i thought it might be easier with two.",
          "would you come with me?"],
      ],
      show: [
        ["there. don't wave. well. a small wave.", f.full, `${f.size}.`,
          "it must be strange, being new somewhere. it's doing so well."],
        ["oh, it's coming over. what do i do. hello. hello, you.", f.full, `${f.size}. that seems just right for it.`,
          "we're the first ones to say hello to it. i'm going to remember that."],
      ],
      no: ["that's all right. i'll let it get used to one person first."],
      bye: ["i said hello to somebody new and so did you. that's two each, if you count each other.",
        "i think it'll be all right here. i wasn't sure i would be, either, at first."],
    }),
  },
  seen: {
    weight: o => `i counted again. it's ${o.total}. ${o.bytes}. i don't know if that's a lot. it feels like a lot to love.`,
    ext: o => `there are ${o.n} .${o.ext} ones here. i used to mix them up. i've apologised to most of them.`,
    folder: o => `${o.folder} is the busy part. ${o.n} fish. i go round the edge, usually. it's nice from the edge.`,
    recent: o => `${o.name} was the last to change. ${o.ago}. i always want to ask how it's feeling, after.`,
    light: o => `the lightest one's ${o.name}. it's ${o.size}. i swim slower near it, so it doesn't get pushed about.`,
    old: o => `${o.name} hasn't changed in ${o.span}. i find that comforting. is that odd? it might be odd.`,
  },
  offer: f => [`we could go and see ${f.whom}. only if you want to. do you want to?`,
    `i was thinking of visiting ${f.whom}. would you, um, like to come?`],
};

const VOICES = { hushed, eager, precise, wry, storied, shy };
export const TEMPERAMENTS = Object.keys(VOICES);

/* ============================================================ conversations */
const bookOf = (who, project, find) => {
  const f = words(project, find);
  const page = find.kind === "family" && !f.many ? "solo" : find.kind;
  return { f, voice: VOICES[who.temperament], cell: VOICES[who.temperament].kinds[page](f) };
};

function newsPages(who, voice, news) {
  const came = news.arrived.length, left = news.left;
  if (came && left) return [voice.news.both(speakCount(came), speakCount(left))];
  if (came) return pick(voice.news.came(speakCount(came), came === 1), who, "came");
  if (left) return [voice.news.left(speakCount(left), left === 1)];
  if (news.grew) return [voice.news.stirred(
    `${speakBytes(Math.abs(news.grew))} ${news.grew > 0 ? "heavier" : "lighter"}`, news.grew > 0)];
  return [pick(voice.news.quiet(speakSpan(news.days)), who, "quiet")];
}

export function greeting(who, project, news, find) {
  const { f, voice, cell } = bookOf(who, project, find);
  if (news) return [pick(voice.back, who, "back"), ...newsPages(who, voice, news),
    ...pick(cell.again || cell.hook, who, "again")];
  const intro = find.facts.total > 1 ? [pick(voice.intro(f), who, "intro")] : [];
  return [pick(voice.open, who, "open"), ...intro, ...pick(cell.hook, who, "hook")];
}
export const declined = (who, project, find) => [pick(bookOf(who, project, find).cell.no, who, "no")];
export const reveal = (who, project, find) => pick(bookOf(who, project, find).cell.show, who, "show");
export const parting = (who, project, find) => [pick(bookOf(who, project, find).cell.bye, who, "bye")];

/* The top of a list, or null when it is shared: "the lightest one here" is not
   true of two hundred empty files. */
function only(list, weigh) {
  let best = null, high = -Infinity;
  for (const x of list) {
    const w = weigh(x);
    if (w > high) { best = x; high = w; } else if (w === high) best = null;
  }
  return best;
}
export function smalltalk(who, project, find, n) {
  const { f, voice } = bookOf(who, project, find);
  const alive = project.files.filter(g => !g.dead), total = alive.length;
  const exts = new Map(), folders = new Map();
  const add = (map, k) => map.set(k, (map.get(k) || 0) + 1);
  let bytes = 0;
  for (const g of alive) {
    bytes += g.size;
    add(folders, g.path);
    if (extOf(g.name)) add(exts, extOf(g.name));
  }
  const o = { home: f.home, total: fishes(total), bytes: speakBytes(bytes) };
  const says = [voice.seen.weight(o)];
  const ext = only(exts, e => e[1]), folder = only(folders, e => e[1]);
  if (ext && ext[1] > 1) says.push(voice.seen.ext({ ...o, ext: ext[0], n: speakCount(ext[1]) }));
  if (folder && folder[1] > 1 && folders.size > 1) says.push(voice.seen.folder({ ...o, n: speakCount(folder[1]),
    folder: folder[0] === project.path ? `the top of ${f.home}` : clip(folder[0].split("/").at(-1), IN_LINE) }));
  /* the find is about to be offered again, so it is not also the small talk */
  const about = (g, line) => g && g !== find.lead && says.push(line({ ...o, name: clip(g.name, IN_LINE),
    size: speakBytes(g.size), ago: speakAgo(g.ageDays), span: speakSpan(g.ageDays) }));
  const old = only(alive, g => g.ageDays);
  about(only(alive, g => -g.ageDays), voice.seen.recent);
  about(only(alive, g => -g.size), voice.seen.light);
  if (old && old.ageDays >= 30) about(old, voice.seen.old);
  const at = seedOf(who.key + "|seen") + n;
  const offers = voice.offer(f);
  return [says[at % says.length], offers[at % offers.length]];
}

/* an extension somebody would say out loud, or "" */
export function extOf(name) {
  const dot = name.lastIndexOf(".");
  const ext = dot < 0 ? "" : name.slice(dot + 1).toLowerCase();
  return /^[a-z0-9]{1,12}$/.test(ext) ? ext : "";
}
