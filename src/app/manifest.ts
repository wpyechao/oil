import type { MetadataRoute } from 'next'

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: '爱老虎油 · 今日油价与调价预测',
    short_name: '爱老虎油',
    description:
      '全国 31 省今日油价、下次调价倒计时、基于实时原油行情的调价预测与油费影响测算。',
    start_url: '/',
    display: 'standalone',
    background_color: '#0a1512',
    theme_color: '#0a1512',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }
}
