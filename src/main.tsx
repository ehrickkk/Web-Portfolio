import { StrictMode } from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { App } from './App'
import './styles/tokens.css'
import './styles/base.css'

const root = document.getElementById('root')
if (!root) throw new Error('The page has no #root')

const app = (
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>
)

// A finished page is taken over as it is. Only the development server starts with an empty one.
if (root.firstElementChild) hydrateRoot(root, app)
else createRoot(root).render(app)

// Only with ?speed at the end of the address: numbers for a test on a real phone. It goes away in step 9.
// With ?speed=test it also finds out by itself which part of the hero costs how much.
const speed = new URLSearchParams(window.location.search).get('speed')
if (speed === 'test') void import('./ui/speedTest').then((m) => m.testSpeed())
else if (speed !== null) void import('./ui/speed').then((m) => m.showSpeed())
