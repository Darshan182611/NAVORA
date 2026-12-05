import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  CreditCard,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import { FormEvent, useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Badge, statusToTone } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardHeader } from '../../components/ui/Card';
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/StatePanel';
import { useAuth } from '../../hooks/useAuth';
import { normalizeApiError } from '../../services/apiClient';
import {
  executeWorkflow,
  getWorkflowById,
  interpretPrompt,
  listWorkflows,
} from '../../services/workflowService';
import { WorkflowRun } from '../../types/api';

interface FailureReasonSummary {
  failureCode: string;
  count: number;
  totalAmountInr: number;
  sampleReason: string | null;
}

interface AnalyzeFailuresOutput {
  relativeDate: string;
  intervalUtc: { start: string; end: string };
  totalFailed: number;
  topReasons: FailureReasonSummary[];
}

interface PublicTransaction {
  id: string;
  transactionId: string;
  amount: number;
  currency: string;
  status: string;
  failureCode: string | null;
  failureReason: string | null;
  retryCount: number;
  lastAttemptOutcome: string | null;
  lastAttemptAt: string | null;
  createdAt: string;
}

interface ListTransactionsOutput {
  transactions: PublicTransaction[];
  total: number;
}

const QUICK_INVESTIGATIONS = [
  'Find failed payments from today and show the three most common reasons.',
  'List failed transactions from today.',
];

