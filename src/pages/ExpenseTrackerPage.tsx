import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Database,
  IndianRupee,
  Pencil,
  PieChart,
  Plus,
  Search,
  Sparkles,
  Trash2,
  TrendingDown,
  Users,
  Wallet,
  X
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getActiveUserId } from '../lib/storage';
import {
  DEFAULT_BROTHER_CONTRIBUTION,
  DEFAULT_MY_CONTRIBUTION,
  EXPENSE_SETUP_SQL,
  QUICK_EXPENSE_AMOUNTS,
  addCustomExpenseCategory,
  createExpenseRecord,
  deleteExpenseRecord,
  formatExpenseDate,
  formatINR,
  formatMonthLabel,
  getCustomExpenseCategories,
  getLocalCurrentMonth,
  getLocalTodayYmd,
  loadMonthExpenseBundle,
  saveMonthlyBudgetRecord,
  shiftMonth,
  updateExpenseRecord
} from '../lib/expenseService';
import { DEFAULT_EXPENSE_CATEGORIES, ExpenseRecord, MonthlyBudgetRecord } from '../lib/types';

const CATEGORY_COLORS: Record<string, string> = {
  'PG Rent': 'bg-purple-600',
  Groceries: 'bg-emerald-500',
  'Food & Dining': 'bg-orange-500',
  Electricity: 'bg-amber-500',
  'Internet / WiFi': 'bg-cyan-500',
  EMI: 'bg-blue-500',
  // Medical: 'bg-rose-500',
  Shopping: 'bg-pink-500',
  'Household Items': 'bg-indigo-500',
  Other: 'bg-slate-500',
  EMIs: 'bg-blue-500',

};

