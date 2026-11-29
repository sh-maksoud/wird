import { useEffect, useState } from 'react'
import { Bell, CalendarPlus } from 'lucide-react'
import useLocalStorage from '../hooks/useLocalStorage'

// تذكير يومي: (١) حدث متكرر يُضاف لتقويم الجوال بمنبّه، ويعمل حتى والموقع مغلق.
// (٢) إشعار من المتصفح وقت الورد إن كان الموقع مفتوحًا.
const pad = (n) => String(n).padStart(2, '0')

const buildIcs = (time) => {
  const [h, m] = time.split(':').map(Number)
  const d = new Date(); d.setHours(h, m, 0, 0)
  const stamp = (x) => `${x.getFullYear()}${pad(x.getMonth() + 1)}${pad(x.getDate())}T${pad(x.getHours())}${pad(x.getMinutes())}00`
  const end = new Date(d.getTime() + 20 * 60000)
  const url = typeof location !== 'undefined' ? location.origin : ''
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Wird//AR', 'CALSCALE:GREGORIAN', 'BEGIN:VEVENT',
    `UID:wird-daily-${Date.now()}@wird`, `DTSTAMP:${stamp(new Date())}`, `DTSTART:${stamp(d)}`, `DTEND:${stamp(end)}`,
    'RRULE:FREQ=DAILY', 'SUMMARY:وِرد 🌙 وقت ورد القرآن', `DESCRIPTION:افتح وِرد وأكمل وردك اليومي ${url}`, url ? `URL:${url}` : '',
    'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:وقت ورد القرآن', 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].filter(Boolean).join('\r\n')
}

export default function Reminder({ onToast }) {
  const [time, setTime] = useLocalStorage('wird-reminder-time', '20:00')
  const [notify, setNotify] = useLocalStorage('wird-reminder-notify', false)
  const [perm, setPerm] = useState(() => (typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'))

  // إشعار داخل المتصفح عند حلول الوقت (مرة يوميًا).
  useEffect(() => {
    if (!notify || perm !== 'granted') return
    const check = () => {
      const now = new Date()
      const key = `wird-notified-${now.toDateString()}`
      if (`${pad(now.getHours())}:${pad(now.getMinutes())}` === time && !localStorage.getItem(key)) {
        localStorage.setItem(key, '1')
        try { new Notification('وِرد 🌙', { body: 'حان وقت وردك اليومي من القرآن', icon: '/icon-192.png', tag: 'wird-daily' }) } catch { /* ignore */ }
      }
    }
    const id = setInterval(check, 30000); check()
    return () => clearInterval(id)
  }, [notify, perm, time])

  const addToCalendar = () => {
    const blob = new Blob([buildIcs(time)], { type: 'text/calendar;charset=utf-8' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob); a.download = 'wird-reminder.ics'
    document.body.appendChild(a); a.click(); a.remove()
    setTimeout(() => URL.revokeObjectURL(a.href), 2000)
    onToast?.('افتح الملف الذي نُزِّل وأضفه للتقويم، وسيذكّرك كل يوم 🌙')
  }

  const toggleNotify = async () => {
    if (notify) { setNotify(false); return }
    if (perm === 'unsupported') { onToast?.('المتصفح لا يدعم الإشعارات. استخدم «أضف للتقويم».'); return }
    const p = perm === 'granted' ? 'granted' : await Notification.requestPermission()
    setPerm(p)
    if (p === 'granted') { setNotify(true); onToast?.('سيصلك إشعار وقت الورد ما دام الموقع مفتوحًا.') }
    else onToast?.('لم يُسمح بالإشعارات. يمكنك استخدام «أضف للتقويم» بدلًا منها.')
  }

  return <div className="reminder-box">
    <div className="rb-head"><Bell size={18}/> <b>التذكير اليومي</b></div>
    <div className="rb-row">
      <label>وقت الورد <input type="time" value={time} onChange={e => setTime(e.target.value)}/></label>
      <button className="primary-button" onClick={addToCalendar}><CalendarPlus size={15}/> أضف للتقويم (يعمل والموقع مغلق)</button>
      <button className={notify ? 'saved-btn is-saved' : 'saved-btn'} onClick={toggleNotify}><Bell size={15}/> {notify ? 'الإشعار مفعّل' : 'إشعار من المتصفح'}</button>
    </div>
    <small>«أضف للتقويم» يضع منبّهًا يوميًا في تقويم جوالك أو كمبيوترك. أما إشعار المتصفح فيعمل فقط والموقع مفتوح.</small>
  </div>
}