export function PaymentInvestigationPage() {
  const { hasPermission } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const workflowIdParam = searchParams.get('workflowId');

  const [prompt, setPrompt] = useState('');
  const [runningQuery, setRunningQuery] = useState(false);
  const [requestingRetryId, setRequestingRetryId] = useState<string | null>(null);

  const [workflows, setWorkflows] = useState<WorkflowRun[]>([]);
  const [selectedWorkflow, setSelectedWorkflow] = useState<WorkflowRun | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadInvestigations = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const all = await listWorkflows();
      const paymentWorkflows = all.filter(
        (w) => w.interpretedIntent.workflowType === 'PAYMENT_INVESTIGATION',
      );
      setWorkflows(paymentWorkflows);

      if (workflowIdParam) {
        const wf = await getWorkflowById(workflowIdParam);
        setSelectedWorkflow(wf);
      } else {
        const latestCompleted =
          paymentWorkflows.find((w) => w.status === 'COMPLETED') ?? paymentWorkflows[0] ?? null;
        setSelectedWorkflow(latestCompleted);
      }
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [workflowIdParam]);

  useEffect(() => {
    void loadInvestigations();
  }, [loadInvestigations]);

  const handleInvestigate = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = prompt.trim();
    if (trimmed.length < 3) return;

    setRunningQuery(true);
    setError(null);
    try {
      const interpreted = await interpretPrompt(trimmed);
      if (
        interpreted.workflowId &&
        interpreted.preview.workflowType === 'PAYMENT_INVESTIGATION' &&
        !interpreted.preview.steps.some((s) => s.requiresApproval)
      ) {
        const executed = await executeWorkflow(interpreted.workflowId);
        setSelectedWorkflow(executed);
        setSearchParams({ workflowId: executed._id });
        const all = await listWorkflows();
        setWorkflows(
          all.filter((w) => w.interpretedIntent.workflowType === 'PAYMENT_INVESTIGATION'),
        );
      } else {
        // Clarification, unsupported, or protected retry -> route to Intent Preview
        navigate('/intent', {
          state: { interpretResult: interpreted, prompt: trimmed },
        });
      }
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setRunningQuery(false);
    }
  };

  const handleRequestRetry = async (transactionId: string) => {
    setRequestingRetryId(transactionId);
    setError(null);
    const retryPrompt = `Retry transaction ${transactionId}.`;
    try {
      const interpreted = await interpretPrompt(retryPrompt);
      navigate('/intent', {
        state: { interpretResult: interpreted, prompt: retryPrompt },
      });
    } catch (err) {
      setError(normalizeApiError(err).message);
      setRequestingRetryId(null);
    }
  };

  const canRequestRetry = hasPermission('payments:retry:request');
  const step = selectedWorkflow?.steps[0];
  const failureOutput =
    step?.action === 'analyze_failure_reasons'
      ? (step.output as AnalyzeFailuresOutput | undefined)
      : undefined;
  const listOutput =
    step?.action === 'list_transactions'
      ? (step.output as ListTransactionsOutput | undefined)
      : undefined;
  const detailOutput =
    step?.action === 'get_transaction_details'
      ? (step.output as { transaction?: PublicTransaction } | undefined)
      : undefined;

  const transactions: PublicTransaction[] = listOutput?.transactions
    ? listOutput.transactions
    : detailOutput?.transaction
      ? [detailOutput.transaction]
      : [];

  const maxFailureCount = Math.max(
    ...(failureOutput?.topReasons.map((r) => r.count) ?? [1]),
    1,
  );

  return (
    <div className="space-y-6">
      {/* Investigation Command Bar */}
      <Card className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-teal-400" />
            <h2 className="text-sm font-semibold text-slate-100">
              Payment Investigation
            </h2>
          </div>
          <span className="text-xs text-slate-400">
            Workflow-backed investigation (Asia/Kolkata · INR). Retry actions require Admin approval.
          </span>
        </div>

        <form onSubmit={handleInvestigate} className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            aria-label="Payment investigation prompt"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Ask about failed payments, top failure reasons, or a TXN ID..."
            className="flex-1 rounded-lg bg-[#080d1a] border border-[#1e293b] px-4 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-teal-500"
          />
          <Button type="submit" disabled={runningQuery || prompt.trim().length < 3} className="shrink-0">
            <Sparkles className="w-4 h-4" />
            {runningQuery ? 'Investigating...' : 'Run Investigation'}
          </Button>
        </form>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-[11px] uppercase tracking-wider text-slate-500 mr-1">
            Quick Queries:
          </span>
          {QUICK_INVESTIGATIONS.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => setPrompt(q)}
              className="text-xs px-3 py-1 rounded-full bg-[#162033] hover:bg-slate-800 text-slate-300 border border-[#1e293b]"
            >
              {q}
            </button>
          ))}
        </div>
      </Card>

      {error && <ErrorState message={error} onRetry={() => void loadInvestigations()} />}

      {loading ? (
        <Card>
          <LoadingState message="Loading payment investigation workflows..." />
        </Card>
      ) : !selectedWorkflow ? (
        <Card>
          <EmptyState
            title="No payment investigation workflow run yet"
            description="Run one of the quick investigation queries above to analyze failure reasons or list failed transactions."
          />
        </Card>
      ) : (
        <>
          {/* Workflow Provenance Banner */}
          <Card className="p-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1">
                <span className="text-[11px] uppercase tracking-wider text-teal-400 font-medium">
                  INVESTIGATION WORKFLOW
                </span>
                <p className="text-base font-semibold text-slate-100">
                  “{selectedWorkflow.rawPrompt}”
                </p>
                {workflows.length > 1 && (
                  <div className="pt-1">
                    <select
                      aria-label="Select previous investigation workflow"
                      value={selectedWorkflow._id}
                      onChange={(e) => setSearchParams({ workflowId: e.target.value })}
                      className="rounded-lg bg-[#080d1a] border border-[#1e293b] px-3 py-1.5 text-xs text-slate-200"
                    >
                      {workflows.map((w) => (
                        <option key={w._id} value={w._id}>
                          {w.interpretedIntent.intentSummary} ({w.status})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={statusToTone(selectedWorkflow.status)}>
                  {selectedWorkflow.status}
                </Badge>
                <Badge tone={step?.verified ? 'emerald' : 'slate'}>
                  <CheckCircle2 className="w-3 h-3" />
                  Verified: {step?.verified ? 'True' : 'False'}
                </Badge>
              </div>
            </div>
          </Card>

          {/* Failure Reasons Summary */}
          {failureOutput && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Top Failure Reasons ({failureOutput.relativeDate} · {failureOutput.totalFailed} total failed)
                </h3>
              </div>

              {failureOutput.topReasons.length === 0 ? (
                <Card>
                  <EmptyState
                    title="No failed transactions in this window"
                    description="Zero FAILED transactions were recorded for the selected IST date range."
                  />
                </Card>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {failureOutput.topReasons.map((reason) => {
                    const pct = Math.round((reason.count / maxFailureCount) * 100);
                    return (
                      <Card key={reason.failureCode} className="p-5 space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-sm font-semibold text-cyan-300">
                            {reason.failureCode}
                          </span>
                          <Badge tone="rose">{reason.count} failures</Badge>
                        </div>
                        <p className="text-lg font-bold text-slate-100">
                          ₹{reason.totalAmountInr.toLocaleString('en-IN')}
                        </p>
                        <div className="w-full h-2 rounded-full bg-[#080d1a] overflow-hidden">
                          <div
                            className="h-full bg-gradient-to-r from-teal-500 to-cyan-400 rounded-full"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        {reason.sampleReason && (
                          <p className="text-xs text-slate-400">{reason.sampleReason}</p>
                        )}
                      </Card>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Transactions Table (when list_transactions or get_transaction_details was run) */}
          {(listOutput || detailOutput) && (
            <Card>
              <CardHeader
                title="Returned Transactions"
                subtitle="Requesting a retry creates an approval request; an independent Admin must approve before execution."
              />
              {transactions.length === 0 ? (
                <EmptyState
                  title="No matching transactions"
                  description="No transactions matched the investigation query."
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-[#1e293b] text-[11px] uppercase tracking-wider text-slate-400">
                        <th className="py-3 px-5 font-medium">Transaction ID</th>
                        <th className="py-3 px-4 font-medium">Amount</th>
                        <th className="py-3 px-4 font-medium">Status</th>
                        <th className="py-3 px-4 font-medium">Failure Reason</th>
                        <th className="py-3 px-4 font-medium">Retries</th>
                        <th className="py-3 px-4 font-medium">Created (IST)</th>
                        <th className="py-3 px-5 font-medium text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1e293b]">
                      {transactions.map((txn) => (
                        <tr key={txn.id} className="hover:bg-[#162033]/50">
                          <td className="py-3 px-5 font-mono text-teal-300 font-medium">
                            {txn.transactionId}
                          </td>
                          <td className="py-3 px-4 text-slate-200">
                            ₹{txn.amount.toLocaleString('en-IN')}
                          </td>
                          <td className="py-3 px-4">
                            <Badge tone={statusToTone(txn.status)}>{txn.status}</Badge>
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-300 max-w-xs">
                            <span className="font-mono text-slate-400 block">
                              {txn.failureCode ?? '—'}
                            </span>
                            {txn.failureReason ?? '—'}
                          </td>
                          <td className="py-3 px-4 font-mono text-xs text-slate-300">
                            {txn.retryCount}
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-400 whitespace-nowrap">
                            {new Date(txn.createdAt).toLocaleString('en-IN', {
                              timeZone: 'Asia/Kolkata',
                            })}
                          </td>
                          <td className="py-3 px-5 text-right">
                            {txn.status === 'FAILED' && canRequestRetry ? (
                              <Button
                                type="button"
                                variant="secondary"
                                disabled={requestingRetryId === txn.transactionId}
                                onClick={() => void handleRequestRetry(txn.transactionId)}
                                className="py-1.5 px-3 text-xs"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                                {requestingRetryId === txn.transactionId
                                  ? 'Planning...'
                                  : 'Request Retry'}
                              </Button>
                            ) : (
                              <span className="text-xs text-slate-500">
                                {txn.status === 'FAILED' ? 'Retry restricted' : 'Ineligible'}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          )}

          {/* Note when only aggregate failure reasons were queried */}
          {failureOutput && !listOutput && !detailOutput && (
            <Card className="p-4 flex items-center justify-between gap-3 text-xs text-slate-400">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-cyan-400 shrink-0" />
                <span>
                  Direct transaction listing endpoint is not mounted; click <strong>List failed transactions from today.</strong> above to inspect individual records and request retries.
                </span>
              </div>
            </Card>
          )}

          {/* Expandable Technical Diagnostics */}
          <details className="rounded-xl bg-[#0f172a] border border-[#1e293b] p-4 text-xs text-slate-400">
            <summary className="cursor-pointer font-medium text-slate-300 flex items-center gap-1.5 select-none">
              <ChevronDown className="w-3.5 h-3.5" />
              Technical Diagnostics
            </summary>
            <div className="mt-3 space-y-1 font-mono text-[11px]">
              <div>Workflow ID: {selectedWorkflow._id}</div>
              <div>Action: {step?.action ?? 'n/a'}</div>
              <div>Idempotency Key: {step?.idempotencyKey ?? 'n/a'}</div>
            </div>
          </details>
        </>
      )}
    </div>
  );
}
