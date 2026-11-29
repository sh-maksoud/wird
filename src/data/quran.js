// أدوات مشتركة: التاريخ، جدول المراجعة المتباعدة، والأجزاء.

export const fmt = (n) => new Intl.NumberFormat('ar-EG').format(n)

// مفتاح اليوم بالتوقيت المحلي بصيغة YYYY-MM-DD
export const dayKey = (d = new Date()) => {
  const x = new Date(d)
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`
}
export const addDays = (key, n) => { const [y, m, d] = key.split('-').map(Number); return dayKey(new Date(y, m - 1, d + n)) }

// فترات المراجعة بالأيام: كلما ثبت الحفظ تباعدت المراجعة.
export const INTERVALS = [1, 3, 7, 14, 30, 60, 120]
export const LEVEL_NAMES = ['جديد', 'بداية التثبيت', 'يتثبّت', 'جيد', 'متين', 'راسخ', 'متقن']

export const withSchedule = (item) => {
  if (item.nextReview) return item
  const base = item.date && !Number.isNaN(new Date(item.date).getTime()) ? dayKey(item.date) : dayKey()
  return { ...item, level: 0, nextReview: addDays(base, INTERVALS[0]) }
}
export const reschedule = (item, good) => {
  const level = good ? Math.min((item.level ?? 0) + 1, INTERVALS.length - 1) : 0
  return { ...item, level, nextReview: addDays(dayKey(), INTERVALS[level]), lastReview: dayKey() }
}
export const isDue = (item, today = dayKey()) => (withSchedule(item).nextReview || today) <= today
export const daysUntil = (key) => {
  const [y, m, d] = key.split('-').map(Number)
  const [ty, tm, td] = dayKey().split('-').map(Number)
  return Math.round((new Date(y, m - 1, d) - new Date(ty, tm - 1, td)) / 86400000)
}

export const parseId = (id) => { const [surah, from, to] = String(id).split('-').map(Number); return { surah, from, to } }

// عدد الأيام المتتالية التي فيها نشاط (ينتهي اليوم أو أمس).
export const streakFrom = (activity) => {
  let key = dayKey()
  if (!activity[key]) key = addDays(key, -1)
  let count = 0
  while (activity[key]) { count++; key = addDays(key, -1) }
  return count
}

// بدايات الأجزاء الثلاثين (سورة، آية) برواية حفص.
export const JUZ_STARTS = [[1,1],[2,142],[2,253],[3,93],[4,24],[4,148],[5,82],[6,111],[7,88],[8,41],[9,93],[11,6],[12,53],[15,1],[17,1],[18,75],[21,1],[23,1],[25,21],[27,56],[29,46],[33,31],[36,28],[39,32],[41,47],[46,1],[51,31],[58,1],[67,1],[78,1]]

// يزيل البسملة من بداية الآية الأولى لغير الفاتحة.
export const normalizeAr = (w) => String(w)
  .replace(/[ؐ-ًؚ-ٰٟۖ-ۭـ]/g, '')
  .replace(/[ٱأإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
  .replace(/[^ء-ي]/g, '')
export const ayahWords = (ayah, surahNo) => {
  let list = String(ayah.text).split(/\s+/).filter(w => normalizeAr(w))
  if (ayah.numberInSurah === 1 && Number(surahNo) !== 1 && list.length > 4 && normalizeAr(list[0]).startsWith('بسم') && normalizeAr(list[1]).includes('له')) list = list.slice(4)
  return list
}

// صيغة العدد بالعربية: ١ مقطع، ٣ مقاطع، ١١ مقطعًا
export const countLabel = (n, one, few, many) => `${fmt(n)} ${n === 1 || n === 0 ? one : n >= 2 && n <= 10 ? few : many}`

// فهرس عام للآيات: بداية كل سورة، والأجزاء، والآيات المحفوظة.
export const buildIndex = (surahs, completed) => {
  if (!surahs?.length) return null
  const offset = {}
  let total = 0
  for (const s of surahs) { offset[s.number] = total; total += s.numberOfAyahs }
  const memorized = new Set()
  for (const item of completed) {
    const { surah, from, to } = parseId(item.id)
    if (offset[surah] == null || !Number.isFinite(from) || !Number.isFinite(to)) continue
    for (let a = from; a <= to; a++) memorized.add(offset[surah] + a - 1)
  }
  const starts = JUZ_STARTS.map(([s, a]) => offset[s] + a - 1)
  const juz = starts.map((start, i) => ({ n: i + 1, start, end: (starts[i + 1] ?? total) - 1 }))
  return { offset, total, memorized, juz }
}

// رقم الجزء لآية معينة، وهل هي أول آية في جزء.
export const juzOf = (surah, ayah) => {
  let j = 1
  for (let i = 0; i < JUZ_STARTS.length; i++) { const [s, a] = JUZ_STARTS[i]; if (s < surah || (s === surah && a <= ayah)) j = i + 1; else break }
  return j
}
export const isJuzStart = (surah, ayah) => JUZ_STARTS.some(([s, a]) => s === surah && a === ayah)
export const JUZ_NAMES = ['الأول', 'الثاني', 'الثالث', 'الرابع', 'الخامس', 'السادس', 'السابع', 'الثامن', 'التاسع', 'العاشر', 'الحادي عشر', 'الثاني عشر', 'الثالث عشر', 'الرابع عشر', 'الخامس عشر', 'السادس عشر', 'السابع عشر', 'الثامن عشر', 'التاسع عشر', 'العشرون', 'الحادي والعشرون', 'الثاني والعشرون', 'الثالث والعشرون', 'الرابع والعشرون', 'الخامس والعشرون', 'السادس والعشرون', 'السابع والعشرون', 'الثامن والعشرون', 'التاسع والعشرون', 'الثلاثون']

// ترميز بيانات داخل رابط (UTF-8 → base64url)، مع ضغط gzip إن كان المتصفح يدعمه.
const toB64u = (bytes) => { let s = ''; bytes.forEach(b => { s += String.fromCharCode(b) }); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') }
const fromB64u = (str) => { const s = atob(str.replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(s, c => c.charCodeAt(0)) }
export const encodeLink = async (obj) => {
  const raw = new TextEncoder().encode(JSON.stringify(obj))
  if (typeof CompressionStream !== 'undefined') {
    const zipped = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer())
    return 'z' + toB64u(zipped)
  }
  return 'p' + toB64u(raw)
}
export const decodeLink = async (str) => {
  const bytes = fromB64u(str.slice(1))
  const raw = str[0] === 'z' ? new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()) : bytes
  return JSON.parse(new TextDecoder().decode(raw))
}
export const shareText = async (text, url) => {
  if (navigator.share) { try { await navigator.share({ text, url }); return 'shared' } catch { return 'cancelled' } }
  window.open(`https://wa.me/?text=${encodeURIComponent(url ? `${text}\n${url}` : text)}`, '_blank', 'noopener')
  return 'whatsapp'
}
