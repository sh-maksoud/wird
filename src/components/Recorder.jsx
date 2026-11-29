import { useEffect, useRef, useState } from 'react'
import { Mic, Square, Play, ArrowLeftRight, Download, AlertTriangle, Trash2 } from 'lucide-react'
import { fmt } from '../data/quran'
import { openMic, micProblem, MIC_MESSAGES, MicMeter, MicSelect, getSavedMic, peakOf } from './Mic'

const pickMime = () => {
  if (typeof window.MediaRecorder === 'undefined' || !window.MediaRecorder.isTypeSupported) return ''
  return ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'].find(t => window.MediaRecorder.isTypeSupported(t)) || ''
}

// تسجيل تلاوة المستخدم ومقارنتها بتلاوة الشيخ للآية الحالية.
export default function Recorder({ audioUrl, segment, ayahNo, onBeforePlay }) {
  const [recording, setRecording] = useState(false)
  const [stream, setStream] = useState(null)
  const [url, setUrl] = useState('')
  const [seconds, setSeconds] = useState(0)
  const [msg, setMsg] = useState(() => { const p = micProblem(); return p ? MIC_MESSAGES[p] : (typeof window.MediaRecorder === 'undefined' ? MIC_MESSAGES.unsupported : '') })
  const [phase, setPhase] = useState('') // 'sheikh' | 'mine'
  const recRef = useRef(null)
  const chunks = useRef([])
  const timer = useRef(null)
  const sheikh = useRef(null)
  const mine = useRef(null)
  const urlRef = useRef('')
  const [micId, setMicId] = useState(getSavedMic)

  useEffect(() => () => {
    clearInterval(timer.current); sheikh.current?.pause(); mine.current?.pause()
    recRef.current?.stream?.getTracks().forEach(t => t.stop())
    if (urlRef.current) URL.revokeObjectURL(urlRef.current)
  }, [])

  const stopAll = () => { sheikh.current?.pause(); mine.current?.pause(); setPhase('') }

  const start = async () => {
    setMsg(''); stopAll(); onBeforePlay?.()
    if (typeof window.MediaRecorder === 'undefined') { setMsg(MIC_MESSAGES.unsupported); return }
    const { stream: s, error } = await openMic(micId, true)
    if (error) { setMsg(error); return }
    try {
      const mime = pickMime()
      const opts = { audioBitsPerSecond: 128000, ...(mime ? { mimeType: mime } : {}) }
      const rec = new MediaRecorder(s, opts)
      chunks.current = []
      rec.ondataavailable = e => { if (e.data && e.data.size) chunks.current.push(e.data) }
      rec.onstop = () => {
        s.getTracks().forEach(t => t.stop())
        setStream(null)
        if (!chunks.current.length) { setMsg('لم يُسجَّل أي صوت. تأكد أن الميكروفون يعمل ثم سجّل مرة أخرى.'); return }
        const blob = new Blob(chunks.current, { type: rec.mimeType || mime || 'audio/webm' })
        if (urlRef.current) URL.revokeObjectURL(urlRef.current)
        urlRef.current = URL.createObjectURL(blob)
        setUrl(urlRef.current)
        // فحص التسجيل: هل التقط الميكروفون صوتًا فعلًا؟
        peakOf(blob).then(peak => {
          if (peak != null && peak < 0.01) setMsg('التسجيل صامت: الميكروفون المختار لم يلتقط أي صوت. ' + (document.querySelector('.mic-select') ? 'اختر ميكروفونًا آخر من القائمة أعلاه وسجّل مرة أخرى.' : 'تأكد أن الميكروفون غير مكتوم، ومن إعدادات ويندوز ← النظام ← الصوت ← الإدخال اختر الميكروفون الصحيح وارفع مستواه.'))
          else if (peak != null && peak < 0.05) setMsg('صوت التسجيل منخفض جدًا. اقترب من الميكروفون أو ارفع مستواه من إعدادات الصوت في ويندوز.')
        })
      }
      rec.onerror = () => { setMsg(MIC_MESSAGES.AbortError); setRecording(false); clearInterval(timer.current) }
      rec.start(1000) // نجمع البيانات كل ثانية حتى لا يضيع التسجيل
      recRef.current = rec
      setStream(s)
      setRecording(true); setSeconds(0)
      timer.current = setInterval(() => setSeconds(x => x + 1), 1000)
    } catch {
      s.getTracks().forEach(t => t.stop())
      setMsg('المتصفح لم يستطع بدء التسجيل. جرّب Google Chrome.')
    }
  }
  const stop = () => {
    clearInterval(timer.current)
    setRecording(false)
    try { if (recRef.current?.state !== 'inactive') recRef.current?.stop() } catch { /* ignore */ }
  }

  // تصفير: حذف التسجيل والرجوع للخطوة الأولى.
  const clearRec = () => { stopAll(); if (urlRef.current) URL.revokeObjectURL(urlRef.current); urlRef.current = ''; setUrl(''); setMsg(''); setSeconds(0) }

  const playMine = () => {
    if (!url) return
    stopAll(); onBeforePlay?.()
    const a = new Audio(url)
    a.volume = 1
    mine.current = a
    setPhase('mine')
    a.onended = () => setPhase('')
    a.play().catch(() => { setPhase(''); setMsg('تعذر تشغيل التسجيل.') })
  }

  // تشغيل مقطع الشيخ للآية الحالية ثم تسجيلك مباشرة.
  const compare = () => {
    if (!url) return
    if (!audioUrl || !segment) { setMsg('لا تتوفر تلاوة الشيخ لهذه الآية الآن، سأشغّل تسجيلك فقط.'); playMine(); return }
    stopAll(); onBeforePlay?.()
    const a = new Audio()
    a.preload = 'auto'
    sheikh.current = a
    setPhase('sheikh')
    const startAt = segment.start / 1000, end = segment.end / 1000
    let done = false
    const finish = () => { if (done) return; done = true; a.pause(); setTimeout(playMine, 500) }
    a.addEventListener('loadedmetadata', () => { a.currentTime = startAt; a.play().catch(() => { setPhase(''); setMsg('تعذر تشغيل تلاوة الشيخ.') }) }, { once: true })
    a.ontimeupdate = () => { if (a.currentTime >= end) finish() }
    a.onended = finish
    a.onerror = () => { setMsg('تعذر تحميل تلاوة الشيخ. تحقق من الإنترنت.'); setPhase('') }
    a.src = audioUrl
  }

  const blocked = !!micProblem() || typeof window.MediaRecorder === 'undefined'
  return <div className="recorder">
    <div className="recorder-title"><Mic size={16}/> سجّل تلاوتك وقارنها بالشيخ{ayahNo ? ` (الآية ${fmt(ayahNo)})` : ''}</div>
    <ol className="recorder-steps"><li className={recording || url ? 'done' : 'now'}>اضغط «ابدأ التسجيل» واقرأ الآية</li><li className={url ? 'done' : recording ? 'now' : ''}>اضغط «إيقاف التسجيل»</li><li className={url ? 'now' : ''}>استمع لتسجيلك أو قارنيه بالشيخ</li></ol>
    <div className="recorder-controls">
      {recording
        ? <button className="rec-btn live" onClick={stop}><Square size={15} fill="currentColor"/> إيقاف التسجيل <span className="rec-time">{fmt(Math.floor(seconds / 60))}:{fmt(seconds % 60).padStart(2, '٠')}</span></button>
        : <button className="rec-btn" onClick={start} disabled={blocked}><span className="rec-dot"/> {url ? 'تسجيل جديد' : 'ابدأ التسجيل'}</button>}
      <button className="saved-btn" disabled={!url || recording} onClick={playMine} title={!url ? 'سجّل أولًا ثم أوقف التسجيل' : ''}><Play size={15}/> تسجيلي</button>
      <button className="saved-btn" disabled={!url || recording} onClick={compare} title={!url ? 'سجّل أولًا ثم أوقف التسجيل' : ''}><ArrowLeftRight size={15}/> قارن بالشيخ</button>
      {url && !recording && <a className="saved-btn" href={url} download={`تلاوتي-${ayahNo || ''}.webm`}><Download size={15}/> تنزيل</a>}
      {url && !recording && <button className="saved-btn" onClick={clearRec}><Trash2 size={15}/> مسح التسجيل</button>}
    </div>
    {!recording && <MicSelect value={micId} onChange={setMicId} refresh={url}/>}
    {recording && <MicMeter stream={stream}/>}
    {url && !recording && <audio key={url} className="rec-audio" controls src={url} onPlay={() => onBeforePlay?.()}/>}
    {!url && !recording && !msg && <small className="recorder-hint">زرّا «تسجيلي» و«قارن بالشيخ» يعملان بعد أن تسجّل وتضغط «إيقاف التسجيل».</small>}
    {phase && <div className="recorder-phase"><span className="eq"><i/><i/><i/><i/></span>{phase === 'sheikh' ? 'تلاوة الشيخ…' : 'تلاوتك…'}</div>}
    {msg && <div className="mic-error"><AlertTriangle size={16}/> <span>{msg}</span></div>}
  </div>
}
