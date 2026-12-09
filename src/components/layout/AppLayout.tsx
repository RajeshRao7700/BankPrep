import React, { useEffect, useState } from 'react';
import { Link, useLocation, Outlet } from 'react-router-dom';
import { PieChart, Pie, Cell, Tooltip } from 'recharts';
import {
  LayoutDashboard,
  BookOpen,
  Video,
  Settings2,
  Calendar,
  Target,
  Repeat,
  FileText,
  BookMarked,
  BarChart3,
  Flame,
  Settings,
  Menu,
  X,
  ChevronRight,
  GraduationCap,
  LogOut,
  ListChecks,
  Wallet
} from 'lucide-react';
import { ThemeToggle } from '../common/ThemeToggle';
import { SupabaseStatusBadge } from '../common/SupabaseStatusBadge';
import { useAuth } from '../../context/AuthContext';
import {
  getAllCourses,
  getAllSyllabusTopics,
  getAllVideoClasses,
  getInitialUserTopics,
  getTodayGoal
} from '../../lib/storage';

const NAV_ITEMS: Array<{
  label: string;
  path: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string;
}> = [
  { label: 'Dashboard', path: '/', icon: LayoutDashboard },
  { label: 'Daily Routine', path: '/routine', icon: ListChecks },
  { label: 'My Syllabus', path: '/syllabus', icon: BookOpen },
  // { label: 'Video Lectures', path: '/videos', icon: Video },
  // { label: 'Bulk Course Setup', path: '/bulk-setup', icon: Settings2, badge: 'Crucial' },
  { label: 'Study Planner', path: '/planner', icon: Calendar },
  // { label: 'Practice Tracker', path: '/practice', icon: Target },
  { label: 'Revision Center', path: '/revisions', icon: Repeat },
  // { label: 'Mock Tests', path: '/mock-tests', icon: FileText },
  // { label: 'Notes & Formula Book', path: '/notes', icon: BookMarked },
  { label: 'Performance Analytics', path: '/analytics', icon: BarChart3 },
  { label: 'Daily Goals', path: '/daily-goals', icon: Flame },
  { label: 'Expense Tracker', path: '/expense-tracker', icon: Wallet },
  { label: 'Settings', path: '/settings', icon: Settings },
];

