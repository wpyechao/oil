import type { Metadata, Viewport } from 'next'
import type { ReactNode } from 'react'
import { DEFAULT_THEME, THEME_IDS, THEME_STORAGE_KEY } from '@/lib/themes'
import './globals.css'

export const metadata: Metadata = {
  title: '爱老虎油 · 今日油价与调价预测',
  description:
    '全国 31 省今日油价、下次调价倒计时、基于实时原油行情的调价预测、置信度与加 50L / 200 元油量影响测算。今日油价来自 qiyoujiage.com 省页解析。',
  applicationName: '爱老虎油',
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#0a1512',
}

const themeScript = `(function(){try{var ok=${JSON.stringify(THEME_IDS)};var t=localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)});if(ok.indexOf(t)>-1){document.documentElement.dataset.theme=t}}catch(e){}})();`

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="zh-CN" data-theme={DEFAULT_THEME} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>{children}</body>
    </html>
  )
}
