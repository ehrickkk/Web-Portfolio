import { About } from '../sections/About'
import { Contact } from '../sections/Contact'
import { Experience } from '../sections/Experience'
import { Hero } from '../sections/Hero'
import { Projects } from '../sections/Projects'
import { Skills } from '../sections/Skills'
import { plain } from '../ui/plainStyles'

export function Home() {
  return (
    <main>
      <Hero />
      <div className={plain.page}>
        <div className={plain.main}>
          <About />
          <Projects />
          <Experience />
          <Skills />
          <Contact />
        </div>
      </div>
    </main>
  )
}
