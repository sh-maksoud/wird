import { useEffect, useMemo, useRef, useState } from 'react'

// سماء نجوم متلألئة خلف الموقع (في الوضع الليلي).
export function StarSky() {
  const stars = useMemo(() => {
    let seed = 7
    const rand = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280 }
    return Array.from({ length: 46 }, (_, i) => ({ id: i, top: rand() * 100, left: rand() * 100, size: rand() < 0.15 ? 3 : rand() < 0.5 ? 2 : 1, delay: rand() * 6, dur: 3 + rand() * 4, gold: rand() < 0.2 }))
  }, [])
  return <div className="sky" aria-hidden="true">
    {stars.map(s => <span key={s.id} className={s.gold ? 'star gold' : 'star'} style={{ top: `${s.top}%`, left: `${s.left}%`, width: s.size, height: s.size, animationDelay: `${s.delay}s`, animationDuration: `${s.dur}s` }}/>)}
    <span className="shooting-star"/>
  </div>
}

// احتفال بنجوم ذهبية متطايرة. يتغير trigger فيبدأ الاحتفال.
export function Celebrate({ trigger }) {
  const [burst, setBurst] = useState(null)
  useEffect(() => {
    if (!trigger) return
    const parts = Array.from({ length: 34 }, (_, i) => {
      const angle = (Math.PI * 2 * i) / 34 + Math.random() * 0.3
      const dist = 120 + Math.random() * 220
      return { id: i, x: Math.cos(angle) * dist, y: Math.sin(angle) * dist - 60, r: Math.random() * 360, s: 0.6 + Math.random() * 0.9, d: Math.random() * 120, c: ['#F6E3AE', '#E3C27A', '#C99A45', '#ffffff'][i % 4] }
    })
    setBurst({ key: trigger, parts })
    const t = setTimeout(() => setBurst(null), 1700)
    return () => clearTimeout(t)
  }, [trigger])
  if (!burst) return null
  return <div className="celebrate" key={burst.key} aria-hidden="true">
    {burst.parts.map(p => <span key={p.id} className="spark" style={{ '--x': `${p.x}px`, '--y': `${p.y}px`, '--r': `${p.r}deg`, '--s': p.s, animationDelay: `${p.d}ms`, color: p.c }}>✦</span>)}
  </div>
}

// رقم يتحرك عدًّا حتى قيمته الجديدة.
export function CountUp({ value, format = (n) => n, duration = 700 }) {
  const [shown, setShown] = useState(value)
  const from = useRef(value)
  useEffect(() => {
    const start = from.current, diff = value - start
    if (!diff) return
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    if (reduce) { setShown(value); from.current = value; return }
    let raf, t0
    const step = (t) => {
      t0 ??= t
      const k = Math.min(1, (t - t0) / duration)
      const eased = 1 - Math.pow(1 - k, 3)
      const v = start + diff * eased
      setShown(Number.isInteger(value) ? Math.round(v) : Math.round(v * 10) / 10)
      if (k < 1) raf = requestAnimationFrame(step); else from.current = value
    }
    raf = requestAnimationFrame(step)
    return () => { cancelAnimationFrame(raf); from.current = value }
  }, [value, duration])
  return <>{format(shown)}</>
}

// يُظهر العناصر بحركة عند دخولها الشاشة.
export function useReveal() {
  useEffect(() => {
    if (!('IntersectionObserver' in window)) return
    const io = new IntersectionObserver(entries => entries.forEach(e => { if (e.isIntersecting) { e.target.classList.add('revealed'); io.unobserve(e.target) } }), { threshold: 0.01, rootMargin: '0px 0px 80px 0px' })
    const scan = () => document.querySelectorAll('.reveal:not(.revealed)').forEach(el => io.observe(el))
    scan()
    const mo = new MutationObserver(scan)
    mo.observe(document.body, { childList: true, subtree: true })
    return () => { io.disconnect(); mo.disconnect() }
  }, [])
}
