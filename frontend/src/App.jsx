import { Routes, Route } from 'react-router-dom'
import Home from './pages/Home.jsx'
import ModeEntry from './pages/ModeEntry.jsx'
import RoomRouter from './pages/RoomRouter.jsx'

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/play/:modeId" element={<ModeEntry />} />
      <Route path="/room/:code" element={<RoomRouter />} />
    </Routes>
  )
}
