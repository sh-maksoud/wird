import { useEffect, useMemo, useRef, useState } from 'react'
import { Mic, MicOff, Eye, EyeOff, Lightbulb, RotateCcw, Check, AlertTriangle } from 'lucide-react'
import { openMic, MIC_MESSAGES, MicMeter, BROWSER_MIC_HELP } from './Mic'

// تشغيل التعرف على الكلام على مسار صوت محدد إن دعمه المتصفح، وإلا على الميكروفون الافتراضي.
const startOn = (rec, track) => { if (track && track.readyState === 'live') { try { rec.start(track); return } catch (e) { if (e?.name === 'InvalidStateError') throw e } } rec.start() }

const fmt = (n) => new Intl.NumberFormat('ar-EG').format(n)

// توحيد الكتابة العثمانية والإملائية حتى نقارن ما قاله المستخدم بنص الآية.
export const normalize = (w) => String(w)
  .replace(/[ؐ-ًؚ-ٰٟۖ-ۭـ]/g, '')
  .replace(/[ٱأإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
  .replace(/[^ء-ي]/g, '')
const skeleton = (w) => normalize(w).replace(/[اويء]/g, '')

const distance = (a, b) => {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)])
  for (let j = 1; j <= b.length; j++) dp[0][j] = j
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
  return dp[a.length][b.length]
}
export const sameWord = (heard, expected) => {
  const a = normalize(heard), b = normalize(expected)
  if (!a || !b) return false
  if (a === b || skeleton(a) === skeleton(b)) return true
  const longest = Math.max(a.length, b.length)
  return longest >= 3 && 1 - distance(a, b) / longest >= 0.72
}

const stripBismillah = (words) => words.length > 4 && normalize(words[0]).startsWith('بسم') && normalize(words[1]).includes('له') ? words.slice(4) : words

const isEdge = typeof navigator !== 'undefined' && /Edg\//.test(navigator.userAgent)
const SpeechRecognition = typeof window !== 'undefined' ? (window.SpeechRecognition || window.webkitSpeechRecognition) : null

