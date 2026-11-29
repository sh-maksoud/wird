import { useEffect, useRef, useState } from 'react'

// تشخيص الميكروفون: يعيد رسالة عربية واضحة بسبب المشكلة.
export const micProblem = () => {
  if (typeof window === 'undefined') return 'unsupported'
  if (!window.isSecureContext) return 'insecure'
  if (!navigator.mediaDevices?.getUserMedia) return 'unsupported'
  return ''
}

export const MIC_MESSAGES = {
  insecure: 'الميكروفون لا يعمل إلا إذا فُتح الموقع من رابط آمن (https) أو من http://localhost. إن كنت تفتحه بعنوان مثل 192.168… أو كملف، افتحه من http://localhost:5173 أو من رابط الموقع المنشور.',
  unsupported: 'هذا المتصفح لا يدعم الميكروفون. استخدم Google Chrome أو Microsoft Edge.',
  NotAllowedError: 'الميكروفون محظور. اضغط على أيقونة القفل 🔒 بجوار عنوان الموقع ← الميكروفون ← سماح، ثم أعد تحميل الصفحة. وفي ويندوز تأكد من: الإعدادات ← الخصوصية والأمان ← الميكروفون ← السماح لتطبيقات سطح المكتب.',
  NotFoundError: 'لم يُعثر على ميكروفون متصل بالجهاز. وصّل سماعة بميكروفون أو تأكد من تفعيله في إعدادات الصوت.',
  NotReadableError: 'الميكروفون مستخدم حاليًا في برنامج آخر (مثل Zoom أو Teams). أغلق البرنامج الآخر ثم حاول مرة أخرى.',
  OverconstrainedError: 'تعذر تشغيل الميكروفون بالإعدادات المطلوبة. جرّب ميكروفونًا آخر.',
  AbortError: 'توقف الميكروفون فجأة. حاول مرة أخرى.',
  default: 'تعذر تشغيل الميكروفون. تأكد من السماح به في المتصفح ثم أعد المحاولة.'
}

// يطلب إذن الميكروفون ويعيد { stream } أو { error: رسالة }
export const getSavedMic = () => { try { return JSON.parse(localStorage.getItem('wird-mic') || '""') } catch { return '' } }
// «Stereo Mix» وأمثاله تسجّل صوت الكمبيوتر نفسه لا صوت المستخدم، فنتجنبها.
export const isLoopback = (label = '') => /stereo mix|what u hear|loopback|wave out|ستريو/i.test(label)
const firstRealMic = async () => {
  try { return (await navigator.mediaDevices.enumerateDevices()).find(d => d.kind === 'audioinput' && d.deviceId && !['default', 'communications'].includes(d.deviceId) && !isLoopback(d.label)) || null } catch { return null }
}
export const BROWSER_MIC_HELP = 'المتصفح نفسه مضبوط على «Stereo Mix» بدل الميكروفون. لإصلاحه: اكتب في شريط العنوان edge://settings/content/microphone (أو chrome://settings/content/microphone في Chrome)، ومن القائمة أعلى الصفحة اختر «Microphone Array»، ثم أعد تحميل الموقع.'

