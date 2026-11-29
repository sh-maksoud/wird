import { useMemo, useState } from 'react'
import { CalendarCheck, Target } from 'lucide-react'
import { fmt, buildIndex, dayKey, daysUntil, countLabel } from '../data/quran'
import useLocalStorage from '../hooks/useLocalStorage'

// خطة الحفظ: يختار المستخدم ما يريد حفظه وموعد الختم، فنحسب الورد اليومي المناسب.
export default function Plan({ surahs, completed, goal, onSetGoal }) {
  const [plan, setPlan] = useLocalStorage('wird-plan', null)
  const [target, setTarget] = useState(plan?.target ?? '30')
  const [deadline, setDeadline] = useState(plan?.deadline ?? (() => { const d = new Date(); d.setMonth(d.getMonth() + 3); return dayKey(d) })())

  const idx = useMemo(() => buildIndex(surahs, completed), [surahs, completed])

  const calc = (t, dl) => {
    if (!idx) return null
    let from = 0, to = idx.total - 1, label = 'القرآن كاملًا'
    if (t !== 'all') {
      const nums = t.split('-').map(Number)
      const a = idx.juz[nums[0] - 1], b = idx.juz[(nums[1] || nums[0]) - 1]
      from = a.start; to = b.end
      label = nums[1] ? `الأجزاء ${fmt(nums[0])}–${fmt(nums[1])}` : `الجزء ${fmt(nums[0])}`
    }
    let done = 0
    for (let g = from; g <= to; g++) if (idx.memorized.has(g)) done++
    const size = to - from + 1
    const remaining = size - done
    const days = Math.max(1, daysUntil(dl))
    const daily = Math.max(1, Math.ceil(remaining / days))
    return { label, size, done, remaining, days, daily, pct: Math.round((done / size) * 100) }
  }

  const preview = calc(target, deadline)
  const active = plan ? calc(plan.target, plan.deadline) : null
  const late = active && active.days <= 0

  const save = () => {
    if (!preview) return
    setPlan({ target, deadline, createdAt: dayKey() })
    onSetGoal(Math.min(preview.daily, 300))
  }

  return <div className="plan-box">
    <div className="map-head"><h3><CalendarCheck size={20}/> خطة الحفظ</h3>{active && <span>{active.label} · {fmt(active.pct)}٪</span>}</div>

    {active && <div className="plan-active">
      <div className="plan-bar"><span style={{ width: `${active.pct}%` }}/></div>
      <div className="plan-facts">
        <div><b>{fmt(active.done)}</b><small>آية محفوظة</small></div>
        <div><b>{fmt(active.remaining)}</b><small>آية متبقية</small></div>
        <div><b>{late ? '—' : fmt(active.days)}</b><small>{late ? 'انتهى الموعد' : 'يومًا حتى الموعد'}</small></div>
        <div><b>{fmt(active.daily)}</b><small>آيات يوميًا</small></div>
      </div>
      <p className="plan-note">{active.remaining === 0 ? 'ما شاء الله! أتممت خطتك. اختر خطة جديدة 🌙' : goal == null ? `هدفك اليومي «سورة كاملة». تحتاج في المتوسط ${countLabel(active.daily, 'آية', 'آيات', 'آية')} يوميًا لتختم في الموعد.` : goal >= active.daily ? `هدفك اليومي (${fmt(goal)}) يكفي لإتمام الخطة في موعدها بإذن الله.` : `هدفك اليومي الحالي (${fmt(goal)}) أقل من المطلوب. تحتاج ${countLabel(active.daily, 'آية', 'آيات', 'آية')} يوميًا لتختم في الموعد.`}</p>
    </div>}

    <div className="plan-form">
      <label>أريد حفظ
        <select value={target} onChange={e => setTarget(e.target.value)}>
          <option value="30">جزء عمّ (٣٠)</option>
          <option value="29">جزء تبارك (٢٩)</option>
          <option value="28">جزء قد سمع (٢٨)</option>
          <option value="29-30">آخر جزأين (٢٩–٣٠)</option>
          <option value="26-30">آخر خمسة أجزاء</option>
          {Array.from({ length: 27 }, (_, i) => <option key={i + 1} value={String(i + 1)}>الجزء {fmt(i + 1)}</option>)}
          <option value="all">القرآن كاملًا</option>
        </select>
      </label>
      <label>قبل تاريخ
        <input type="date" value={deadline} min={dayKey()} onChange={e => setDeadline(e.target.value)}/>
      </label>
    </div>
    {preview && <p className="plan-preview"><Target size={15}/> {preview.remaining ? <>تحتاج <b>{countLabel(preview.daily, 'آية', 'آيات', 'آية')}</b> يوميًا لمدة {countLabel(preview.days, 'يوم', 'أيام', 'يومًا')} لحفظ {preview.label} ({countLabel(preview.remaining, 'آية متبقية', 'آيات متبقية', 'آية متبقية')}).</> : <>لقد حفظت {preview.label} كاملًا، ما شاء الله!</>}</p>}
    <button className="primary-button" onClick={save} disabled={!preview || !preview.remaining}>{plan ? 'تحديث الخطة' : 'اعتمد الخطة واجعلها هدفي اليومي'}</button>
    {plan && <button className="link-btn plan-cancel" onClick={() => setPlan(null)}>إلغاء الخطة</button>}
  </div>
}