export default function Tasmee({ ayahs, surahNo, surahName, range, onFinish, onGoMemorize }) {
  // قائمة الكلمات المتوقعة مرتبة مع رقم الآية.
  const words = useMemo(() => ayahs.flatMap(a => {
    let list = a.text.split(/\s+/).filter(w => normalize(w))
    if (a.numberInSurah === 1 && Number(surahNo) !== 1) list = stripBismillah(list)
    return list.map((text, i) => ({ text, ayah: a.numberInSurah, last: i === list.length - 1 }))
  }), [ayahs, surahNo])

  const [status, setStatus] = useState([]) // 'ok' | 'missed' | 'hint' لكل كلمة
  const [pointer, setPointer] = useState(0)
  const [listening, setListening] = useState(false)
  const [showText, setShowText] = useState(false)
  const [heard, setHeard] = useState('')
  const [extra, setExtra] = useState(0)
  const [micError, setMicError] = useState('')
  const recRef = useRef(null)
  const wantListen = useRef(false)
  const state = useRef({ pointer: 0, status: [] })
  const finishedRef = useRef(false)
  const micStream = useRef(null)
  const restarts = useRef(0)
  const gotSomething = useRef(false)
  const [meterStream, setMeterStream] = useState(null)
  const trackRef = useRef(null)
  const usedLoopbackFix = useRef(false)
  const useTrack = useRef(true)
  const hintTimer = useRef(null)
  const [silentHint, setSilentHint] = useState(false)

  const reset = () => {
    stop()
    state.current = { pointer: 0, status: [] }
    finishedRef.current = false
    setStatus([]); setPointer(0); setHeard(''); setExtra(0); setMicError('')
  }
  useEffect(reset, [words])
  useEffect(() => () => { wantListen.current = false; try { recRef.current?.abort?.() } catch { /* ignore */ } micStream.current?.getTracks().forEach(t => t.stop()) }, [])

  const commit = () => { setPointer(state.current.pointer); setStatus([...state.current.status]) }

  // مطابقة كلمة مسموعة: نقبلها إن طابقت الكلمة المتوقعة، أو إحدى الكلمتين بعدها (فتُعدّ السابقة منسية).
  const consume = (spoken) => {
    const s = state.current
    if (s.pointer >= words.length) return
    for (let k = 0; k <= 2 && s.pointer + k < words.length; k++) {
      if (sameWord(spoken, words[s.pointer + k].text)) {
        for (let m = 0; m < k; m++) s.status[s.pointer + m] = 'missed'
        s.status[s.pointer + k] = 'ok'
        s.pointer += k + 1
        return
      }
    }
    setExtra(v => v + 1)
  }

  const finishIfDone = () => {
    if (state.current.pointer >= words.length && !finishedRef.current) {
      finishedRef.current = true
      stop()
      const ok = state.current.status.filter(x => x === 'ok').length
      const st = state.current.status
      onFinish?.(Math.round((ok / words.length) * 100), { missed: words.filter((_, i) => st[i] === 'missed').map(w => w.text), hints: st.filter(x => x === 'hint').length })
    }
  }

  const ERRORS = {
    'not-allowed': MIC_MESSAGES.NotAllowedError,
    'service-not-allowed': 'خدمة التعرف على الكلام غير متاحة في هذا المتصفح. استخدم Google Chrome (وليس متصفحًا مدمجًا داخل تطبيق).',
    'audio-capture': MIC_MESSAGES.NotFoundError,
    'network': 'تعذر الوصول لخدمة Google لتحويل الكلام إلى نص. تأكد من الإنترنت، وأغلق أي VPN أو إضافة لحجب الإعلانات، واستخدم Google Chrome (وليس Brave أو Opera)، ثم حاول مرة أخرى.',
    'language-not-supported': 'المتصفح لا يدعم التعرف على العربية. استخدم Google Chrome.',
    'bad-grammar': 'حدث خطأ في التعرف على الكلام. حاول مرة أخرى.'
  }
  const fail = (text) => { wantListen.current = false; setMicError(text); try { recRef.current?.abort?.() } catch { /* ignore */ } releaseMic(); setListening(false); setHeard('') }
  const releaseMic = () => { micStream.current?.getTracks().forEach(t => t.stop()); micStream.current = null; setMeterStream(null) }

  const start = async () => {
    if (!SpeechRecognition) return
    setMicError('')
    // نطلب إذن الميكروفون أولًا لنعرف سبب أي مشكلة بوضوح ونعرض مؤشر الصوت.
    // نفتح الميكروفون الحقيقي بأنفسنا (ونتجنب Stereo Mix)، ثم نمرّر صوته مباشرة لخدمة التعرف على الكلام،
    // فلا يحتاج المستخدم لتغيير أي إعداد في المتصفح.
    const { stream, error, loopbackDefault } = await openMic()
    if (error) { setMicError(error); return }
    const track = stream.getAudioTracks()[0]
    trackRef.current = track
    usedLoopbackFix.current = loopbackDefault
    micStream.current = stream
    setMeterStream(stream)
    const rec = new SpeechRecognition()
    rec.lang = 'ar-SA'
    rec.continuous = true
    rec.interimResults = true
    rec.maxAlternatives = 1
    restarts.current = 0
    rec.onstart = () => { gotSomething.current = gotSomething.current || false }
    rec.onresult = (e) => {
      restarts.current = 0
      gotSomething.current = true
      setSilentHint(false)
      let interim = ''
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const text = e.results[i][0].transcript
        if (e.results[i].isFinal) text.split(/\s+/).filter(Boolean).forEach(consume)
        else interim += text
      }
      setHeard(interim)
      commit()
      finishIfDone()
    }
    rec.onerror = (e) => {
      if (e.error === 'no-speech' || e.error === 'aborted') return
      // بعض إصدارات المتصفح لا تقبل تمرير الميكروفون مباشرة فتعطي خطأ «network»:
      // نرجع مرة واحدة للطريقة العادية (ميكروفون المتصفح) قبل إظهار أي رسالة.
      if (useTrack.current && (e.error === 'network' || e.error === 'not-allowed' || e.error === 'audio-capture' || e.error === 'service-not-allowed') && navigator.onLine !== false) {
        useTrack.current = false
        restarts.current = 0
        return // onend سيعيد التشغيل بدون المسار
      }
      fail(ERRORS[e.error] || `تعذر التعرف على الكلام (${e.error}). حاول مرة أخرى أو استخدم Google Chrome.`)
    }
    rec.onend = () => {
      if (!wantListen.current) { setListening(false); return }
      // إعادة التشغيل التلقائي مع حد أقصى حتى لا ندخل في حلقة صامتة.
      restarts.current += 1
      if (restarts.current > 6 && !gotSomething.current) { fail(usedLoopbackFix.current ? 'المتصفح لم يسمع صوتك. حدّث المتصفح لآخر إصدار، أو ' + BROWSER_MIC_HELP.replace('المتصفح نفسه مضبوط على «Stereo Mix» بدل الميكروفون. لإصلاحه: ', '') : 'الميكروفون يعمل لكن المتصفح لا يحوّل الكلام إلى نص. جرّب Google Chrome على الكمبيوتر، وتأكد من الاتصال بالإنترنت.'); return }
      setTimeout(() => { if (wantListen.current) { try { startOn(rec, useTrack.current ? trackRef.current : null) } catch { /* already started */ } } }, 250)
    }
    recRef.current = rec
    wantListen.current = true
    clearTimeout(hintTimer.current)
    hintTimer.current = setTimeout(() => { if (wantListen.current && !gotSomething.current) setSilentHint(true) }, 9000)
    gotSomething.current = false
    useTrack.current = true
    try { startOn(rec, track); setListening(true) } catch { fail('تعذر بدء التعرف على الكلام. أعد تحميل الصفحة وحاول مرة أخرى.') }
  }
  function stop() { clearTimeout(hintTimer.current); setSilentHint(false); wantListen.current = false; try { recRef.current?.stop?.() } catch { /* ignore */ } releaseMic(); setListening(false); setHeard('') }

  const hint = () => {
    const s = state.current
    if (s.pointer >= words.length) return
    s.status[s.pointer] = 'hint'
    s.pointer += 1
    commit(); finishIfDone()
  }

  const okCount = status.filter(x => x === 'ok').length
  const missedCount = status.filter(x => x === 'missed').length
  const hintCount = status.filter(x => x === 'hint').length
  const done = pointer >= words.length && words.length > 0
  const score = words.length ? Math.round((okCount / words.length) * 100) : 0

  if (!ayahs.length) return <div className="empty-state"><h3>اختر مقطعًا أولًا</h3><p>حدد السورة والآيات من صفحة الحفظ، ثم عد هنا لتسميعها.</p><button className="primary-button" onClick={onGoMemorize}>اذهب إلى الحفظ</button></div>

  return <div className="tasmee">
    <div className="tasmee-head">
      <div><b>{surahName}</b><small>الآيات {range} · {fmt(words.length)} كلمة</small></div>
      <div className="tasmee-legend"><span className="lg ok">صحيحة</span><span className="lg missed">منسية</span><span className="lg hint">بتلميح</span></div>
    </div>

    {!SpeechRecognition && <div className="tasmee-warning">متصفحك لا يدعم التعرف على الصوت. استخدم Google Chrome أو Microsoft Edge (على الكمبيوتر أو أندرويد)، أو Safari على آيفون.</div>}
    {isEdge && !micError && <div className="edge-tip">💡 التسميع يعمل بشكل أفضل على <b>Google Chrome</b>. إن لم يسمعك هنا في Edge فافتح الموقع من Chrome.</div>}
    {micError && <div className="mic-error"><AlertTriangle size={16}/> <span>{micError}</span></div>}

    <div className={showText ? 'tasmee-text show-all' : 'tasmee-text'} aria-live="polite">
      {words.map((w, i) => {
        const st = status[i]
        const cls = st ? `tw ${st}` : i === pointer ? 'tw current' : 'tw hidden'
        return <span key={i}><span className={cls}>{st || showText ? w.text : '•••'}</span>{w.last && <span className="ayah-end">﴿{fmt(w.ayah)}﴾</span>}{' '}</span>
      })}
    </div>

    {listening && <MicMeter stream={meterStream}/>}
    {listening && silentHint && <div className="mic-error"><AlertTriangle size={16}/> <span>الميكروفون يسمعك (المؤشر يتحرك)، لكن خدمة تحويل الكلام إلى نص في المتصفح تستمع لجهاز صوت آخر. الحل مرة واحدة: حدّث Chrome من القائمة ⋮ ← مساعدة ← حول Google Chrome، أو افتح chrome://settings/content/microphone واختر الميكروفون الحقيقي (مثل Microphone Array) بدل «Stereo Mix»، ثم أعد تحميل الصفحة.</span></div>}
    <div className="tasmee-live">{listening ? (heard ? <>أسمع: <b>{heard}</b></> : 'أنا أستمع... ابدأ التلاوة من موضعك.') : done ? '' : 'اضغط «ابدأ التسميع» ثم اقرأ من حفظك، وستظهر الكلمات كلما قرأتها صحيحة.'}</div>

    {done && <div className="tasmee-result">
      <div className="score-ring" style={{ '--progress': `${score}%` }}><strong>{fmt(score)}٪</strong></div>
      <div><h3>{score >= 90 ? 'ما شاء الله! حفظ متقن' : score >= 70 ? 'أحسنت، راجع الكلمات المنسية' : 'تحتاج مراجعة هذا المقطع مرة أخرى'}</h3>
        <p>{fmt(okCount)} صحيحة · {fmt(missedCount)} منسية · {fmt(hintCount)} بتلميح{extra ? ` · ${fmt(extra)} كلمة زائدة` : ''}</p></div>
    </div>}

    <div className="tasmee-controls">
      {!done && (listening
        ? <button className="play-btn" onClick={stop}><MicOff size={20}/><span>إيقاف</span></button>
        : <button className="play-btn" onClick={start} disabled={!SpeechRecognition}><Mic size={20}/><span>{pointer > 0 ? 'استكمال التسميع' : 'ابدأ التسميع'}</span></button>)}
      {!done && <button className="saved-btn" onClick={hint}><Lightbulb size={16}/> تلميح بالكلمة التالية</button>}
      <button className="saved-btn" onClick={() => setShowText(v => !v)}>{showText ? <EyeOff size={16}/> : <Eye size={16}/>} {showText ? 'إخفاء النص' : 'إظهار النص'}</button>
      <button className="saved-btn" onClick={reset}><RotateCcw size={16}/> إعادة</button>
    </div>
    <p className="tasmee-note"><Check size={13}/> التصحيح يعتمد على التعرف الآلي على الكلام، فقد يخطئ أحيانًا في الكلمات المتشابهة أو مع الضوضاء، ولا يحكم على أحكام التجويد. اقرأ بوضوح وبسرعة معتدلة.</p>
  </div>
}
