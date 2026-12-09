-- ============================================================================
-- BankPrep - Family Expense Tracker Database Schema (Supabase / PostgreSQL)
-- Creates monthly_budgets and expenses tables if they do not already exist.
-- ============================================================================

-- 1. MONTHLY BUDGETS TABLE (Per-user, per-month contributions for Me & Brother)
CREATE TABLE IF NOT EXISTS public.monthly_budgets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id TEXT NOT NULL,
    month TEXT NOT NULL CHECK (month ~ '^\d{4}-\d{2}$'),
    my_contribution NUMERIC(12,2) NOT NULL DEFAULT 40000.00 CHECK (my_contribution >= 0),
    brother_contribution NUMERIC(12,2) NOT NULL DEFAULT 40000.00 CHECK (brother_contribution >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT uk_monthly_budgets_user_month UNIQUE (user_id, month)
);

-- 2. EXPENSES TABLE (Independent My Expense & Brother's Expense amounts)
CREATE TABLE IF NOT EXISTS public.expenses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id TEXT NOT NULL,
    expense_date DATE NOT NULL,
    category TEXT NOT NULL,
    description TEXT,
    my_amount NUMERIC(12,2) NOT NULL DEFAULT 0.00 CHECK (my_amount >= 0),
    brother_amount NUMERIC(12,2) NOT NULL DEFAULT 0.00 CHECK (brother_amount >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT chk_expenses_positive_total CHECK (my_amount + brother_amount > 0)
);

-- 3. INDEXES FOR FAST QUERIES
CREATE INDEX IF NOT EXISTS idx_monthly_budgets_user_month
    ON public.monthly_budgets (user_id, month);

CREATE INDEX IF NOT EXISTS idx_expenses_user_date
    ON public.expenses (user_id, expense_date DESC);

CREATE INDEX IF NOT EXISTS idx_expenses_user_category
    ON public.expenses (user_id, category);

-- 4. ENABLE ROW LEVEL SECURITY (RLS)
ALTER TABLE public.monthly_budgets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;

-- 5. RLS POLICIES (Users can only access their own records)
-- When authenticated via Supabase Auth JWT, auth.uid()::text = user_id is enforced.
-- When using BankPrep password login (anon client), user_id scoping is enforced by query filters.
DROP POLICY IF EXISTS "Users manage own monthly_budgets" ON public.monthly_budgets;
CREATE POLICY "Users manage own monthly_budgets"
ON public.monthly_budgets
FOR ALL
USING (auth.uid() IS NULL OR auth.uid()::text = user_id)
WITH CHECK (auth.uid() IS NULL OR auth.uid()::text = user_id);

DROP POLICY IF EXISTS "Users manage own expenses" ON public.expenses;
CREATE POLICY "Users manage own expenses"
ON public.expenses
FOR ALL
USING (auth.uid() IS NULL OR auth.uid()::text = user_id)
WITH CHECK (auth.uid() IS NULL OR auth.uid()::text = user_id);

-- 6. GRANT PERMISSIONS
GRANT ALL ON TABLE public.monthly_budgets TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.expenses TO anon, authenticated, service_role;