export const ExpenseTrackerPage: React.FC = () => {
  const { user } = useAuth();
  const activeId = getActiveUserId();
  const userId = activeId && activeId !== 'usr_logged_out' ? activeId : (user?.id || 'usr_default');

  // Month & Data State
  const [selectedMonth, setSelectedMonth] = useState<string>(() => getLocalCurrentMonth());
  const [budget, setBudget] = useState<MonthlyBudgetRecord>({
    id: '',
    userId,
    month: selectedMonth,
    myContribution: DEFAULT_MY_CONTRIBUTION,
    brotherContribution: DEFAULT_BROTHER_CONTRIBUTION
  });
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [todayTotal, setTodayTotal] = useState<number>(0);
  const [categories, setCategories] = useState<string[]>(() => getCustomExpenseCategories(userId));
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tablesReady, setTablesReady] = useState<boolean>(true);
  const [dataSource, setDataSource] = useState<'supabase' | 'local'>('supabase');

  // Budget Editor State
  const [isEditingBudget, setIsEditingBudget] = useState<boolean>(false);
  const [budgetMyInput, setBudgetMyInput] = useState<string>(String(DEFAULT_MY_CONTRIBUTION));
  const [budgetBroInput, setBudgetBroInput] = useState<string>(String(DEFAULT_BROTHER_CONTRIBUTION));
  const [isSavingBudget, setIsSavingBudget] = useState<boolean>(false);

  // Add / Edit Expense Form State
  const [editingExpenseId, setEditingExpenseId] = useState<string | null>(null);
  const [expDate, setExpDate] = useState<string>(() => getLocalTodayYmd());
  const [expCategory, setExpCategory] = useState<string>(DEFAULT_EXPENSE_CATEGORIES[1]); // Groceries default
  const [expDescription, setExpDescription] = useState<string>('');
  const [myAmountInput, setMyAmountInput] = useState<string>('');
  const [brotherAmountInput, setBrotherAmountInput] = useState<string>('');
  const [quickTarget, setQuickTarget] = useState<'me' | 'brother'>('me');
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const submitLockRef = useRef<boolean>(false);

  // Custom Category Modal / Inline Input
  const [showNewCatInput, setShowNewCatInput] = useState<boolean>(false);
  const [newCatName, setNewCatName] = useState<string>('');

  // Table Filters & Search
  const [filterCategory, setFilterCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Delete Confirmation & Toast & SQL Setup Modal
  const [deletingExpense, setDeletingExpense] = useState<ExpenseRecord | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [showSqlModal, setShowSqlModal] = useState<boolean>(false);
  const [copiedSql, setCopiedSql] = useState<boolean>(false);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3200);
  };

  const fetchMonthData = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const bundle = await loadMonthExpenseBundle(userId, selectedMonth);
      setBudget(bundle.budget);
      setBudgetMyInput(String(bundle.budget.myContribution));
      setBudgetBroInput(String(bundle.budget.brotherContribution));
      setExpenses(bundle.monthExpenses);
      setTodayTotal(bundle.todayExpensesTotal);
      setTablesReady(bundle.supabaseTablesReady);
      setDataSource(bundle.source);
      setCategories(getCustomExpenseCategories(userId));
    } catch (err: any) {
      setLoadError(err?.message || 'Could not load expense data.');
    } finally {
      setIsLoading(false);
    }
  }, [userId, selectedMonth]);

  useEffect(() => {
    fetchMonthData();
  }, [fetchMonthData]);

  useEffect(() => {
    const onCloudSync = () => {
      fetchMonthData();
    };
    window.addEventListener('bankprep_data_updated', onCloudSync);
    return () => window.removeEventListener('bankprep_data_updated', onCloudSync);
  }, [fetchMonthData]);

  // Keep entry date inside selected month when changing month (unless adding in current month)
  const handleMonthChange = (nextMonth: string) => {
    if (!nextMonth) return;
    setSelectedMonth(nextMonth);
    const currentMonth = getLocalCurrentMonth();
    if (!editingExpenseId) {
      if (nextMonth === currentMonth) {
        setExpDate(getLocalTodayYmd());
      } else {
        setExpDate(`${nextMonth}-01`);
      }
    }
  };

  // Calculations
  const totalBudget = (budget.myContribution || 0) + (budget.brotherContribution || 0);

  const {
    myMonthTotal,
    brotherMonthTotal,
    combinedMonthTotal,
    remainingBalance,
    myRemainingBalance,
    brotherRemainingBalance,
    myBudgetUsedPct,
    brotherBudgetUsedPct,
    budgetUsedPct,
    mySharePct,
    brotherSharePct,
    categoryBreakdown
  } = useMemo(() => {
    let mySum = 0;
    let broSum = 0;
    const byCategory = new Map<string, number>();

    expenses.forEach(item => {
      mySum += item.myAmount;
      broSum += item.brotherAmount;
      const rowTotal = item.myAmount + item.brotherAmount;
      byCategory.set(item.category, (byCategory.get(item.category) || 0) + rowTotal);
    });

    const combined = mySum + broSum;
    const myContrib = budget.myContribution || 0;
    const broContrib = budget.brotherContribution || 0;
    const rem = totalBudget - combined;
    const myRem = myContrib - mySum;
    const broRem = broContrib - broSum;
    const myUsed = myContrib > 0 ? Math.round((mySum / myContrib) * 100) : 0;
    const broUsed = broContrib > 0 ? Math.round((broSum / broContrib) * 100) : 0;
    const usedPct = totalBudget > 0 ? Math.round((combined / totalBudget) * 100) : 0;
    const myPct = combined > 0 ? Math.round((mySum / combined) * 100) : 0;
    const broPct = combined > 0 ? 100 - myPct : 0;

    const breakdown = Array.from(byCategory.entries())
      .map(([category, amount]) => ({
        category,
        amount,
        pct: combined > 0 ? Math.round((amount / combined) * 100) : 0
      }))
      .sort((a, b) => b.amount - a.amount);

    return {
      myMonthTotal: mySum,
      brotherMonthTotal: broSum,
      combinedMonthTotal: combined,
      remainingBalance: rem,
      myRemainingBalance: myRem,
      brotherRemainingBalance: broRem,
      myBudgetUsedPct: myUsed,
      brotherBudgetUsedPct: broUsed,
      budgetUsedPct: usedPct,
      mySharePct: myPct,
      brotherSharePct: broPct,
      categoryBreakdown: breakdown
    };
  }, [expenses, totalBudget, budget.myContribution, budget.brotherContribution]);

  // Filtered Table Expenses
  const filteredExpenses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return expenses.filter(item => {
      if (filterCategory !== 'all' && item.category !== filterCategory) return false;
      if (q) {
        const descMatch = (item.description || '').toLowerCase().includes(q);
        const catMatch = item.category.toLowerCase().includes(q);
        if (!descMatch && !catMatch) return false;
      }
      return true;
    });
  }, [expenses, filterCategory, searchQuery]);

  const filteredMyTotal = filteredExpenses.reduce((acc, e) => acc + e.myAmount, 0);
  const filteredBroTotal = filteredExpenses.reduce((acc, e) => acc + e.brotherAmount, 0);
  const filteredCombinedTotal = filteredMyTotal + filteredBroTotal;

  // Daily breakdown totals summary (for the filtered list)
  const dailyTotalsList = useMemo(() => {
    const map = new Map<string, number>();
    filteredExpenses.forEach(item => {
      map.set(item.expenseDate, (map.get(item.expenseDate) || 0) + item.myAmount + item.brotherAmount);
    });
    return Array.from(map.entries()).sort((a, b) => b[0].localeCompare(a[0]));
  }, [filteredExpenses]);

  // Save Budget Contributions
  const handleSaveBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    const myVal = Number(budgetMyInput);
    const broVal = Number(budgetBroInput);
    if (!Number.isFinite(myVal) || myVal < 0 || !Number.isFinite(broVal) || broVal < 0) {
      showToast('Contributions must be zero or positive numbers.');
      return;
    }

    setIsSavingBudget(true);
    const res = await saveMonthlyBudgetRecord(userId, selectedMonth, myVal, broVal);
    setBudget(res.budget);
    setIsSavingBudget(false);
    setIsEditingBudget(false);
    if (res.savedToSupabase) {
      setTablesReady(true);
      setDataSource('supabase');
    }
    showToast(
      res.savedToSupabase
        ? `Updated ${formatMonthLabel(selectedMonth)} budget in Supabase!`
        : res.error || `Updated ${formatMonthLabel(selectedMonth)} budget.`
    );
  };

  // Quick Amount Adder
  const handleQuickAmount = (delta: number) => {
    if (quickTarget === 'me') {
      const curr = Number(myAmountInput) || 0;
      setMyAmountInput(String(curr + delta));
    } else {
      const curr = Number(brotherAmountInput) || 0;
      setBrotherAmountInput(String(curr + delta));
    }
    setFormError(null);
  };

  // Custom Category Creation
  const handleAddCustomCategory = () => {
    const trimmed = newCatName.trim();
    if (!trimmed) return;
    const updated = addCustomExpenseCategory(userId, trimmed);
    setCategories(updated);
    setExpCategory(trimmed);
    setNewCatName('');
    setShowNewCatInput(false);
  };

  const resetForm = () => {
    setEditingExpenseId(null);
    const currentMonth = getLocalCurrentMonth();
    setExpDate(selectedMonth === currentMonth ? getLocalTodayYmd() : `${selectedMonth}-01`);
    setExpCategory(DEFAULT_EXPENSE_CATEGORIES[1]);
    setExpDescription('');
    setMyAmountInput('');
    setBrotherAmountInput('');
    setFormError(null);
  };

  // Add or Update Expense
  const handleSubmitExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitLockRef.current || isSubmitting) return;

    setFormError(null);

    if (!expDate || !/^\d{4}-\d{2}-\d{2}$/.test(expDate)) {
      setFormError('Please select a valid date.');
      return;
    }

    const parsedDate = new Date(expDate + 'T00:00:00Z');
    if (isNaN(parsedDate.getTime())) {
      setFormError('Invalid expense date.');
      return;
    }

    const myVal = myAmountInput.trim() === '' ? 0 : Number(myAmountInput);
    const broVal = brotherAmountInput.trim() === '' ? 0 : Number(brotherAmountInput);

    if (!Number.isFinite(myVal) || !Number.isFinite(broVal)) {
      setFormError('Please enter valid numeric amounts.');
      return;
    }

    if (myVal < 0 || broVal < 0) {
      setFormError('Expense amounts cannot be negative.');
      return;
    }

    if (myVal + broVal <= 0) {
      setFormError('Enter an amount for at least Me or Brother.');
      return;
    }

    submitLockRef.current = true;
    setIsSubmitting(true);

    try {
      if (editingExpenseId) {
        const res = await updateExpenseRecord(userId, editingExpenseId, {
          expenseDate: expDate,
          category: expCategory,
          description: expDescription,
          myAmount: myVal,
          brotherAmount: broVal
        });
        if (res.savedToSupabase) {
          setTablesReady(true);
          setDataSource('supabase');
        }
        resetForm();
        await fetchMonthData();
        showToast('Expense updated successfully!');
      } else {
        const res = await createExpenseRecord(userId, {
          expenseDate: expDate,
          category: expCategory,
          description: expDescription,
          myAmount: myVal,
          brotherAmount: broVal
        });
        if (res.savedToSupabase) {
          setTablesReady(true);
          setDataSource('supabase');
        }

        // If user entered a date in a different month, jump to that month so they immediately see it
        const recordMonth = expDate.slice(0, 7);
        resetForm();
        if (recordMonth !== selectedMonth) {
          setSelectedMonth(recordMonth);
        } else {
          await fetchMonthData();
        }
        showToast(res.savedToSupabase ? 'Expense saved to Supabase!' : 'Expense saved!');
      }
    } catch (err: any) {
      setFormError(err?.message || 'Failed to save expense.');
    } finally {
      submitLockRef.current = false;
      setIsSubmitting(false);
    }
  };

  const handleStartEdit = (item: ExpenseRecord) => {
    setEditingExpenseId(item.id);
    setExpDate(item.expenseDate);
    setExpCategory(item.category);
    setExpDescription(item.description || '');
    setMyAmountInput(String(item.myAmount));
    setBrotherAmountInput(String(item.brotherAmount));
    setFormError(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleConfirmDelete = async () => {
    if (!deletingExpense || isDeleting) return;
    setIsDeleting(true);
    try {
      await deleteExpenseRecord(userId, deletingExpense.id);
      if (editingExpenseId === deletingExpense.id) {
        resetForm();
      }
      setDeletingExpense(null);
      await fetchMonthData();
      showToast('Expense deleted.');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleCopySql = () => {
    navigator.clipboard.writeText(EXPENSE_SETUP_SQL);
    setCopiedSql(true);
    setTimeout(() => setCopiedSql(false), 2500);
  };

  const liveFormTotal =
    (Number.isFinite(Number(myAmountInput)) ? Math.max(0, Number(myAmountInput) || 0) : 0) +
    (Number.isFinite(Number(brotherAmountInput)) ? Math.max(0, Number(brotherAmountInput) || 0) : 0);

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {toastMsg && (
        <div className="fixed top-20 right-6 z-50 px-4 py-3 rounded-xl bg-slate-900 text-white dark:bg-white dark:text-slate-900 text-xs font-semibold shadow-xl flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 dark:text-emerald-600" />
          {toastMsg}
        </div>
      )}

      {/* Header + Month Selector */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-purple-50 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300 border border-purple-200/70 dark:border-purple-800/60">
              <Wallet className="w-3.5 h-3.5" />
              Family Budget & Expense Ledger
            </span>
            <button
              type="button"
              onClick={() => setShowSqlModal(true)}
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border transition-colors ${tablesReady && dataSource === 'supabase'
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800'
                : 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-200 dark:border-amber-800'
                }`}
              title="View Supabase table status & SQL"
            >
              <Database className="w-3 h-3" />
              {tablesReady && dataSource === 'supabase' ? 'Supabase Live' : 'Setup Expense DB'}
            </button>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Expense Tracker
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Track <strong className="text-slate-700 dark:text-slate-200">Me</strong> &amp;{' '}
            <strong className="text-slate-700 dark:text-slate-200">Brother&apos;s</strong> monthly expenses against your shared budget.
          </p>
        </div>

        {/* Month Selector Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-1 shadow-sm">
            <button
              type="button"
              onClick={() => handleMonthChange(shiftMonth(selectedMonth, -1))}
              aria-label="Previous month"
              className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => handleMonthChange(getLocalCurrentMonth())}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors ${selectedMonth === getLocalCurrentMonth()
                ? 'bg-purple-600 text-white'
                : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
            >
              This Month
            </button>
            <button
              type="button"
              onClick={() => handleMonthChange(shiftMonth(selectedMonth, 1))}
              aria-label="Next month"
              className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <input
            type="month"
            aria-label="Select month"
            value={selectedMonth}
            onChange={e => handleMonthChange(e.target.value)}
            className="px-3 py-2 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200 shadow-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
          />

          <button
            type="button"
            onClick={() => setIsEditingBudget(!isEditingBudget)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold shadow-md shadow-purple-500/20 transition-all"
          >
            <Pencil className="w-3.5 h-3.5" />
            {isEditingBudget ? 'Close Budget Edit' : 'Edit Monthly Budget'}
          </button>
        </div>
      </div>

      {/* Collapsible Supabase Table Notice if not yet created */}
      {!tablesReady && (
        <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 text-amber-900 dark:text-amber-200 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <Database className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold">Supabase Tables Setup Needed (`monthly_budgets` &amp; `expenses`):</span>{' '}
              Entries are currently saved locally &amp; mirrored to your BankPrep profile. Run the SQL script once in Supabase to enable dedicated tables.
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowSqlModal(true)}
            className="shrink-0 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-bold text-[11px]"
          >
            View Setup SQL
          </button>
        </div>
      )}

      {/* Collapsible Monthly Budget Configuration Drawer */}
      {isEditingBudget && (
        <form
          onSubmit={handleSaveBudget}
          className="p-5 rounded-2xl bg-white dark:bg-[#111827] border border-purple-200 dark:border-purple-900/60 shadow-sm space-y-4"
        >
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Monthly Budget Configuration — {formatMonthLabel(selectedMonth)}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Changes only update {formatMonthLabel(selectedMonth)}; previous months remain untouched.
              </p>
            </div>
            <span className="text-xs font-extrabold text-purple-600 dark:text-purple-400">
              Combined: {formatINR((Number(budgetMyInput) || 0) + (Number(budgetBroInput) || 0))}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                My Contribution (₹)
              </label>
              <input
                type="number"
                min="0"
                step="100"
                required
                value={budgetMyInput}
                onChange={e => setBudgetMyInput(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-purple-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Brother&apos;s Contribution (₹)
              </label>
              <input
                type="number"
                min="0"
                step="100"
                required
                value={budgetBroInput}
                onChange={e => setBudgetBroInput(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-purple-500"
              />
            </div>

            <div className="flex items-center gap-2">
              <button
                type="submit"
                disabled={isSavingBudget}
                className="flex-1 py-2.5 px-4 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold shadow-sm disabled:opacity-50"
              >
                {isSavingBudget ? 'Saving…' : 'Save Month Budget'}
              </button>
              <button
                type="button"
                onClick={() => setIsEditingBudget(false)}
                className="py-2.5 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-semibold"
              >
                Cancel
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Load Error */}
      {loadError && (
        <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between">
          <span>{loadError}</span>
          <button
            type="button"
            onClick={fetchMonthData}
            className="px-3 py-1 rounded-lg bg-rose-600 text-white font-bold"
          >
            Retry
          </button>
        </div>
      )}

      {/* 4 Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Total Monthly Budget */}
        <div className="p-5 rounded-2xl bg-white dark:bg-[#111827] border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Total Monthly Budget
            </span>
            <span className="w-8 h-8 rounded-xl bg-purple-50 dark:bg-purple-950/50 text-purple-600 dark:text-purple-400 flex items-center justify-center">
              <Wallet className="w-4 h-4" />
            </span>
          </div>
          <div className="mt-3">
            <p className="text-2xl font-black text-slate-900 dark:text-white tabular-nums">
              {formatINR(totalBudget)}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
              Me {formatINR(budget.myContribution)} + Brother {formatINR(budget.brotherContribution)}
            </p>
          </div>
        </div>

        {/* Card 2: Total Expenses This Month */}
        <div className="p-5 rounded-2xl bg-white dark:bg-[#111827] border border-rose-200/70 dark:border-rose-900/40 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">
              Total Expenses ({formatMonthLabel(selectedMonth).split(' ')[0]})
            </span>
            <span className="w-8 h-8 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 flex items-center justify-center">
              <TrendingDown className="w-4 h-4" />
            </span>
          </div>
          <div className="mt-3">
            <p className="text-2xl font-black text-rose-600 dark:text-rose-400 tabular-nums">
              {formatINR(combinedMonthTotal)}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
              Me {formatINR(myMonthTotal)} + Brother {formatINR(brotherMonthTotal)}
            </p>
          </div>
        </div>

        {/* Card 3: Remaining Balance */}
        <div
          className={`p-5 rounded-2xl border shadow-sm flex flex-col justify-between ${remainingBalance >= 0
            ? 'bg-emerald-50/60 dark:bg-emerald-950/20 border-emerald-200/80 dark:border-emerald-900/50'
            : 'bg-rose-50/70 dark:bg-rose-950/30 border-rose-300 dark:border-rose-800'
            }`}
        >
          <div className="flex items-center justify-between">
            <span
              className={`text-[11px] font-bold uppercase tracking-wider ${remainingBalance >= 0
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-rose-700 dark:text-rose-400'
                }`}
            >
              Remaining Balance
            </span>
            <span
              className={`w-8 h-8 rounded-xl flex items-center justify-center ${remainingBalance >= 0
                ? 'bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300'
                : 'bg-rose-100 dark:bg-rose-900/50 text-rose-700 dark:text-rose-300'
                }`}
            >
              <IndianRupee className="w-4 h-4" />
            </span>
          </div>
          <div className="mt-3">
            <p
              className={`text-2xl font-black tabular-nums ${remainingBalance >= 0
                ? 'text-emerald-700 dark:text-emerald-300'
                : 'text-rose-700 dark:text-rose-300'
                }`}
            >
              {formatINR(remainingBalance)}
            </p>
            <p
              className={`text-[11px] mt-1 font-medium ${remainingBalance >= 0
                ? 'text-emerald-700/80 dark:text-emerald-400'
                : 'text-rose-700 dark:text-rose-300'
                }`}
            >
              {remainingBalance >= 0
                ? `${Math.max(0, 100 - budgetUsedPct)}% of monthly budget left`
                : `Exceeded budget by ${formatINR(Math.abs(remainingBalance))}`}
            </p>
          </div>
        </div>

        {/* Card 4: Today's Total Expenses */}
        <div className="p-5 rounded-2xl bg-white dark:bg-[#111827] border border-orange-200/70 dark:border-orange-900/40 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-orange-600 dark:text-orange-400">
              Today&apos;s Total Expenses
            </span>
            <span className="w-8 h-8 rounded-xl bg-orange-50 dark:bg-orange-950/50 text-orange-600 dark:text-orange-400 flex items-center justify-center">
              <Sparkles className="w-4 h-4" />
            </span>
          </div>
          <div className="mt-3">
            <p className="text-2xl font-black text-orange-600 dark:text-orange-400 tabular-nums">
              {formatINR(todayTotal)}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
              Recorded on {formatExpenseDate(getLocalTodayYmd())}
            </p>
          </div>
        </div>
      </div>

      {/* 2 Individual Balance Bifurcation Cards (My Money Left vs Brother's Money Left) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {/* My Remaining Balance */}
        <div
          className={`p-5 rounded-2xl border shadow-sm flex flex-col justify-between gap-3 ${
            myRemainingBalance >= 0
              ? 'bg-white dark:bg-[#111827] border-purple-200/80 dark:border-purple-900/50'
              : 'bg-rose-50/60 dark:bg-rose-950/25 border-rose-300 dark:border-rose-800'
          }`}
        >
          <div className="flex items-center justify-between">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-purple-600 dark:text-purple-400">
                My Money Left
              </span>
              <p className="text-2xl font-black mt-1 tabular-nums text-slate-900 dark:text-white">
                <span className={myRemainingBalance >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}>
                  {formatINR(myRemainingBalance)}
                </span>
              </p>
            </div>
            <div className="text-right text-[11px] text-slate-500 dark:text-slate-400 space-y-0.5">
              <p>Budget: <strong className="text-slate-800 dark:text-slate-200">{formatINR(budget.myContribution)}</strong></p>
              <p>Spent: <strong className="text-rose-600 dark:text-rose-400">{formatINR(myMonthTotal)}</strong></p>
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              <span>{myBudgetUsedPct}% of my budget used</span>
              <span>
                {myRemainingBalance >= 0
                  ? `${Math.max(0, 100 - myBudgetUsedPct)}% left`
                  : `Overspent by ${formatINR(Math.abs(myRemainingBalance))}`}
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  myBudgetUsedPct >= 100 ? 'bg-rose-600' : myBudgetUsedPct >= 80 ? 'bg-amber-500' : 'bg-purple-600'
                }`}
                style={{ width: `${Math.min(100, myBudgetUsedPct)}%` }}
              />
            </div>
          </div>
        </div>

        {/* Brother's Remaining Balance */}
        <div
          className={`p-5 rounded-2xl border shadow-sm flex flex-col justify-between gap-3 ${
            brotherRemainingBalance >= 0
              ? 'bg-white dark:bg-[#111827] border-indigo-200/80 dark:border-indigo-900/50'
              : 'bg-rose-50/60 dark:bg-rose-950/25 border-rose-300 dark:border-rose-800'
          }`}
        >
          <div className="flex items-center justify-between">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                Brother&apos;s Money Left
              </span>
              <p className="text-2xl font-black mt-1 tabular-nums text-slate-900 dark:text-white">
                <span className={brotherRemainingBalance >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}>
                  {formatINR(brotherRemainingBalance)}
                </span>
              </p>
            </div>
            <div className="text-right text-[11px] text-slate-500 dark:text-slate-400 space-y-0.5">
              <p>Budget: <strong className="text-slate-800 dark:text-slate-200">{formatINR(budget.brotherContribution)}</strong></p>
              <p>Spent: <strong className="text-rose-600 dark:text-rose-400">{formatINR(brotherMonthTotal)}</strong></p>
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              <span>{brotherBudgetUsedPct}% of brother&apos;s budget used</span>
              <span>
                {brotherRemainingBalance >= 0
                  ? `${Math.max(0, 100 - brotherBudgetUsedPct)}% left`
                  : `Overspent by ${formatINR(Math.abs(brotherRemainingBalance))}`}
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  brotherBudgetUsedPct >= 100 ? 'bg-rose-600' : brotherBudgetUsedPct >= 80 ? 'bg-amber-500' : 'bg-indigo-600'
                }`}
                style={{ width: `${Math.min(100, brotherBudgetUsedPct)}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Main 2-Column Section: Add Expense (Left) + Monthly Insights (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Add / Edit Expense Form */}
        <div className="lg:col-span-5 p-5 rounded-2xl bg-white dark:bg-[#111827] border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              {editingExpenseId ? (
                <>
                  <Pencil className="w-4 h-4 text-purple-600" />
                  Edit Expense Entry
                </>
              ) : (
                <>
                  <Plus className="w-4 h-4 text-purple-600" />
                  Add Expense
                </>
              )}
            </h2>
            {editingExpenseId && (
              <button
                type="button"
                onClick={resetForm}
                className="text-xs font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 flex items-center gap-1"
              >
                <X className="w-3.5 h-3.5" />
                Cancel Edit
              </button>
            )}
          </div>

          {formError && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-xs font-medium text-rose-700 dark:text-rose-300">
              {formError}
            </div>
          )}

          <form onSubmit={handleSubmitExpense} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Date
                </label>
                <input
                  type="date"
                  required
                  value={expDate}
                  onChange={e => setExpDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-purple-500"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Category
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowNewCatInput(!showNewCatInput)}
                    className="text-[10px] font-bold text-purple-600 dark:text-purple-400 hover:underline"
                  >
                    {showNewCatInput ? 'Cancel' : '+ New'}
                  </button>
                </div>
                <select
                  value={expCategory}
                  onChange={e => setExpCategory(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-purple-500"
                >
                  {categories.map(cat => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {showNewCatInput && (
              <div className="flex items-center gap-2 p-2.5 rounded-xl bg-purple-50/70 dark:bg-purple-950/30 border border-purple-200 dark:border-purple-800/50">
                <input
                  type="text"
                  value={newCatName}
                  onChange={e => setNewCatName(e.target.value)}
                  placeholder="New category name..."
                  className="flex-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                />
                <button
                  type="button"
                  onClick={handleAddCustomCategory}
                  className="px-3 py-1.5 rounded-lg bg-purple-600 text-white text-xs font-bold"
                >
                  Add
                </button>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Description / Note (Optional)
              </label>
              <input
                type="text"
                maxLength={200}
                value={expDescription}
                onChange={e => setExpDescription(e.target.value)}
                placeholder="e.g. Monthly vegetables, milk, electricity bill..."
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-purple-500"
              />
            </div>

            {/* Independent Amounts */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  My Expense (₹)
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                    ₹
                  </span>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={myAmountInput}
                    onFocus={() => setQuickTarget('me')}
                    onChange={e => {
                      setMyAmountInput(e.target.value);
                      setFormError(null);
                    }}
                    placeholder="0"
                    className="w-full pl-7 pr-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-purple-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Brother&apos;s Expense (₹)
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                    ₹
                  </span>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={brotherAmountInput}
                    onFocus={() => setQuickTarget('brother')}
                    onChange={e => {
                      setBrotherAmountInput(e.target.value);
                      setFormError(null);
                    }}
                    placeholder="0"
                    className="w-full pl-7 pr-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-purple-500"
                  />
                </div>
              </div>
            </div>

            {/* Quick Amount Buttons */}
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  Quick Add Amount
                </span>
                <div className="inline-flex rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-0.5 text-[10px] font-bold">
                  <button
                    type="button"
                    onClick={() => setQuickTarget('me')}
                    className={`px-2 py-0.5 rounded-md transition-colors ${quickTarget === 'me'
                      ? 'bg-purple-600 text-white'
                      : 'text-slate-500 dark:text-slate-400'
                      }`}
                  >
                    Me
                  </button>
                  <button
                    type="button"
                    onClick={() => setQuickTarget('brother')}
                    className={`px-2 py-0.5 rounded-md transition-colors ${quickTarget === 'brother'
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-500 dark:text-slate-400'
                      }`}
                  >
                    Brother
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-4 gap-2">
                {QUICK_EXPENSE_AMOUNTS.map(amt => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => handleQuickAmount(amt)}
                    className="py-1.5 rounded-lg bg-white dark:bg-slate-900 hover:bg-purple-50 dark:hover:bg-purple-950/40 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:text-purple-700 dark:hover:text-purple-300 transition-colors"
                  >
                    +{formatINR(amt)}
                  </button>
                ))}
              </div>
            </div>

            {/* Combined Entry Total & Submit */}
            <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
              <div>
                <span className="text-[11px] text-slate-500 dark:text-slate-400 block">Combined Entry</span>
                <span className="text-base font-extrabold text-slate-900 dark:text-white tabular-nums">
                  {formatINR(liveFormTotal)}
                </span>
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold shadow-md shadow-purple-500/25 transition-all disabled:opacity-50"
              >
                <Plus className="w-4 h-4" />
                {isSubmitting
                  ? 'Saving…'
                  : editingExpenseId
                    ? 'Update Expense'
                    : 'Add Expense'}
              </button>
            </div>
          </form>
        </div>

        {/* Right: Monthly Insights */}
        <div className="lg:col-span-7 space-y-5">
          {/* A. Budget Usage & Individual Spending */}
          <div className="p-5 rounded-2xl bg-white dark:bg-[#111827] border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Users className="w-4 h-4 text-purple-600" />
                Monthly Insights — {formatMonthLabel(selectedMonth)}
              </h2>
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                {expenses.length} transaction{expenses.length === 1 ? '' : 's'}
              </span>
            </div>

            {/* 80% Budget Warning Banner */}
            {budgetUsedPct >= 80 && (
              <div
                className={`p-3.5 rounded-xl border flex items-start gap-2.5 text-xs ${budgetUsedPct >= 100
                  ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
                  : 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200'
                  }`}
              >
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold">
                    {budgetUsedPct >= 100
                      ? `Monthly budget exceeded (${budgetUsedPct}% used)!`
                      : `Budget Warning: ${budgetUsedPct}% of monthly budget consumed.`}
                  </p>
                  <p className="text-[11px] opacity-90 mt-0.5">
                    {remainingBalance >= 0
                      ? `Only ${formatINR(remainingBalance)} remaining out of ${formatINR(totalBudget)} for ${formatMonthLabel(selectedMonth)}.`
                      : `Overspent by ${formatINR(Math.abs(remainingBalance))} beyond your ${formatINR(totalBudget)} budget.`}
                  </p>
                </div>
              </div>
            )}

            {/* Budget Usage Progress Bar */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-700 dark:text-slate-300">
                  Monthly Budget Usage
                </span>
                <span
                  className={`font-extrabold tabular-nums ${budgetUsedPct >= 100
                    ? 'text-rose-600'
                    : budgetUsedPct >= 80
                      ? 'text-amber-600'
                      : 'text-purple-600 dark:text-purple-400'
                    }`}
                >
                  {budgetUsedPct}% used ({formatINR(combinedMonthTotal)} / {formatINR(totalBudget)})
                </span>
              </div>
              <div className="h-3 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${budgetUsedPct >= 100
                    ? 'bg-rose-600'
                    : budgetUsedPct >= 80
                      ? 'bg-amber-500'
                      : 'bg-purple-600'
                    }`}
                  style={{ width: `${Math.min(100, budgetUsedPct)}%` }}
                />
              </div>
            </div>

            {/* Individual Spending Comparison */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
              <div className="p-3.5 rounded-xl bg-purple-50/70 dark:bg-purple-950/30 border border-purple-200/70 dark:border-purple-900/50">
                <div className="flex items-center justify-between text-[11px] font-semibold text-purple-700 dark:text-purple-300">
                  <span>My Total</span>
                  <span>{mySharePct}%</span>
                </div>
                <p className="text-lg font-black text-slate-900 dark:text-white mt-1 tabular-nums">
                  {formatINR(myMonthTotal)}
                </p>
              </div>

              <div className="p-3.5 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200/70 dark:border-indigo-900/50">
                <div className="flex items-center justify-between text-[11px] font-semibold text-indigo-700 dark:text-indigo-300">
                  <span>Brother&apos;s Total</span>
                  <span>{brotherSharePct}%</span>
                </div>
                <p className="text-lg font-black text-slate-900 dark:text-white mt-1 tabular-nums">
                  {formatINR(brotherMonthTotal)}
                </p>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80">
                <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  <span>Combined</span>
                  <span>100%</span>
                </div>
                <p className="text-lg font-black text-slate-900 dark:text-white mt-1 tabular-nums">
                  {formatINR(combinedMonthTotal)}
                </p>
              </div>
            </div>

            {combinedMonthTotal > 0 && (
              <div className="space-y-1.5">
                <div className="h-2.5 w-full rounded-full overflow-hidden flex bg-slate-100 dark:bg-slate-800">
                  <div
                    className="h-full bg-purple-600 transition-all duration-500"
                    style={{ width: `${mySharePct}%` }}
                    title={`Me: ${formatINR(myMonthTotal)} (${mySharePct}%)`}
                  />
                  <div
                    className="h-full bg-indigo-500 transition-all duration-500"
                    style={{ width: `${brotherSharePct}%` }}
                    title={`Brother: ${formatINR(brotherMonthTotal)} (${brotherSharePct}%)`}
                  />
                </div>
                <div className="flex items-center justify-between text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                  <span className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-purple-600" />
                    Me ({mySharePct}%)
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-indigo-500" />
                    Brother ({brotherSharePct}%)
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* B. Category Breakdown */}
          <div className="p-5 rounded-2xl bg-white dark:bg-[#111827] border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <PieChart className="w-4 h-4 text-purple-600" />
                Category Breakdown
              </h2>
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {categoryBreakdown.length} active categories
              </span>
            </div>

            {isLoading ? (
              <div className="py-8 text-center text-xs text-slate-400">Loading category insights…</div>
            ) : categoryBreakdown.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400">
                No expenses logged in {formatMonthLabel(selectedMonth)} yet.
              </div>
            ) : (
              <div className="space-y-3">
                {categoryBreakdown.map(item => (
                  <div key={item.category} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        {item.category}
                      </span>
                      <span className="font-bold text-slate-900 dark:text-white tabular-nums">
                        {formatINR(item.amount)}{' '}
                        <span className="text-[11px] font-medium text-slate-400">({item.pct}%)</span>
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${CATEGORY_COLORS[item.category] || 'bg-purple-600'
                          }`}
                        style={{ width: `${item.pct}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Section: Recent Expenses Table */}
      <div className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200/80 dark:border-slate-800 shadow-sm overflow-hidden">
        <div className="p-5 border-b border-slate-100 dark:border-slate-800 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Recent Expenses — {formatMonthLabel(selectedMonth)}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Latest transactions first · Showing {filteredExpenses.length} of {expenses.length} entries
              </p>
            </div>

            {/* Daily & Monthly Summary Pills */}
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="px-3 py-1 rounded-full bg-orange-50 dark:bg-orange-950/40 text-orange-700 dark:text-orange-300 border border-orange-200/70 dark:border-orange-800/50 font-semibold">
                Today: {formatINR(todayTotal)}
              </span>
              <span className="px-3 py-1 rounded-full bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 border border-purple-200/70 dark:border-purple-800/50 font-semibold">
                Filtered Month Total: {formatINR(filteredCombinedTotal)}
              </span>
            </div>
          </div>

          {/* Search & Category Filters */}
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Search by description or note..."
                className="w-full pl-9 pr-4 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-purple-500"
              />
            </div>

            <select
              aria-label="Filter expenses by category"
              value={filterCategory}
              onChange={e => setFilterCategory(e.target.value)}
              className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-purple-500"
            >
              <option value="all">All Categories</option>
              {categories.map(cat => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          {/* Compact Daily Totals Strip */}
          {dailyTotalsList.length > 0 && (
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 shrink-0">
                Daily Totals:
              </span>
              {dailyTotalsList.map(([d, amt]) => (
                <span
                  key={d}
                  className="shrink-0 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-300"
                >
                  {formatExpenseDate(d)}: <strong className="text-slate-900 dark:text-white">{formatINR(amt)}</strong>
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Table Content */}
        {isLoading ? (
          <div className="p-10 text-center text-xs text-slate-400">Loading expenses…</div>
        ) : filteredExpenses.length === 0 ? (
          <div className="p-12 text-center text-xs text-slate-400 space-y-1">
            <p className="font-semibold text-slate-600 dark:text-slate-300">No expenses found</p>
            <p>
              {expenses.length === 0
                ? `Add your first expense for ${formatMonthLabel(selectedMonth)} using the form above.`
                : 'Try clearing your search or category filter.'}
            </p>
          </div>
        ) : (
          <>
            {/* Desktop & Tablet Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4 text-right">My Expense</th>
                    <th className="py-3 px-4 text-right">Brother&apos;s Expense</th>
                    <th className="py-3 px-4 text-right">Total</th>
                    <th className="py-3 px-4">Note</th>
                    <th className="py-3 px-4 text-center">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {filteredExpenses.map(item => {
                    const rowTotal = item.myAmount + item.brotherAmount;
                    return (
                      <tr
                        key={item.id}
                        className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
                      >
                        <td className="py-3 px-4 font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">
                          {formatExpenseDate(item.expenseDate)}
                        </td>
                        <td className="py-3 px-4">
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-purple-50 text-purple-700 dark:bg-purple-950/50 dark:text-purple-300">
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${CATEGORY_COLORS[item.category] || 'bg-purple-600'
                                }`}
                            />
                            {item.category}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                          {formatINR(item.myAmount)}
                        </td>
                        <td className="py-3 px-4 text-right font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                          {formatINR(item.brotherAmount)}
                        </td>
                        <td className="py-3 px-4 text-right font-extrabold text-rose-600 dark:text-rose-400 tabular-nums">
                          {formatINR(rowTotal)}
                        </td>
                        <td className="py-3 px-4 text-slate-500 dark:text-slate-400 max-w-[240px] truncate">
                          {item.description || '—'}
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center justify-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleStartEdit(item)}
                              title="Edit expense"
                              className="p-1.5 rounded-lg text-slate-400 hover:text-purple-600 hover:bg-purple-50 dark:hover:bg-purple-950/40 transition-colors"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeletingExpense(item)}
                              title="Delete expense"
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot className="bg-slate-50 dark:bg-slate-800/70 border-t border-slate-200 dark:border-slate-800 font-extrabold text-xs">
                  <tr>
                    <td colSpan={2} className="py-3 px-4 text-slate-700 dark:text-slate-200">
                      Monthly Total ({filteredExpenses.length} entries)
                    </td>
                    <td className="py-3 px-4 text-right text-slate-900 dark:text-white tabular-nums">
                      {formatINR(filteredMyTotal)}
                    </td>
                    <td className="py-3 px-4 text-right text-slate-900 dark:text-white tabular-nums">
                      {formatINR(filteredBroTotal)}
                    </td>
                    <td className="py-3 px-4 text-right text-rose-600 dark:text-rose-400 tabular-nums">
                      {formatINR(filteredCombinedTotal)}
                    </td>
                    <td colSpan={2} />
                  </tr>
                </tfoot>
              </table>
            </div>

            {/* Mobile Cards View */}
            <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
              {filteredExpenses.map(item => {
                const rowTotal = item.myAmount + item.brotherAmount;
                return (
                  <div key={item.id} className="p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-50 text-purple-700 dark:bg-purple-950/50 dark:text-purple-300">
                          {item.category}
                        </span>
                        <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mt-1">
                          {formatExpenseDate(item.expenseDate)}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-black text-rose-600 dark:text-rose-400 tabular-nums">
                          {formatINR(rowTotal)}
                        </p>
                        <div className="flex items-center justify-end gap-1 mt-1">
                          <button
                            type="button"
                            onClick={() => handleStartEdit(item)}
                            className="p-1 rounded-md text-slate-400 hover:text-purple-600"
                            aria-label="Edit expense"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingExpense(item)}
                            className="p-1 rounded-md text-slate-400 hover:text-rose-600"
                            aria-label="Delete expense"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 dark:bg-slate-800/60 rounded-xl p-2.5">
                      <div>
                        <span className="text-[10px] text-slate-400 block">My Expense</span>
                        <span className="font-bold text-slate-900 dark:text-white tabular-nums">
                          {formatINR(item.myAmount)}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400 block">Brother&apos;s Expense</span>
                        <span className="font-bold text-slate-900 dark:text-white tabular-nums">
                          {formatINR(item.brotherAmount)}
                        </span>
                      </div>
                    </div>

                    {item.description && (
                      <p className="text-xs text-slate-500 dark:text-slate-400">{item.description}</p>
                    )}
                  </div>
                );
              })}

              <div className="p-4 bg-slate-50 dark:bg-slate-800/70 flex items-center justify-between text-xs font-extrabold">
                <span className="text-slate-700 dark:text-slate-200">Total ({filteredExpenses.length})</span>
                <span className="text-rose-600 dark:text-rose-400 tabular-nums">
                  {formatINR(filteredCombinedTotal)}
                </span>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Delete Confirmation Modal */}
      {deletingExpense && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-6 shadow-2xl space-y-4">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Delete this expense?
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {deletingExpense.category} on {formatExpenseDate(deletingExpense.expenseDate)} for{' '}
              <strong>{formatINR(deletingExpense.myAmount + deletingExpense.brotherAmount)}</strong>. This cannot be undone.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeletingExpense(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleConfirmDelete}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold shadow-sm disabled:opacity-50"
              >
                {isDeleting ? 'Deleting…' : 'Delete Expense'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Supabase Setup SQL Modal */}
      {showSqlModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Database className="w-5 h-5 text-purple-600" />
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Expense Tracker Supabase Tables (`monthly_budgets` &amp; `expenses`)
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {tablesReady
                      ? 'Tables exist and are actively syncing.'
                      : 'Copy and run this SQL in your Supabase SQL Editor once to enable dedicated tables.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowSqlModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  SQL Setup Script
                </span>
                <button
                  type="button"
                  onClick={handleCopySql}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold"
                >
                  {copiedSql ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedSql ? 'Copied!' : 'Copy SQL'}
                </button>
              </div>
              <pre className="p-3.5 rounded-xl bg-slate-900 text-slate-200 font-mono text-[11px] overflow-x-auto max-h-72 border border-slate-800">
                {EXPENSE_SETUP_SQL}
              </pre>
            </div>

            <div className="px-6 py-3.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 flex items-center justify-between">
              <button
                type="button"
                onClick={async () => {
                  await fetchMonthData();
                }}
                className="px-3.5 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                Re-check Tables
              </button>
              <button
                type="button"
                onClick={() => setShowSqlModal(false)}
                className="px-4 py-1.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
