import { QWEN_SPEAKERS } from './comicVoiceTypes'
import type { QwenSpeaker } from './comicVoiceTypes'

/** Six languages the Voice Studio can create timbres for. */
export type VoiceLanguage = 'mandarin' | 'en-us' | 'en-gb' | 'cantonese' | 'ja' | 'ko'

export interface VoiceLanguageOption {
  id: VoiceLanguage
  label: string
  short: string
  native: string
  /** Appended to the TTS prompt so the engine lands on the right accent. */
  directive: string
}

export const VOICE_LANGUAGES: VoiceLanguageOption[] = [
  { id: 'mandarin', label: '中文普通话', short: '普通话', native: '普通话', directive: '使用中文自然朗读，保留所选音色的原有口音与方言特色' },
  { id: 'en-us', label: '美式英语', short: '美式英语', native: 'English US', directive: 'Speak in American English with a General American accent' },
  { id: 'en-gb', label: '英式英语', short: '英式英语', native: 'English UK', directive: 'Speak in British English with a Received Pronunciation accent' },
  { id: 'cantonese', label: '粤语', short: '粤语', native: '粵語', directive: '使用粤语（香港粤语）朗读，地道粤语发音' },
  { id: 'ja', label: '日文', short: '日语', native: '日本語', directive: '日本語の標準語で発音して話す' },
  { id: 'ko', label: '韩语', short: '韩语', native: '한국어', directive: '한국어 표준 발음으로 말하기' },
]

export interface VoiceSampleText {
  label: string
  text: string
}

export interface VoiceIdea {
  id: string
  label: string
  text: string
}

/**
 * First sample is a slow, cadenced article-prose read: for design / preset
 * voices this approved audition becomes the long-form clone reference, so its
 * pacing anchors every later narration segment.
 */
export const SAMPLE_TEXTS_BY_LANGUAGE: Record<VoiceLanguage, readonly VoiceSampleText[]> = {
  mandarin: [
    { label: '文章旁白', text: '夜深了，城市慢慢安静下来。窗外偶尔驶过的车声，像是替这一天轻轻画上句号。这样的时刻，总让人想起那些被匆忙盖过的细节。' },
    { label: '日常问候', text: '你好，很高兴认识你。希望今天的声音，能给你带来一点好心情。' },
    { label: '夜间电台', text: '夜深了，城市慢慢安静下来，只剩下窗外偶尔驶过的车声。' },
    { label: '故事旁白', text: '很久很久以前，在一座被群山环绕的小城里，住着一个爱听故事的少年。' },
  ],
  'en-us': [
    { label: 'Article Narration', text: 'Late at night, the city finally quiets down. The occasional car passing outside seems to softly close the day. In moments like this, the small details we hurried past come back to mind.' },
    { label: 'Greeting', text: 'Hey, it is so nice to meet you. I hope this voice brings a little brightness to your day.' },
    { label: 'Late night', text: 'The city finally quiets down after midnight, leaving only the soft hum of the streetlights.' },
    { label: 'Story', text: 'Once upon a time, in a small town tucked between the hills, there lived a boy who loved stories.' },
  ],
  'en-gb': [
    { label: 'Article Narration', text: 'Late at night, the city finally grows quiet. The occasional car beyond the window seems to draw the day gently to a close. In moments like this, the details we hurried past return to mind.' },
    { label: 'Greeting', text: 'Hello, lovely to meet you. I do hope this voice makes your day a touch more pleasant.' },
    { label: 'Afternoon tea', text: 'The kettle has just boiled, and the afternoon light settles gently across the window sill.' },
    { label: 'Story', text: 'Once upon a time, in a little village nestled among the hills, there lived a boy who adored stories.' },
  ],
  cantonese: [
    { label: '文章旁白', text: '夜深咗，城市慢慢靜落嚟。窗外偶爾駛過嘅車聲，好似替呢一日輕輕畫上句號。呢啲時刻，總會令人諗起一啲被匆忙蓋過嘅細節。' },
    { label: '日常問候', text: '你好呀，好高興識到你。希望今日呢把聲，可以帶啲好心情俾你。' },
    { label: '夜晚電台', text: '夜深咗，城市慢慢靜落嚟，淨係得窗外偶爾駛過嘅車聲。' },
    { label: '故事旁白', text: '好耐好耐以前，喺一座被群山包圍嘅小城入面，住住一個鍾意聽故事嘅細路。' },
  ],
  ja: [
    { label: '文章朗読', text: '夜が更けて、街は少しずつ静まっていく。窓の外を時おり通る車の音が、この一日にそっと幕を下ろすようだ。そんな時、急いで通り過ぎた小さな記憶がふとよみがえる。' },
    { label: 'あいさつ', text: 'こんにちは。今日のこの声が、あなたの一日に少しの温かさを届けますように。' },
    { label: '夜のラジオ', text: '夜が更けて街が静まり、窓の外を通る車の音だけがかすかに聞こえます。' },
    { label: '物語', text: 'ずっとむかし、山に囲まれた小さな町に、お話しが大好きな少年が住んでいました。' },
  ],
  ko: [
    { label: '글 낭독', text: '밤이 깊어지며 도시는 천천히 고요해집니다. 창밖으로 드문드문 지나가는 차 소리가 이 하루를 조용히 마무리하는 듯합니다. 이런 순간, 서두르며 지나쳤던 작은 기억들이 떠오릅니다.' },
    { label: '인사', text: '안녕하세요. 오늘의 이 목소리가 당신의 하루에 작은 온기를 전하길 바랍니다.' },
    { label: '밤의 라디오', text: '밤이 깊어 거리가 조용해지고, 창밖으로 지나가는 차 소리만 희미하게 들립니다.' },
    { label: '이야기', text: '아주 오래전, 산으로 둘러싸인 작은 마을에 이야기를 좋아하는 소년이 살았습니다.' },
  ],
}

