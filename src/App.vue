<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { holidayYears } from './holidays'
import { useAppUpdate } from './useAppUpdate'
import { releaseNotes } from './releaseNotes'
import { dateKey, getLunar, monthDays, type CalendarDay } from './calendar'

type Theme = 'paper' | 'grid'
const { needRefresh, updating, updateError, refreshApp } = useAppUpdate()
const releaseOpen = ref(false)
function dismissRelease() {
  releaseOpen.value = false
  try { localStorage.setItem('ocalendar-release-read', releaseNotes.id) } catch { /* Storage may be unavailable. */ }
}
type Settings = {
  version: number
  weekStart: number
  showAdjacent: boolean
  showWeekNumbers: boolean
  fixedRows: boolean
  theme: Theme
  view: 'overview' | 'continuous'
}

const clock = ref(new Date())
const todayKey = computed(() => dateKey(clock.value))
const currentYear = computed(() => clock.value.getFullYear())
const stored = (() => {
  try { return JSON.parse(localStorage.getItem('ocalendar-settings') || '{}') as Partial<Settings> }
  catch { return {} }
})()
const settings = ref<Settings>({
  version: 2,
  view: stored.view === 'overview' ? 'overview' : 'continuous',
  weekStart: stored.version === 2 && stored.weekStart === 0 ? 0 : 1,
  showAdjacent: stored.showAdjacent ?? true,
  showWeekNumbers: stored.showWeekNumbers ?? false,
  fixedRows: stored.fixedRows ?? false,
  theme: stored.theme === 'grid' ? 'grid' : 'paper'
})
watch(settings, value => { try { localStorage.setItem('ocalendar-settings', JSON.stringify(value)) } catch { /* Keep in-memory preferences when storage is blocked. */ } }, { deep: true })

const year = ref(currentYear.value)
const firstMonth = ref(Math.max(1900 * 12, (currentYear.value - 1) * 12))
const lastMonth = ref(Math.min(2100 * 12 + 11, (currentYear.value + 2) * 12 - 1))
const continuous = computed(() => settings.value.view === 'continuous')
const selected = ref<CalendarDay | null>(null)
const settingsOpen = ref(false)
const progressOpen = ref(false)
const monthNames = ['一月', '二月', '三月', '四月', '五月', '六月', '七月', '八月', '九月', '十月', '十一月', '十二月']
// 按年份末位循环；拉开色相，便于跨年浏览时辨认。
const yearColors = [
  ['#b43c35', '#f39a91'], ['#087baf', '#79c9ef'],
  ['#a45b12', '#f0b46c'], ['#4353b4', '#a4aff6'],
  ['#7a7314', '#d4cf72'], ['#8050b4', '#c6a0f0'],
  ['#328044', '#8ed49c'], ['#b23760', '#f39cb9'],
  ['#087f78', '#70d1c6'], ['#a33889', '#eb99d2']
]
function yearColorStyle(value: number) {
  const [light, dark] = yearColors[((value % 10) + 10) % 10]
  return { '--year-color': light, '--year-color-dark': dark }
}
const yearVerses = [
  '千门万户曈曈日，总把新桃换旧符',
  '沉舟侧畔千帆过，病树前头万木春',
  '长风破浪会有时，直挂云帆济沧海',
  '等闲识得东风面，万紫千红总是春',
  '山重水复疑无路，柳暗花明又一村',
  '爆竹声中一岁除，春风送暖入屠苏',
  '一年好景君须记，最是橙黄橘绿时',
  '胜日寻芳泗水滨，无边光景一时新',
  '莫愁前路无知己，天下谁人不识君',
  '天生我材必有用，千金散尽还复来'
]
const weekdays = computed(() => settings.value.weekStart === 1
  ? ['一', '二', '三', '四', '五', '六', '日']
  : ['日', '一', '二', '三', '四', '五', '六'])
