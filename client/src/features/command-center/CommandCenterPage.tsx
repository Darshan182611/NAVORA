import {
  Activity,
  ArrowRight,
  CheckCircle2,
  Clock,
  Database,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Badge, statusToTone } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardHeader } from '../../components/ui/Card';
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/StatePanel';
import { useAuth } from '../../hooks/useAuth';
import { normalizeApiError } from '../../services/apiClient';
import { listApprovals } from '../../services/approvalService';
import { fetchHealth, HealthStatus } from '../../services/healthService';
import { interpretPrompt, listWorkflows } from '../../services/workflowService';
import { ApprovalRecord, WorkflowRun } from '../../types/api';

const QUICK_PROMPTS = [
  'Compare three smartphones under ₹30,000 based on price, battery and camera.',
  'Find failed payments from today and show the three most common reasons.',
  'Retry transaction TXN-1042.',
];

export function CommandCenterPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [prompt, setPrompt] = useState('');
  const [interpreting, setInterpreting] = useState(false);
  const [interpretError, setInterpretError] = useState<string | null>(null);

  const [workflows, setWorkflows] = useState<WorkflowRun[]>([]);
  const [approvals, setApprovals] = useState<ApprovalRecord[]>([]);
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [wfList, approvalList, healthData] = await Promise.all([
        listWorkflows(),
        listApprovals(),
        fetchHealth(),
      ]);
      setWorkflows(wfList);
      setApprovals(approvalList);
      setHealth(healthData);
    } catch (err) {
      setLoadError(normalizeApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const handleInterpret = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = prompt.trim();
    if (!trimmed) return;

    setInterpreting(true);
    setInterpretError(null);
    try {
      const result = await interpretPrompt(trimmed);
      navigate('/intent', {
        state: {
          interpretResult: result,
          prompt: trimmed,
        },
      });
    } catch (err) {
      setInterpretError(normalizeApiError(err).message);
    } finally {
      setInterpreting(false);
    }
  };

  const completedCount = workflows.filter((w) => w.status === 'COMPLETED').length;
  const awaitingCount = workflows.filter((w) => w.status === 'AWAITING_APPROVAL').length;
  const pendingApprovalsCount = approvals.filter((a) => a.decision === 'PENDING').length;

  return (
    <div className="space-y-6">
      {/* Primary Focus: Natural-Language Command Bar */}
      <Card className="p-5 sm:p-6 border-teal-500/20 shadow-teal-glow">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-teal-400" />
            <h2 className="text-base font-semibold text-slate-100">
              Navigate by Intent
            </h2>
          </div>
          <span className="text-xs text-slate-400">
            Describe an operation — NAVORA plans, validates, and verifies before executing.
          </span>
        </div>

        <form onSubmit={handleInterpret} className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            aria-label="Natural language intent command"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Describe what you want to accomplish (e.g., Compare 3 smartphones under ₹30,000)..."
            className="flex-1 rounded-lg bg-[#080d1a] border border-[#1e293b] px-4 py-3 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-teal-500"
          />
          <Button type="submit" disabled={interpreting || prompt.trim().length < 3} className="py-3 px-5 shrink-0">
            {interpreting ? 'Interpreting...' : 'Plan Workflow'}
            <ArrowRight className="w-4 h-4" />
          </Button>
        </form>

        {interpretError && (
          <div className="mt-3">
            <ErrorState title="Could not interpret intent" message={interpretError} />
          </div>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="text-[11px] uppercase tracking-wider text-slate-500 mr-1">
            Quick Prompts:
          </span>
          {QUICK_PROMPTS.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => setPrompt(q)}
              className="text-left text-xs px-3 py-1.5 rounded-full bg-[#162033] hover:bg-slate-800 text-slate-300 border border-[#1e293b] transition-colors"
            >
              {q}
            </button>
          ))}
        </div>
      </Card>

      {/* Supporting Live Status & Metrics */}
      {health && health.status === 'degraded' && (
        <ErrorState
          title="Backend Degraded"
          message={`API is running, but database status is "${health.db}".`}
          onRetry={() => void loadDashboard()}
        />
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Total Workflows</span>
            <Activity className="w-4 h-4 text-cyan-400" />
          </div>
          <p className="text-2xl font-semibold text-slate-100 mt-2">
            {loading ? '—' : workflows.length}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            Scoped to {user?.role === 'ADMIN' ? 'all users' : 'your account'}
          </p>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Completed & Verified</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          </div>
          <p className="text-2xl font-semibold text-slate-100 mt-2">
            {loading ? '—' : completedCount}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">Verified against MongoDB state</p>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Pending Approvals</span>
            <ShieldAlert className="w-4 h-4 text-amber-400" />
          </div>
          <p className="text-2xl font-semibold text-slate-100 mt-2">
            {loading ? '—' : pendingApprovalsCount}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            {awaitingCount} workflow{awaitingCount === 1 ? '' : 's'} awaiting Admin decision
          </p>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>System Health</span>
            <Database className="w-4 h-4 text-teal-400" />
          </div>
          <div className="mt-2 flex items-center gap-2">
            <Badge tone={health?.status === 'ok' ? 'emerald' : 'amber'}>
              {health ? health.status.toUpperCase() : loading ? 'CHECKING' : 'UNKNOWN'}
            </Badge>
          </div>
          <p className="text-[11px] text-slate-500 mt-2 font-mono">
            {health ? `${health.db} · ${health.locale.timezone}` : 'Checking API & DB'}
          </p>
        </Card>
      </div>

      {/* Recent Workflows Table */}
      <Card>
        <CardHeader
          title="Recent Workflows"
          subtitle="Live workflow runs from MongoDB"
          action={
            <Link
              to="/history"
              className="text-xs font-medium text-teal-400 hover:text-teal-300"
            >
              View History →
            </Link>
          }
        />

        {loading ? (
          <LoadingState message="Loading workflows..." />
        ) : loadError ? (
          <div className="p-5">
            <ErrorState message={loadError} onRetry={() => void loadDashboard()} />
          </div>
        ) : workflows.length === 0 ? (
          <EmptyState
            title="No workflows executed yet"
            description="Submit a natural-language intent above to generate your first structured workflow plan."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#1e293b] text-[11px] uppercase tracking-wider text-slate-400">
                  <th className="py-3 px-5 font-medium">Intent Summary</th>
                  <th className="py-3 px-4 font-medium">Type</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-4 font-medium">Created</th>
                  <th className="py-3 px-5 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1e293b] text-sm">
                {workflows.slice(0, 8).map((wf) => (
                  <tr key={wf._id} className="hover:bg-[#162033]/50 transition-colors">
                    <td className="py-3.5 px-5 text-slate-200 max-w-md truncate">
                      {wf.interpretedIntent.intentSummary}
                    </td>
                    <td className="py-3.5 px-4">
                      <Badge tone="slate" mono>
                        {wf.interpretedIntent.workflowType}
                      </Badge>
                    </td>
                    <td className="py-3.5 px-4">
                      <Badge tone={statusToTone(wf.status)}>{wf.status}</Badge>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-400 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" />
                        {new Date(wf.createdAt).toLocaleString('en-IN', {
                          timeZone: 'Asia/Kolkata',
                        })}
                      </span>
                    </td>
                    <td className="py-3.5 px-5 text-right">
                      {wf.interpretedIntent.workflowType === 'PRODUCT_COMPARISON' &&
                      wf.status === 'COMPLETED' ? (
                        <Link
                          to={`/products?workflowId=${wf._id}`}
                          className="text-xs font-medium text-teal-400 hover:text-teal-300"
                        >
                          View Comparison
                        </Link>
                      ) : wf.status === 'AWAITING_APPROVAL' ? (
                        <Link
                          to="/approvals"
                          className="text-xs font-medium text-amber-300 hover:text-amber-200"
                        >
                          Approval Queue
                        </Link>
                      ) : (
                        <Link
                          to={`/intent?workflowId=${wf._id}`}
                          className="text-xs font-medium text-cyan-400 hover:text-cyan-300"
                        >
                          Inspect
                        </Link>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
