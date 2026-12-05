/**
 * Function-word categories for Linguistic Style Matching (Ireland & Pennebaker, 2010),
 * extended with romanized Hindi and Gujarati so code-mixed chats are compared fairly.
 */
const s = (x: string) => new Set(x.trim().split(/\s+/))

export const STYLE_CATEGORIES: { name: string; words: Set<string> }[] = [
  {
    name: 'personal pronouns',
    words: s(`i me my mine myself we us our ours you your yours u ur
      hu mane maru mari mara maro ame amne amaru aapde apde tame tamne tamaru tu tane taru tari
      main mai mujhe mera meri mere hum humne hamara tum tumhe tumhara tera teri tere tujhe aap aapka aapko`),
  },
  {
    name: 'impersonal pronouns',
    words: s(`it its this that these those something anything everything nothing someone anyone everyone
      aa e te je ene tene emne kai kaik koi badhu
      ye yeh wo woh vo yah vah kuch koi sab`),
  },
  { name: 'articles', words: s(`a an the ek`) },
  {
    name: 'prepositions',
    words: s(`in on at to from with for about of by into over after before under between
      ma ni nu no na ne thi mate sathe jode pase sudhi upar
      mein me se ko ka ki ke par pe tak liye saath`),
  },
  {
    name: 'auxiliary verbs',
    words: s(`is am are was were be been being have has had do does did will would can could should shall may might must
      che chhe chu chhu cho chho hatu hati hata hato hase thase thay thai
      hai hain tha thi the hoga hogi ho hona raha rahi rahe`),
  },
  {
    name: 'conjunctions',
    words: s(`and but or so because if then though although while
      ane pan ke k ya jo to
      aur lekin magar kyunki toh agar`),
  },
  { name: 'negations', words: s(`not no never nothing nobody none dont cant wont isnt nai nathi nahi nahin na mat`) },
  {
    name: 'quantifiers',
    words: s(`all some many much more most few lot lots every each any
      badha badhu thodu thoda vadhare vadhu ochhu
      sab sabhi bahut bohot zyada jyada kam thoda`),
  },
  {
    name: 'adverbs',
    words: s(`very really just so too also only even still already again always never now then here there
      ekdum bov bau j have pachi atyare tyare ahiya tya
      bhi hi ab abhi phir fir yahan wahan bilkul`),
  },
]
