import { useId } from 'react'

// شعار وِرد: هلال ونجمة بخط ذهبي.
export default function Logo({ size = 28, title }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '')
  const grad = `wird-gold-${uid}`
  const mask = `wird-cut-${uid}`
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" role={title ? 'img' : undefined} aria-hidden={title ? undefined : true} aria-label={title}>
      <defs>
        <linearGradient id={grad} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#F6E3AE" />
          <stop offset=".55" stopColor="#E3C27A" />
          <stop offset="1" stopColor="#B98A3E" />
        </linearGradient>
        <mask id={mask}>
          <rect width="48" height="48" fill="#fff" />
          <circle cx="29" cy="21" r="13.5" fill="#000" />
        </mask>
      </defs>
      <circle cx="22" cy="26" r="16" fill={`url(#${grad})`} mask={`url(#${mask})`} />
      <polygon points="35.00,6.90 36.41,10.56 40.33,10.77 37.28,13.24 38.29,17.03 35.00,14.90 31.71,17.03 32.72,13.24 29.67,10.77 33.59,10.56" fill={`url(#${grad})`} />
    </svg>
  )
}
