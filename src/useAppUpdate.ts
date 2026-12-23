import { onMounted, onUnmounted, ref } from 'vue'
import { registerSW } from 'virtual:pwa-register'

export function useAppUpdate() {
  const updating = ref(false)
  const updateError = ref('')
  let registration: ServiceWorkerRegistration | undefined
  let checking = false
  let timer: ReturnType<typeof setInterval> | undefined
  let activationTimer: ReturnType<typeof setTimeout> | undefined
  let registrationFailed = false
  async function checkUpdate() {
    if (checking || !navigator.onLine) return
    checking = true
    try {
      if (!registration && registrationFailed) {
        registrationFailed = false
        registerWorker()
      } else await registration?.update()
    }
    catch { /* Offline and transient network failures can wait for the next check. */ }
    finally { checking = false }
  }
  let updateServiceWorker: (reloadPage?: boolean) => Promise<void> = async () => {}
  const needRefresh = ref(false)
  function registerWorker() {
    updateServiceWorker = registerSW({
      onNeedRefresh() { needRefresh.value = true },
      onRegisterError() { registrationFailed = true },
      onRegisteredSW(_url, value) {
        registration = value
        void checkUpdate()
      }
    })
  }
  registerWorker()
  onMounted(() => { timer = setInterval(() => { void checkUpdate() }, 3 * 60 * 60 * 1000) })
  async function refreshApp() {
    if (updating.value) return
    updating.value = true
    updateError.value = ''
    activationTimer = setTimeout(() => {
      updating.value = false
      updateError.value = '更新未完成，请稍后重试'
    }, 15000)
    try { await updateServiceWorker(true) }
    catch { clearTimeout(activationTimer); updating.value = false; updateError.value = '更新未完成，请稍后重试' }
  }
  onUnmounted(() => {
    clearInterval(timer)
    clearTimeout(activationTimer)
  })
  return { needRefresh, updating, updateError, refreshApp }
}
