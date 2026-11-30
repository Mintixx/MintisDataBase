import { FriendsPanel } from '../components/play/FriendsPanel'
import { Hero } from '../components/play/Hero'
import { NewsFeed } from '../components/play/NewsFeed'
import { StatsCard } from '../components/play/StatsCard'
import { PartneredServersPanel } from '../components/play/RightColumn'

/** Play: hero (skin, emotes, launch) over a scrollable news feed on the left; promos, friends and playtime on the right. */
export function Home() {
  return (
    <div class="play">
      <div class="play__col">
        <Hero />
        <NewsFeed />
      </div>
      <aside class="play__side">
        <PartneredServersPanel />
        <FriendsPanel />
        <StatsCard />
      </aside>
    </div>
  )
}