export const VOICE_IDEAS_BY_LANGUAGE: Record<VoiceLanguage, readonly VoiceIdea[]> = {
  mandarin: [
    { id: 'narration', label: '长文旁白', text: '沉稳温润的有声书旁白，语速从容偏慢，有感情与抑扬顿挫，句末与段落末自然留停顿，适合朗读文章与故事' },
    { id: 'gentle', label: '温柔女声', text: '温柔甜美的年轻女声，语气亲切自然，带一点笑意' },
    { id: 'bright', label: '清亮少女', text: '清亮元气的少女声线，音调偏高，语速轻快活泼' },
    { id: 'magnetic', label: '磁性男声', text: '低沉有磁性的成年男声，语速从容，像深夜电台主播' },
    { id: 'uncle', label: '醇厚大叔', text: '醇厚稳重的四十岁男声，声音宽厚，说话不紧不慢' },
    { id: 'elder', label: '沧桑老者', text: '苍老沙哑的老年男声，语速缓慢，带着岁月的故事感' },
    { id: 'child', label: '稚嫩童声', text: '五六岁孩童的声音，稚嫩清脆，语气好奇又活泼' },
    { id: 'narrator', label: '纪录片旁白', text: '纪录片旁白声线，沉稳清晰，节奏克制而有感染力' },
    { id: 'storyteller', label: '说书先生', text: '江湖说书人，声线洪亮有韵味，抑扬顿挫，充满画面感' },
    { id: 'villain', label: '冷酷反派', text: '低沉冷冽的反派声线，语速偏慢，带着危险的压迫感' },
    { id: 'robot', label: '机械语音', text: '冷静克制的机械合成音，音色干净平直，停顿规律' },
  ],
  'en-us': [
    { id: 'narration', label: 'Audiobook Narrator', text: 'Warm, expressive audiobook narrator, unhurried measured pace with natural cadence and clear pauses at the end of sentences, suited to long-form articles' },
    { id: 'warm', label: 'Warm Alto', text: 'Warm, friendly young woman, relaxed and conversational with a gentle smile' },
    { id: 'bright', label: 'Bright Pop', text: 'Bright, upbeat young voice, crisp articulation and lively energy' },
    { id: 'radio', label: 'Radio Host', text: 'Smooth, low-register American male voice, calm and intimate like a late-night host' },
    { id: 'narrator', label: 'Doc Narrator', text: 'Composed documentary narrator, clear and measured with quiet warmth' },
    { id: 'story', label: 'Storyteller', text: 'Expressive storyteller, playful pacing and vivid character' },
  ],
  'en-gb': [
    { id: 'narration', label: 'Audiobook Narrator', text: 'Warm, articulate British audiobook narrator, calm unhurried pace with gentle cadence and pauses between sentences, suited to long-form reading' },
    { id: 'warm', label: 'Soft Soprano', text: 'Refined, gently warm young woman with polished Received Pronunciation' },
    { id: 'radio', label: 'Radio Voice', text: 'Rich, measured British male voice, crisp and reassuring like a classic BBC presenter' },
    { id: 'tea', label: 'Afternoon Tea', text: 'Elegant, unhurried British lady, articulate with a hint of dry wit' },
    { id: 'narrator', label: 'Audiobook', text: 'Warm audiobook narrator, steady pace and literary clarity' },
    { id: 'playful', label: 'Cheeky Chap', text: 'Light, witty young British voice with lively intonation' },
  ],
  cantonese: [
    { id: 'narration', label: '長文旁白', text: '沉穩有韻味嘅有聲書旁白，語速從容偏慢，有感情同抑揚頓挫，句末同段落末自然留停頓，適合朗讀文章同故事' },
    { id: 'gentle', label: '溫柔女聲', text: '溫柔甜美嘅年輕女聲，語氣親切自然，帶少少笑意' },
    { id: 'bright', label: '爽朗少女', text: '爽朗活潑嘅少女聲線，聲調清爽，語速輕快' },
    { id: 'radio', label: '電台男聲', text: '低沉有磁性嘅成年男聲，語速從容，好似深夜電台主持' },
    { id: 'story', label: '講古佬', text: '地道講古人聲線，抑揚頓挫，帶住老廣州嘅韻味' },
    { id: 'narrator', label: '旁白旁述', text: '沉穩清晰嘅旁白聲線，節奏克制而有畫面感' },
  ],
  ja: [
    { id: 'narration', label: '長文朗読', text: '落ち着いた温かみのある朗読の声、ゆっくりとしたテンポと自然な抑揚、文末に十分な間を取り、長文の読み聞かせに適しています' },
    { id: 'gentle', label: '優しい女声', text: '柔らかく優しい若い女性の声、穏やかで親しみやすい話し方' },
    { id: 'bright', label: '明るい声', text: '明るく元気な若い声、軽やかでテンポのよい話し方' },
    { id: 'calm', label: '落ち着いた男声', text: '落ち着いた低めの男性の声、ゆっくりで芯のある語り' },
    { id: 'narrator', label: 'ナレーション', text: '丁寧でクリアなドキュメンタリー風ナレーション' },
    { id: 'story', label: '語り部', text: '物語を語るような抑揚のある、温かみのある声' },
  ],
  ko: [
    { id: 'narration', label: '오디오북 내레이션', text: '차분하고 따뜻한 오디오북 내레이션, 느긋한 속도와 자연스러운 억양, 문장 끝에 여백을 두어 긴 글을 읽어주는 데 적합한 목소리' },
    { id: 'gentle', label: '부드러운 여성', text: '부드럽고 다정한 젊은 여성 목소리, 편안하고 미소가 느껴지는 톤' },
    { id: 'bright', label: '발랄한 목소리', text: '밝고 활기찬 젊은 목소리, 경쾌하고 또렷한 발음' },
    { id: 'calm', label: '차분한 남성', text: '차분하고 낮은 남성 목소리, 느긋하고 신뢰감 있는 말투' },
    { id: 'narrator', label: '내레이션', text: '또렷하고 절제된 다큐멘터리 내레이션 톤' },
    { id: 'story', label: '이야기꾼', text: '이야기를 들려주는 듯한 따뜻하고 생동감 있는 목소리' },
  ],
}