const monthCache = new Map<number, CalendarDay[]>()
watch(() => [settings.value.weekStart, settings.value.fixedRows, todayKey.value], () => monthCache.clear(), { flush: 'sync' })
function cachedMonth(serial: number) {
  let days = monthCache.get(serial)
  if (!days) {
    days = monthDays(Math.floor(serial / 12), serial % 12, settings.value.weekStart, settings.value.fixedRows, todayKey.value)
    monthCache.set(serial, days)
  }
  return days
}
const months = computed(() => Array.from({ length: continuous.value ? lastMonth.value - firstMonth.value + 1 : 12 }, (_, offset) => {
  const serial = continuous.value ? firstMonth.value + offset : year.value * 12 + offset
  const monthYear = Math.floor(serial / 12), index = serial % 12
  // Register settings dependencies even when this month's data is cached.
  void settings.value.weekStart; void settings.value.fixedRows; void todayKey.value
  return { serial, year: monthYear, index, name: monthNames[index], days: cachedMonth(serial) }
}))
function resetContinuous(target: number) {
  firstMonth.value = Math.max(1900 * 12, (target - 1) * 12)
  lastMonth.value = Math.min(2100 * 12 + 11, (target + 2) * 12 - 1)
}
async function jumpYear() {
  if (!continuous.value) return
  resetContinuous(year.value)
  await nextTick()
  document.getElementById(`month-${year.value * 12}`)?.scrollIntoView({ block: 'start', behavior: 'instant' })
}
watch(continuous, async () => {
  const target = visibleMonth()?.id
  resetContinuous(year.value)
  await nextTick()
  if (target) document.getElementById(target)?.scrollIntoView({ block: 'start', behavior: 'instant' })
  else await scrollToToday('instant')
}, { flush: 'pre' })
let extending = false
let initialPositionReady = false
let monthElements: HTMLElement[] = []
watch(months, async () => { await nextTick(); monthElements = [...document.querySelectorAll<HTMLElement>('[data-month-year]')] }, { flush: 'post' })
function visibleMonth() {
  let low = 0, high = monthElements.length
  while (low < high) {
    const mid = (low + high) >>> 1
    if (monthElements[mid].getBoundingClientRect().bottom <= 100) low = mid + 1
    else high = mid
  }
  return monthElements[low]
}
let scrollFrame = 0
function scheduleScroll() {
  if (!scrollFrame) scrollFrame = requestAnimationFrame(() => { scrollFrame = 0; void trackScroll() })
}
async function trackScroll() {
  if (!initialPositionReady || !continuous.value || extending) return
  const active = visibleMonth()
  if (active) year.value = Number(active.dataset.monthYear)
  if (window.scrollY < 250 && firstMonth.value > 1900 * 12) {
    extending = true
    const anchor = active, top = anchor?.getBoundingClientRect().top ?? 0
    firstMonth.value = Math.max(1900 * 12, firstMonth.value - 12)
    await nextTick()
    if (anchor) window.scrollBy({ top: anchor.getBoundingClientRect().top - top, behavior: 'instant' })
    extending = false
  } else if (window.innerHeight + window.scrollY > document.documentElement.scrollHeight - 600 && lastMonth.value < 2100 * 12 + 11) {
    lastMonth.value = Math.min(2100 * 12 + 11, lastMonth.value + 12)
  }
}
const selectedTitle = computed(() => selected.value?.date.toLocaleDateString('zh-CN', {
  year: 'numeric', month: 'long', day: 'numeric', weekday: 'long'
}) ?? '')

function changeYear(delta: number) {
  year.value = Math.max(1900, Math.min(2100, year.value + delta))
  selected.value = null
  void jumpYear()
}

async function scrollToToday(behavior: ScrollBehavior = 'smooth') {
  year.value = currentYear.value
  if (continuous.value) resetContinuous(currentYear.value)
  selected.value = null
  await nextTick()
  document.getElementById(`day-${dateKey(clock.value)}`)?.scrollIntoView({ behavior, block: 'center' })
}

async function goToday() {
  await scrollToToday()
}

function selectDay(day: CalendarDay) {
  selected.value = day
}

function handleYearInput(event: Event) {
  const input = event.target as HTMLInputElement
  const value = Number(input.value)
  if (Number.isInteger(value) && value >= 1900 && value <= 2100) { year.value = value; void jumpYear() }
  else input.value = String(year.value)
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    selected.value = null
    settingsOpen.value = false
    progressOpen.value = false
    if (releaseOpen.value) dismissRelease()
  }
}

