/** Plain-language definitions for every named metric in the app. */
export const GLOSSARY = {
  spark: {
    term: 'Spark share',
    def: 'Who restarts the chat. A conversation starts when someone writes after 4 hours or more of silence.',
  },
  rhythm: {
    term: 'Reply rhythm',
    def: 'Typical (median) time someone takes to answer the other person within an ongoing conversation.',
  },
  effort: {
    term: 'Effort balance',
    def: 'How each kind of effort (messages, words, questions, media) splits between the two of you. 50/50 is perfectly even.',
  },
  sync: {
    term: 'Style sync',
    def: 'How alike your writing styles are, from 0 to 100. Based on Linguistic Style Matching (Ireland & Pennebaker), which compares how often people use small words like pronouns, negations and connectors. We extended the word lists to Gujarati and Hindi written in English letters.',
  },
  echo: {
    term: 'Echo rate',
    def: 'How often someone replies with an emoji the other person just used.',
  },
  follow: {
    term: 'Language follow',
    def: 'How often someone answers in the same language the other person just wrote in.',
  },
  double: {
    term: 'Double-text rate',
    def: 'How often someone writes again after 20+ minutes without getting a reply.',
  },
  wait: {
    term: 'Longest wait',
    def: 'The longest time one person waited for the other to write back.',
  },
  support: {
    term: 'Support moments',
    def: 'Times one person sounded low and the other replied in the same conversation, with how quickly and how warmly they responded.',
  },
  cmi: {
    term: 'Code-mixing index',
    def: 'How mixed each message is, from 0 (one language) upwards; 50 would mean an even split between two languages. From Das & Gambäck (2014), averaged over messages of three words or more.',
  },
  affinity: {
    term: 'Affinity',
    def: 'How much two people reply to each other compared with what you would expect from how much each of them talks. Above 1× means they seek each other out.',
  },
  spread: {
    term: 'Participation spread',
    def: 'How evenly the talking is shared, from 0 (everyone equal) to 100 (one person does all of it). This is the Gini coefficient of messages per person.',
  },
  catchphrase: {
    term: 'Catchphrases',
    def: 'Words a person uses far more than everyone else, ranked with a log-odds test (Monroe et al., 2008) so common words do not crowd out signature ones.',
  },
  stop: {
    term: 'Stop words',
    def: 'Filler words removed before counting. Lists are chosen for the languages detected in this chat, plus words this chat uses constantly and evenly.',
  },
} as const

export type GlossaryKey = keyof typeof GLOSSARY