/** Qwen3-TTS CustomVoice built-in speakers grouped by language. */
const SPEAKERS_BY_LANGUAGE: Record<VoiceLanguage, readonly string[]> = {
  mandarin: ['Vivian', 'Serena', 'Uncle_Fu', 'Dylan', 'Eric'],
  'en-us': ['Aiden', 'Ryan'],
  'en-gb': [],
  cantonese: [],
  ja: ['Ono_Anna'],
  ko: ['Sohee'],
}

export function speakersForLanguage(language: VoiceLanguage): QwenSpeaker[] {
  const ids = SPEAKERS_BY_LANGUAGE[language] ?? []
  return ids
    .map((id) => QWEN_SPEAKERS.find((item) => item.id === id))
    .filter((item): item is QwenSpeaker => !!item)
}

export function languageOption(id: string | undefined): VoiceLanguageOption {
  return VOICE_LANGUAGES.find((item) => item.id === id) ?? VOICE_LANGUAGES[0]
}

/** Normalise a saved voice's language, defaulting legacy entries to Mandarin. */
export function voiceLanguageOf(id: string | undefined): VoiceLanguage {
  return VOICE_LANGUAGES.some((item) => item.id === id)
    ? id as VoiceLanguage : 'mandarin'
}

export function languageShort(id: string | undefined): string {
  return id ? (VOICE_LANGUAGES.find((item) => item.id === id)?.short ?? '') : ''
}

/** Built-in Qwen3 speakers with a regional accent need an explicit dialect hint. */
const SPEAKER_ACCENT_HINTS: Record<string, string> = {
  Eric: '用四川成都话朗读，保留地道成都腔',
  Dylan: '带一点北京腔，自然口语化',
}

export function speakerAccentHint(speaker: string): string {
  return SPEAKER_ACCENT_HINTS[speaker] ?? ''
}

/** Add an accent directive to a prompt without repeating it. */
export function withLanguageHint(text: string, language: VoiceLanguage): string {
  const { directive } = languageOption(language)
  const clean = text.trim()
  if (!clean) return directive
  if (clean.toLowerCase().includes(directive.slice(0, 10).toLowerCase())) return clean
  const sep = /^[a-z]/i.test(directive) ? ', ' : '；'
  return `${clean}${sep}${directive}`
}
