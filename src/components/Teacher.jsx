import { useState } from 'react'
import { GraduationCap, Send, Copy } from 'lucide-react'
import { fmt, encodeLink, shareText } from '../data/quran'
import useLocalStorage from '../hooks/useLocalStorage'

// وضع المعلّم: يُنشئ واجب تسميع في رابط يرسله للطلاب (بدون حسابات ولا خادم).
// الطالب يفتح الرابط فيظهر له الواجب، ويسمّع، ثم يرسل نتيجته للمعلّم بواتساب.
export default function Teacher({ surahs, currentSurah, currentFrom, currentTo, onToast }) {
  const [teacher, setTeacher] = useLocalStorage('wird-teacher-name', '')
  const [surah, setSurah] = useState(Number(currentSurah) || 1)
  const [from, setFrom] = useState(Number(currentFrom) || 1)
  const [to, setTo] = useState(Number(currentTo) || 5)
  const [note, setNote] = useState('')
  const [due, setDue] = useState('')
  const [link, setLink] = useState('')

  const s = surahs.find(x => x.number === Number(surah))
  const max = s?.numberOfAyahs || 286
  const name = s?.name.replace(/^سُورَةُ\s*/, 'سورة ') || ''

  const create = async () => {
    const f = Math.max(1, Math.min(max, Number(from) || 1)), t = Math.max(f, Math.min(max, Number(to) || f))
    const code = await encodeLink({ t: teacher.trim(), s: Number(surah), f, e: t, n: note.trim(), d: due })
    const url = `${location.origin}/#task=${code}`
    setLink(url)
    try { await navigator.clipboard?.writeText(url) } catch { /* ignore */ }
    onToast?.('أُنشئ رابط الواجب ونُسخ. أرسله للطلاب.')
  }
  const send = () => shareText(`📖 واجب تسميع${teacher ? ` من ${teacher}` : ''}: ${name}، الآيات ${fmt(from)}–${fmt(to)}${due ? ` — قبل ${new Date(due).toLocaleDateString('ar-EG', { day: 'numeric', month: 'long' })}` : ''}${note ? `\n${note}` : ''}\nافتح الرابط، احفظ ثم سمّع، وأرسل لي النتيجة:`, link)

  return <div className="teacher">
    <p className="review-explain">أنشئ واجب تسميع وأرسل رابطه للطلاب (واتساب أو أي تطبيق). عند فتح الرابط يظهر للطالب الواجب، فيستمع ويحفظ ثم يسمّع، ويضغط «أرسل النتيجة للمعلّم» فتصلك نسبته والكلمات التي نسيها.</p>
    <div className="t-grid">
      <label>اسم المعلّم/ة<input value={teacher} onChange={e => setTeacher(e.target.value)} placeholder="مثال: أ. شيماء" maxLength={40}/></label>
      <label>السورة<select value={surah} onChange={e => { setSurah(Number(e.target.value)); setFrom(1); setTo(Math.min(5, surahs.find(x => x.number === Number(e.target.value))?.numberOfAyahs || 5)); setLink('') }}>{surahs.map(x => <option key={x.number} value={x.number}>{fmt(x.number)}. {x.name.replace(/^سُورَةُ\s*/, '')}</option>)}</select></label>
      <label>من الآية<input type="number" min={1} max={max} value={from} onChange={e => { setFrom(e.target.value); setLink('') }}/></label>
      <label>إلى الآية<input type="number" min={1} max={max} value={to} onChange={e => { setTo(e.target.value); setLink('') }}/></label>
      <label>آخر موعد (اختياري)<input type="date" value={due} onChange={e => { setDue(e.target.value); setLink('') }}/></label>
      <label className="wide">ملاحظة للطلاب (اختياري)<input value={note} onChange={e => { setNote(e.target.value); setLink('') }} placeholder="مثال: انتبهوا لأحكام المد" maxLength={120}/></label>
    </div>
    <div className="t-actions">
      <button className="primary-button" onClick={create}><GraduationCap size={16}/> أنشئ رابط الواجب</button>
      {link && <><button className="saved-btn" onClick={send}><Send size={15}/> أرسل للطلاب</button><button className="saved-btn" onClick={async () => { try { await navigator.clipboard.writeText(link); onToast?.('نُسخ الرابط.') } catch { /* ignore */ } }}><Copy size={15}/> نسخ الرابط</button></>}
    </div>
    {link && <div className="t-link" dir="ltr">{link.slice(0, 70)}…</div>}
  </div>
}
