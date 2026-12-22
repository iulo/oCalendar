import data from './holiday-data.json'
export type HolidayType = 'holiday' | 'workday'

type HolidayRange = { name: string; start: string; end: string; workdays?: string[] }

// 数据来源：https://github.com/lanceliao/china-holiday-calender
const ranges: HolidayRange[] = Object.values(data.Years).flat().map(item => ({ name: item.Name, start: item.StartDate, end: item.EndDate, workdays: item.CompDays }))
export const holidayYears = Object.keys(data.Years).map(Number)

const holidayMap = new Map<string, string>()
const workdayMap = new Set<string>()
const localKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
for (const range of ranges) {
  const date = new Date(`${range.start}T00:00:00`)
  const end = new Date(`${range.end}T00:00:00`)
  while (date <= end) {
    holidayMap.set(localKey(date), range.name)
    date.setDate(date.getDate() + 1)
  }
  range.workdays?.forEach(day => workdayMap.add(day))
}

export function getHolidayInfo(key: string): { type: HolidayType; name: string } | undefined {
  if (workdayMap.has(key)) return { type: 'workday', name: '调休' }
  const name = holidayMap.get(key)
  return name ? { type: 'holiday', name } : undefined
}
