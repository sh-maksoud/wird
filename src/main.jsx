import React from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import './styles/global.css'
import './styles/layout.css'
import './styles/player.css'
import './styles/responsive.css'
import './styles/theme.css'
import './styles/features.css'
import { Analytics } from "@vercel/analytics/react"

createRoot(document.getElementById('root')).render(<React.StrictMode><App /><Analytics /></React.StrictMode>)

// تفعيل العمل دون إنترنت بعد النشر فقط (لا يعمل أثناء التطوير).
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('/sw.js').catch(() => {}) })
}
