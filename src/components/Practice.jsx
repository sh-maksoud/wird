import { useCallback, useEffect, useMemo, useState } from 'react'
import { Puzzle, ListOrdered, RefreshCw, Check, X } from 'lucide-react'
import { fmt, ayahWords, normalizeAr } from '../data/quran'

const shuffle = (arr) => { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a }
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)]

export default function Practice({ rangeAyahs, surahAyahs, surahNo, surahName, onResult, onGoMemorize }) {
  const [mode, setMode] = useState('cloze')
  const [q, setQ] = useState(null)
  const [score, setScore] = useState({ right: 0, total: 0 })

  // مخزون كلمات السورة لصنع خيارات مشتّتة.
  const pool = useMemo(() => {
    const seen = new Map()
    for (const a of surahAyahs) for (const w of ayahWords(a, surahNo)) { const k = normalizeAr(w); if (k.length > 1 && !seen.has(k)) seen.set(k, w) }
    return [...seen.values()]
  }, [surahAyahs, surahNo])

  const makeCloze = useCallback(() => {
    const candidates = rangeAyahs.filter(a => ayahWords(a, surahNo).length >= 3)
    if (!candidates.length) return null
    const ayah = pick(candidates)
    const words = ayahWords(ayah, surahNo)
    const count = Math.max(1, Math.min(3, Math.floor(words.length / 3)))
    const blanks = shuffle(words.map((_, i) => i)).slice(0, count).sort((a, b) => a - b)
    const options = Object.fromEntries(blanks.map(i => {
      const right = words[i]
      const wrong = shuffle(pool.filter(w => normalizeAr(w) !== normalizeAr(right))).slice(0, 3)
      return [i, shuffle([right, ...wrong])]
    }))
    return { type: 'cloze', ayah, words, blanks, options, step: 0, answers: {}, wrong: null }
  }, [rangeAyahs, surahNo, pool])

  const makeNext = useCallback(() => {
    const idx = rangeAyahs.map(a => surahAyahs.findIndex(s => s.numberInSurah === a.numberInSurah)).filter(i => i >= 0 && i < surahAyahs.length - 1)
    if (!idx.length || surahAyahs.length < 3) return null
    const i = pick(idx)
    const current = surahAyahs[i], next = surahAyahs[i + 1]
    const start = (a) => { const w = ayahWords(a, surahNo); return w.slice(0, 6).join(' ') + (w.length > 6 ? ' …' : '') }
    const others = shuffle(surahAyahs.filter((_, k) => k !== i + 1 && k !== i)).slice(0, 2)
    const options = shuffle([{ id: next.numberInSurah, text: start(next) }, ...others.map(o => ({ id: o.numberInSurah, text: start(o) }))])
    return { type: 'next', current, next, options, chosen: null }
  }, [rangeAyahs, surahAyahs, surahNo])

  const newQuestion = useCallback((m = mode) => setQ(m === 'cloze' ? makeCloze() : makeNext()), [mode, makeCloze, makeNext])
  useEffect(() => { newQuestion(mode) }, [mode, rangeAyahs, newQuestion])

  const record = (ok) => { setScore(s => ({ right: s.right + (ok ? 1 : 0), total: s.total + 1 })); onResult?.(ok) }

  const answerCloze = (word) => {
    const i = q.blanks[q.step]
    const ok = normalizeAr(word) === normalizeAr(q.words[i])
    if (!ok) { setQ({ ...q, wrong: word, mistakes: (q.mistakes || 0) + 1 }); return }
    const answers = { ...q.answers, [i]: true }
    const step = q.step + 1
    setQ({ ...q, answers, step, wrong: null })
    if (step >= q.blanks.length) record(!(q.mistakes > 0))
  }
  const answerNext = (opt) => {
    if (q.chosen != null) return
    const ok = opt.id === q.next.numberInSurah
    setQ({ ...q, chosen: opt.id })
    record(ok)
  }

  if (!rangeAyahs.length) return <div className="empty-state"><h3>اختر مقطعًا أولًا</h3><p>التمارين تعتمد على المقطع المحدد في صفحة الحفظ.</p><button className="primary-button" onClick={onGoMemorize}>اذهب إلى الحفظ</button></div>

  const done = q && (q.type === 'cloze' ? q.step >= q.blanks.length : q.chosen != null)

  return <div className="practice">
    <div className="practice-modes" role="tablist">
      <button role="tab" aria-selected={mode === 'cloze'} className={mode === 'cloze' ? 'mode-btn active' : 'mode-btn'} onClick={() => setMode('cloze')}><Puzzle size={17}/> أكمل الكلمات الناقصة</button>
      <button role="tab" aria-selected={mode === 'next'} className={mode === 'next' ? 'mode-btn active' : 'mode-btn'} onClick={() => setMode('next')}><ListOrdered size={17}/> ما الآية التالية؟</button>
      <span className="practice-score">{fmt(score.right)} / {fmt(score.total)} صحيحة</span>
    </div>

    {!q ? <p className="empty-small">هذا المقطع قصير جدًا لهذا التمرين. اختر مقطعًا أطول أو جرّب التمرين الآخر.</p>
      : q.type === 'cloze' ? <div className="practice-card" key={q.ayah.number + '-' + q.blanks.join()}>
        <small className="practice-label">{surahName} · الآية {fmt(q.ayah.numberInSurah)}</small>
        <div className="practice-ayah">{q.words.map((w, i) => {
          const isBlank = q.blanks.includes(i)
          if (!isBlank) return <span key={i}>{w} </span>
          if (q.answers[i]) return <span key={i} className="blank filled">{w} </span>
          return <span key={i} className={i === q.blanks[q.step] ? 'blank current' : 'blank'}>{'ـــــ'} </span>
        })}<span className="ayah-end">﴿{fmt(q.ayah.numberInSurah)}﴾</span></div>
        {!done && <div className="practice-options">{q.options[q.blanks[q.step]].map((o, k) => <button key={k} className={q.wrong === o ? 'opt wrong' : 'opt'} onClick={() => answerCloze(o)}>{o}</button>)}</div>}
        {done && <div className={q.mistakes ? 'practice-feedback soso' : 'practice-feedback good'}>{q.mistakes ? <><X size={16}/> أكملتها بعد {q.mistakes === 1 ? 'محاولة خاطئة واحدة' : q.mistakes === 2 ? 'محاولتين خاطئتين' : `${fmt(q.mistakes)} ${q.mistakes <= 10 ? 'محاولات خاطئة' : 'محاولة خاطئة'}`}</> : <><Check size={16}/> ممتاز! من أول محاولة</>}</div>}
      </div>
      : <div className="practice-card" key={'n' + q.current.number}>
        <small className="practice-label">{surahName} · ما الآية التي تلي:</small>
        <div className="practice-ayah">{ayahWords(q.current, surahNo).join(' ')} <span className="ayah-end">﴿{fmt(q.current.numberInSurah)}﴾</span></div>
        <div className="practice-options column">{q.options.map(o => {
          const cls = q.chosen == null ? 'opt' : o.id === q.next.numberInSurah ? 'opt right' : o.id === q.chosen ? 'opt wrong' : 'opt dim'
          return <button key={o.id} className={cls} onClick={() => answerNext(o)}>{o.text}</button>
        })}</div>
        {done && <div className={q.chosen === q.next.numberInSurah ? 'practice-feedback good' : 'practice-feedback soso'}>{q.chosen === q.next.numberInSurah ? <><Check size={16}/> أحسنت!</> : <><X size={16}/> الآية التالية هي:</>} <span className="next-full">{ayahWords(q.next, surahNo).join(' ')} ﴿{fmt(q.next.numberInSurah)}﴾</span></div>}
      </div>}

    <div className="practice-actions"><button className="play-btn" onClick={() => newQuestion()}><RefreshCw size={18}/><span>{done ? 'سؤال جديد' : 'تخطَّ هذا السؤال'}</span></button></div>
  </div>
}
