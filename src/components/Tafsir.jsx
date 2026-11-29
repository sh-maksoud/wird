import { useEffect, useState } from 'react'
import { BookText, ChevronDown } from 'lucide-react'
import { API } from '../data/constants'
import { fmt } from '../data/quran'

const cache = new Map()
const loadTafsir = (surahNo) => {
  if (!cache.has(surahNo)) {
    cache.set(surahNo, fetch(`${API}/surah/${surahNo}/ar.muyassar`)
      .then(r => { if (!r.ok) throw new Error(); return r.json() })
      .then(d => Object.fromEntries((d.data?.ayahs || []).map(a => [a.numberInSurah, a.text])))
      .catch(e => { cache.delete(surahNo); throw e }))
  }
  return cache.get(surahNo)
}

// التفسير الميسر للآية الحالية — يساعد على فهم المعنى فيثبت الحفظ.
export default function Tafsir({ surahNo, ayahNo }) {
  const [open, setOpen] = useState(false)
  const [map, setMap] = useState(null)
  const [state, setState] = useState('idle')

  useEffect(() => { setMap(null); setState('idle') }, [surahNo])
  useEffect(() => {
    if (!open || map) return
    let alive = true
    setState('loading')
    loadTafsir(surahNo).then(m => { if (alive) { setMap(m); setState('ready') } }).catch(() => alive && setState('error'))
    return () => { alive = false }
  }, [open, surahNo, map])

  return <div className={open ? 'tafsir open' : 'tafsir'}>
    <button className="tafsir-toggle" onClick={() => setOpen(v => !v)} aria-expanded={open}>
      <BookText size={16}/> معنى الآية {ayahNo ? fmt(ayahNo) : ''} <small>(التفسير الميسر)</small><ChevronDown size={16} className="chev"/>
    </button>
    <div className="tafsir-body">
      <div>
        {state === 'loading' && <p className="tafsir-muted">جارٍ تحميل التفسير…</p>}
        {state === 'error' && <p className="tafsir-muted">تعذر تحميل التفسير. تحقق من الإنترنت.</p>}
        {state === 'ready' && <p key={ayahNo} className="tafsir-text">{map?.[ayahNo] || 'لا يتوفر تفسير لهذه الآية.'}</p>}
      </div>
    </div>
  </div>
}
