import { useMemo, useState } from 'react'
import { Award, Download, Share2 } from 'lucide-react'
import { buildIndex, JUZ_NAMES, countLabel } from '../data/quran'
import useLocalStorage from '../hooks/useLocalStorage'

// شهادة إتمام تُرسم كصورة عند ختم سورة أو جزء.
const drawCertificate = async ({ name, title, subtitle, date }) => {
  const W = 1600, H = 1130
  const c = document.createElement('canvas'); c.width = W; c.height = H
  const g = c.getContext('2d')
  try { await document.fonts?.load('700 80px Amiri'); await document.fonts?.load('700 40px Cairo') } catch { /* ignore */ }
  const bg = g.createRadialGradient(W * 0.75, 0, 100, W / 2, H / 2, W)
  bg.addColorStop(0, '#22305A'); bg.addColorStop(1, '#0E1525')
  g.fillStyle = bg; g.fillRect(0, 0, W, H)
  const gold = g.createLinearGradient(0, 0, W, H)
  gold.addColorStop(0, '#F6E3AE'); gold.addColorStop(0.5, '#E3C27A'); gold.addColorStop(1, '#B98A3E')
  g.strokeStyle = gold; g.lineWidth = 6; g.strokeRect(40, 40, W - 80, H - 80)
  g.lineWidth = 2; g.strokeRect(62, 62, W - 124, H - 124)
  // نجوم صغيرة
  for (let i = 0; i < 70; i++) { g.fillStyle = `rgba(255,255,255,${0.15 + Math.random() * 0.5})`; g.beginPath(); g.arc(80 + Math.random() * (W - 160), 80 + Math.random() * (H - 160), Math.random() * 1.8, 0, 7); g.fill() }
  // الهلال
  // الهلال يُرسم في لوحة منفصلة ثم يُلصق، حتى لا يثقب الخلفية.
  const m = document.createElement('canvas'); m.width = m.height = 160
  const mg = m.getContext('2d')
  const mgold = mg.createLinearGradient(0, 0, 160, 160); mgold.addColorStop(0, '#F6E3AE'); mgold.addColorStop(1, '#B98A3E')
  mg.fillStyle = mgold; mg.beginPath(); mg.arc(80, 80, 58, 0, Math.PI * 2); mg.fill()
  mg.globalCompositeOperation = 'destination-out'; mg.beginPath(); mg.arc(104, 62, 50, 0, Math.PI * 2); mg.fill()
  g.drawImage(m, W / 2 - 80, 110)
  g.direction = 'rtl'; g.textAlign = 'center'
  g.fillStyle = gold; g.font = '700 92px Amiri, serif'; g.fillText('شهادة إتمام', W / 2, 360)
  g.fillStyle = '#EDE6D6'; g.font = '400 38px Cairo, sans-serif'; g.fillText('بفضل الله وتوفيقه، تشهد منصة وِرد بأن', W / 2, 450)
  g.fillStyle = '#F6E3AE'; g.font = '700 84px Amiri, serif'; g.fillText(name || 'حافظ القرآن', W / 2, 570)
  g.fillStyle = '#EDE6D6'; g.font = '400 38px Cairo, sans-serif'; g.fillText('قد أتمّ حفظ', W / 2, 650)
  g.fillStyle = gold; g.font = '700 76px Amiri, serif'; g.fillText(title, W / 2, 760)
  g.fillStyle = '#9AA6BF'; g.font = '400 30px Cairo, sans-serif'; g.fillText(subtitle, W / 2, 820)
  g.fillStyle = '#EDE6D6'; g.font = '400 40px Amiri, serif'; g.fillText('«خيركم من تعلّم القرآن وعلّمه»', W / 2, 930)
  g.fillStyle = '#9AA6BF'; g.font = '400 28px Cairo, sans-serif'; g.fillText(date, W / 2, 1010)
  return new Promise(res => c.toBlob(res, 'image/png'))
}

export default function Certificate({ surahs, completed }) {
  const [name, setName] = useLocalStorage('wird-name', '')
  const [busy, setBusy] = useState('')

  const achievements = useMemo(() => {
    const idx = buildIndex(surahs, completed)
    if (!idx) return []
    const list = []
    for (const s of surahs) {
      const st = idx.offset[s.number]
      let all = true
      for (let g = st; g < st + s.numberOfAyahs; g++) if (!idx.memorized.has(g)) { all = false; break }
      if (all) list.push({ key: `s${s.number}`, title: s.name.replace(/^سُورَةُ\s*/, 'سورة '), subtitle: countLabel(s.numberOfAyahs, 'آية', 'آيات', 'آية') })
    }
    for (const j of idx.juz) {
      let all = true
      for (let g = j.start; g <= j.end; g++) if (!idx.memorized.has(g)) { all = false; break }
      if (all) list.push({ key: `j${j.n}`, title: `الجزء ${JUZ_NAMES[j.n - 1]}`, subtitle: countLabel(j.end - j.start + 1, 'آية', 'آيات', 'آية') })
    }
    return list
  }, [surahs, completed])

  const make = async (a, share) => {
    setBusy(a.key)
    const blob = await drawCertificate({ name: name.trim(), title: a.title, subtitle: a.subtitle, date: new Date().toLocaleDateString('ar-EG', { day: 'numeric', month: 'long', year: 'numeric' }) })
    setBusy('')
    const file = new File([blob], `wird-certificate-${a.key}.png`, { type: 'image/png' })
    if (share && navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], title: 'شهادة إتمام — وِرد' }); return } catch { /* cancelled */ } }
    const link = document.createElement('a'); link.href = URL.createObjectURL(blob); link.download = file.name
    document.body.appendChild(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(link.href), 2000)
  }

  return <div className="cert-box">
    <div className="rb-head"><Award size={18}/> <b>شهادات الإتمام</b></div>
    <label className="cert-name">الاسم على الشهادة <input value={name} onChange={e => setName(e.target.value)} placeholder="اكتب اسمك" maxLength={40}/></label>
    {achievements.length ? <div className="cert-list">{achievements.map(a => <div key={a.key} className="cert-item">
      <span><Award size={16}/> {a.title}</span>
      <div><button className="saved-btn small" onClick={() => make(a, false)} disabled={busy === a.key}><Download size={14}/> {busy === a.key ? '...' : 'تنزيل'}</button>
        {typeof navigator !== 'undefined' && navigator.share && <button className="saved-btn small" onClick={() => make(a, true)}><Share2 size={14}/> مشاركة</button>}</div>
    </div>)}</div> : <p className="empty-small">عند إتمام حفظ سورة كاملة أو جزء كامل تظهر شهادتك هنا لتنزيلها أو مشاركتها.</p>}
  </div>
}
