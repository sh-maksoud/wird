import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Headphones, Repeat2, BookmarkCheck, ChartNoAxesColumnIncreasing, Play, Pause, SkipBack, SkipForward, RotateCcw, Check, ChevronDown, Moon, Sun, Volume2, Menu, X, BookMarked, Target, Trash2, Mic, Brain, Flame, CalendarClock, Download, WifiOff, ThumbsUp, ThumbsDown, Eye, EyeOff, GraduationCap, Send } from 'lucide-react'
import { API } from './data/constants'
import useLocalStorage from './hooks/useLocalStorage'
import Logo from './components/Logo'
import Tasmee from './components/Tasmee'
import Practice from './components/Practice'
import HifzMap from './components/HifzMap'
import Plan from './components/Plan'
import Backup from './components/Backup'
import Reminder from './components/Reminder'
import Certificate from './components/Certificate'
import Teacher from './components/Teacher'
import Recorder from './components/Recorder'
import Tafsir from './components/Tafsir'
import { StarSky, Celebrate, CountUp, useReveal } from './components/Effects'
import { dayKey, withSchedule, reschedule, isDue, daysUntil, parseId, streakFrom, LEVEL_NAMES, countLabel, juzOf, isJuzStart, JUZ_NAMES, decodeLink, shareText } from './data/quran'

const fmt = (n) => new Intl.NumberFormat('ar-EG').format(n)
const fmtDate = (value) => {
  const d = new Date(value)
  return Number.isNaN(d.getTime()) ? String(value || '') : d.toLocaleDateString('ar-EG', { day: 'numeric', month: 'long', year: 'numeric' })
}
const TOTAL_AYAHS = 6236
const MP3_BASES = ['https://api.mp3quran.net/v4', 'https://api-staging.mp3quran.net/v4']
// نتذكر الخادم الذي نجح آخر مرة ونبدأ به، فلا نضيع وقتًا في خادم لا يستجيب.
let mp3Base = (() => { try { return localStorage.getItem('wird-api-base') || MP3_BASES[0] } catch { return MP3_BASES[0] } })()
const mp3Fetch = async (path) => {
  const order = [mp3Base, ...MP3_BASES.filter(b => b !== mp3Base)]
  let last
  for (const base of order) {
    try {
      const res = await fetch(`${base}${path}`)
      if (res.ok) { if (base !== mp3Base) { mp3Base = base; try { localStorage.setItem('wird-api-base', base) } catch { /* ignore */ } } return res }
      last = res
    } catch { /* try next */ }
  }
  return last || new Response(null, { status: 503 })
}
const RECITERS_CACHE = 'wird-reciters-cache-v3'
const byName = (a, b) => a.name.localeCompare(b.name, 'ar')

// القراء الأصليون والقراء المضافون (بدون حذف أي اسم).
const PREFERRED_RECITERS = [
  { name: 'مشاري العفاسي', query: 'مشاري العفاسي' },
  { name: 'عبد الباسط عبد الصمد', query: 'عبدالباسط' },
  { name: 'محمود خليل الحصري', query: 'محمود خليل الحصري' },
  { name: 'محمد صديق المنشاوي', query: 'محمد صديق المنشاوي' },
  { name: 'ماهر المعيقلي', query: 'ماهر المعيقلي' },
  { name: 'حسن صالح', query: 'حسن صالح' },
  { name: 'بدر التركي', query: 'بدر التركي' },
  { name: 'إسلام صبحي', query: 'إسلام صبحي' },
  { name: 'ياسر الدوسري', query: 'ياسر الدوسري' },
  { name: 'فارس عباد', query: 'فارس عباد' }
]

// يزيل البسملة من بداية الآية الأولى (لغير الفاتحة) لأنها تُعرض مستقلة أعلى السورة.
const stripDiacritics = (w) => String(w).replace(/[ً-ٰٟۖ-ۭـ]/g, '').replace(/[ٱأإآ]/g, 'ا')
const withoutBismillah = (tokens) => tokens.length > 4 && stripDiacritics(tokens[0][1]).startsWith('بسم') && stripDiacritics(tokens[1][1]).includes('له') ? tokens.slice(4) : tokens

const fmtRange = (range) => String(range).split('-').map(n => fmt(Number(n))).join('–')
const parseRange = (range) => String(range).split('-').map(Number)

// حقل رقمي يسمح بالكتابة بحرية، ويثبّت القيمة عند صحتها أو عند مغادرة الحقل.
function NumberField({ id, label, value, min, max, onCommit }) {
  const [draft, setDraft] = useState(String(value))
  useEffect(() => { setDraft(String(value)) }, [value])
  const clamp = (n) => Math.min(max, Math.max(min, Math.round(n)))
  const handleChange = (e) => {
    const raw = e.target.value
    setDraft(raw)
    const n = Number(raw)
    if (raw !== '' && Number.isFinite(n) && n >= min && n <= max && n !== value) onCommit(Math.round(n))
  }
  const handleBlur = () => {
    const n = Number(draft)
    const next = draft !== '' && Number.isFinite(n) ? clamp(n) : value
    setDraft(String(next))
    if (next !== value) onCommit(next)
  }
  const step = (d) => { const next = clamp((Number(draft) || value) + d); setDraft(String(next)); if (next !== value) onCommit(next) }
  return <div className="field-group"><label htmlFor={id}>{label}</label><div className="num-field">
    <button type="button" className="num-btn" onClick={() => step(1)} disabled={value >= max} aria-label={`زيادة ${label}`}>+</button>
    <input id={id} type="number" inputMode="numeric" min={min} max={max} value={draft} onChange={handleChange} onBlur={handleBlur} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }} />
    <button type="button" className="num-btn" onClick={() => step(-1)} disabled={value <= min} aria-label={`إنقاص ${label}`}>−</button>
  </div></div>
}

