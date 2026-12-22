import { createApp } from 'vue'
import 'virtual:uno.css'
import './style.css'
import App from './App.vue'

const debugTheme = new URLSearchParams(location.search).get('theme')
const media = matchMedia('(prefers-color-scheme: dark)')
const updateTheme = () => { document.documentElement.dataset.theme = debugTheme === 'dark' || debugTheme === 'light' ? debugTheme : media.matches ? 'dark' : 'light' }
updateTheme()
media.addEventListener('change', updateTheme)

createApp(App).mount('#app')
