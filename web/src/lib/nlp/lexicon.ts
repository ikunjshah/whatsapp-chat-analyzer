/**
 * Word lists for English, romanized Hindi (Hinglish), romanized Gujarati (Gujlish)
 * and native-script Hindi / Gujarati.
 *
 * Used for (1) stop-word removal and (2) the lexicon baseline language
 * identifier that the trained model is evaluated against.
 */

const w = (s: string) => s.trim().split(/\s+/)

export const EN_STOP = new Set(w(`
a about above after again against all am an and any are aren't as at be because been before being below between both but by
can can't cannot could couldn't did didn't do does doesn't doing don't down during each few for from further had hadn't has
hasn't have haven't having he he'd he'll he's her here here's hers herself him himself his how how's i i'd i'll i'm i've if in
into is isn't it it's its itself let's me more most mustn't my myself no nor not of off on once only or other ought our ours
ourselves out over own same shan't she she'd she'll she's should shouldn't so some such than that that's the their theirs them
themselves then there there's these they they'd they'll they're they've this those through to too under until up very was wasn't
we we'd we'll we're we've were weren't what what's when when's where where's which while who who's whom why why's with won't
would wouldn't you you'd you'll you're you've your yours yourself yourselves
im ive id ill dont doesnt didnt cant wont isnt arent wasnt thats whats its youre theyre u ur r ya yah yeah yea yep yup yes
ok okay okk k kk oh ohh ah hmm hm um uh just also really got get gets will shall may might must would like one two
gonna wanna gotta lemme let us even still yet much many lot lots thing things something anything nothing everything
`))

export const HI_LATN_STOP = new Set(w(`
hai hain ho hoga hogi honge hona hota hoti hote tha thi the thay hu hun hoon raha rahi rahe rha rhi rhe
kya kyu kyun kyon kaise kaisa kaisi kab kahan kaha kidhar idhar udhar jab tab
na nahi nahin nhi mat
main mai mein me mujhe mujhko mera meri mere hum humne hamara hamari hamare
tu tum tune tumhe tumhara tumhari tumhare tera teri tere tujhe aap aapka aapki aapke aapko aapne aapse
woh wo vo voh ye yeh yah vah unka unki unke uska uski uske usko usne inka inki inke iska iski iske isko isne
ka ki ke ko se pe par tak liye lie wala wali wale sath saath paas
aur ya bhi toh to hi bas sirf ab abhi phir fir kuch koi kisi sab sabhi
kar karo karna karke karte karti kiya kiye ki diya diye liya liye gaya gayi gaye gya gyi
haan han ha ji accha acha achha theek thik sahi
yar yaar le de do lo dena lena bol bolo
`))

export const GU_LATN_STOP = new Set(w(`
che chhe 6e chhu chu chho cho hatu hati hata hato hasu hase hashe thay thai thayu thase thashe
nathi nai nahi na
hu tu tame ame aapde apde aapne ene tene mane tane amne tamne emne ene ane
maru mari mara maro taru tari tara taro tamaru tamari tamara aapdu aapdi apdu emnu enu eni eno ena
su shu kem kyare kya kyathi kon koi kai kaik kayu kai kaya ketlu ketla
nu ni no na ne ma thi mate sathe jode pase sudhi upar niche
ane pan to j ja ke k ej e aa te je kem ke
have pachi pachu pela pehla atyare tyare jyare tyan ahiya ahi tya
haa ha ho hm
karvu karvanu karyu kare karo karje kari kidhu kevu kevanu keje kahe
javu javanu jaish jais jaie jay jaye gayu gayo gai gaya aavu aav aavje aavse aave aavyu aavi
raheje rahe rahyu rakhje rakh rakhvu
bas bus
atle etle aetle ae avu evu evo evi aevu aj aje jo joi joie le lai lidhu de do dai didhu kav kau kahu kevu
lage laage lagi lagyu lagse padi padse padyu padu tare mare ene ena ama ema aama ena hoi hoy hoyu em ema jai
avi ave aave kre kare jase sake shake haju haji atyre naa pahela pela prn pn
baki km kmm yar yaar thi thy gyu gyo gyi gai rai rahi raha ny nu nai ny
`))

export const HI_DEVA_STOP = new Set(w(`
है हैं था थी थे हो होगा होगी होना रहा रही रहे का की के को से में पर तक लिए वाला वाली वाले साथ पास
और या भी तो ही बस अब फिर कुछ कोई सब नहीं ना मत मैं मुझे मेरा मेरी मेरे हम हमारा तुम तुम्हारा तू तेरा तेरी आप आपका
वह वो यह ये उस उसका उसकी इस इसका क्या क्यों कैसे कब कहाँ कहां जब कि जो एक कर करो करना किया गया गई हाँ हां जी
`))

