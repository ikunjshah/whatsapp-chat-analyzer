import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { loadTrainedLanguageModel } from './lib/nlp/charngram'

// The landing-page demo tags words on the main thread, so load the model here too.
void loadTrainedLanguageModel()

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  // Receives chats shared from WhatsApp on Android (Web Share Target).
  navigator.serviceWorker.register('/sw.js').catch(() => {})
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