export default function App() {
  const [surahs, setSurahs] = useState([])
  const [surahNo, setSurahNo] = useLocalStorage('wird-surah', 1)
  const [ayahs, setAyahs] = useState([])
  const [reciter, setReciter] = useLocalStorage('wird-reciter', '')
  const [reciterOptions, setReciterOptions] = useState([])
  const [reciterLoading, setReciterLoading] = useState(true)
  const [audioUrl, setAudioUrl] = useState('')
  const [wordTimings, setWordTimings] = useState([])
  const [wordTexts, setWordTexts] = useState({})
  const [ayahTimingMap, setAyahTimingMap] = useState({})
  const [activeWord, setActiveWord] = useState('')
  const [startAyah, setStartAyah] = useState(1)
  const [endAyah, setEndAyah] = useState(7)
  const [repeatEach, setRepeatEach] = useLocalStorage('wird-repeat', 3)
  const [repeatMode, setRepeatMode] = useLocalStorage('wird-repeat-mode', 'ayah')
  const [gap, setGap] = useLocalStorage('wird-gap', 3)
  const [speed, setSpeed] = useLocalStorage('wird-speed', 1)
  const [lastRange, setLastRange] = useLocalStorage('wird-last-range', null)
  const [activeTab, setActiveTab] = useState('memorize')
  const [playing, setPlaying] = useState(false)
  const [currentIndex, setCurrentIndex] = useState(0)
  const [currentRepeat, setCurrentRepeat] = useState(0)
  const [loading, setLoading] = useState(true)
  const [loadedSurah, setLoadedSurah] = useState(null)
  const [error, setError] = useState('')
  const [toast, setToast] = useState('')
  const [dark, setDark] = useLocalStorage('wird-night', true)
  const [completed, setCompleted] = useLocalStorage('wird-completed', [])
  const [sessions, setSessions] = useLocalStorage('wird-sessions', 0)
  const [reviewList, setReviewList] = useLocalStorage('wird-review', [])
  const [tasmeeScores, setTasmeeScores] = useLocalStorage('wird-tasmee', {})
  const [goal, setGoal] = useLocalStorage('wird-goal', 5)
  const [hideMode, setHideMode] = useLocalStorage('wird-hide', 'show')
  const [showRec, setShowRec] = useState(false)
  const [page, setPage] = useState(0)
  const navMode = 'page' // التقسيم دائمًا بصفحات مصحف المدينة
  const [task, setTask] = useLocalStorage('wird-task', null)
  const [studentName, setStudentName] = useLocalStorage('wird-name', '')
  const navModeRef = useRef(navMode)
  navModeRef.current = navMode
  const [activity, setActivity] = useLocalStorage('wird-activity', {})
  const [celebrateKey, setCelebrateKey] = useState(0)
  const [installEvt, setInstallEvt] = useState(null)
  const [installHelp, setInstallHelp] = useState(false)
  const [installSeen, setInstallSeen] = useLocalStorage('wird-install-seen', false)
  const isStandalone = typeof window !== 'undefined' && (window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true)
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : ''
  const isIOS = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && typeof document !== 'undefined' && 'ontouchend' in document)
  const [online, setOnline] = useState(() => typeof navigator === 'undefined' ? true : navigator.onLine)
  const [mobileMenu, setMobileMenu] = useState(false)
  const audioRef = useRef(null)
  const gapTimer = useRef(null)
  const toastTimer = useRef(null)
  const boundaryHandled = useRef(false)
  const resumeTime = useRef(null)
  const resumeAyahNo = useRef(null)
  const ayahBoxRef = useRef(null)
  const ayahRefs = useRef({})
  // المقطع المطلوب فتحه بعد تحميل السورة (من المراجعة أو من آخر جلسة).
  const pendingRange = useRef(lastRange && Number(lastRange.surah) === Number(surahNo) ? lastRange : null)

  const showToast = useCallback((message) => {
    setToast(message)
    if (toastTimer.current) clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setToast(''), 2800)
  }, [])

  useEffect(() => {
    fetch(`${API}/surah`).then(r => { if (!r.ok) throw new Error('تعذر الاتصال بمصدر بيانات القرآن'); return r.json() })
      .then(d => setSurahs(d.data || [])).catch(() => setError('تعذر تحميل قائمة السور. تحقق من اتصال الإنترنت ثم أعد تحميل الصفحة.'))
  }, [])

  useEffect(() => {
    let cancelled = false
    const loadPreferredReciters = async () => {
      setReciterLoading(true)
      // قائمة القراء محفوظة لأسبوع حتى يفتح الموقع فورًا.
      try {
        const cached = JSON.parse(localStorage.getItem(RECITERS_CACHE) || 'null')
        if (cached && Date.now() - cached.at < 7 * 864e5 && cached.list?.length) {
          cached.list.sort(byName)
          setReciterOptions(cached.list)
          setReciter(current => cached.list.some(r => r.id === current) ? current : cached.list[0].id)
          setReciterLoading(false)
          return
        }
      } catch { /* ignore */ }
      try {
        const found = await Promise.all(PREFERRED_RECITERS.map(async item => {
          try {
            const searchRes = await mp3Fetch(`/reciters?q=${encodeURIComponent(item.query)}&locale=ar&limit=10`)
            if (!searchRes.ok) return null
            const searchData = await searchRes.json()
            const flat = (t) => String(t || '').replace(/\s+/g, '')
            const reciterData = (searchData.data || []).find(r => flat(r.name).includes(flat(item.query))) || searchData.data?.[0]
            if (!reciterData?.code) return null
            let readsRes = await mp3Fetch(`/recitations?reciter=${encodeURIComponent(reciterData.code)}&riwayah=hafs_an_asim&limit=20`)
            let readsData = readsRes.ok ? await readsRes.json() : { data: [] }
            let hafs = !!readsData.data?.length
            if (!readsData.data?.length) {
              hafs = false
              readsRes = await mp3Fetch(`/recitations?reciter=${encodeURIComponent(reciterData.code)}&limit=20`)
              readsData = readsRes.ok ? await readsRes.json() : { data: [] }
            }
            const read = (readsData.data || []).find(r => r.code && (r.coverage?.surahs?.length || 0) > 0) || readsData.data?.[0]
            if (!read?.code) return null
            const riwayahName = read.riwayah?.name || read.riwayah_name || (typeof read.riwayah === 'string' ? read.riwayah : '') || (hafs ? 'رواية حفص عن عاصم' : '')
            return { id: read.code, name: item.name, reciterCode: reciterData.code, riwayahName }
          } catch { return null }
        }))
        if (cancelled) return
        const valid = found.filter(Boolean).sort(byName)
        if (valid.length >= PREFERRED_RECITERS.length - 1) { try { localStorage.setItem(RECITERS_CACHE, JSON.stringify({ at: Date.now(), list: valid })) } catch { /* ignore */ } }
        setReciterOptions(valid)
        if (valid.length) setReciter(current => valid.some(r => r.id === current) ? current : valid[0].id)
        else setError('تعذر تحميل قائمة القراء حاليًا. أعد تحميل الصفحة بعد قليل.')
      } catch {
        if (!cancelled) setError('تعذر الاتصال بمكتبة القراء. تحقق من الإنترنت ثم أعد تحميل الصفحة.')
      } finally { if (!cancelled) setReciterLoading(false) }
    }
    loadPreferredReciters()
    return () => { cancelled = true }
  }, [setReciter])

  const loadSurah = useCallback(async (number, edition = reciter) => {
    if (!edition) return
    if (gapTimer.current) clearTimeout(gapTimer.current)
    audioRef.current?.pause()
    resumeTime.current = null; resumeAyahNo.current = null
    setLoading(true); setError(''); setPlaying(false); setAudioUrl(''); setWordTimings([]); setWordTexts({}); setAyahTimingMap({}); setActiveWord('')
    try {
      const [textRes, audioRes, wordsRes, ayahTimesRes] = await Promise.all([
        fetch(`${API}/surah/${number}/quran-uthmani`),
        mp3Fetch(`/recitations/${edition}/surahs/${number}`),
        mp3Fetch(`/recitations/${edition}/surahs/${number}/word-timings?include=text`),
        mp3Fetch(`/recitations/${edition}/surahs/${number}/ayah-timings`)
      ])
      if (!textRes.ok) throw new Error('تعذر تحميل نص السورة. تحقق من الإنترنت ثم أعد المحاولة.')
      if (!audioRes.ok) throw new Error('هذه السورة غير متاحة بصوت القارئ المختار. جرّب قارئًا آخر.')
      const [textData, audioData, wordsData, ayahTimesData] = await Promise.all([
        textRes.json(), audioRes.json(), wordsRes.ok ? wordsRes.json() : Promise.resolve(null), ayahTimesRes.ok ? ayahTimesRes.json() : Promise.resolve(null)
      ])
      const audio = audioData.data?.files?.original?.url || audioData.data?.files?.mp3_64?.url
      if (!audio) throw new Error('لا يوجد ملف صوت لهذه السورة. جرّب قارئًا آخر.')
      const combined = (textData.data?.ayahs || []).map(a => ({ ...a }))
      const timingRows = wordsData?.data?.words || []
      const timingText = wordsData?.data?.text?.ayahs || []
      const textMap = Object.fromEntries(timingText.map(([ayahNo, words]) => [ayahNo, words]))
      const ayahMap = {}
      for (const [ayahNo, start, end] of (ayahTimesData?.data?.ayahs || [])) {
        if (ayahNo > 0) ayahMap[ayahNo] = { start, end }
      }
      const fromWords = {}
      for (const [ayahNo, , start, end] of timingRows) {
        if (ayahNo > 0 && !ayahMap[ayahNo]) {
          fromWords[ayahNo] ||= { start, end }
          fromWords[ayahNo].start = Math.min(fromWords[ayahNo].start, start)
          fromWords[ayahNo].end = Math.max(fromWords[ayahNo].end, end)
        }
      }
      Object.assign(ayahMap, fromWords)
      if (!Object.keys(ayahMap).length) throw new Error('بيانات توقيت الآيات غير متاحة لهذه التلاوة، اختر قارئًا آخر.')
      const pending = pendingRange.current
      pendingRange.current = null
      const usePending = pending && Number(pending.surah) === Number(number) && pending.start >= 1 && pending.end <= combined.length && pending.start <= pending.end
      setAyahs(combined); setLoadedSurah(Number(number)); setAudioUrl(audio); setWordTimings(timingRows); setWordTexts(textMap); setAyahTimingMap(ayahMap)
      setStartAyah(usePending ? pending.start : 1); setEndAyah(usePending ? pending.end : navModeRef.current === 'page' && combined[0]?.page ? combined.filter(x => x.page === combined[0].page).slice(-1)[0].numberInSurah : (combined.length <= 15 ? combined.length : 10)); setCurrentIndex(0); setCurrentRepeat(0)
    } catch (e) { setError(e.message || 'لم نتمكن من تحميل السورة أو التلاوة. حاول مرة أخرى.'); setAyahs([]); setLoadedSurah(null) }
    finally { setLoading(false) }
  }, [reciter])

  useEffect(() => { if (surahs.length && reciter) loadSurah(surahNo, reciter) }, [surahNo, reciter, surahs.length, loadSurah])
  useEffect(() => () => { if (gapTimer.current) clearTimeout(gapTimer.current); if (toastTimer.current) clearTimeout(toastTimer.current) }, [])

  // حفظ آخر مقطع لاستكماله عند العودة.
  useEffect(() => { if (!loading && ayahs.length && loadedSurah === Number(surahNo)) setLastRange({ surah: Number(surahNo), start: startAyah, end: endAyah }) }, [loading, ayahs.length, loadedSurah, surahNo, startAyah, endAyah, setLastRange])

  const selectedSurah = surahs.find(s => s.number === Number(surahNo))
  const currentReciter = reciterOptions.find(r => r.id === reciter)
  const chosenAyahs = useMemo(() => ayahs.filter(a => a.numberInSurah >= Number(startAyah) && a.numberInSurah <= Number(endAyah)), [ayahs, startAyah, endAyah])
  const activeAyah = chosenAyahs[currentIndex] || chosenAyahs[0]
  // عرض المصحف صفحاتٍ (١٠ آيات) بدل السورة كلها مرة واحدة.
  const PAGE = 10
  // التقسيم: بصفحات مصحف المدينة (حسب رقم الصفحة في بيانات كل آية) أو كل ١٠ آيات.
  const groupSegs = useCallback((list) => {
    const out = []
    if (navMode === 'page' && list.every(a => a.page)) {
      for (const a of list) { const last = out[out.length - 1]; if (last && last.page === a.page) last.to = a.numberInSurah; else out.push({ page: a.page, from: a.numberInSurah, to: a.numberInSurah }) }
    } else {
      for (let k = 0; k < list.length; k += PAGE) out.push({ from: list[k].numberInSurah, to: list[Math.min(list.length, k + PAGE) - 1].numberInSurah, page: list[k].page })
    }
    return out
  }, [navMode])
  const rangeSegs = useMemo(() => groupSegs(chosenAyahs), [groupSegs, chosenAyahs])
  const surahSegs = useMemo(() => groupSegs(ayahs), [groupSegs, ayahs])
  const pageCount = Math.max(1, rangeSegs.length)
  const curRangeSeg = rangeSegs[Math.min(page, pageCount - 1)]
  const visibleAyahs = rangeSegs.length > 1 && curRangeSeg ? chosenAyahs.filter(a => a.numberInSurah >= curRangeSeg.from && a.numberInSurah <= curRangeSeg.to) : chosenAyahs
  const visibleOffset = visibleAyahs.length ? chosenAyahs.indexOf(visibleAyahs[0]) : 0
  useEffect(() => { const n = chosenAyahs[currentIndex]?.numberInSurah; const k = rangeSegs.findIndex(g => n >= g.from && n <= g.to); if (k >= 0) setPage(k) }, [currentIndex, playing, rangeSegs, chosenAyahs])
  useEffect(() => { setPage(0) }, [startAyah, endAyah, surahNo, navMode])
  const rangeId = `${surahNo}-${startAyah}-${endAyah}`
  const isCompleted = completed.some(x => x.id === rangeId)
  const isInReview = reviewList.some(x => x.id === rangeId)

  // عدّ الآيات المحفوظة دون تكرار عند تداخل المقاطع.
  const recordedAyahs = useMemo(() => {
    const seen = new Set()
    for (const item of completed) {
      const [sn, from, to] = String(item.id).split('-').map(Number)
      if ([sn, from, to].every(Number.isFinite)) for (let a = from; a <= to; a++) seen.add(`${sn}:${a}`)
    }
    return seen.size
  }, [completed])
  const rawProgress = (recordedAyahs / TOTAL_AYAHS) * 100
  const progress = Math.min(100, rawProgress > 0 && rawProgress < 1 ? Math.max(0.01, Math.round(rawProgress * 100) / 100) : rawProgress < 10 ? Math.round(rawProgress * 10) / 10 : Math.round(rawProgress))

  // نسبة التقدم الفعلية داخل الجلسة (تشمل التكرارات).
  const sessionPct = useMemo(() => {
    const len = chosenAyahs.length
    if (!len || !repeatEach) return 0
    const done = repeatMode === 'ayah' ? currentIndex * repeatEach + currentRepeat : currentRepeat * len + currentIndex
    return Math.min(100, Math.round((done / (len * repeatEach)) * 100))
  }, [chosenAyahs.length, repeatEach, repeatMode, currentIndex, currentRepeat])

  const clearPending = () => {
    if (gapTimer.current) clearTimeout(gapTimer.current)
    resumeTime.current = null; resumeAyahNo.current = null
    boundaryHandled.current = false
  }

  const startPlayback = () => {
    if (!chosenAyahs.length || loading || !audioUrl) return
    if (currentIndex >= chosenAyahs.length) { setCurrentIndex(0); setCurrentRepeat(0) }
    if (gapTimer.current) clearTimeout(gapTimer.current)
    setPlaying(true)
  }

  const pausePlayback = () => {
    if (gapTimer.current) clearTimeout(gapTimer.current)
    if (audioRef.current && !audioRef.current.paused) { resumeTime.current = audioRef.current.currentTime; resumeAyahNo.current = activeAyah?.numberInSurah ?? null }
    audioRef.current?.pause()
    setPlaying(false)
  }

  const resetSession = () => { clearPending(); audioRef.current?.pause(); setPlaying(false); setCurrentIndex(0); setCurrentRepeat(0); setActiveWord('') }

  const goToAyah = (index) => {
    if (!chosenAyahs.length) return
    clearPending()
    setCurrentIndex(Math.max(0, Math.min(chosenAyahs.length - 1, index)))
    setCurrentRepeat(0)
    setActiveWord('')
  }

  const scheduleNext = (nextIndex, nextRepeat) => {
    boundaryHandled.current = false
    resumeTime.current = null; resumeAyahNo.current = null
    audioRef.current?.pause()
    setPlaying(false)
    setCurrentIndex(nextIndex)
    setCurrentRepeat(nextRepeat)
    gapTimer.current = setTimeout(() => setPlaying(true), Math.max(0, gap) * 1000)
  }

  const playNext = () => {
    if (!chosenAyahs.length) return
    if (repeatMode === 'ayah') {
      if (currentRepeat + 1 < repeatEach) return scheduleNext(currentIndex, currentRepeat + 1)
      if (currentIndex + 1 < chosenAyahs.length) return scheduleNext(currentIndex + 1, 0)
    } else {
      if (currentIndex + 1 < chosenAyahs.length) return scheduleNext(currentIndex + 1, currentRepeat)
      if (currentRepeat + 1 < repeatEach) return scheduleNext(0, currentRepeat + 1)
    }
    audioRef.current?.pause()
    setActiveWord('')
    setPlaying(false)
    setCurrentIndex(0)
    setCurrentRepeat(0)
    setSessions(v => v + 1)
    logActivity('sessions')
    setCelebrateKey(Date.now())
    showToast('أحسنت! اكتملت جلسة الحفظ. لا تنسَ تسجيل المقطع إن أتممته.')
  }

  useEffect(() => {
    const audio = audioRef.current
    if (!audio || !audioUrl || !activeAyah || !playing) return
    const timing = ayahTimingMap[activeAyah.numberInSurah]
    const verseWords = wordTimings.filter(row => row[0] === activeAyah.numberInSurah)
    const startMs = timing?.start ?? verseWords[0]?.[2] ?? 0
    const endMs = timing?.end ?? verseWords[verseWords.length - 1]?.[3] ?? Number.POSITIVE_INFINITY
    boundaryHandled.current = false
    const begin = () => {
      const saved = resumeTime.current
      const canResume = saved != null && resumeAyahNo.current === activeAyah.numberInSurah && saved * 1000 >= startMs && saved * 1000 < endMs
      audio.currentTime = canResume ? saved : Math.max(0, startMs / 1000)
      audio.playbackRate = speed
      resumeTime.current = null; resumeAyahNo.current = null
      audio.play().catch(() => setPlaying(false))
    }
    if (audio.readyState >= 1) begin()
    else audio.addEventListener('loadedmetadata', begin, { once: true })
    return () => audio.removeEventListener('loadedmetadata', begin)
    // السرعة لها تأثير مستقل حتى لا تُعاد الآية من بدايتها عند تغييرها.
  }, [audioUrl, activeAyah?.numberInSurah, playing, currentRepeat, ayahTimingMap, wordTimings])

  useEffect(() => { if (audioRef.current) audioRef.current.playbackRate = speed }, [speed])

  // تمرير المصحف تلقائيًا إلى الآية الجارية.
  useEffect(() => {
    const box = ayahBoxRef.current
    const el = ayahRefs.current[activeAyah?.numberInSurah]
    if (!box || !el || box.scrollHeight <= box.clientHeight) return
    box.scrollTo({ top: Math.max(0, el.offsetTop - box.clientHeight / 3), behavior: 'smooth' })
  }, [activeAyah?.numberInSurah])

  const handleAudioTimeUpdate = () => {
    const audio = audioRef.current
    if (!audio || !activeAyah) return
    const now = audio.currentTime * 1000
    const verseRows = wordTimings.filter(row => row[0] === activeAyah.numberInSurah)
    const soundingWord = verseRows.find(row => row[2] <= now && now < row[3])
    setActiveWord(soundingWord ? `${activeAyah.numberInSurah}-${soundingWord[1]}` : '')
    const boundary = ayahTimingMap[activeAyah.numberInSurah]?.end ?? verseRows[verseRows.length - 1]?.[3]
    if (playing && boundary && now >= boundary && !boundaryHandled.current) {
      boundaryHandled.current = true
      playNext()
    }
  }

  // اختصار لوحة المفاتيح: المسافة للتشغيل/الإيقاف، والأسهم للتنقل بين الآيات.
  const controlsRef = useRef({})
  controlsRef.current = { toggle: playing ? pausePlayback : startPlayback, prev: () => goToAyah(currentIndex - 1), next: () => goToAyah(currentIndex + 1) }
  useEffect(() => {
    const onKey = (e) => {
      if (activeTab !== 'memorize' || e.target.closest?.('input, select, textarea, button, [contenteditable]')) return
      if (e.code === 'Space') { e.preventDefault(); controlsRef.current.toggle() }
      else if (e.key === 'ArrowLeft') controlsRef.current.next()
      else if (e.key === 'ArrowRight') controlsRef.current.prev()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [activeTab])

  // التحكم من شاشة القفل وسماعات البلوتوث.
  useEffect(() => {
    if (!('mediaSession' in navigator) || typeof window.MediaMetadata === 'undefined') return
    try {
      navigator.mediaSession.metadata = new window.MediaMetadata({
        title: `${selectedSurah?.name || 'القرآن الكريم'}${activeAyah ? ` — الآية ${fmt(activeAyah.numberInSurah)}` : ''}`,
        artist: currentReciter?.name || '',
        album: 'وِرد'
      })
      navigator.mediaSession.setActionHandler('play', () => controlsRef.current.toggle())
      navigator.mediaSession.setActionHandler('pause', () => controlsRef.current.toggle())
      navigator.mediaSession.setActionHandler('previoustrack', () => controlsRef.current.prev())
      navigator.mediaSession.setActionHandler('nexttrack', () => controlsRef.current.next())
    } catch { /* not supported */ }
  }, [selectedSurah?.name, activeAyah?.numberInSurah, currentReciter?.name])

  const changeRange = (from, to) => { resetSession(); setStartAyah(from); setEndAyah(to) }

  useReveal()

  // روابط خاصة: #task= واجب من المعلّم، #import= نقل الإنجاز من جهاز آخر.
  useEffect(() => {
    const h = window.location.hash
    const clear = () => history.replaceState(null, '', window.location.pathname + window.location.search)
    if (h.startsWith('#task=')) {
      decodeLink(h.slice(6)).then(t => { if (t?.s) { setTask({ ...t, at: Date.now(), result: null }); pendingRange.current = { surah: t.s, start: t.f, end: t.e }; setSurahNo(t.s); setActiveTab('memorize') } }).catch(() => showToast('رابط الواجب غير صالح.')).finally(clear)
    } else if (h.startsWith('#import=')) {
      decodeLink(h.slice(8)).then(obj => {
        if (obj?.app !== 'wird' || !obj.data) throw new Error()
        if (window.confirm('هل تريد نقل الإنجاز من الجهاز الآخر إلى هذا الجهاز؟ سيُستبدل الإنجاز الحالي هنا.')) {
          for (const [k, v] of Object.entries(obj.data)) if (k.startsWith('wird-')) localStorage.setItem(k, JSON.stringify(v))
          clear(); window.location.reload(); return
        }
        clear()
      }).catch(() => { showToast('رابط النقل غير صالح.'); clear() })
    }
  }, [])

  // تثبيت التطبيق وحالة الاتصال.
  useEffect(() => {
    const onPrompt = (e) => { e.preventDefault(); setInstallEvt(e) }
    const on = () => setOnline(true), off = () => setOnline(false)
    window.addEventListener('beforeinstallprompt', onPrompt)
    window.addEventListener('online', on); window.addEventListener('offline', off)
    return () => { window.removeEventListener('beforeinstallprompt', onPrompt); window.removeEventListener('online', on); window.removeEventListener('offline', off) }
  }, [])
  // التثبيت: إن سمح المتصفح نثبّت مباشرة، وإلا نعرض خطوات التثبيت حسب الجهاز.
  const installApp = async () => {
    setInstallSeen(true)
    if (installEvt) { installEvt.prompt(); try { const c = await installEvt.userChoice; if (c?.outcome === 'accepted') showToast('تم تثبيت وِرد على جهازك 🌙') } catch { /* ignore */ } setInstallEvt(null); return }
    setInstallHelp(true)
  }

  // سجل النشاط اليومي: الآيات الجديدة، المراجعات، التسميع، التمارين، الجلسات.
  const today = dayKey()
  function logActivity(kind, n = 1) {
    setActivity(v => { const d = v[today] || {}; return { ...v, [today]: { ...d, [kind]: (d[kind] || 0) + n } } })
  }
  const todayData = activity[today] || {}
  const todayAyahs = todayData.ayahs || 0
  const goalIsSurah = goal === 'surah'
  const todaySurahs = todayData.surahs || 0
  const streak = streakFrom(activity)

  // جدول المراجعة المتباعدة.
  const scheduled = useMemo(() => completed.map(withSchedule), [completed])
  const dueItems = useMemo(() => scheduled.filter(x => isDue(x, today)).sort((a, b) => a.nextReview.localeCompare(b.nextReview)), [scheduled, today])
  const upcoming = useMemo(() => scheduled.filter(x => !isDue(x, today)).sort((a, b) => a.nextReview.localeCompare(b.nextReview)).slice(0, 6), [scheduled, today])
  const gradeReview = (id, good, silent) => {
    setCompleted(v => v.map(x => x.id === id ? reschedule(withSchedule(x), good) : x))
    logActivity('reviews')
    if (!silent) showToast(good ? 'أحسنت! ستعود هذه المراجعة بعد مدة أطول.' : 'لا بأس، سنعيدها لك غدًا لتثبيتها.')
  }
  const whenLabel = (key) => { const d = daysUntil(key); return d <= 0 ? 'اليوم' : d === 1 ? 'غدًا' : d === 2 ? 'بعد يومين' : d <= 10 ? `بعد ${fmt(d)} أيام` : `بعد ${fmt(d)} يومًا` }

  const markDone = () => {
    if (isCompleted) { showToast('هذا المقطع مسجَّل مسبقًا في إنجازك.'); return }
    const count = Math.max(0, endAyah - startAyah + 1)
    setCompleted(v => [...v, withSchedule({ id: rangeId, surah: selectedSurah?.name || '', number: Number(surahNo), range: `${startAyah}-${endAyah}`, date: new Date().toISOString() })])
    logActivity('ayahs', count)
    const wholeSurah = Number(startAyah) === 1 && Number(endAyah) === ayahs.length
    if (wholeSurah) logActivity('surahs', 1)
    setCelebrateKey(Date.now())
    showToast((goalIsSurah ? wholeSurah && !todaySurahs : todayAyahs < goal && todayAyahs + count >= goal) ? 'ما شاء الله! أتممت وردك اليومي 🌙' : 'بارك الله فيك! سُجِّل المقطع وسنذكّرك بمراجعته غدًا.')
  }
  const toggleReview = () => {
    setReviewList(v => v.some(x => x.id === rangeId) ? v.filter(x => x.id !== rangeId) : [...v, { id: rangeId, surah: selectedSurah?.name || '', range: `${startAyah}-${endAyah}`, number: Number(surahNo) }])
    showToast(isInReview ? 'أُزيل المقطع من قائمة المراجعة.' : 'أُضيف المقطع إلى قائمة المراجعة.')
  }
  const changeSurah = (value) => { pausePlayback(); pendingRange.current = null; setSurahNo(Number(value)) }
  const openRange = (item, tab = 'memorize') => {
    const [from, to] = parseRange(item.range)
    const number = Number(item.number ?? parseId(item.id).surah)
    pausePlayback()
    setActiveTab(tab)
    setMobileMenu(false)
    if (number === Number(surahNo) && ayahs.length) changeRange(from, Math.min(to, ayahs.length))
    else { pendingRange.current = { surah: number, start: from, end: to }; setSurahNo(number) }
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  const openSurah = (number) => { pausePlayback(); setActiveTab('memorize'); pendingRange.current = null; if (Number(number) !== Number(surahNo)) setSurahNo(Number(number)); window.scrollTo({ top: 0, behavior: 'smooth' }) }
  const resetAll = () => {
    if (!window.confirm('سيتم حذف كل إنجازك: المقاطع المحفوظة، وجدول المراجعة، وأيام المواظبة، ونتائج التسميع، والجلسات. إعداداتك (القارئ والسرعة والمظهر) ستبقى كما هي.\n\nهل أنتِ متأكدة؟')) return
    setCompleted([]); setSessions(0); setReviewList([]); setTasmeeScores({}); setActivity({}); setLastRange(null)
    resetSession()
    showToast('تمت إعادة التصفير. بداية جديدة موفقة 🌙')
  }
  const switchTab = (tab) => { if (tab !== 'memorize') pausePlayback(); setActiveTab(tab); setMobileMenu(false); window.scrollTo({ top: 0, behavior: 'smooth' }) }

  // وضع الاختبار: إخفاء الكلمات أو إظهار أول حرف منها، والكلمة الجارية تظهر كاملة.
  const maskWord = (word, isActive) => (hideMode === 'hide' && !isActive ? '⋯' : word)
  // التنقل: إن كان المقطع أطول من صفحة نتنقل داخله، وإلا ننقل المقطع نفسه للصفحة التالية/السابقة في السورة.
  const sn = Number(surahNo)
  const inRange = rangeSegs.length > 1
  const segIndexOf = (n) => surahSegs.findIndex(g => n >= g.from && n <= g.to)
  const goNext = () => {
    if (inRange) setPage(p => Math.min(pageCount - 1, p + 1))
    else if (navMode === 'page') { const g = surahSegs[segIndexOf(Number(endAyah)) + 1]; if (g) changeRange(g.from, g.to) }
    else { const st = Number(endAyah) + 1; changeRange(st, Math.min(ayahs.length, st + PAGE - 1)) }
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  const goPrev = () => {
    if (inRange) setPage(p => Math.max(0, p - 1))
    else if (navMode === 'page') { const g = surahSegs[segIndexOf(Number(startAyah)) - 1]; if (g) changeRange(g.from, g.to) }
    else { const en = Number(startAyah) - 1; changeRange(Math.max(1, en - PAGE + 1), en) }
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  const shownFrom = inRange ? curRangeSeg?.from : Number(startAyah)
  const shownTo = inRange ? curRangeSeg?.to : Number(endAyah)
  const shownPage = ayahs.find(a => a.numberInSurah === shownFrom)?.page
  const canPrev = inRange ? page > 0 : Number(startAyah) > 1
  const canNext = inRange ? page < pageCount - 1 : Number(endAyah) < ayahs.length
  const renderPager = (where) => (canPrev || canNext) && <div className={`pager-bar ${where}`}>
    <button className="pg-btn" onClick={goPrev} disabled={!canPrev}><span aria-hidden="true">→</span> {navMode === 'page' ? 'الصفحة السابقة' : 'السابق'}</button>
    <div className="pg-mid"><div className="pg-now"><b>{navMode === 'page' && shownPage ? `صفحة ${fmt(shownPage)} من المصحف` : `الآيات ${fmt(shownFrom || 0)} – ${fmt(shownTo || 0)}`}</b><span>{navMode === 'page' ? `الآيات ${fmt(shownFrom || 0)} – ${fmt(shownTo || 0)} · ` : `من ${fmt(ayahs.length)} آية · `}الجزء {JUZ_NAMES[juzOf(sn, shownFrom || 1) - 1]}</span></div></div>
    <button className="pg-btn next" onClick={goNext} disabled={!canNext}>{navMode === 'page' ? 'الصفحة التالية' : 'التالي'} <span aria-hidden="true">←</span></button>
  </div>
  const taskName = task ? (surahs.find(x => x.number === Number(task.s))?.name || '').replace(/^سُورَةُ\s*/, 'سورة ') : ''
  const isTaskRange = task && Number(task.s) === Number(surahNo) && Number(task.f) === Number(startAyah) && Number(task.e) === Number(endAyah)
  const sendTaskResult = () => {
    const r = task?.result
    if (!r) return
    shareText(`✅ ${studentName || 'الطالب'} سمّع ${taskName} (الآيات ${fmt(task.f)}–${fmt(task.e)})\nالنتيجة: ${fmt(r.score)}٪${r.missed?.length ? `\nكلمات نسيها: ${r.missed.slice(0, 15).join('، ')}` : '\nبدون أخطاء 🌟'}${r.hints ? `\nاستعان بتلميح ${fmt(r.hints)} مرة` : ''}\n— من تطبيق وِرد`)
  }
  const renderTaskBanner = () => task && <div className="task-banner">
    <div className="tb-info"><b>📖 واجب{task.t ? ` من ${task.t}` : ''}: {taskName}، الآيات {fmt(task.f)}–{fmt(task.e)}</b>{task.d && <small>آخر موعد: {new Date(task.d).toLocaleDateString('ar-EG', { day: 'numeric', month: 'long' })}</small>}{task.n && <small>{task.n}</small>}</div>
    <div className="tb-actions">
      {!isTaskRange && <button className="saved-btn small" onClick={() => openRange({ number: task.s, range: `${task.f}-${task.e}` })}>افتح المقطع</button>}
      <button className="saved-btn small" onClick={() => openRange({ number: task.s, range: `${task.f}-${task.e}` }, 'tasmee')}><Mic size={14}/> سمّع الآن</button>
      {task.result && <><input className="tb-name" value={studentName} onChange={e => setStudentName(e.target.value)} placeholder="اسمك" maxLength={40}/><button className="primary-button" onClick={sendTaskResult}><Send size={14}/> أرسل النتيجة ({fmt(task.result.score)}٪)</button></>}
      <button className="link-btn" onClick={() => { if (window.confirm('إنهاء هذا الواجب وإخفاؤه؟')) setTask(null) }}>إنهاء</button>
    </div>
  </div>
  const showBismillah = Number(surahNo) !== 1 && Number(surahNo) !== 9 && Number(startAyah) === 1
  const tabs = [
    { id: 'memorize', label: 'الحفظ', icon: Headphones },
    { id: 'review', label: 'المراجعة', icon: Repeat2, badge: dueItems.length + reviewList.length },
    { id: 'tasmee', label: 'التسميع', icon: Mic },
    { id: 'practice', label: 'تمارين', icon: Brain },
    { id: 'progress', label: 'إنجازي', icon: ChartNoAxesColumnIncreasing },
    { id: 'teacher', label: 'المعلّم', icon: GraduationCap }
  ]
  const rangeLabel = `${selectedSurah?.name || ''}، الآيات ${fmt(startAyah)}–${fmt(endAyah)}`

  const renderRow = (item, scheduledItem) => <div className="review-item reveal" key={item.id}>
    <div className="review-icon"><Repeat2 size={19}/></div>
    <div className="review-info"><b>{item.surah}</b><small>الآيات {fmtRange(item.range)}{scheduledItem ? ` · ${LEVEL_NAMES[item.level ?? 0]}` : ''}</small></div>
    <div className="review-actions">
      <button className="review-open" onClick={() => openRange(item)}>استمع <Play size={14}/></button>
      <button className="saved-btn small" onClick={() => openRange(item, 'tasmee')}><Mic size={14}/> سمّع</button>
      {scheduledItem && <><button className="grade good" onClick={() => gradeReview(item.id, true)} title="راجعته وكان ثابتًا"><ThumbsUp size={14}/> ثابت</button><button className="grade hard" onClick={() => gradeReview(item.id, false)} title="يحتاج تثبيتًا"><ThumbsDown size={14}/> يحتاج تثبيت</button></>}
      {!scheduledItem && <button className="remove-btn" onClick={() => setReviewList(v => v.filter(x => x.id !== item.id))}>إزالة</button>}
    </div>
  </div>

  return <div className={dark ? 'app dark' : 'app'}>
    {dark && <StarSky/>}
    <Celebrate trigger={celebrateKey}/>
    <header className="topbar">
      <div className="topbar-inner">
        <button className="brand" onClick={() => switchTab('memorize')} aria-label="الصفحة الرئيسية"><span className="brand-mark"><Logo size={28}/></span><span><b>وِرد</b><small>رحلتك مع حفظ القرآن</small></span></button>
        <nav className={mobileMenu ? 'main-nav open' : 'main-nav'} aria-label="التنقل الرئيسي">
          {tabs.map(t => <button key={t.id} className={activeTab === t.id ? 'nav-link active' : 'nav-link'} aria-current={activeTab === t.id ? 'page' : undefined} onClick={() => switchTab(t.id)}><t.icon size={17}/> {t.label}{t.badge > 0 && <span className="nav-badge">{fmt(t.badge)}</span>}</button>)}
        </nav>
        <div className="top-actions">
          {!isStandalone && <button className="install-btn" onClick={installApp} title="ثبّت وِرد على جهازك"><Download size={16}/> <span>ثبّت التطبيق</span></button>}
          {streak > 0 && <span className="streak-chip" title="أيام متتالية من المواظبة"><Flame size={15}/> {fmt(streak)}</span>}
          <button className="icon-btn" onClick={() => setDark(v => !v)} title="تغيير المظهر" aria-label={dark ? 'وضع ضوء القمر' : 'الوضع الليلي'}>{dark ? <Sun size={19}/> : <Moon size={19}/>}</button>
          <button className="icon-btn mobile-toggle" onClick={() => setMobileMenu(v => !v)} aria-label={mobileMenu ? 'إغلاق القائمة' : 'فتح القائمة'} aria-expanded={mobileMenu}>{mobileMenu ? <X/> : <Menu/>}</button>
        </div>
      </div>
    </header>
    {!online && <div className="offline-banner"><WifiOff size={15}/> أنت غير متصل بالإنترنت — النصوص المحفوظة وإنجازك متاحة، أما الصوت والتسميع فيحتاجان اتصالًا.</div>}

    <main className="page-shell">
      {(activeTab === 'memorize' || activeTab === 'tasmee') && renderTaskBanner()}

      {activeTab === 'progress' &&       <section className="stats-grid four">
        <article className="stat-card"><span className="stat-icon green"><BookMarked size={19}/></span><div><small>الآيات المحفوظة</small><strong><CountUp value={recordedAyahs} format={fmt}/></strong></div><span className="stat-note">في {completed.length === 1 ? 'مقطع واحد' : countLabel(completed.length, 'مقطع', 'مقاطع', 'مقطعًا')}</span></article>
        <article className="stat-card clickable" onClick={() => switchTab('progress')} title="خطة الحفظ وهدفك اليومي"><span className="stat-icon gold"><Target size={19}/></span><div><small>ورد اليوم</small><strong>{goalIsSurah ? <>{todaySurahs ? '✓' : fmt(0)}<i> / سورة كاملة</i></> : <><CountUp value={todayAyahs} format={fmt}/><i> / {fmt(goal)}</i></>}</strong></div><span className="stat-note">آيات جديدة</span></article>
        <article className="stat-card"><span className="stat-icon flame"><Flame size={19}/></span><div><small>أيام المواظبة</small><strong><CountUp value={streak} format={fmt}/></strong></div><span className="stat-note">يومًا متتاليًا</span></article>
        <article className={dueItems.length ? 'stat-card due clickable' : 'stat-card clickable'} onClick={() => switchTab('review')}><span className="stat-icon blue"><CalendarClock size={19}/></span><div><small>مراجعة اليوم</small><strong><CountUp value={dueItems.length} format={fmt}/></strong></div><span className="stat-note">{dueItems.length ? 'مقاطع تنتظرك' : 'لا شيء مستحق'}</span></article>
      </section>}

      {activeTab === 'memorize' && <><section className="memorize-v2 tab-anim" key="memorize">
        <div className="card mz-toolbar">
          <div className="mz-row">
            <div className="surah-toolbar"><div className="field-group surah-field"><label htmlFor="surah-select">السورة</label><div className="select-wrap"><select id="surah-select" value={surahNo} onChange={e => { changeSurah(e.target.value) }}>{surahs.map(s => <option key={s.number} value={s.number}>{fmt(s.number)}. {s.name.replace(/^سُورَةُ\s*/, '')}</option>)}</select><ChevronDown size={17}/></div></div><div className="field-group reciter-field"><label htmlFor="reciter-select">القارئ</label><div className="select-wrap"><select id="reciter-select" value={reciter} disabled={reciterLoading || !reciterOptions.length} onChange={e => { pausePlayback(); if (ayahs.length) pendingRange.current = { surah: Number(surahNo), start: startAyah, end: endAyah }; setReciter(e.target.value) }}>{reciterLoading ? <option>جارٍ تحميل القراء...</option> : reciterOptions.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}</select><ChevronDown size={17}/></div></div></div>
            <div className="range-row">
                <NumberField id="start-ayah" label="من الآية" value={startAyah} min={1} max={ayahs.length || 1} onCommit={v => changeRange(v, Math.max(v, endAyah))} />
                <NumberField id="end-ayah" label="إلى الآية" value={endAyah} min={1} max={ayahs.length || 1} onCommit={v => changeRange(Math.min(startAyah, v), v)} />
                {ayahs.length > 0 && (startAyah !== 1 || endAyah !== ayahs.length) && <button className="apply-range" onClick={() => changeRange(1, ayahs.length)}>السورة كاملة</button>}
              </div>
          </div>
          <div className="mz-settings open"><div>
            <div className="settings-panel always-visible">
                <div className="field-group"><label htmlFor="repeat-select">عدد التكرار</label><select id="repeat-select" value={repeatEach} onChange={e => setRepeatEach(Number(e.target.value))}>{[1,2,3,4,5,7,10,15,20,30].map(n => <option key={n} value={n}>{fmt(n)} {n === 1 ? 'مرة' : n <= 10 ? 'مرات' : 'مرة'}</option>)}</select></div>
                <div className="field-group"><label htmlFor="gap-select">الفاصل بين التكرارات</label><select id="gap-select" value={gap} onChange={e => setGap(Number(e.target.value))}>{[0,1,2,3,4,5,7,10,15].map(n => <option key={n} value={n}>{n === 0 ? 'بدون فاصل' : `${fmt(n)} ${n === 1 ? 'ثانية' : n <= 10 ? 'ثوانٍ' : 'ثانية'}`}</option>)}</select></div>
                <div className="field-group"><label htmlFor="mode-select">طريقة التكرار</label><select id="mode-select" value={repeatMode} onChange={e => { resetSession(); setRepeatMode(e.target.value) }}><option value="ayah">كل آية منفردة</option><option value="range">المقطع كاملاً</option></select></div>
                <div className="field-group"><label htmlFor="speed-select">سرعة التشغيل</label><select id="speed-select" value={speed} onChange={e => setSpeed(Number(e.target.value))}>{[0.5,0.75,1,1.25,1.5,1.75,2].map(n => <option key={n} value={n}>{n === 1 ? 'عادية' : `${n}×`}</option>)}</select></div>
              </div>
          </div></div>
        </div>

        <div className="card quran-card quran-display-card">
            <div className="mushaf-bar"><button className={hideMode === 'hide' ? 'hm active' : 'hm'} onClick={() => setHideMode(v => v === 'hide' ? 'show' : 'hide')} aria-pressed={hideMode === 'hide'}>{hideMode === 'hide' ? <EyeOff size={15}/> : <Eye size={15}/>} {hideMode === 'hide' ? 'إظهار النص' : 'إخفاء النص للاختبار'}</button>{hideMode === 'hide' && <small>تظهر كل كلمة لحظة تلاوتها</small>}<div className="quran-actions compact"><button className={isCompleted ? 'complete-btn is-done' : 'complete-btn'} onClick={markDone}><Check size={17}/> {isCompleted ? 'محفوظ ✓' : 'أتممت الحفظ'}</button><button className={isInReview ? 'saved-btn is-saved' : 'saved-btn'} onClick={toggleReview}><BookmarkCheck size={17}/> {isInReview ? 'في المراجعة' : 'للمراجعة'}</button><button className="saved-btn tasmee-cta" onClick={() => { switchTab('tasmee'); window.scrollTo({ top: 0, behavior: 'smooth' }) }}><Mic size={17}/> سمّع{tasmeeScores[rangeId] != null ? ` (${fmt(tasmeeScores[rangeId])}٪)` : ''}</button></div></div>
            {!loading && !error && activeAyah && <Tafsir surahNo={Number(surahNo)} ayahNo={activeAyah.numberInSurah} />}
            <div className={`mushaf-panel hide-${hideMode}`}><div className="mushaf-top"><span>{selectedSurah?.name || 'سورة الفاتحة'}</span><span>﴿ {fmt(selectedSurah?.number || 1)} ﴾</span></div>
              {!loading && !error && renderPager('top')}
              {showBismillah && page === 0 && !loading && !error && <div className="bismillah" dir="rtl">بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ</div>}
              {loading ? <div className="skeleton-lines" aria-label="جارٍ تحميل الآيات والتلاوة">{[90, 75, 85, 60].map((w, i) => <span key={i} style={{ width: `${w}%` }}/>)}</div> : error ? <div className="error-state">{error}<button onClick={() => loadSurah(surahNo, reciter)}>إعادة المحاولة</button></div> : <div className="ayah-text" ref={ayahBoxRef}>{visibleAyahs.map((a, j) => { const i = visibleOffset + j;
                let tokens = wordTexts[a.numberInSurah] || a.text.split(/\s+/).filter(Boolean).map((word, index) => [index + 1, word])
                if (a.numberInSurah === 1 && Number(surahNo) !== 1) tokens = withoutBismillah(tokens)
                return <span key={a.number}>{isJuzStart(sn, a.numberInSurah) && !(sn === 1 && a.numberInSurah === 1) && <span className="juz-mark">بداية الجزء {JUZ_NAMES[juzOf(sn, a.numberInSurah) - 1]}</span>}<span ref={el => { ayahRefs.current[a.numberInSurah] = el }} className={i === currentIndex ? 'ayah active-ayah' : 'ayah'} onClick={() => { pausePlayback(); goToAyah(i) }}>
                  {tokens.map(([position, word]) => { const isActive = activeWord === `${a.numberInSurah}-${position}`; return <span key={`${a.numberInSurah}-${position}`} className={isActive ? 'quran-word active-word' : 'quran-word'}>{maskWord(word, isActive)} </span> })}
                  <span className="ayah-end">﴿{fmt(a.numberInSurah)}﴾</span>{' '}
                </span></span>
              })}</div>}
              
              {!loading && !error && renderPager('bottom')}
              <div className="mushaf-bottom"><span>{currentReciter?.riwayahName || 'رواية التلاوة المختارة'}</span><span>{selectedSurah?.revelationType === 'Meccan' ? 'مكية' : selectedSurah?.revelationType === 'Medinan' ? 'مدنية' : ''} · {fmt(ayahs.length)} آية</span></div>
            </div>
            
          </div>

        

      </section>
        <div className={showRec ? 'rec-pop open' : 'rec-pop'} role="dialog" aria-label="التسجيل والمقارنة"><button className="rec-pop-close" onClick={() => setShowRec(false)} aria-label="إغلاق"><X size={16}/></button><Recorder audioUrl={audioUrl} segment={activeAyah ? ayahTimingMap[activeAyah.numberInSurah] : null} ayahNo={activeAyah?.numberInSurah} onBeforePlay={pausePlayback} /></div>
        <div className="player-dock"><div className={playing ? 'player-area is-playing' : 'player-area'}><div className="now-playing"><div className="sound-icon">{playing ? <span className="eq"><i/><i/><i/><i/></span> : <Volume2 size={20}/>}</div><div><b>{selectedSurah?.name || 'القرآن الكريم'}</b><small>{activeAyah ? `الآية ${fmt(activeAyah.numberInSurah)} · التكرار ${fmt(currentRepeat + 1)} من ${fmt(repeatEach)}` : 'اختر مقطع الحفظ'}</small></div><span className="round-indicator">{repeatMode === 'ayah' ? 'تكرار الآية' : `تكرار المقطع ${fmt(currentRepeat + 1)} / ${fmt(repeatEach)}`}</span></div>
              <div className="player-controls"><button className="control-btn" onClick={() => goToAyah(currentIndex - 1)} disabled={currentIndex === 0} title="الآية السابقة" aria-label="الآية السابقة"><SkipForward size={19}/></button><button className="play-btn" onClick={playing ? pausePlayback : startPlayback} disabled={loading || !audioUrl}>{playing ? <Pause size={22} fill="currentColor"/> : <Play size={22} fill="currentColor"/>}<span>{playing ? 'إيقاف مؤقت' : currentIndex > 0 || currentRepeat > 0 ? 'استكمال الجلسة' : 'بدء جلسة الحفظ'}</span></button><button className="control-btn" onClick={() => goToAyah(currentIndex + 1)} disabled={currentIndex >= chosenAyahs.length - 1} title="الآية التالية" aria-label="الآية التالية"><SkipBack size={19}/></button><button className="control-btn reset-control" onClick={resetSession} title="إعادة الضبط"><RotateCcw size={18}/><span>إعادة الضبط</span></button><button className={showRec ? 'control-btn rec-toggle active' : 'control-btn rec-toggle'} onClick={() => setShowRec(v => !v)} title="سجّل تلاوتك وقارنها بالشيخ" aria-expanded={showRec}><Mic size={18}/><span>سجّل وقارن</span></button></div>
              <div className="play-progress"><div className="progress-track" role="progressbar" aria-valuenow={sessionPct} aria-valuemin={0} aria-valuemax={100} aria-label="تقدم الجلسة"><span style={{width: `${sessionPct}%`}}/></div><div className="progress-labels"><span>الآية {fmt(chosenAyahs.length ? currentIndex + 1 : 0)} من {fmt(chosenAyahs.length)}</span><span>{fmt(sessionPct)}٪</span></div></div>
              
              <audio ref={audioRef} preload="metadata" src={audioUrl || undefined} onTimeUpdate={handleAudioTimeUpdate} onError={() => { if (playing) { setPlaying(false); setError('تعذر تشغيل هذا الملف الصوتي. جرّب قارئًا آخر أو أعد تحميل السورة.') } }} />
            </div></div>
      </>}

      {activeTab === 'review' && <section className="card full-panel tab-anim" key="review">
        <div className="section-heading"><div><span className="section-kicker">مراجعة متباعدة تثبّت الحفظ</span><h2>جدول المراجعة</h2></div><span className="count-pill">{dueItems.length ? `${countLabel(dueItems.length, 'مقطع مستحق', 'مقاطع مستحقة', 'مقطعًا مستحقًا')} اليوم` : 'لا شيء مستحق اليوم'}</span></div>
        <p className="review-explain">كل مقطع تسجّله يعود إليك بعد يوم، ثم ٣ أيام، ثم أسبوع، ثم أسبوعين، ثم شهر… كلما راجعته وكان «ثابتًا» تباعدت المراجعة، وإن احتاج تثبيتًا عاد غدًا. ونتيجة التسميع ٨٥٪ فأكثر تُحسب مراجعة ثابتة تلقائيًا.</p>
        {dueItems.length ? <div className="review-list">{dueItems.map(item => renderRow(item, true))}</div> : <div className="empty-state compact"><div className="empty-icon"><Check size={28}/></div><h3>{completed.length ? 'أنهيت مراجعات اليوم' : 'لا توجد مقاطع بعد'}</h3><p>{completed.length ? 'أحسنت! عد غدًا لمراجعات جديدة.' : 'سجّل ما تحفظه من صفحة الحفظ ليظهر هنا في موعد مراجعته.'}</p></div>}
        {upcoming.length > 0 && <><div className="section-heading recent-heading"><div><h3>المراجعات القادمة</h3></div></div><div className="upcoming-list">{upcoming.map(item => <div key={item.id} className="upcoming-item reveal"><span>{item.surah} <small>({fmtRange(item.range)})</small></span><span className="when">{whenLabel(item.nextReview)}</span><span className="level-pill">{LEVEL_NAMES[item.level ?? 0]}</span></div>)}</div></>}
        <div className="section-heading recent-heading"><div><h3>مقاطع أضفتها للمراجعة يدويًا</h3></div><span className="count-pill">{fmt(reviewList.length)}</span></div>
        {reviewList.length ? <div className="review-list">{reviewList.map(item => renderRow(item, false))}</div> : <p className="empty-small">استخدم زر «أضف للمراجعة» في صفحة الحفظ لأي مقطع تريد الرجوع إليه.</p>}
      </section>}

      {activeTab === 'tasmee' && <section className="card full-panel tab-anim" key="tasmee"><div className="section-heading"><div><span className="section-kicker">اختبر حفظك</span><h2>التسميع</h2></div>{tasmeeScores[rangeId] != null && <span className="count-pill">أفضل نتيجة {fmt(tasmeeScores[rangeId])}٪</span>}</div>
        {loading ? <div className="skeleton-lines">{[90, 75, 85].map((w, i) => <span key={i} style={{ width: `${w}%` }}/>)}</div> : <Tasmee ayahs={chosenAyahs} surahNo={surahNo} surahName={selectedSurah?.name || ''} range={`${fmt(startAyah)}–${fmt(endAyah)}`} onGoMemorize={() => switchTab('memorize')} onFinish={(score, details) => {
          if (isTaskRange) setTask(t => t ? { ...t, result: { score: Math.max(score, t.result?.score ?? 0), missed: details?.missed || [], hints: details?.hints || 0 } } : t)
          setTasmeeScores(v => ({ ...v, [rangeId]: Math.max(score, v[rangeId] ?? 0) }))
          logActivity('tasmee')
          if (isCompleted) gradeReview(rangeId, score >= 85, true)
          if (score >= 90) setCelebrateKey(Date.now())
          showToast(score >= 90 ? (isCompleted ? `ما شاء الله! نتيجتك ${fmt(score)}٪` : `ما شاء الله! ${fmt(score)}٪ — يمكنك تسجيل المقطع في إنجازك.`) : `نتيجتك ${fmt(score)}٪. راجع الكلمات الحمراء ثم أعد التسميع.`)
        }} />}
        <p className="tasmee-range-note">يُسمَّع المقطع المحدد في صفحة الحفظ ({rangeLabel}). لتغييره ارجع إلى <button className="link-btn" onClick={() => switchTab('memorize')}>صفحة الحفظ</button>.</p>
      </section>}

      {activeTab === 'practice' && <section className="card full-panel tab-anim" key="practice"><div className="section-heading"><div><span className="section-kicker">ثبّت بالتدريب</span><h2>تمارين الحفظ</h2></div></div>
        {loading ? <div className="skeleton-lines">{[90, 70].map((w, i) => <span key={i} style={{ width: `${w}%` }}/>)}</div> : <Practice rangeAyahs={chosenAyahs} surahAyahs={ayahs} surahNo={surahNo} surahName={selectedSurah?.name || ''} onGoMemorize={() => switchTab('memorize')} onResult={() => logActivity('practice')} />}
        <p className="tasmee-range-note">الأسئلة من المقطع المحدد ({rangeLabel}). لتغييره ارجع إلى <button className="link-btn" onClick={() => switchTab('memorize')}>صفحة الحفظ</button>.</p>
      </section>}

      {activeTab === 'teacher' && <section className="card full-panel tab-anim" key="teacher"><div className="section-heading"><div><span className="section-kicker">للمعلّمين والمحفّظين</span><h2>واجبات التسميع</h2></div></div>
        <Teacher surahs={surahs} currentSurah={surahNo} currentFrom={startAyah} currentTo={endAyah} onToast={showToast} />
      </section>}

      {activeTab === 'progress' && <section className="card full-panel tab-anim" key="progress"><div className="section-heading"><div><span className="section-kicker">رحلتك مع القرآن</span><h2>إنجازي</h2></div></div>
        <div className="progress-overview"><div className="big-progress"><div className="progress-ring" style={{'--progress': `${progress}%`}}><div><strong>{fmt(progress)}٪</strong><small>من آيات القرآن</small></div></div></div><div className="progress-copy"><h3>كل خطوة محسوبة</h3><p>حفظت {countLabel(recordedAyahs, 'آية', 'آيات', 'آية')} من أصل {fmt(TOTAL_AYAHS)} في {completed.length === 1 ? 'مقطع واحد' : countLabel(completed.length, 'مقطع', 'مقاطع', 'مقطعًا')}. واصل رحلتك واجعل القرآن أنيس يومك.</p><div className="mini-stats"><div><b>{fmt(streak)}</b><small>أيام مواظبة</small></div><div><b>{fmt(sessions)}</b><small>جلسات مكتملة</small></div><div><b>{fmt(Object.keys(activity).length)}</b><small>أيام نشاط</small></div></div>
          <div className="goal-setting"><label htmlFor="goal-select">هدفي اليومي من الآيات الجديدة</label><select id="goal-select" value={goal} onChange={e => setGoal(e.target.value === 'surah' ? 'surah' : Number(e.target.value))}>{[...new Set([1, 3, 5, 7, 10, 15, 20, 30, ...(goalIsSurah ? [] : [goal])])].sort((a, b) => a - b).map(n => <option key={n} value={n}>{fmt(n)} {n === 1 ? 'آية' : n <= 10 ? 'آيات' : 'آية'}</option>)}<option value="surah">سورة كاملة يوميًا</option></select></div>
        </div></div>
        <Plan surahs={surahs} completed={completed} goal={goalIsSurah ? null : goal} onSetGoal={(n) => { setGoal(n); showToast(`صار هدفك اليومي ${countLabel(n, 'آية', 'آيات', 'آية')} 🌙`) }} />
        <HifzMap surahs={surahs} completed={completed} onOpenSurah={openSurah} />
        <div className="section-heading recent-heading"><div><h3>المقاطع التي أتممتها</h3></div></div>{completed.length ? <div className="review-list">{scheduled.slice().reverse().map(item => <div className="review-item reveal" key={item.id}><div className="review-icon done-icon"><Check size={19}/></div><div className="review-info"><b>{item.surah}</b><small>الآيات {fmtRange(item.range)} · {LEVEL_NAMES[item.level ?? 0]} · المراجعة {whenLabel(item.nextReview)}</small></div><span className="date-label">{fmtDate(item.date)}</span><button className="remove-btn icon-only" title="حذف من الإنجاز" aria-label={`حذف ${item.surah} الآيات ${fmtRange(item.range)} من الإنجاز`} onClick={() => { if (window.confirm('هل تريد حذف هذا المقطع من إنجازك؟')) setCompleted(v => v.filter(x => x.id !== item.id)) }}><Trash2 size={15}/></button></div>)}</div> : <div className="empty-state compact"><p>ستظهر إنجازاتك هنا بعد تسجيل أول مقطع تحفظه.</p></div>}
        <Reminder onToast={showToast} />
        <Certificate surahs={surahs} completed={completed} />
        <Backup onToast={showToast} />
        <div className="danger-zone"><div><b>إعادة تصفير كل شيء</b><small>يحذف المقاطع المحفوظة وجدول المراجعة وأيام المواظبة ونتائج التسميع والجلسات، ويُبقي إعداداتك.</small></div><button className="danger-btn" onClick={resetAll}><RotateCcw size={16}/> إعادة التصفير</button></div>
      </section>}

      <footer className="footer"><div className="footer-brand"><Logo size={22}/> وِرد</div><p>اللهم اجعل القرآن ربيع قلوبنا ونور صدورنا.</p><small>النص القرآني والتفسير الميسر من خدمة AlQuran Cloud، والتلاوات وتوقيت الآيات من MP3Quran. تأكد دائمًا من مراجعة الحفظ على مصحف موثوق.</small></footer>
    </main>
    <div className={toast ? 'toast show' : 'toast'} role="status" aria-live="polite">{toast}</div>
    {!isStandalone && !installSeen && !installHelp && <div className="install-card" role="dialog" aria-label="تثبيت التطبيق">
      <Logo size={34}/>
      <div><b>ثبّت وِرد على جوالك</b><small>يفتح كتطبيق من الشاشة الرئيسية، ويعمل حتى بدون إنترنت.</small></div>
      <button className="primary-button" onClick={installApp}>ثبّت الآن</button>
      <button className="install-close" onClick={() => setInstallSeen(true)} aria-label="ليس الآن">✕</button>
    </div>}
    {installHelp && <div className="install-modal" onClick={() => setInstallHelp(false)}>
      <div className="install-sheet" onClick={e => e.stopPropagation()} role="dialog" aria-label="خطوات التثبيت">
        <button className="install-close" onClick={() => setInstallHelp(false)} aria-label="إغلاق">✕</button>
        <Logo size={44}/>
        <h3>ثبّت وِرد على جهازك</h3>
        {isIOS ? <ol><li>افتح الموقع من متصفح <b>Safari</b>.</li><li>اضغط زر <b>المشاركة</b> (مربع يخرج منه سهم ⬆️) أسفل الشاشة.</li><li>اختر <b>«إضافة إلى الشاشة الرئيسية»</b> ثم <b>«إضافة»</b>.</li></ol>
          : /Android/.test(ua) ? <ol><li>اضغط النقاط الثلاث <b>⋮</b> أعلى المتصفح.</li><li>اختر <b>«تثبيت التطبيق»</b> أو <b>«إضافة إلى الشاشة الرئيسية»</b>.</li><li>اضغط <b>«تثبيت»</b>.</li></ol>
          : <ol><li>في Chrome أو Edge: اضغط أيقونة التثبيت <b>⊕</b> في نهاية شريط العنوان.</li><li>أو من القائمة <b>⋮</b> اختر <b>«تثبيت وِرد»</b> أو «التطبيقات ← تثبيت هذا الموقع».</li></ol>}
        <p>بعدها تظهر أيقونة الهلال الذهبي على الشاشة الرئيسية وتفتح وِرد كتطبيق.</p>
        <button className="primary-button" onClick={() => setInstallHelp(false)}>تمام</button>
      </div>
    </div>}
  </div>
}
