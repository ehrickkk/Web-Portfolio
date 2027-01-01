import { About } from '../sections/About'
import { Contact } from '../sections/Contact'
import { Experience } from '../sections/Experience'
import { Hero } from '../sections/Hero'
import { Projects } from '../sections/Projects'
import { Skills } from '../sections/Skills'
import { PlainPage } from '../ui/Plain'

export function Home() {
  return (
    <PlainPage>
      <Hero />
      <About />
      <Projects />
      <Experience />
      <Skills />
      <Contact />
    </PlainPage>
  )
}