export const GU_DEVA_STOP = new Set(w(`
છે છું છો હતું હતી હતા હતો હશે થાય થઈ થયું થશે નથી નહીં ના હું તું તમે અમે આપણે મને તને એને તેને અમને તમને
મારું મારી મારા મારો તારું તારી તારા તમારું તમારી આપણું શું કેમ ક્યારે ક્યાં કોણ કોઈ કંઈ કાંઈ કેટલું
નું ની નો ના ને માં થી માટે સાથે જોડે પાસે સુધી અને પણ તો જ કે એ આ તે જે હવે પછી પહેલા અત્યારે ત્યારે જ્યારે
ત્યાં અહીં હા કરવું કર્યું કરે કરો કરી કીધું જવું ગયું ગયો ગઈ આવવું આવ્યું આવે આવશે બધા બધું એક
`))

/**
 * Strong romanized markers used by the lexicon baseline language identifier.
 * Words that are common in more than one language appear in several sets and
 * are treated as ambiguous.
 */
export const GU_MARKERS = new Set([
  ...GU_LATN_STOP,
  ...w(`
  saru saras sachu kharekhar bov bau ekdum jordar mast majama maja badha badhu ghare bahar kale aaje kal
  jamvanu khavanu khavu jamvu sui suvu uthi uthvu malse mali malvu madi madse madyu joi jovu joyu jove lage laage lagyu
  vaat vato samjayu samaj khabar khbr taklif chinta divas raat savar sanje bapore kaam paisa ghar gaam mummy pappa papa
  ben bhai didi dikra beta baa dada nani nana masi mama kaka fai
  gotvanu gotu goti kevi kevo kevu evu evo evi aavo aavi aavu etlu etla jetlu jetla aatlu
  hamna kyay kyarey kadach thodu thoda thodi vadhare vadhu ochhu
  `),
])

export const HI_MARKERS = new Set([
  ...HI_LATN_STOP,
  ...w(`
  yaar yar bhai bhaiya behen didi bahut bohot bohut bht jyada zyada kam acha accha achha bura sahi galat
  pata samajh samjha samjhi dekh dekho dekha dekhna bol bolo bola boli bolna sun suno suna chal chalo chalte chalna
  jaana jana jao jaa aana ana aao aaja khana kha khaya peena pyaar pyar dil din raat kal aaj parso subah shaam
  lekin magar kyunki isliye matlab waise vaise jaise aise kaise pehle baad mein upar neeche andar bahar
  ghar kaam paise log logon dost mummy papa maa beta beti
  krna krke kro kiya kya hua hui hue hoga hogi mil mila mili milna milte
  `),
])

export const EN_WORDS = new Set([
  ...EN_STOP,
  ...w(`
  time people year way day man thing woman life child world school state family student group country problem hand part place
  case week company system program question work government number night point home water room mother area money story fact
  month lot right study book eye job word business issue side kind head house service friend father power hour game line end
  member law car city community name president team minute idea kid body information back parent face others level office door
  health person art war history party result change morning reason research girl guy moment air teacher force education
  good new first last long great little own other old right big high different small large next early young important few
  public bad same able late hard major better best free sure real full special easy clear recent certain personal open red
  know think take see come want look use find give tell work call try ask need feel become leave put mean keep let begin seem
  help talk turn start show hear play run move live believe hold bring happen write provide sit stand lose pay meet include
  continue set learn change lead understand watch follow stop create speak read allow add spend grow open walk win offer remember
  love consider appear buy wait serve die send expect build stay fall cut reach kill remain suggest raise pass sell require report
  decide pull please thanks thank sorry hello hi hey bye welcome congratulations congrats happy birthday wish wishes dear
  nice cool awesome amazing beautiful lovely cute sweet funny crazy weird busy tired sleepy hungry sad mad angry glad excited
  today tomorrow yesterday tonight morning evening weekend week month year soon later now already always never sometimes often
  guys bro dude girl boy everyone someone anyone btw omg pls plz thx tc gn gm asap fyi idk imo dm pic pics video photo photos
  trip travel flight landed reached home office college class exam exams interview job resume project meeting call calls
  message msg text phone laptop online offline link share send sent check done finished ready plan plans party dinner lunch
  breakfast food movie song music game match news update free sure maybe probably actually literally basically seriously
  `),
])

export type LangCode = 'en' | 'hi-Latn' | 'gu-Latn' | 'hi' | 'gu'

export const LANG_LABEL: Record<LangCode, string> = {
  en: 'English',
  'hi-Latn': 'Hinglish',
  'gu-Latn': 'Gujlish',
  hi: 'Hindi',
  gu: 'Gujarati',
}

export const LANG_DESCRIPTION: Record<LangCode, string> = {
  en: 'English',
  'hi-Latn': 'Hindi written in English letters',
  'gu-Latn': 'Gujarati written in English letters',
  hi: 'Hindi in Devanagari script',
  gu: 'Gujarati in Gujarati script',
}

export const STOP_BY_LANG: Record<LangCode, Set<string>> = {
  en: EN_STOP,
  'hi-Latn': HI_LATN_STOP,
  'gu-Latn': GU_LATN_STOP,
  hi: HI_DEVA_STOP,
  gu: GU_DEVA_STOP,
}
