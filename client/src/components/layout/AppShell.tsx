import {
  Activity,
  CheckSquare,
  Compass,
  CreditCard,
  History,
  LogOut,
  Menu,
  Smartphone,
  Terminal,
  X,
} from 'lucide-react';
import { ReactNode, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { Badge, BadgeTone } from '../ui/Badge';

interface NavItem {
  to: string;
  label: string;
  icon: typeof Terminal;
}

const NAV_ITEMS: NavItem[] = [
  { to: '/console', label: 'Command Center', icon: Terminal },
  { to: '/intent', label: 'Intent Processing', icon: Compass },
  { to: '/products', label: 'Product Comparison', icon: Smartphone },
  { to: '/payments', label: 'Payment Investigation', icon: CreditCard },
  { to: '/approvals', label: 'Approval Center', icon: CheckSquare },
  { to: '/history', label: 'Workflow & Audit History', icon: History },
];

function roleTone(role: string): BadgeTone {
  if (role === 'ADMIN') return 'cyan';
  if (role === 'SUPPORT') return 'teal';
  return 'slate';
}

export function AppShell({ children }: { children: ReactNode }) {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const currentNav = NAV_ITEMS.find((item) => item.to === location.pathname) ?? NAV_ITEMS[0];

  const handleLogout = async () => {
    await signOut();
    navigate('/login');
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#0b1120] border-r border-[#1e293b]">
      <div className="px-5 py-5 border-b border-[#1e293b] flex items-center justify-between">
        <div>
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-teal-500/15 border border-teal-500/40 flex items-center justify-center">
              <Compass className="w-4 h-4 text-teal-400" />
            </div>
            <span className="text-base font-bold tracking-wider text-slate-100">NAVORA</span>
          </div>
          <p className="text-[11px] text-slate-400 mt-1">Navigate by Intent</p>
        </div>
        <button
          type="button"
          aria-label="Close navigation menu"
          onClick={() => setMobileNavOpen(false)}
          className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav aria-label="Primary navigation" className="flex-1 p-3 space-y-1 overflow-y-auto">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/console'}
              onClick={() => setMobileNavOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-teal-500/10 text-teal-300 border-l-2 border-teal-400'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-[#162033]'
                }`
              }
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      <div className="p-4 border-t border-[#1e293b]">
        <div className="rounded-lg bg-[#0f172a] border border-[#1e293b] p-3">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-200">
            <Activity className="w-3.5 h-3.5 text-teal-400" />
            <span>Intent Engine</span>
          </div>
          <p className="text-[11px] text-slate-400 mt-1 font-mono">IST · INR · Allowlisted</p>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#080d1a] text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-sm"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative w-64 max-w-[80vw] h-full z-10">{sidebarContent}</aside>
        </div>
      )}

      {/* Main Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 px-4 sm:px-6 border-b border-[#1e293b] bg-[#0b1120]/80 backdrop-blur flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-300 hover:bg-slate-800"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-semibold text-slate-100 truncate">
                {currentNav.label}
              </h1>
            </div>
          </div>

          {user && (
            <div className="flex items-center gap-3 shrink-0">
              <div className="hidden sm:flex flex-col items-end">
                <span className="text-xs font-medium text-slate-200">{user.name}</span>
                <span className="text-[11px] text-slate-400 font-mono">{user.email}</span>
              </div>
              <Badge tone={roleTone(user.role)} mono>
                {user.role}
              </Badge>
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-300 hover:text-white bg-[#162033] hover:bg-slate-800 border border-[#1e293b] transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Logout</span>
              </button>
            </div>
          )}
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
