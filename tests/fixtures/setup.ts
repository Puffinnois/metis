import { configure } from '@testing-library/dom'
import { beforeEach } from 'vitest'
import { forgetKept } from '../../src/renderer/src/lib/stats/kept'
import { forgetLinkRest } from '../../src/renderer/src/lib/linkRest'
import { forgetPress } from '../../src/renderer/src/lib/press'
import { slow } from './timeouts'

// Testing Library's wait for an element (`findBy…`, `waitFor`), 1 s by default, scaled as every other
// time limit (`timeouts.ts`).
configure({ asyncUtilTimeout: slow(1_000) })

// What the screens read is kept in the renderer for the session (kept.ts, T1909): each test starts with
// nothing kept, so no answer a mock gave in one test stands in for another's. The pointer's rest on a
// link and the press under way are the module's too, and go with it.
beforeEach(() => {
  forgetKept()
  forgetLinkRest()
  forgetPress()
})
