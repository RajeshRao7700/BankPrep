import React, { useState, useEffect } from 'react';
import { 
  Database, 
  CheckCircle2, 
  AlertTriangle, 
  X, 
  Copy, 
  Check, 
  RefreshCw, 
  ExternalLink,
  ShieldCheck
} from 'lucide-react';
import { checkSupabaseHealth, SupabaseHealthStatus, SETUP_SQL_SCRIPT } from '../../lib/supabaseSync';
import { isSupabaseConfigured } from '../../lib/supabase';

export const SupabaseStatusBadge: React.FC = () => {
  const [health, setHealth] = useState<SupabaseHealthStatus | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [showModal, setShowModal] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);

  const refreshHealth = async (force = false) => {
    setLoading(true);
    const status = await checkSupabaseHealth(force);
    setHealth(status);
    setLoading(false);
  };

  useEffect(() => {
    refreshHealth();

    const interval = setInterval(() => {
      refreshHealth();
    }, 30000);

    return () => clearInterval(interval);
  }, []);

  const handleCopy = () => {
    navigator.clipboard.writeText(SETUP_SQL_SCRIPT);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  if (!isSupabaseConfigured()) {
    return (
      <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-500 border border-slate-200 dark:border-slate-700">
        <Database className="w-3.5 h-3.5 text-slate-400" />
        Local Mode
      </span>
    );
  }

  return (
    <>
      {health?.tableReady ? (
        <button
          onClick={() => setShowModal(true)}
          title="Supabase Cloud Database Synced & Ready"
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 transition-colors"
        >
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
          <Database className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
          <span className="hidden md:inline">Cloud Synced</span>
        </button>
      ) : (
        <button
          onClick={() => setShowModal(true)}
          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-200 border border-amber-300 dark:border-amber-700 hover:bg-amber-100 transition-all shadow-sm"
        >
          <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 animate-bounce" />
          <span>Setup Cloud DB</span>
        </button>
      )}

      {/* SQL & Connection Instructions Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="w-full max-w-2xl bg-white dark:bg-[#111827] rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className={`w-8 h-8 rounded-xl flex items-center justify-center ${
                  health?.tableReady 
                    ? 'bg-emerald-100 dark:bg-emerald-900/50 text-emerald-600 dark:text-emerald-300' 
                    : 'bg-amber-100 dark:bg-amber-900/50 text-amber-600 dark:text-amber-300'
                }`}>
                  <Database className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Supabase Cloud Sync Status
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {health?.tableReady 
                      ? 'Database tables are ready. Multi-device sync is fully active!' 
                      : 'Run the setup SQL query once in your Supabase project to enable multi-device sync.'}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 overflow-y-auto space-y-4 text-xs">
              {/* Connection Status Card */}
              <div className={`p-3.5 rounded-xl border flex items-start gap-3 ${
                health?.tableReady
                  ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/60 text-emerald-800 dark:text-emerald-200'
                  : 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800/60 text-amber-900 dark:text-amber-200'
              }`}>
                {health?.tableReady ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                )}
                <div className="space-y-1">
                  <div className="font-bold">
                    {health?.tableReady 
                      ? 'Supabase Database Table "bankprep_user_data" Active' 
                      : 'Database Table Needed in Supabase'}
                  </div>
                  <p className="text-[11px] opacity-90 leading-relaxed">
                    {health?.tableReady
                      ? 'Your user accounts, topic progress, video lecture completion dates, and study notes are automatically saved to Supabase and synced across any browser or device you log into.'
                      : 'Your Supabase credentials are valid, but the "bankprep_user_data" table does not exist yet. Without this table, data cannot sync across different devices.'}
                  </p>
                </div>
              </div>

              {!health?.tableReady && (
                <div className="space-y-3">
                  <h4 className="font-bold text-slate-800 dark:text-slate-200">
                    Quick 10-Second Setup Instructions:
                  </h4>
                  <ol className="list-decimal list-inside space-y-1.5 text-slate-600 dark:text-slate-400 text-[11px]">
                    <li>
                      Open your Supabase project's{' '}
                      <a
                        href="https://supabase.com/dashboard/project/lxfcsditgzoudnjbxett/sql/new"
                        target="_blank"
                        rel="noreferrer"
                        className="text-brand-600 dark:text-brand-400 font-semibold underline inline-flex items-center gap-1"
                      >
                        SQL Editor <ExternalLink className="w-3 h-3" />
                      </a>
                    </li>
                    <li>Copy and paste the SQL script below and click <strong>"Run"</strong>.</li>
                    <li>
                      (Recommended): In Supabase Dashboard &rarr; <strong>Authentication</strong> &rarr; <strong>Providers</strong> &rarr; <strong>Email</strong>, turn off <em>"Confirm email"</em> so students can log in with zero OTP.
                    </li>
                  </ol>
                </div>
              )}

              {/* SQL Code Box */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                    Supabase Setup SQL Script:
                  </span>
                  <button
                    onClick={handleCopy}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-brand-600 hover:bg-brand-500 text-white text-[11px] font-bold transition-all shadow-sm"
                  >
                    {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    {copied ? 'Copied to Clipboard!' : 'Copy SQL Script'}
                  </button>
                </div>

                <div className="relative">
                  <pre className="p-3.5 rounded-xl bg-slate-900 text-slate-200 font-mono text-[11px] overflow-x-auto max-h-48 border border-slate-800">
                    {SETUP_SQL_SCRIPT}
                  </pre>
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-3.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 flex items-center justify-between">
              <button
                onClick={() => refreshHealth(true)}
                disabled={loading}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                {loading ? 'Checking...' : 'Check Connection Status'}
              </button>

              <button
                onClick={() => setShowModal(false)}
                className="px-4 py-1.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold shadow-sm"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
