import { useRef, useState } from 'react'
import { Download, Upload, Link2 } from 'lucide-react'
import { dayKey, encodeLink, shareText } from '../data/quran'

// نسخ احتياطي للإنجاز: كل البيانات محفوظة في المتصفح فقط، فننقلها كملف.
const KEYS = () => { try { return Object.keys(localStorage).filter(k => k.startsWith('wird-')) } catch { return [] } }

export default function Backup({ onToast }) {
  const fileRef = useRef(null)
  const [busy, setBusy] = useState(false)

  const exportData = () => {
    const data = Object.fromEntries(KEYS().map(k => { try { return [k, JSON.parse(localStorage.getItem(k))] } catch { return [k, localStorage.getItem(k)] } }))
    const blob = new Blob([JSON.stringify({ app: 'wird', version: 2, exportedAt: new Date().toISOString(), data }, null, 2)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `wird-backup-${dayKey()}.json`
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(a.href), 2000)
    onToast?.('حُفظت النسخة الاحتياطية في مجلد التنزيلات.')
  }

  const importData = async (file) => {
    if (!file) return
    setBusy(true)
    try {
      const json = JSON.parse(await file.text())
      if (json?.app !== 'wird' || typeof json.data !== 'object') throw new Error()
      if (!window.confirm('سيتم استبدال إنجازك الحالي بما في النسخة الاحتياطية. هل تريد المتابعة؟')) return
      for (const [k, v] of Object.entries(json.data)) if (k.startsWith('wird-')) localStorage.setItem(k, JSON.stringify(v))
      window.location.reload()
    } catch {
      onToast?.('هذا الملف ليس نسخة احتياطية صالحة من وِرد.')
    } finally { setBusy(false); if (fileRef.current) fileRef.current.value = '' }
  }

  // نقل الإنجاز بالرابط: نفتح الرابط على الجهاز الآخر فيُستورد الإنجاز.
  const TRANSFER_KEYS = ['wird-completed', 'wird-activity', 'wird-review', 'wird-tasmee', 'wird-sessions', 'wird-goal', 'wird-plan', 'wird-name']
  const transferLink = async () => {
    const data = {}
    for (const k of TRANSFER_KEYS) { const v = localStorage.getItem(k); if (v != null) { try { data[k] = JSON.parse(v) } catch { /* skip */ } } }
    const code = await encodeLink({ app: 'wird', data })
    const url = `${location.origin}/#import=${code}`
    try { await navigator.clipboard?.writeText(url) } catch { /* ignore */ }
    const r = await shareText('افتح هذا الرابط على جهازك الآخر لنقل إنجازك في وِرد:', url)
    onToast?.(r === 'shared' ? 'تمت المشاركة.' : 'نُسخ الرابط. افتحه على الجهاز الآخر.')
  }

  return <div className="backup-box">
    <div><b>النسخة الاحتياطية</b><small>إنجازك محفوظ في هذا المتصفح فقط. «انقل بالرابط» يرسل لك رابطًا تفتحه على جوالك فينتقل إنجازك إليه، و«تصدير» يحفظه في ملف.</small></div>
    <div className="backup-actions">
      <button className="saved-btn" onClick={transferLink}><Link2 size={15}/> انقل بالرابط</button>
      <button className="saved-btn" onClick={exportData}><Download size={15}/> تصدير</button>
      <button className="saved-btn" onClick={() => fileRef.current?.click()} disabled={busy}><Upload size={15}/> استيراد</button>
      <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={e => importData(e.target.files?.[0])}/>
    </div>
  </div>
}
