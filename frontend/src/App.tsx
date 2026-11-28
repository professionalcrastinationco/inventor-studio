import { useEffect } from 'react'
import { Shell } from './components/Shell'
import { Spinner } from './components/ui'
import { useRoute } from './lib/router'
import { Home } from './pages/Home'
import { ProjectPage } from './pages/ProjectPage'
import { Projects } from './pages/Projects'
import { Bonus, DebugDetective, Parts } from './pages/Simple'
import { StartHere } from './pages/StartHere'
import { useContent } from './state/content'

export function App() {
  const route = useRoute()
  const { site, error } = useContent()

  // new page: start at the top
  const key = route.name === 'project' ? `project/${route.slug}` : route.name === 'start' ? `start/${route.step}` : route.name
  useEffect(() => {
    document.getElementById('main')?.scrollTo({ top: 0 })
  }, [key])

  useEffect(() => {
    if (site) document.title = site.appName
  }, [site])

  if (error)
    return (
      <div className="flex h-full items-center justify-center bg-[var(--bg)] p-10 text-center text-xl">
        <p>
          The guide could not load. Check the internet connection and refresh the page.
          <br />
          <span className="text-lg text-slate-500">{error}</span>
        </p>
      </div>
    )
  if (!site) return <Spinner />

  let page
  switch (route.name) {
    case 'home':
      page = <Home />
      break
    case 'start':
      page = <StartHere step={route.step} />
      break
    case 'projects':
      page = <Projects />
      break
    case 'project':
      page = <ProjectPage slug={route.slug} tab={route.tab} />
      break
    case 'parts':
      page = <Parts />
      break
    case 'debug':
      page = <DebugDetective />
      break
    case 'bonus':
      page = <Bonus />
      break
  }
  return <Shell route={route}>{page}</Shell>
}
