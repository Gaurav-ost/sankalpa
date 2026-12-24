import { NavLink } from 'react-router-dom';
import { FOOTER_NAV_ITEMS, PRIMARY_NAV_ITEMS, type NavItem } from '../../lib/navigation';

function RailNavItem({ item }: { readonly item: NavItem }) {
  const Icon = item.icon;

  return (
    <NavLink
      to={item.path}
      end={item.end === true}
      title={item.label}
      aria-label={item.label}
      className={({ isActive }) =>
        [
          'relative flex h-[44px] w-[44px] items-center justify-center rounded-[6px] transition-colors duration-[120ms] ease-[var(--ease-crisp)]',
          isActive
            ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
            : 'text-[var(--text-secondary)] hover:bg-[var(--bg-recessed)] hover:text-[var(--text-primary)]',
        ].join(' ')
      }
    >
      {({ isActive }) => (
        <>
          {isActive ? (
            <span
              aria-hidden="true"
              className="absolute left-0 top-2 bottom-2 w-[2px] rounded-full bg-[var(--accent)]"
            />
          ) : null}
          <Icon size={18} strokeWidth={1.75} aria-hidden="true" />
        </>
      )}
    </NavLink>
  );
}

export function TabletRail() {
  return (
    <aside
      aria-label="Primary navigation"
      className="fixed inset-y-0 left-0 z-30 hidden w-[64px] flex-col items-center border-r border-[var(--border-hairline)] bg-[var(--bg-panel)] md:flex lg:hidden"
    >
      <div className="flex h-[56px] w-full shrink-0 items-center justify-center">
        <span className="text-[15px] leading-[20px] font-semibold tracking-[0.08em] text-[var(--text-primary)]">
          S<span className="text-[var(--accent)]">.</span>
        </span>
      </div>

      <nav className="flex flex-col items-center gap-1 py-2" aria-label="Main">
        {PRIMARY_NAV_ITEMS.map((item) => (
          <RailNavItem key={item.path} item={item} />
        ))}
      </nav>

      <div className="my-3 w-8 border-t border-[var(--border-hairline)]" />

      <div className="flex-1" />

      <nav
        className="flex shrink-0 flex-col items-center gap-1 border-t border-[var(--border-hairline)] py-3"
        aria-label="System"
      >
        {FOOTER_NAV_ITEMS.map((item) => (
          <RailNavItem key={item.path} item={item} />
        ))}
      </nav>
    </aside>
  );
}
