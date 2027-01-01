import { Route, Routes } from 'react-router-dom'
import { ScrollPlace } from './engine/ScrollPlace'
import { AllProjects } from './pages/AllProjects'
import { Home } from './pages/Home'
import { NotFound } from './pages/NotFound'
import { ProjectPage } from './pages/ProjectPage'
import { Title } from './ui/Title'

export function App() {
  return (
    <>
      <Title />
      <ScrollPlace />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/projects" element={<AllProjects />} />
        <Route path="/projects/:id" element={<ProjectPage />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </>
  )
}
