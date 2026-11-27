import { lazy, Suspense } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { Layout } from './components/Layout'
import { Skeleton } from './components/ui'
import Landing from './pages/Landing'
import Run from './pages/Run'

const Quote = lazy(() => import('./pages/Quote'))
const Simulator = lazy(() => import('./pages/Simulator'))
const Rfq = lazy(() => import('./pages/Rfq'))
const Compliance = lazy(() => import('./pages/Compliance'))
const Alliance = lazy(() => import('./pages/Alliance'))
const D = () => import('./pages/Discovery')
const DnaPage = lazy(() => D().then((m) => ({ default: m.DnaPage })))
const MarketsPage = lazy(() => D().then((m) => ({ default: m.MarketsPage })))
const BuyersPage = lazy(() => D().then((m) => ({ default: m.BuyersPage })))
const T = () => import('./pages/Tools')
const DojoPage = lazy(() => T().then((m) => ({ default: m.DojoPage })))
const PassportPage = lazy(() => T().then((m) => ({ default: m.PassportPage })))
const VerifyPage = lazy(() => T().then((m) => ({ default: m.VerifyPage })))
const DocumentsPage = lazy(() => T().then((m) => ({ default: m.DocumentsPage })))
const RoiPage = lazy(() => T().then((m) => ({ default: m.RoiPage })))
const IntakePage = lazy(() => import('./pages/Intake'))
const ClusterPage = lazy(() => import('./pages/Cluster'))
const SettingsPage = lazy(() => T().then((m) => ({ default: m.SettingsPage })))

function NotFound() {
  return <div className="card p-8 text-center"><h1 className="h-section">Page not found</h1><p className="mt-2 text-ink-soft">Let’s go back to the <a className="text-green-700 underline" href="/run">Reverse Engineering Run</a>.</p></div>
}

export default function App() {
  return (
    <BrowserRouter>
      <Suspense fallback={<div className="p-6"><Skeleton className="h-64" /></div>}>
        <Routes>
          <Route element={<Layout />}>
            <Route path="/" element={<Landing />} />
            <Route path="/run" element={<Run />} />
            <Route path="/dna" element={<DnaPage />} />
            <Route path="/markets" element={<MarketsPage />} />
            <Route path="/buyers" element={<BuyersPage />} />
            <Route path="/rfq" element={<Rfq />} />
            <Route path="/quote" element={<Quote />} />
            <Route path="/compliance" element={<Compliance />} />
            <Route path="/simulator" element={<Simulator />} />
            <Route path="/alliance" element={<Alliance />} />
            <Route path="/dojo" element={<DojoPage />} />
            <Route path="/passport" element={<PassportPage />} />
            <Route path="/verify/:sid" element={<VerifyPage />} />
            <Route path="/documents" element={<DocumentsPage />} />
            <Route path="/roi" element={<RoiPage />} />
            <Route path="/intake" element={<IntakePage />} />
            <Route path="/cluster" element={<ClusterPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </Suspense>
    </BrowserRouter>
  )
}