function fullLunar(date: Date) {
  const lunar = getLunar(date)
  return lunar.month + (lunar.label === lunar.month ? '初一' : lunar.label)
}
const selectedLunar = computed(() => selected.value ? fullLunar(selected.value.date) : '')
const todayLabel = computed(() => clock.value.toLocaleDateString('zh-CN', { year: 'numeric', month: 'long', day: 'numeric' }))
const todayLunarLabel = computed(() => fullLunar(clock.value))
const progressItems = computed(() => {
  const now = clock.value
  const y = now.getFullYear(), m = now.getMonth(), d = now.getDate()
  const week = new Date(y, m, d - (now.getDay() - settings.value.weekStart + 7) % 7)
  const weekEnd = new Date(week); weekEnd.setDate(week.getDate() + 7)
  const percent = (start: Date, end: Date) => Math.min(100, Math.max(0, Math.floor((+now - +start) / (+end - +start) * 100)))
  return [
    { label: '年', value: percent(new Date(y, 0, 1), new Date(y + 1, 0, 1)) },
    { label: '季度', value: percent(new Date(y, Math.floor(m / 3) * 3, 1), new Date(y, Math.floor(m / 3) * 3 + 3, 1)) },
    { label: '月', value: percent(new Date(y, m, 1), new Date(y, m + 1, 1)) },
    { label: '周', value: percent(week, weekEnd) },
    { label: '日', value: percent(new Date(y, m, d), new Date(y, m, d + 1)) }
  ]
})
const yearProgress = computed(() => progressItems.value[0].value)
const refreshClock = () => { clock.value = new Date() }
let clockTimer: ReturnType<typeof setInterval>
const previousScrollRestoration = history.scrollRestoration
onMounted(async () => {
  history.scrollRestoration = 'manual'
  await nextTick()
  await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
  await scrollToToday('instant')
  initialPositionReady = true
  try { releaseOpen.value = localStorage.getItem('ocalendar-release-read') !== releaseNotes.id }
  catch { releaseOpen.value = true }
  monthElements = [...document.querySelectorAll<HTMLElement>('[data-month-year]')]
  clockTimer = setInterval(refreshClock, 1000)
  document.addEventListener('visibilitychange', refreshClock)
  window.addEventListener('scroll', scheduleScroll, { passive: true })
})
onUnmounted(() => { cancelAnimationFrame(scrollFrame); history.scrollRestoration = previousScrollRestoration; clearInterval(clockTimer); document.removeEventListener('visibilitychange', refreshClock); window.removeEventListener('scroll', scheduleScroll) })
</script>

