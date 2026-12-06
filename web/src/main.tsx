import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { ThemeProvider } from './ui/ThemeProvider'
import { loadTrainedLanguageModel } from './lib/nlp/charngram'

// The landing-page demo tags words on the main thread, so load the model here too.
void loadTrainedLanguageModel()

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  // Receives chats shared from WhatsApp on Android (Web Share Target).
  // updateViaCache 'none': always check the network for a newer sw.js, so fixes reach installed apps quickly.
  navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).catch(() => {})
}

// Apply the saved or system theme before the first paint (inline scripts are blocked by the CSP).
{
  const saved = localStorage.getItem('vaato.theme')
  const dark = saved ? saved === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider>
      <App />
    </ThemeProvider>
  </StrictMode>,
)