export const AppLayout: React.FC = () => {
  const location = useLocation();
  const { user, logout } = useAuth();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [, setSyllabusTick] = useState(0);
  const todayGoal = getTodayGoal();

  useEffect(() => {
    const refresh = () => setSyllabusTick(t => t + 1);
    window.addEventListener('bankprep_syllabus_updated', refresh);
    window.addEventListener('bankprep_data_updated', refresh);
    return () => {
      window.removeEventListener('bankprep_syllabus_updated', refresh);
      window.removeEventListener('bankprep_data_updated', refresh);
    };
  }, []);

  // Calculate quick goal percentage
  const goalTarget = (todayGoal.targetHours || 6) + (todayGoal.targetVideos || 3) + (todayGoal.targetQuestions || 50);
  const goalDone = (todayGoal.completedHours || 0) + (todayGoal.completedVideos || 0) + (todayGoal.completedQuestions || 0);
  const goalPercent = Math.min(100, Math.round((goalDone / Math.max(1, goalTarget)) * 100));

  // Aptitude & Reasoning Syllabus Pie Chart Stats (calculated per individual class)
  const allTopics = getAllSyllabusTopics();
  const topicsState = getInitialUserTopics();
  const videoClasses = getAllVideoClasses();
  const courses = getAllCourses();

  const buildSubjectChart = (code: 'quant' | 'reasoning', label: string, completedColor: string) => {
    const subTopics = allTopics.filter(t => t.subjectCode === code);
    let total = 0;
    let completed = 0;

    subTopics.forEach(t => {
      const classes = videoClasses[t.id] || [];
      const topicTotal = Math.max(classes.length, courses[t.id]?.totalClasses || 0, t.defaultTotalClasses || 0);
      if (topicTotal > 0) {
        const checked = classes.filter(c => c.isCompleted).length;
        const topicDone = topicsState[t.id]?.status === 'Completed' ? topicTotal : Math.min(topicTotal, checked);
        total += topicTotal;
        completed += topicDone;
      } else {
        total += 1;
        completed += topicsState[t.id]?.status === 'Completed' ? 1 : 0;
      }
    });

    const left = Math.max(0, total - completed);
    const rawPct = total > 0 ? (completed / total) * 100 : 0;
    const roundedOneDecimal = Math.round(rawPct * 10) / 10;
    const pctLabel =
      completed === 0
        ? '0%'
        : completed === total
          ? '100%'
          : `${Math.max(0.1, roundedOneDecimal).toFixed(1)}%`;

    return {
      code,
      label,
      total,
      completed,
      left,
      pctLabel,
      completedColor,
      data: [
        { name: 'Completed', value: completed },
        { name: 'Left', value: left }
      ]
    };
  };

  const syllabusCharts = [
    buildSubjectChart('quant', 'Aptitude', '#3b82f6'),
    buildSubjectChart('reasoning', 'Reasoning', '#10b981')
  ];

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-[#090d16] text-slate-900 dark:text-slate-100 font-sans transition-colors">
      {/* Mobile Sidebar Overlay */}
      {isMobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm lg:hidden"
          onClick={() => setIsMobileMenuOpen(false)}
        />
      )}

      {/* Main Sidebar */}
      <aside className={`
        fixed lg:static top-0 bottom-0 left-0 z-50
        w-64 bg-white dark:bg-[#111827] border-r border-slate-200 dark:border-slate-800
        flex flex-col transform transition-transform duration-200 ease-in-out
        ${isMobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}
      `}>
        {/* Brand Header */}
        <div className="h-16 flex items-center justify-between px-6 border-b border-slate-200 dark:border-slate-800">
          <Link to="/" className="flex items-center gap-2.5 font-bold text-lg text-slate-900 dark:text-white">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-brand-600 to-indigo-500 flex items-center justify-center text-white shadow-md shadow-brand-500/20">
              <GraduationCap className="w-5 h-5" />
            </div>
            <div>
              <span className="bg-gradient-to-r from-brand-600 to-indigo-400 bg-clip-text text-transparent font-black tracking-tight">
                BankPrep
              </span>
              <p className="text-[10px] text-slate-600 dark:text-slate-400 font-medium tracking-wider uppercase leading-none">
                Exam Tracker
              </p>
            </div>
          </Link>
          <button
            onClick={() => setIsMobileMenuOpen(false)}
            className="lg:hidden text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tagline Badge */}
        <div className="px-4 py-2.5 bg-brand-50/70 dark:bg-brand-950/30 border-b border-brand-100/60 dark:border-brand-900/30">
          <p className="text-[11px] font-medium text-brand-700 dark:text-brand-300 text-center">
            Plan Smart. Practice Hard. Get Selected.
          </p>
        </div>

        {/* Navigation Links */}
        <div className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = location.pathname === item.path ||
              (item.path !== '/' && location.pathname.startsWith(item.path));

            return (
              <Link
                key={item.path}
                to={item.path}
                onClick={() => setIsMobileMenuOpen(false)}
                className={`
                  flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-semibold tracking-wide transition-all
                  ${isActive
                    ? 'bg-brand-600 text-white shadow-md shadow-brand-600/25 dark:bg-brand-600 dark:text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-slate-100'}
                `}
              >
                <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-white' : 'text-slate-400 dark:text-slate-400'}`} />
                <span className="flex-1 truncate">{item.label}</span>
                {item.badge && (
                  <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${isActive ? 'bg-white/20 text-white' : 'bg-brand-100 dark:bg-brand-950 text-brand-600 dark:text-brand-400'
                    }`}>
                    {item.badge}
                  </span>
                )}
                {isActive && <ChevronRight className="w-3.5 h-3.5 text-white/80" />}
              </Link>
            );
          })}

          {/* Aptitude & Reasoning Syllabus Completion Pie Charts */}
          <div className="pt-3 mt-3 border-t border-slate-200/80 dark:border-slate-800 space-y-2">
            <div className="px-1 flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                Syllabus Status
              </span>
              <Link
                to="/syllabus"
                onClick={() => setIsMobileMenuOpen(false)}
                className="text-[10px] font-semibold text-brand-600 dark:text-brand-400 hover:underline"
              >
                View
              </Link>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {syllabusCharts.map(chart => (
                <Link
                  key={chart.code}
                  to="/syllabus"
                  onClick={() => setIsMobileMenuOpen(false)}
                  title={`${chart.label}: ${chart.completed} classes completed, ${chart.left} classes left (${chart.pctLabel})`}
                  className="p-2.5 rounded-xl bg-slate-50/90 dark:bg-[#1a233a] border border-slate-200/70 dark:border-slate-800 hover:border-brand-400 transition-colors flex flex-col items-center text-center"
                >
                  <span className="text-[11px] font-bold text-slate-800 dark:text-slate-200 truncate w-full">
                    {chart.label}
                  </span>

                  <div className="relative my-1.5 flex items-center justify-center">
                    <PieChart width={66} height={66}>
                      <Pie
                        data={chart.data}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={19}
                        outerRadius={29}
                        startAngle={90}
                        endAngle={-270}
                        stroke="none"
                        isAnimationActive={false}
                      >
                        <Cell fill={chart.completedColor} />
                        <Cell fill="#cbd5e1" opacity={0.45} />
                      </Pie>
                      <Tooltip
                        formatter={(value: any, name: any) => [`${value} classes`, name]}
                        wrapperStyle={{ zIndex: 100 }}
                        contentStyle={{
                          fontSize: '10px',
                          padding: '4px 8px',
                          borderRadius: '8px',
                          border: '1px solid #e2e8f0'
                        }}
                      />
                    </PieChart>
                    <span className="absolute text-[9px] font-black text-slate-800 dark:text-slate-100 pointer-events-none tabular-nums">
                      {chart.pctLabel}
                    </span>
                  </div>

                  <div className="w-full flex items-center justify-between text-[9px] font-semibold leading-tight pt-0.5 border-t border-slate-200/60 dark:border-slate-700/60">
                    <span className="flex items-center gap-1 text-slate-700 dark:text-slate-300">
                      <span
                        className="w-1.5 h-1.5 rounded-full shrink-0"
                        style={{ backgroundColor: chart.completedColor }}
                      />
                      {chart.completed}
                    </span>
                    <span className="text-slate-400">
                      {chart.left} left
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </div>

        {/* Bottom User / Quick Target Card */}
        <div className="p-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#1a233a] border border-slate-200/70 dark:border-slate-800/80">
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="font-semibold text-slate-700 dark:text-slate-300">Today's Goals</span>
              <span className="font-bold text-brand-600 dark:text-brand-400">{goalPercent}%</span>
            </div>
            <div className="w-full bg-slate-200 dark:bg-slate-700 h-1.5 rounded-full overflow-hidden">
              <div
                className="bg-brand-600 dark:bg-brand-500 h-full rounded-full transition-all duration-500"
                style={{ width: `${goalPercent}%` }}
              />
            </div>
            <div className="mt-2 text-[11px] text-slate-500 dark:text-slate-400 flex items-center justify-between">
              <span>{user?.targetExam || 'Banking Exam'}</span>
              <span className="font-semibold text-slate-700 dark:text-slate-300">Day 1 / 120</span>
            </div>
          </div>

          {/* Active Logged-in User Badge */}
          <div className="px-2 py-1.5 flex items-center justify-between text-xs">
            <div className="min-w-0 flex-1 mr-2">
              <p className="font-bold text-slate-800 dark:text-slate-200 truncate text-[11px]">
                {user?.fullName || 'Logged In'}
              </p>
              <p className="text-[10px] text-slate-400 truncate">
                {user?.phone ? `📱 ${user.phone}` : (user?.email || 'Student')}
              </p>
            </div>
            <button
              onClick={logout}
              title="Sign Out"
              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Navbar */}
        <header className="h-16 bg-white dark:bg-[#111827] border-b border-slate-200 dark:border-slate-800 flex items-center justify-between px-4 sm:px-6 sticky top-0 z-30">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setIsMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="hidden sm:block">
              <h1 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                {NAV_ITEMS.find(n => n.path === location.pathname)?.label || 'BankPrep Portal'}
              </h1>
              <p className="text-[11px] text-slate-600 dark:text-slate-400">
                Target: {user?.targetExam || 'SBI PO / IBPS PO'} {user?.targetYear || 2026}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {/* Supabase Cloud Sync Badge */}
            <SupabaseStatusBadge />

            {/* Quick Streak Pill */}
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-900/40 text-xs font-semibold">
              <Flame className="w-4 h-4 text-amber-500 animate-pulse" />
              <span>3 Days Streak</span>
            </div>

            {/* Theme Toggle */}
            <ThemeToggle />

            {/* Profile Avatar Pill */}
            <Link to="/settings" className="flex items-center gap-2 pl-2 pr-3 py-1 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700/80 transition-colors">
              <div className="w-7 h-7 rounded-full bg-brand-600 text-white flex items-center justify-center font-bold text-xs">
                {user?.fullName?.charAt(0) || 'A'}
              </div>
              <span className="text-xs font-medium hidden md:inline text-slate-700 dark:text-slate-300 truncate max-w-[100px]">
                {user?.fullName || 'Aspirant'}
              </span>
            </Link>

            {/* Sign Out Button */}
            <button
              onClick={logout}
              title="Sign Out"
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs font-semibold text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </header>

        {/* View Content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto w-full">
          <Outlet />
        </main>
      </div>
    </div>
  );
};

