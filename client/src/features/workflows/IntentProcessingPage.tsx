import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  HelpCircle,
  Play,
  ShieldCheck,
  ShieldX,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { Badge, statusToTone } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardHeader } from '../../components/ui/Card';
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/StatePanel';
import { normalizeApiError } from '../../services/apiClient';
import {
  cancelWorkflow,
  executeWorkflow,
  getWorkflowById,
  interpretPrompt,
} from '../../services/workflowService';
import { InterpretIntentResponse, WorkflowRun } from '../../types/api';

interface LocationState {
  interpretResult?: InterpretIntentResponse;
  prompt?: string;
}

export function IntentProcessingPage() {
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const state = (location.state as LocationState | null) ?? null;

  const [prompt, setPrompt] = useState(state?.prompt ?? '');
  const [interpretResult, setInterpretResult] = useState<InterpretIntentResponse | null>(
    state?.interpretResult ?? null,
  );
  const [executedWorkflow, setExecutedWorkflow] = useState<WorkflowRun | null>(null);

  const [loadingWorkflow, setLoadingWorkflow] = useState(false);
  const [interpreting, setInterpreting] = useState(false);
  const [acting, setActing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const workflowIdParam = searchParams.get('workflowId');

  const loadExistingWorkflow = useCallback(async (id: string) => {
    setLoadingWorkflow(true);
    setError(null);
    try {
      const wf = await getWorkflowById(id);
      setExecutedWorkflow(wf);
      setPrompt(wf.rawPrompt);
      setInterpretResult(null);
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setLoadingWorkflow(false);
    }
  }, []);

  useEffect(() => {
    if (workflowIdParam && !state?.interpretResult) {
      void loadExistingWorkflow(workflowIdParam);
    }
  }, [workflowIdParam, state?.interpretResult, loadExistingWorkflow]);

  const handleInterpret = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = prompt.trim();
    if (trimmed.length < 3) return;

    setInterpreting(true);
    setError(null);
    setExecutedWorkflow(null);
    setSearchParams({});
    try {
      const res = await interpretPrompt(trimmed);
      setInterpretResult(res);
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setInterpreting(false);
    }
  };

  const activeWorkflowId = executedWorkflow?._id ?? interpretResult?.workflowId ?? null;

  const handleExecute = async () => {
    if (!activeWorkflowId) return;
    setActing(true);
    setError(null);
    try {
      const wf = await executeWorkflow(activeWorkflowId);
      setExecutedWorkflow(wf);
    } catch (err) {
      setError(normalizeApiError(err).message);
      try {
        const refreshed = await getWorkflowById(activeWorkflowId);
        setExecutedWorkflow(refreshed);
      } catch {
        // Keep primary execution error message
      }
    } finally {
      setActing(false);
    }
  };

  const handleCancel = async () => {
    if (!activeWorkflowId) return;
    setActing(true);
    setError(null);
    try {
      const wf = await cancelWorkflow(activeWorkflowId);
      setExecutedWorkflow(wf);
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setActing(false);
    }
  };

  const preview = interpretResult?.preview;
  const isClarificationOrUnsupported =
    interpretResult &&
    (preview?.needsClarification || preview?.workflowType === 'UNSUPPORTED' || !interpretResult.workflowId);

  const currentStatus = executedWorkflow?.status ?? interpretResult?.status ?? null;
  const canConfirmExecution =
    Boolean(activeWorkflowId) &&
    currentStatus === 'PENDING' &&
    !isClarificationOrUnsupported;

  const requiresAnyApproval = Boolean(preview?.steps.some((s) => s.requiresApproval));

  return (
    <div className="space-y-6">
      {/* Command Input */}
      <Card className="p-5">
        <form onSubmit={handleInterpret} className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            aria-label="Natural language intent prompt"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Enter or refine your natural-language intent..."
            className="flex-1 rounded-lg bg-[#080d1a] border border-[#1e293b] px-4 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-teal-500"
          />
          <Button type="submit" disabled={interpreting || prompt.trim().length < 3} className="shrink-0">
            <Sparkles className="w-4 h-4" />
            {interpreting ? 'Interpreting...' : 'Interpret Intent'}
          </Button>
        </form>
      </Card>

      {error && <ErrorState title="Workflow Error" message={error} />}

      {loadingWorkflow ? (
        <Card>
          <LoadingState message="Loading workflow plan..." />
        </Card>
      ) : !interpretResult && !executedWorkflow ? (
        <Card>
          <EmptyState
            title="No active workflow selected"
            description="Enter an intent above (such as comparing smartphones, investigating today's failed payments, or requesting a retry for TXN-1042) to preview the execution plan."
          />
        </Card>
      ) : null}

      {/* Clarification or Unsupported Banner */}
      {isClarificationOrUnsupported && preview && (
        <Card className="p-5 border-amber-500/30 bg-amber-500/5">
          <div className="flex items-start gap-3">
            <HelpCircle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-semibold text-amber-200">
                  {preview.needsClarification ? 'Clarification Required' : 'Unsupported Request'}
                </h2>
                <Badge tone="amber" mono>
                  {preview.workflowType}
                </Badge>
              </div>
              <p className="text-sm text-slate-200">
                {preview.clarificationQuestion ?? preview.intentSummary}
              </p>
              <p className="text-xs text-slate-400">
                No workflow was created or executed. Update your prompt above with the missing details and click <strong>Interpret Intent</strong>.
              </p>
            </div>
          </div>
        </Card>
      )}

      {/* Actionable Workflow Preview (Pre-execution or Post-execution) */}
      {(preview && !isClarificationOrUnsupported) || executedWorkflow ? (
        <Card>
          <CardHeader
            title="Workflow Preview & Execution"
            subtitle={
              currentStatus === 'PENDING'
                ? 'Not yet executed — review interpreted plan, permissions, and approval rules before confirming.'
                : 'Persisted workflow state from NAVORA engine'
            }
            action={
              currentStatus ? (
                <Badge tone={statusToTone(currentStatus)}>{currentStatus}</Badge>
              ) : null
            }
          />

          <div className="p-5 space-y-5">
            {/* Summary */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-lg bg-[#080d1a] border border-[#1e293b] p-4">
                <span className="text-[11px] uppercase tracking-wider text-slate-500">
                  Interpreted Intent
                </span>
                <p className="text-sm font-medium text-slate-100 mt-1">
                  {executedWorkflow?.interpretedIntent.intentSummary ?? preview?.intentSummary}
                </p>
              </div>
              <div className="rounded-lg bg-[#080d1a] border border-[#1e293b] p-4 flex items-center justify-between">
                <div>
                  <span className="text-[11px] uppercase tracking-wider text-slate-500">
                    Workflow Classification
                  </span>
                  <div className="mt-1.5">
                    <Badge tone="cyan" mono>
                      {executedWorkflow?.interpretedIntent.workflowType ?? preview?.workflowType}
                    </Badge>
                  </div>
                </div>
                {requiresAnyApproval && (
                  <Badge tone="amber">Approval Required</Badge>
                )}
              </div>
            </div>

            {/* Two-Person Rule Notice */}
            {requiresAnyApproval && currentStatus === 'PENDING' && (
              <div className="rounded-lg bg-amber-500/10 border border-amber-500/30 p-3.5 flex items-start gap-2.5 text-xs text-amber-200">
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <span>
                  <strong>Protected Operation (Two-Person Rule):</strong> Confirming this plan creates an approval request. It will <strong>not</strong> execute until a different Admin approves it.
                </span>
              </div>
            )}

            {/* Planned / Executed Steps */}
            <div className="space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Planned Steps
              </h3>

              {(preview?.steps ?? executedWorkflow?.steps ?? []).map((step) => {
                const isPreviewStep = 'requiredPermission' in step;
                const execStep = executedWorkflow?.steps.find((s) => s.stepId === step.stepId);
                const params = isPreviewStep ? step.parameters : step.input;

                return (
                  <div
                    key={step.stepId}
                    className="rounded-lg bg-[#080d1a] border border-[#1e293b] p-4 space-y-3"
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
                        {isPreviewStep && (
                          <>
                            <Badge tone={step.riskLevel === 'PROTECTED_WRITE' ? 'amber' : 'cyan'} mono>
                              {step.riskLevel}
                            </Badge>
                            <Badge
                              tone={step.userHasPermission ? 'emerald' : 'rose'}
                              mono
                            >
                              {step.userHasPermission ? (
                                <ShieldCheck className="w-3 h-3" />
                              ) : (
                                <ShieldX className="w-3 h-3" />
                              )}
                              {step.requiredPermission}
                            </Badge>
                          </>
                        )}
                        {execStep && (
                          <Badge tone={execStep.verified ? 'emerald' : 'slate'}>
                            {execStep.verified ? 'Verified in DB' : execStep.status}
                          </Badge>
                        )}
                      </div>
                    </div>

                    <div className="rounded bg-[#0f172a] border border-[#1e293b] p-3">
                      <span className="text-[11px] text-slate-500 block mb-1">Parameters</span>
                      <pre className="text-xs font-mono text-slate-300 overflow-x-auto">
                        {JSON.stringify(params, null, 2)}
                      </pre>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Execution Error */}
            {executedWorkflow?.error && (
              <ErrorState
                title={`Execution Stopped (${executedWorkflow.errorCode ?? 'FAILED'})`}
                message={executedWorkflow.error}
              />
            )}

            {/* Separate Workflow Status vs Payment Outcome when retry completed */}
            {executedWorkflow?.status === 'COMPLETED' &&
              executedWorkflow.interpretedIntent.workflowType === 'PAYMENT_RETRY' && (
                <div className="rounded-lg bg-emerald-500/10 border border-emerald-500/30 p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                    <div>
                      <p className="text-sm font-medium text-emerald-200">
                        Workflow Completed & Verified
                      </p>
                      <p className="text-xs text-slate-300 mt-0.5">
                        Simulated payment outcome:{' '}
                        <strong className="font-mono">
                          {String(
                            (executedWorkflow.steps[0]?.output as { paymentOutcome?: string } | undefined)
                              ?.paymentOutcome ?? 'UNKNOWN',
                          )}
                        </strong>
                      </p>
                    </div>
                  </div>
                </div>
              )}

            {/* Action Buttons */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#1e293b]">
              <div className="flex flex-wrap items-center gap-3">
                {canConfirmExecution && (
                  <>
                    <Button type="button" onClick={handleExecute} disabled={acting}>
                      <Play className="w-4 h-4" />
                      {acting
                        ? 'Processing...'
                        : requiresAnyApproval
                          ? 'Submit for Admin Approval'
                          : 'Confirm & Execute Workflow'}
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={handleCancel}
                      disabled={acting}
                    >
                      <XCircle className="w-4 h-4" />
                      Cancel
                    </Button>
                  </>
                )}

                {executedWorkflow?.status === 'AWAITING_APPROVAL' && (
                  <Link
                    to="/approvals"
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-amber-500/15 text-amber-200 border border-amber-500/30 hover:bg-amber-500/25"
                  >
                    Go to Approval Center
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                )}

                {executedWorkflow?.status === 'COMPLETED' &&
                  executedWorkflow.interpretedIntent.workflowType === 'PRODUCT_COMPARISON' && (
                    <Link
                      to={`/products?workflowId=${executedWorkflow._id}`}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold bg-teal-500 text-slate-950 hover:bg-teal-400"
                    >
                      View Product Comparison
                      <ArrowRight className="w-4 h-4" />
                    </Link>
                  )}

                {executedWorkflow?.status === 'COMPLETED' &&
                  executedWorkflow.interpretedIntent.workflowType === 'PAYMENT_INVESTIGATION' && (
                    <Link
                      to={`/payments?workflowId=${executedWorkflow._id}`}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold bg-teal-500 text-slate-950 hover:bg-teal-400"
                    >
                      View Payment Investigation
                      <ArrowRight className="w-4 h-4" />
                    </Link>
                  )}
              </div>
            </div>

            {/* Expandable Technical Diagnostics (hidden by default) */}
            {executedWorkflow && (
              <details className="rounded-lg bg-[#080d1a] border border-[#1e293b] p-3 text-xs text-slate-400">
                <summary className="cursor-pointer font-medium text-slate-300 flex items-center gap-1.5 select-none">
                  <ChevronDown className="w-3.5 h-3.5" />
                  Technical Diagnostics
                </summary>
                <div className="mt-3 space-y-1.5 font-mono text-[11px]">
                  <div>Workflow ID: {executedWorkflow._id}</div>
                  {executedWorkflow.steps.map((s) => (
                    <div key={s.stepId}>
                      {s.stepId}: idempotencyKey={s.idempotencyKey ?? 'n/a'} | claimId=
                      {s.executionClaimId ?? 'none'} | attempts={s.attempts}
                    </div>
                  ))}
                </div>
              </details>
            )}
          </div>
        </Card>
      ) : null}
    </div>
  );
}
