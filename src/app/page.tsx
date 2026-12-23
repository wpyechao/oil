import OilDashboard from '@/components/OilDashboard'
import { getOilSnapshot } from '@/lib/oil'
import type { OilSnapshot } from '@/lib/types'

export const dynamic = 'force-dynamic'

export default async function HomePage() {
  let data: OilSnapshot | null = null
  let error: string | null = null

  try {
    data = await getOilSnapshot()
  } catch (caught) {
    error = caught instanceof Error ? caught.message : '油价数据加载失败'
  }

  return <OilDashboard initialData={data} initialError={error} />
}