// يطلب إذن الميكروفون ويعيد { stream, label, loopbackDefault } أو { error }
// raw = true للتسجيل: نوقف كتم الضوضاء وإلغاء الصدى لأنهما يقطعان الصوت بين الكلمات ومدّ التلاوة.
export const openMic = async (deviceId = getSavedMic(), raw = false) => {
  const p = micProblem()
  if (p) return { error: MIC_MESSAGES[p] }
  const audio = raw
    ? { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1, sampleRate: 48000 }
    : { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
  const get = (id) => navigator.mediaDevices.getUserMedia({ audio: id ? { ...audio, deviceId: { exact: id } } : audio })
  try {
    let stream = await get(deviceId)
    let label = stream.getAudioTracks()[0]?.label || ''
    let loopbackDefault = false
    // إن اختار المتصفح «Stereo Mix» تلقائيًا ننتقل للميكروفون الحقيقي.
    if (!deviceId && isLoopback(label)) {
      loopbackDefault = true
      const real = await firstRealMic()
      if (real) { stream.getTracks().forEach(t => t.stop()); stream = await get(real.deviceId); label = real.label }
    }
    return { stream, label, loopbackDefault }
  } catch (e) {
    if (deviceId && (e?.name === 'OverconstrainedError' || e?.name === 'NotFoundError')) return openMic('', raw)
    return { error: MIC_MESSAGES[e?.name] || MIC_MESSAGES.default }
  }
}

// قياس أعلى مستوى صوت في تسجيل لمعرفة هل هو صامت.
export const peakOf = async (blob) => {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext
    const ctx = new Ctx()
    const buf = await ctx.decodeAudioData(await blob.arrayBuffer())
    let peak = 0
    for (let c = 0; c < buf.numberOfChannels; c++) { const d = buf.getChannelData(c); for (let i = 0; i < d.length; i += 4) { const v = Math.abs(d[i]); if (v > peak) peak = v } }
    ctx.close().catch(() => {})
    return peak
  } catch { return null }
}

// قائمة لاختيار الميكروفون عند وجود أكثر من واحد.
export function MicSelect({ value, onChange, refresh }) {
  const [list, setList] = useState([])
  useEffect(() => {
    if (!navigator.mediaDevices?.enumerateDevices) return
    const load = () => navigator.mediaDevices.enumerateDevices().then(ds => setList(ds.filter(d => d.kind === 'audioinput' && d.deviceId && !isLoopback(d.label)))).catch(() => {})
    load()
    navigator.mediaDevices.addEventListener?.('devicechange', load)
    return () => navigator.mediaDevices.removeEventListener?.('devicechange', load)
  }, [value, refresh])
  if (list.length < 2) return null
  return <label className="mic-select">الميكروفون:
    <select value={value} onChange={e => { const v = e.target.value; try { localStorage.setItem('wird-mic', JSON.stringify(v)) } catch { /* ignore */ } onChange(v) }}>
      <option value="">الافتراضي في الجهاز</option>
      {list.filter(d => d.deviceId !== 'default' && d.deviceId !== 'communications').map((d, i) => <option key={d.deviceId} value={d.deviceId}>{d.label || `ميكروفون ${i + 1}`}</option>)}
    </select>
  </label>
}

// مؤشر مستوى الصوت: يتحرك عندما يلتقط الميكروفون صوتًا.
export function MicMeter({ stream }) {
  const [level, setLevel] = useState(0)
  const raf = useRef(0)
  useEffect(() => {
    if (!stream) return
    const Ctx = window.AudioContext || window.webkitAudioContext
    if (!Ctx) return
    const ctx = new Ctx()
    const src = ctx.createMediaStreamSource(stream)
    const an = ctx.createAnalyser()
    an.fftSize = 512
    src.connect(an)
    const data = new Uint8Array(an.fftSize)
    const tick = () => {
      an.getByteTimeDomainData(data)
      let sum = 0
      for (let i = 0; i < data.length; i++) { const v = (data[i] - 128) / 128; sum += v * v }
      setLevel(Math.min(1, Math.sqrt(sum / data.length) * 4))
      raf.current = requestAnimationFrame(tick)
    }
    tick()
    return () => { cancelAnimationFrame(raf.current); src.disconnect(); ctx.close().catch(() => {}) }
  }, [stream])
  const bars = 12
  return <div className="mic-meter" aria-label="مستوى صوت الميكروفون">
    {Array.from({ length: bars }, (_, i) => <span key={i} className={level * bars > i ? 'on' : ''}/>)}
    <small>{level > 0.08 ? 'أسمعك ✓' : 'تكلّم ليتحرك المؤشر'}</small>
  </div>
}
