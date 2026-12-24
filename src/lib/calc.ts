import type { GradeProjection } from './trend/projection'
import type { FuelGrade, OilSnapshot, TrendDirection } from './types'

export const AVG_FUEL_PER_100KM = 7.8

export type NumberRange = {
  min: number
  max: number
  mid: number
}

export type CostImpact = {
  direction: TrendDirection
  perLiter: NumberRange
  cost50: NumberRange
  liters200Now: number
  liters200After: NumberRange
  liters200Change: NumberRange
}

export function rangeToKm(range: NumberRange): NumberRange {
  const factor = 100 / AVG_FUEL_PER_100KM
  return { min: range.min * factor, max: range.max * factor, mid: range.mid * factor }
}

function makeRange(a: number, b: number): NumberRange {
  const min = Math.min(a, b)
  const max = Math.max(a, b)
  return { min, max, mid: (min + max) / 2 }
}

/** 按所选标号的投影测算加 50L 花费、加 200 元油量与续航变化。 */
export function getCostImpact(
  view: GradeProjection | null,
  gradePrice: number,
): CostImpact | null {
  if (!view || !Number.isFinite(gradePrice) || gradePrice <= 0) return null
  const { direction, perLiter: change } = view

  if (direction === 'flat') {
    const zero = { min: 0, max: 0, mid: 0 }
    return {
      direction: 'flat',
      perLiter: zero,
      cost50: zero,
      liters200Now: 200 / gradePrice,
      liters200After: { min: 200 / gradePrice, max: 200 / gradePrice, mid: 200 / gradePrice },
      liters200Change: zero,
    }
  }

  const sign = direction === 'down' ? -1 : 1
  const perLiter = makeRange(sign * change.min, sign * change.max)
  if (perLiter.min === 0 && perLiter.max === 0) return null

  const afterMinPrice = Math.max(0.01, gradePrice + perLiter.min)
  const afterMaxPrice = Math.max(0.01, gradePrice + perLiter.max)
  const litersLow = 200 / afterMaxPrice
  const litersHigh = 200 / afterMinPrice
  const litersNow = 200 / gradePrice

  return {
    direction,
    perLiter,
    cost50: makeRange(perLiter.min * 50, perLiter.max * 50),
    liters200Now: litersNow,
    liters200After: makeRange(litersLow, litersHigh),
    liters200Change: makeRange(litersLow - litersNow, litersHigh - litersNow),
  }
}

export function pickGradePrice(snapshot: OilSnapshot, provinceName: string, grade: FuelGrade) {
  const province = snapshot.provinces.find((item) => item.name === provinceName)
  return province ? province.prices[grade] : null
}
