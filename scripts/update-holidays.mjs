import { readFile, writeFile } from 'node:fs/promises'

const file = new URL('../src/holiday-data.json', import.meta.url)
const source = 'https://raw.githubusercontent.com/lanceliao/china-holiday-calender/master/holidayAPI.json'
// The bundled snapshot remains usable if GitHub is unreachable or returns bad data.
const previous = JSON.parse(await readFile(file, 'utf8'))
try {
const response = await fetch(source, { signal: AbortSignal.timeout(30000) })
if (!response.ok) throw new Error(`Holiday download failed: ${response.status}`)
const incoming = await response.json()
const validDate = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value
if (!incoming.Years || typeof incoming.Years !== 'object' || Array.isArray(incoming.Years)) throw new Error('Missing holiday years')
for (const [year, entries] of Object.entries(incoming.Years)) {
  if (!/^\d{4}$/.test(year) || !Array.isArray(entries) || !entries.length) throw new Error(`Invalid year: ${year}`)
  for (const entry of entries) {
    if (typeof entry.Name !== 'string' || !entry.Name || !validDate(entry.StartDate) || !validDate(entry.EndDate) || entry.StartDate > entry.EndDate || !Array.isArray(entry.CompDays) || !entry.CompDays.every(validDate)) throw new Error(`Invalid holiday in ${year}`)
  }
}
// Keep historical years if the upstream source stops including them.
incoming.Years = { ...previous.Years, ...incoming.Years }
if (JSON.stringify(previous.Years) !== JSON.stringify(incoming.Years)) {
  await writeFile(file, `${JSON.stringify(incoming, null, 2)}\n`)
  console.log('Holiday data updated')
} else {
  console.log('Holiday data is already up to date')
}
} catch (error) {
  console.warn(`::warning::Holiday sync skipped; keeping bundled data. ${error.message}`)
}
