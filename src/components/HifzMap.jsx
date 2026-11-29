import { useMemo, useState } from 'react'
import { fmt, JUZ_STARTS, parseId } from '../data/quran'

// خريطة الحفظ: الأجزاء الثلاثون ملوّنة بنسبة ما حُفظ من كل جزء.
export default function HifzMap({ surahs, completed, onOpenSurah }) {
  const [openJuz, setOpenJuz] = useState(null)

  const data = useMemo(() => {
    if (!surahs.length) return null
    const offset = {} // بداية كل سورة في الترقيم العام
    let acc = 0
    for (const s of surahs) { offset[s.number] = acc; acc += s.numberOfAyahs }
    const total = acc
    const memorized = new Set()
    for (const item of completed) {
      const { surah, from, to } = parseId(item.id)
      if (offset[surah] == null || !Number.isFinite(from) || !Number.isFinite(to)) continue
      for (let a = from; a <= to; a++) memorized.add(offset[surah] + a - 1)
    }
    const starts = JUZ_STARTS.map(([s, a]) => offset[s] + a - 1)
    const juz = starts.map((start, i) => {
      const end = (starts[i + 1] ?? total) - 1
      let count = 0
      for (let g = start; g <= end; g++) if (memorized.has(g)) count++
      // السور الواقعة في الجزء
      const list = surahs.filter(s => offset[s.number] <= end && offset[s.number] + s.numberOfAyahs - 1 >= start).map(s => {
        const from = Math.max(start, offset[s.number]), to = Math.min(end, offset[s.number] + s.numberOfAyahs - 1)
        let c = 0
        for (let g = from; g <= to; g++) if (memorized.has(g)) c++
        return { number: s.number, name: s.name, inJuz: to - from + 1, memorized: c }
      })
      return { n: i + 1, size: end - start + 1, count, pct: Math.round((count / (end - start + 1)) * 100), list }
    })
    return { juz, memorizedTotal: memorized.size, total }
  }, [surahs, completed])

  if (!data) return null
  const current = openJuz ? data.juz[openJuz - 1] : null
  const finishedJuz = data.juz.filter(j => j.pct === 100).length

  return <div className="hifz-map">
    <div className="map-head"><h3>خريطة الحفظ</h3><span>{fmt(finishedJuz)} جزء مكتمل · {fmt(data.memorizedTotal)} آية</span></div>
    <div className="juz-grid">
      {data.juz.map((j, i) => <button key={j.n} className={`juz-cell${j.pct === 100 ? ' full' : j.pct > 0 ? ' some' : ''}${openJuz === j.n ? ' open' : ''}`} style={{ '--fill': `${j.pct}%`, animationDelay: `${i * 25}ms` }} onClick={() => setOpenJuz(openJuz === j.n ? null : j.n)} title={`الجزء ${j.n}: ${j.pct}%`}>
        <span className="juz-fill"/><b>{fmt(j.n)}</b><small>{j.pct ? `${fmt(j.pct)}٪` : '—'}</small>
      </button>)}
    </div>
    <div className="map-legend"><span><i className="lg-none"/> لم يبدأ</span><span><i className="lg-some"/> قيد الحفظ</span><span><i className="lg-full"/> مكتمل</span></div>
    {current && <div className="juz-detail">
      <h4>الجزء {fmt(current.n)} — {fmt(current.count)} من {fmt(current.size)} آية</h4>
      <div className="juz-surahs">{current.list.map(s => <button key={s.number} onClick={() => onOpenSurah?.(s.number)}>
        <span>{s.name}</span><span className="mini-bar"><span style={{ width: `${Math.round((s.memorized / s.inJuz) * 100)}%` }}/></span><small>{fmt(s.memorized)}/{fmt(s.inJuz)}</small>
      </button>)}</div>
    </div>}
  </div>
}
