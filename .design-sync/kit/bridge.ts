// A stand-in for Electron's preload bridge, for the design sync only (the owner's choice, 2026-12-02).
// The app's `lib/api.ts` reads `window.api` once, when the library loads; outside the app there is
// none, and every component that reads data when it mounts would throw. This must be the first import
// of the kit's entry so it runs before that read.
//
// It holds no data. A listener (`onChanged`, `onChange` …) answers a no-op unsubscribe; every other
// call answers a promise that never settles, so a component stays in its own waiting state. A preview
// or a design gives an answer by assigning a function: `window.api.stats.shots = async () => shots`.
type Fn = (...args: unknown[]) => unknown

const never = (): Promise<never> => new Promise<never>(() => {})
const unsubscribe = (): void => {}

function standIn(): unknown {
  const group = (): unknown =>
    new Proxy({} as Record<string, unknown>, {
      get(own, name) {
        if (typeof name !== 'string') return undefined
        if (name in own) return own[name]
        // `dev.notes` is a group of calls, not a call.
        if (name === 'notes') return (own[name] = group())
        if (name === 'reportError') return unsubscribe
        const call: Fn = /^on[A-Z]/.test(name) ? () => unsubscribe : never
        return call
      }
    })
  return new Proxy({} as Record<string, unknown>, {
    get(own, name) {
      if (typeof name !== 'string') return undefined
      return (own[name] ??= group())
    }
  })
}

const host = window as unknown as { api?: unknown }
host.api ??= standIn()

export {}
