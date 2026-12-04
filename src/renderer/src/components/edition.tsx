/** "v0.1.0" beside the wordmark; nothing until the version is read. */
export function VersionTag({ version }: { version: string | null }): React.JSX.Element | null {
  if (version === null) return null
  return <span className="font-mono text-[11px] leading-none text-fg-3">v{version}</span>
}

/** The mark: three stacked bars on a cobalt square. */
export function Mark(): React.JSX.Element {
  return (
    <span
      aria-hidden="true"
      className="flex size-[22px] shrink-0 flex-col justify-center gap-[2.5px] rounded-[6px] bg-cobalt px-[5px]"
    >
      {[100, 72, 44].map((w) => (
        <span key={w} className="h-[2.5px] rounded-[2px] bg-on-cobalt" style={{ width: `${w}%` }} />
      ))}
    </span>
  )
}