<template>
  <div class="app-shell min-h-screen text-stone-800" :class="`theme-${settings.theme}`" @keydown="handleKeydown">
    <div v-if="needRefresh" class="update-notice surface" role="status" aria-live="polite"><span>{{ updateError || '有新版本可用，刷新看看吧' }}</span><button class="today-button rounded-full px-3 h-9 cursor-pointer" :disabled="updating" @click="refreshApp">{{ updating ? '更新中…' : '刷新更新' }}</button></div>
    <header class="page-header sticky top-0 z-30 bg-[#f8f7f4]/92 backdrop-blur-lg">
      <div class="toolbar mx-auto max-w-1500px px-3 sm:px-7 lg:px-11 flex items-center justify-between gap-2">
        <div class="title-group flex items-baseline gap-3"><h1 class="m-0 shrink-0 text-lg sm:text-xl font-700 tracking-tight text-stone-900">哦！日历</h1><span class="today-date" aria-label="今天的日期">今天是：{{ todayLabel }} · 农历{{ todayLunarLabel }}</span></div>
        <nav class="flex items-center gap-1 sm:gap-2" aria-label="日历操作">
          <div class="year-control surface rounded-full flex items-center p-1">
            <button class="icon-button h-8 w-7 sm:w-8 text-xl" type="button" aria-label="上一年" :disabled="year <= 1900" @click="changeYear(-1)">‹</button>
            <label class="sr-only" for="year-input">年份</label>
            <input id="year-input" class="year-input w-12 sm:w-13 border-0 bg-transparent text-center text-sm font-600 text-stone-700 tabular-nums outline-none" type="number" min="1900" max="2100" :value="year" @change="handleYearInput" />
            <button class="icon-button h-8 w-7 sm:w-8 text-xl" type="button" aria-label="下一年" :disabled="year >= 2100" @click="changeYear(1)">›</button>
          </div>
          <button class="today-button rounded-full px-3 sm:px-4 h-10 text-sm font-600 cursor-pointer" type="button" @click="goToday">今天</button>
          <button class="progress-button" type="button" :aria-label="`今年进度 ${yearProgress}%`" @click="progressOpen = true"><span class="progress-ring" :style="{ '--progress': `${yearProgress}%` }"></span><span class="progress-button-text">今年 {{ yearProgress }}%</span></button>
          <button class="icon-button h-10 w-10" type="button" aria-label="打开设置" @click="settingsOpen = true">
            <svg class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="2" fill="var(--page-bg)"/><circle cx="15" cy="17" r="2" fill="var(--page-bg)"/></svg>
          </button>
        </nav>
      </div>
    </header>

    <main class="mx-auto max-w-1500px px-3 sm:px-7 lg:px-11 pt-3 sm:pt-5 pb-14">
      <p v-if="!holidayYears.includes(year)" class="text-sm text-stone-500">{{ year }}年暂无休假及调休数据，仅显示节日和节气。</p>
      <div  :class="{ 'continuous-grid': continuous }" class="year-grid grid grid-cols-1 lg:grid-cols-2 gap-x-5 lg:gap-x-8 gap-y-5 sm:gap-y-7">
        <template v-for="month in months" :key="month.serial">
        <div v-if="continuous && month.index === 0" class="year-divider" :style="yearColorStyle(month.year)" :aria-label="`进入${month.year}年`">
          <span class="year-divider-line"></span>
          <div class="text-center"><p class="m-0 text-xs text-stone-500">{{ month.year - 1 }}，今年到底了哦～</p><p class="my-2 text-2xl font-700 tabular-nums">{{ month.year }}</p><p class="m-0 text-xs text-stone-500">{{ yearVerses[month.year % 10] }}</p></div>
          <span class="year-divider-line"></span>
        </div>
        <section :id="`month-${month.serial}`" :data-month-year="month.year" :class="{ 'print-hidden-month': month.year !== year }" class="month-card surface rounded-2xl sm:rounded-3xl p-3 sm:px-5 sm:py-4 lg:px-6" :aria-label="`${month.year}年${month.index + 1}月`">
          <header class="month-header flex items-baseline justify-between px-2 sm:px-3 mb-3 sm:mb-4">
            <h2 class="m-0 flex items-baseline gap-2"><span class="month-index text-3xl sm:text-4xl font-700 tabular-nums">{{ String(month.index + 1).padStart(2, '0') }}</span><span class="text-sm font-600 text-stone-500">{{ month.name }}</span></h2>
            <span class="month-year text-xs font-600 tracking-widest" :style="yearColorStyle(month.year)">{{ month.year }}</span>
          </header>
          <div class="calendar-grid" :class="{ 'with-weeks': settings.showWeekNumbers }">
            <span v-if="settings.showWeekNumbers" class="weekday week-label">周</span>
            <span v-for="(weekday, index) in weekdays" :key="weekday" class="weekday" :class="{ 'weekend-label': weekday === '六' || weekday === '日' }">{{ weekday }}</span>
            <template v-for="(day, index) in month.days" :key="day.key">
              <span v-if="settings.showWeekNumbers && index % 7 === 0" class="week-number">{{ day.weekNumber }}</span>
              <button
                class="day-cell"
                :class="{ 'outside': !day.inMonth, 'is-today': day.isToday, 'is-selected': selected?.key === day.key, 'is-weekend': day.isWeekend, 'has-festival': day.festival, 'is-holiday': day.holidayType === 'holiday', 'is-workday': day.holidayType === 'workday', 'is-empty': !day.inMonth && !settings.showAdjacent }"
                :id="day.inMonth ? `day-${day.key}` : undefined"
                :aria-label="`${day.date.toLocaleDateString('zh-CN')} ${[day.festival, day.solarTerm].filter(Boolean).join(' · ') || day.lunar}${day.isToday ? ' 今天' : ''}`"
                :aria-pressed="selected?.key === day.key"
                :disabled="!day.inMonth && !settings.showAdjacent"
                type="button"
                @click="selectDay(day)"
              >
                <span v-if="day.inMonth || settings.showAdjacent" class="day-content">
                  <span class="day-number">{{ day.day }}</span>
                  <span class="holiday-badge" v-if="day.holidayType">{{ day.holidayType === 'holiday' ? '休' : '班' }}</span>
                  <span class="day-subtitle" :class="{ 'special': day.festival || day.solarTerm || day.holidayType }">{{ [day.festival, day.solarTerm].filter(Boolean).join(' · ') || day.lunar }}</span>
                  <span v-if="day.isToday" class="today-dot" aria-hidden="true"></span>
                </span>
              </button>
            </template>
          </div>
        </section>
        </template>
      </div>
      <footer v-if="!continuous" class="text-center text-xs text-stone-400 pt-10 pb-4"><p class="m-0">今年到底了哦～</p><p class="mt-3 mb-0 text-sm leading-7 tracking-widest">海日生残夜，江春入旧年。</p><p class="mt-1 mb-0">—— 王湾《次北固山下》</p></footer>
    </main>

    <div v-if="releaseOpen" class="dialog-backdrop release-backdrop" @click.self="dismissRelease">
      <section class="progress-panel surface" role="dialog" aria-modal="true" aria-labelledby="release-title">
        <p class="m-0 mb-2 text-xs text-stone-500">本次更新 · {{ releaseNotes.id }}</p>
        <h2 id="release-title" class="m-0 text-xl">{{ releaseNotes.title }}</h2>
        <ul class="release-items"><li v-for="item in releaseNotes.items" :key="item">{{ item }}</li></ul>
        <button class="today-button rounded-full w-full h-10 cursor-pointer" @click="dismissRelease">知道了</button>
      </section>
    </div>
    <div v-if="selected" class="dialog-backdrop" @click.self="selected = null">
      <section class="detail-panel surface" role="dialog" aria-modal="true" aria-label="日期详情">
        <button class="icon-button absolute right-4 top-4 h-9 w-9" type="button" aria-label="关闭日期详情" @click="selected = null">×</button>
        <p class="m-0 text-xs font-700 tracking-[.25em] text-orange-700">DATE / 日期</p>
        <p class="my-3 text-3xl font-700 text-stone-900">{{ selectedTitle }}</p>
        <p class="m-0 text-stone-500">农历 {{ selectedLunar }}<span v-if="selected.festival || selected.solarTerm"> · {{ [selected.festival, selected.solarTerm].filter(Boolean).join(' · ') }}</span></p>
      </section>
    </div>

    <div v-if="settingsOpen" class="dialog-backdrop" @click.self="settingsOpen = false">
      <section class="settings-panel surface" role="dialog" aria-modal="true" aria-labelledby="settings-title">
        <div class="flex items-center justify-between mb-4">
          <div><p class="m-0 mb-1 text-xs font-700 tracking-[.2em] text-orange-700">PREFERENCES</p><h2 id="settings-title" class="m-0 text-2xl">日历设置</h2></div>
          <button class="icon-button h-10 w-10 text-2xl" type="button" aria-label="关闭设置" @click="settingsOpen = false">×</button>
        </div>
        <div class="grid grid-cols-2 gap-3 mb-4"><button class="theme-option" :class="{ active: !continuous }" @click="settings.view = 'overview'">全年总览</button><button class="theme-option" :class="{ active: continuous }" @click="settings.view = 'continuous'">连续滚动</button></div><label class="setting-row"><span>每周从周日开始</span><input v-model="settings.weekStart" type="checkbox" :true-value="0" :false-value="1" /></label>
        <label class="setting-row"><span>显示前后月份日期</span><input v-model="settings.showAdjacent" type="checkbox" /></label>
        <label class="setting-row"><span>显示周数</span><input v-model="settings.showWeekNumbers" type="checkbox" /></label>
        <label class="setting-row"><span>每月固定六行</span><input v-model="settings.fixedRows" type="checkbox" /></label>
        <div class="pt-5"><p class="m-0 mb-3 font-600">显示样式</p><div class="grid grid-cols-2 gap-3"><button class="theme-option" :class="{ active: settings.theme === 'paper' }" type="button" @click="settings.theme = 'paper'">留白</button><button class="theme-option" :class="{ active: settings.theme === 'grid' }" type="button" @click="settings.theme = 'grid'">格子</button></div></div>
        <button class="mt-7 w-full rounded-xl bg-stone-900 px-5 py-3 text-white font-600 cursor-pointer border-0 hover:bg-stone-700" type="button" @click="settingsOpen = false">完成</button>
      </section>
    </div>

    <div v-if="progressOpen" class="dialog-backdrop" @click.self="progressOpen = false">
      <section class="progress-panel surface" role="dialog" aria-modal="true" aria-labelledby="progress-title">
        <div class="flex items-center justify-between mb-5"><div><p class="m-0 mb-1 text-xs font-700 tracking-[.2em] text-orange-700">YEAR IN PROGRESS</p><h2 id="progress-title" class="m-0 text-2xl">今年进度</h2></div><button class="icon-button h-10 w-10 text-2xl" type="button" aria-label="关闭今年进度" @click="progressOpen = false">×</button></div>
        <div class="progress-list"><div v-for="item in progressItems" :key="item.label" class="progress-row"><span class="progress-label">{{ item.label }}</span><span class="progress-track"><i :style="{ width: `${item.value}%` }"></i></span><span class="progress-value">{{ item.value }}%</span></div></div>
      </section>
    </div>
  </div>
</template>
