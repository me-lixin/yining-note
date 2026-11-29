import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import router from './router'
import { initTheme } from './theme'
import { initWritingStyle } from './writingStyle'
import './styles/themes.css'
import './styles/ui.css'
import './styles/editor.css'
import './styles/writing-styles/default.css'
import './styles/writing-styles/github.css'

initTheme()
initWritingStyle()

const app = createApp(App)
app.use(createPinia())
app.use(router)
app.mount('#app')
