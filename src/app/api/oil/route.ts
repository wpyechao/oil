import { NextResponse } from 'next/server'
import { getOilSnapshot } from '@/lib/oil'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const force = new URL(request.url).searchParams.get('refresh') === '1'
  try {
    const data = await getOilSnapshot({ forceTrend: force })
    return NextResponse.json(data, { headers: { 'Cache-Control': 'no-store' } })
  } catch (caught) {
    const error = caught instanceof Error ? caught.message : '油价数据获取失败'
    return NextResponse.json({ error }, { status: 502, headers: { 'Cache-Control': 'no-store' } })
  }
}
