import { Contact } from '../sections/Contact'
import { Experience } from '../sections/Experience'
import { Opening } from '../sections/Opening'
import { Projects } from '../sections/Projects'
import { Skills } from '../sections/Skills'
import { plain } from '../ui/plainStyles'

export function Home() {
  return (
    <main>
      <Opening />
      <div className={plain.page}>
        <div className={plain.main}>
          <Projects />
          <Experience />
          <Skills />
          <Contact />
        </div>
      </div>
    </main>
  )
}
