import { useLinkRest, type LinkTarget } from '@/lib/stats/linkRestStandIn'

/**
 * The box score's names as T1909 will make every link (T1913, step 1 only): the stand-in's rest
 * handlers spread on the name. Deleted in step 2, when the real `useLinkRest` is on every link.
 */
export function RestingName({
  target,
  children
}: {
  target: LinkTarget
  children: React.ReactNode
}): React.JSX.Element {
  const rest = useLinkRest(target)
  return (
    <span className="min-w-0" {...rest}>
      {children}
    </span>
  )
}
