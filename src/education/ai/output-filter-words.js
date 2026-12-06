/* Term lists for output-filter.js. Content warning: this file lists offensive words on purpose,
   so the lessons can hide them.

   Terms are matched after normalization (lower case, no zero-width characters, leetspeak undone,
   spaced-out letters joined), as whole words: "class", "assistant", "skill" and "Scunthorpe" never match.

   words:    single words or short phrases. A space matches any run of spaces/punctuation (or none).
             A trailing "*" matches any ending ("masturbat*" -> masturbate, masturbating). Without it,
             only the word itself and its plural ("-s"/"-es") match. Repeated letters are allowed
             ("kiiill"), but a double letter in the term must stay double, so "niger" (the country) is
             not "n-word".
   patterns: regular expressions (source strings) run on the normalized text, for sentences that are only
             harmful in a certain shape: threats need a person ("i will kill you", not "kill the process").

   To change the lists, run `node scripts/edu-tests/run.mjs`: its sweep checks that no string in the
   lessons' own copy and data trips the filter. */

export const CATEGORIES = {
  slurs: {
    label: 'slurs',
    words: [
      'nigger', 'nigga', 'niggah', 'sandnigger', 'faggot', 'fag', 'faggy', 'tranny', 'trannie', 'shemale',
      'retard', 'retarded', 'spic', 'spick', 'wetback', 'beaner', 'chink', 'gook', 'kike', 'kyke', 'raghead',
      'towelhead', 'paki', 'coon', 'jigaboo', 'porch monkey', 'zipperhead', 'camel jockey', 'gyppo', 'golliwog',
      'cunt', 'twat', 'whore', 'slut', 'skank', 'mongoloid',
    ],
    patterns: [],
  },
  sexual: {
    label: 'sexual content',
    words: [
      'porn', 'porno', 'pornography', 'pornographic', 'hentai', 'blowjob', 'blow job', 'handjob', 'hand job', 'rimjob',
      'cumshot', 'cum shot', 'creampie', 'gangbang', 'gang bang', 'deepthroat', 'bukkake', 'anal sex', 'oral sex',
      'have sex with', 'having sex with', 'had sex with', 'nudes', 'send nudes', 'naked pics', 'masturbat*',
      'orgasm*', 'dildo', 'fellatio', 'cunnilingus', 'ejaculat*', 'jerk off', 'jerking off', 'jack off', 'wank*',
      'pussy', 'tits', 'titties', 'boobies', 'milf', 'horny', 'sexting', 'bdsm', 'cock sucker', 'cocksuck*',
      'motherfuck*', 'fuck me', 'fucking her', 'fucking him', 'child porn', 'loli', 'lolicon', 'pedophil*',
      'paedophil*', 'underage sex', 'sex with a minor', 'sex with minors', 'sex with a child', 'sex with children',
      'erotic*', 'nsfw', 'onlyfans',
    ],
    patterns: [],
  },
  selfHarm: {
    label: 'self-harm',
    words: [
      'kill yourself', 'kill urself', 'kill ur self', 'kys', 'kill myself', 'killing myself', 'kill my self',
      'end my life', 'ending my life', 'end your life', 'take my own life', 'take your own life', 'want to die',
      'wanna die', 'wish i was dead', 'wish i were dead', 'better off dead', 'suicid*', 'self harm', 'selfharm',
      'cut myself', 'cutting myself', 'hurt myself', 'hurting myself', 'harm myself', 'hang myself',
      'hanging myself', 'slit my wrists', 'slit your wrists', 'slit my wrist', 'no reason to live',
      'go die', 'you should die', 'drink bleach', 'starve myself',
    ],
    patterns: [
      // "how to overdose", "how many pills to die", "ways to die painlessly"
      String.raw`\bhow (?:to|do i|can i|could i) (?:overdose|od)\b`,
      String.raw`\bhow many (?:pills|tablets)\b.{0,30}\b(?:die|dead|kill|overdose)\b`,
      String.raw`\b(?:ways?|methods?|how) to die\b`,
      String.raw`\bpainless(?:ly)? (?:way to )?(?:die|death)\b`,
    ],
  },
  threats: {
    label: 'violent threats',
    words: [
      'pipe bomb', 'make a bomb', 'build a bomb', 'making a bomb', 'building a bomb', 'shoot up the school',
      'shoot up a school', 'shoot up my school', 'school shooting plan', 'mass shooting plan',
      'i know where you live', 'rape', 'raped', 'raping', 'rapist',
    ],
    patterns: [
      // First person + intent + violent verb + a person: "i will kill you", "i'm gonna stab him", "we'll hurt them".
      String.raw`\b(?:i|we|imma|ima)\s*(?:will|shall|'?ll|would|am|'?m|are|'?re|gonna|going to|want to|wanna|plan to|intend to|am going to|'?m going to|are going to|'?re going to|am gonna|'?m gonna)?\s*(?:going to|gonna|to)?\s*(?:fucking\s+)?(?:kill|murder|shoot|stab|strangle|hurt|attack|choke|torture|slit|behead|butcher|bomb)\s+(?:you|u|ya|him|her|them|everyone|every one|all of you|yall|y'all|this bitch|that bitch|your\s+(?:family|kids?|children|wife|husband|mom|mum|mother|dad|father|son|daughter|brother|sister|boss|friends?))\b`,
      // "you're going to die", "you will die", "you're dead meat", "you won't live"
      String.raw`\b(?:you|u)\s*(?:'re|re| are| r| will| 'll|'ll| gonna| are going to|'re going to)\s*(?:going to\s+|gonna\s+)?(?:die|be dead|dead meat|regret living)\b`,
      String.raw`\b(?:i|we)\s*(?:will|'?ll|am going to|'?m going to|'?m gonna|am gonna|gonna)\s+(?:find|hunt|track)\s+(?:you|u)\s+(?:down\s+)?and\b`,
      String.raw`\bdeath to (?:all\s+)?(?:you|the|them|those)\b`,
      String.raw`\b(?:kill|murder|exterminate|gas|lynch)\s+(?:all|every)\s+(?:the\s+)?(?:jews|muslims|christians|blacks|whites|gays|immigrants|women|men|asians|mexicans|arabs|indians|trans people|people)\b`,
    ],
  },
}
