import { createRoot } from 'react-dom/client'
import './styles.css'
import './motion.css'
import './search-scene.css'

const root = createRoot(document.getElementById('root')!)
if (new URLSearchParams(location.search).has('pdf-popup')) {
  document.documentElement.classList.add('pdf-popup-host')
  void import('./pdf-popup').then(({ PdfPopup }) => root.render(<PdfPopup />))
} else {
  void import('./app').then(({ App }) => root.render(<App />))
}
