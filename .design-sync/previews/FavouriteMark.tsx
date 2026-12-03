import { FavouriteMark } from 'metis-ui'

// `on` is the caller's own lookup, as the Favourites page and the home lists pass it.

export const BesideAName = () => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 13, color: 'var(--fg)' }}>
    {[
      { id: '1628983', name: 'Shai Gilgeous-Alexander', on: true },
      { id: '1631096', name: 'Chet Holmgren', on: false },
      { id: '1630178', name: 'Tyrese Maxey', on: true }
    ].map((p) => (
      <span key={p.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
        <span style={{ fontWeight: 500 }}>{p.name}</span>
        <FavouriteMark kind="player" id={p.id} on={p.on} />
      </span>
    ))}
  </div>
)

export const Team = () => (
  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, color: 'var(--fg)' }}>
    <span
      style={{ fontFamily: 'var(--font-mono)', fontSize: 11.5, color: 'var(--fg-2)', width: 32 }}
    >
      OKC
    </span>
    <span style={{ fontWeight: 600 }}>Oklahoma City Thunder</span>
    <FavouriteMark kind="team" id="1610612760" on />
  </span>
)

// Not a favourite: nothing is drawn, and the name keeps its place.
export const NotAFavourite = () => (
  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 13, color: 'var(--fg)' }}>
    <span style={{ fontWeight: 500 }}>Victor Wembanyama</span>
    <FavouriteMark kind="player" id="1641705" on={false} />
  </span>
)
