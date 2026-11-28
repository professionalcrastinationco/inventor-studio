import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter'
import '@fontsource-variable/outfit'
import '@fontsource-variable/jetbrains-mono'
import './styles.css'
import { App } from './App'
import { loadCoreContent } from './state/content'
import { preloadBackend } from './state/boardBackend'
import { startOffline } from './offline'

preloadBackend()
startOffline()
void loadCoreContent()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
