import {
  CheckCircle2,
  ChevronDown,
  Clock,
  History,
  Lock,
  RefreshCw,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Badge, statusToTone } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardHeader } from '../../components/ui/Card';
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/StatePanel';
import { normalizeApiError } from '../../services/apiClient';
import {
  getWorkflowById,
  listWorkflows,
  recoverWorkflow,
} from '../../services/workflowService';
import { WorkflowRun, WorkflowStatus } from '../../types/api';

const LIFECYCLE_STAGES: WorkflowStatus[] = [
  'PENDING',
  'VALIDATING',
  'AWAITING_APPROVAL',
  'RUNNING',
  'VERIFYING',
  'COMPLETED',
];

function getStageState(
  stage: WorkflowStatus,
  current: WorkflowStatus,
  hadApprovalStep: boolean,
): 'done' | 'active' | 'error' | 'skipped' | 'upcoming' {
  if (stage === 'AWAITING_APPROVAL' && !hadApprovalStep) {
    return 'skipped';
  }

  const order: Record<WorkflowStatus, number> = {
    PENDING: 0,
    VALIDATING: 1,
    AWAITING_APPROVAL: 2,
    RUNNING: 3,
    RECOVERING: 3,
    VERIFYING: 4,
    COMPLETED: 5,
    FAILED: 5,
    CANCELLED: 5,
  };

  const currentIdx = order[current];
  const stageIdx = order[stage];

  if (current === 'FAILED' || current === 'CANCELLED') {
    if (stage === 'COMPLETED') return 'error';
    return stageIdx < currentIdx ? 'done' : 'upcoming';
  }

  if (current === 'COMPLETED') {
    return 'done';
  }

  if (stageIdx < currentIdx) return 'done';
  if (stageIdx === currentIdx) return 'active';
  return 'upcoming';
}

export function WorkflowAuditHistoryPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const workflowIdParam = searchParams.get('workflowId');

  const [workflows, setWorkflows] = useState<WorkflowRun[]>([]);
  const [selected, setSelected] = useState<WorkflowRun | null>(null);
  const [recovering, setRecovering] = useState(false);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await listWorkflows();
      setWorkflows(list);
      if (workflowIdParam) {
        const detail = await getWorkflowById(workflowIdParam);
        setSelected(detail);
      } else {
        setSelected(list[0] ?? null);
      }
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [workflowIdParam]);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  const handleRecover = async (workflowId: string) => {
    setRecovering(true);
    setError(null);
    try {
      const updated = await recoverWorkflow(workflowId);
      setSelected(updated);
      const list = await listWorkflows();
      setWorkflows(list);
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setRecovering(false);
    }
  };

  if (loading) {
    return (
      <Card>
        <LoadingState message="Loading workflow execution history..." />
      </Card>
    );
  }

  if (error && !selected) {
    return <ErrorState message={error} onRetry={() => void loadHistory()} />;
  }

  const hadApprovalStep = Boolean(
    selected?.interpretedIntent.workflowType === 'PAYMENT_RETRY',
  );
  const canAttemptRecovery =
    selected &&
    (selected.status === 'RUNNING' ||
      selected.status === 'VERIFYING' ||
      selected.status === 'AWAITING_APPROVAL');

  return (
    <div className="space-y-6">
      {error && <ErrorState message={error} />}

      {/* Workflow Execution Stepper & Details */}
      {!selected ? (
        <Card>
          <EmptyState
            title="No workflow runs recorded yet"
            description="Execute a workflow from the Command Center or Intent Processing screen to inspect its execution stages and verification status."
          />
        </Card>
      ) : (
        <Card>
          <CardHeader
            title="Workflow Execution Timeline"
            subtitle={selected.interpretedIntent.intentSummary}
            action={
              <div className="flex items-center gap-2">
                <Badge tone={statusToTone(selected.status)}>{selected.status}</Badge>
                {canAttemptRecovery && (
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={recovering}
                    onClick={() => void handleRecover(selected._id)}
                    className="py-1.5 px-3 text-xs"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${recovering ? 'animate-spin' : ''}`} />
                    {recovering ? 'Reconciling...' : 'Reconcile / Resume'}
                  </Button>
                )}
              </div>
            }
          />

          <div className="p-5 space-y-6">
            {/* Stepper */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              {LIFECYCLE_STAGES.map((stage) => {
                const state = getStageState(stage, selected.status, hadApprovalStep);
                const label =
                  stage === 'COMPLETED' &&
                  (selected.status === 'FAILED' || selected.status === 'CANCELLED')
                    ? selected.status
                    : stage;

                return (
                  <div
                    key={stage}
                    className={`rounded-lg border p-3 text-xs ${
                      state === 'done'
                        ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                        : state === 'active'
                          ? 'bg-cyan-500/10 border-cyan-500/40 text-cyan-200'
                          : state === 'error'
                            ? 'bg-rose-500/10 border-rose-500/30 text-rose-200'
                            : 'bg-[#080d1a] border-[#1e293b] text-slate-500'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 mb-1">
                      {state === 'done' ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                      ) : state === 'error' ? (
                        <XCircle className="w-3.5 h-3.5 text-rose-400" />
                      ) : (
                        <Clock className="w-3.5 h-3.5" />
                      )}
                      <span className="text-[10px] uppercase">
                        {state === 'skipped' ? 'N/A' : state}
                      </span>
                    </div>
                    <p className="font-mono font-semibold text-[11px] truncate">{label}</p>
                  </div>
                );
              })}
            </div>

            {selected.error && (
              <ErrorState
                title={selected.errorCode ?? 'Workflow Error'}
                message={selected.error}
              />
            )}

            {/* Step Verification Results */}
            <div className="space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Step Verification Results
              </h3>
              {selected.steps.map((step) => {
                const paymentOutcome = (
                  step.output as { paymentOutcome?: string } | undefined
                )?.paymentOutcome;

                return (
                  <div
                    key={step.stepId}
                    className="rounded-lg bg-[#080d1a] border border-[#1e293b] p-4 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Badge tone="slate" mono>
                          {step.stepId}
                        </Badge>
                        <span className="font-mono text-sm font-semibold text-teal-300">
                          {step.action}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone={statusToTone(step.status)}>{step.status}</Badge>
                        <Badge tone={step.verified ? 'emerald' : 'slate'}>
                          Verified: {step.verified ? 'True' : 'False'}
                        </Badge>
                        {paymentOutcome && (
                          <Badge tone={statusToTone(paymentOutcome)}>
                            Payment: {paymentOutcome}
                          </Badge>
                        )}
                      </div>
                    </div>

                    {step.error && (
                      <p className="text-xs text-rose-300">{step.error}</p>
                    )}

                    <div className="text-[11px] text-slate-500 flex flex-wrap gap-4">
                      <span>
                        Started:{' '}
                        {step.startedAt
                          ? new Date(step.startedAt).toLocaleString('en-IN', {
                              timeZone: 'Asia/Kolkata',
                            })
                          : '—'}
                      </span>
                      <span>
                        Completed:{' '}
                        {step.completedAt
                          ? new Date(step.completedAt).toLocaleString('en-IN', {
                              timeZone: 'Asia/Kolkata',
                            })
                          : '—'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Expandable Technical Diagnostics */}
            <details className="rounded-lg bg-[#080d1a] border border-[#1e293b] p-3 text-xs text-slate-400">
              <summary className="cursor-pointer font-medium text-slate-300 flex items-center gap-1.5 select-none">
                <ChevronDown className="w-3.5 h-3.5" />
                Technical Diagnostics
              </summary>
              <div className="mt-3 space-y-1 font-mono text-[11px]">
                <div>Workflow ID: {selected._id}</div>
                {selected.steps.map((s) => (
                  <div key={s.stepId}>
                    {s.stepId}: idempotencyKey={s.idempotencyKey ?? 'n/a'} | claimId=
                    {s.executionClaimId ?? 'none'} | attempts={s.attempts}
                  </div>
                ))}
              </div>
            </details>
          </div>
        </Card>
      )}

      {/* Workflow History Table */}
      {workflows.length > 0 && (
        <Card>
          <CardHeader
            title="Workflow History"
            subtitle="Select any workflow run to inspect its execution timeline and verification state"
          />
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#1e293b] text-[11px] uppercase tracking-wider text-slate-400">
                  <th className="py-3 px-5 font-medium">Intent</th>
                  <th className="py-3 px-4 font-medium">Type</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-4 font-medium">Created (IST)</th>
                  <th className="py-3 px-5 font-medium text-right">Inspect</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1e293b]">
                {workflows.map((wf) => (
                  <tr
                    key={wf._id}
                    className={`hover:bg-[#162033]/50 ${
                      selected?._id === wf._id ? 'bg-[#162033]/40' : ''
                    }`}
                  >
                    <td className="py-3 px-5 text-slate-200 max-w-md truncate">
                      {wf.interpretedIntent.intentSummary}
                    </td>
                    <td className="py-3 px-4">
                      <Badge tone="slate" mono>
                        {wf.interpretedIntent.workflowType}
                      </Badge>
                    </td>
                    <td className="py-3 px-4">
                      <Badge tone={statusToTone(wf.status)}>{wf.status}</Badge>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-400 whitespace-nowrap">
                      {new Date(wf.createdAt).toLocaleString('en-IN', {
                        timeZone: 'Asia/Kolkata',
                      })}
                    </td>
                    <td className="py-3 px-5 text-right">
                      <button
                        type="button"
                        onClick={() => setSearchParams({ workflowId: wf._id })}
                        className="text-xs font-medium text-teal-400 hover:text-teal-300"
                      >
                        {selected?._id === wf._id ? 'Selected' : 'View'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Honest Unavailable State for Audit Log Query Endpoint */}
      <Card>
        <CardHeader
          title="Immutable Audit Log"
          subtitle="Append-only security & execution ledger"
          action={
            <Badge tone="slate">
              <Lock className="w-3 h-3" />
              Append-Only
            </Badge>
          }
        />
        <div className="p-6">
          <div className="rounded-lg bg-[#080d1a] border border-[#1e293b] p-4 flex items-start gap-3">
            <History className="w-5 h-5 text-slate-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="text-sm font-medium text-slate-200">
                Audit Log Query Endpoint Unavailable
              </p>
              <p className="text-xs text-slate-400">
                The backend records append-only audit events in MongoDB for authentication, RBAC checks, workflow creation, approvals, and verified executions, but <code className="font-mono text-slate-300">GET /api/v1/audit-logs</code> is not mounted in the current M1–M5 backend build.
              </p>
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
}
