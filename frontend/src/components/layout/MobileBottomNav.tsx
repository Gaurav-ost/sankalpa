import { NavLink } from 'react-router-dom';
import { PRIMARY_NAV_ITEMS } from '../../lib/navigation';

export function MobileBottomNav() {
  return (
    <nav
      aria-label="Mobile navigation"
      className="mobile-bottom-nav pb-safe fixed inset-x-0 bottom-0 z-20 border-t border-[var(--border-hairline)] md:hidden"
    >
      <div className="grid h-[56px] grid-cols-4">
        {PRIMARY_NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.path}
              to={item.path}
              className={({ isActive }) =>
                [
                  'relative flex h-full min-h-[44px] flex-col items-center justify-center gap-1 text-[12px] leading-[16px] font-medium transition-colors duration-[120ms] ease-[var(--ease-crisp)]',
                  isActive ? 'text-[var(--accent-text)]' : 'text-[var(--text-secondary)]',
                ].join(' ')
              }
            >
              {({ isActive }) => (
                <>
                  {isActive ? (
                    <span
                      aria-hidden="true"
                      className="absolute top-0 inset-x-4 h-[2px] rounded-full bg-[var(--accent)]"
                    />
                  ) : null}
                  <Icon size={18} strokeWidth={1.75} aria-hidden="true" />
                  <span>{item.label}</span>
                </>
              )}
            </NavLink>
          );
        })}
      </div>
    </nav>
  );
}
