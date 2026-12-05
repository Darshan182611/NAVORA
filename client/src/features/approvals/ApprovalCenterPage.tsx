import { Check, ChevronDown, ShieldAlert, ShieldCheck, X } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Badge, statusToTone } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardHeader } from '../../components/ui/Card';
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/StatePanel';
import { useAuth } from '../../hooks/useAuth';
import { normalizeApiError } from '../../services/apiClient';
import { decideApproval, listApprovals } from '../../services/approvalService';
import { listWorkflows } from '../../services/workflowService';
import { ApprovalRecord, WorkflowRun } from '../../types/api';

export function ApprovalCenterPage() {
  const { user, hasPermission } = useAuth();

  const [approvals, setApprovals] = useState<ApprovalRecord[]>([]);
  const [workflowsById, setWorkflowsById] = useState<Record<string, WorkflowRun>>({});
  const [comments, setComments] = useState<Record<string, string>>({});
  const [submittingId, setSubmittingId] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [approvalList, workflowList] = await Promise.all([
        listApprovals(),
        listWorkflows(),
      ]);
      setApprovals(approvalList);
      const map: Record<string, WorkflowRun> = {};
      for (const wf of workflowList) {
        map[wf._id] = wf;
      }
      setWorkflowsById(map);
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleDecision = async (approvalId: string, decision: 'APPROVED' | 'REJECTED') => {
    setSubmittingId(approvalId);
    setActionError(null);
    try {
      await decideApproval(approvalId, decision, comments[approvalId]);
      await loadData();
    } catch (err) {
      setActionError(normalizeApiError(err).message);
      await loadData();
    } finally {
      setSubmittingId(null);
    }
  };

  const isAdminWithApprovePerm = hasPermission('payments:retry:approve');
  const pendingApprovals = approvals.filter((a) => a.decision === 'PENDING');
  const historicalApprovals = approvals.filter((a) => a.decision !== 'PENDING');

  return (
    <div className="space-y-6">
      {/* Two-Person Rule Governance Banner */}
      <Card className="p-4 border-amber-500/30 bg-amber-500/5">
        <div className="flex items-start gap-3">
          <ShieldAlert className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
          <div className="text-xs text-slate-200 space-y-1">
            <p className="font-semibold text-amber-200">
              Strict Two-Person Rule & Server-Side Authorization
            </p>
            <p className="text-slate-300">
              Protected operations require an independent Admin decision. Requesters can never approve their own requests, and a completed workflow is reported separately from the simulated payment outcome.
            </p>
          </div>
        </div>
      </Card>

      {actionError && (
        <ErrorState
          title="Approval decision could not be completed"
          message={actionError}
        />
      )}

      {loading ? (
        <Card>
          <LoadingState message="Loading approval queue..." />
        </Card>
      ) : error ? (
        <ErrorState message={error} onRetry={() => void loadData()} />
      ) : (
        <>
          {/* Pending Queue */}
          <Card>
            <CardHeader
              title="Pending Approvals Queue"
              subtitle={`${pendingApprovals.length} pending request${pendingApprovals.length === 1 ? '' : 's'}`}
            />

            {pendingApprovals.length === 0 ? (
              <EmptyState
                title="No pending approval requests"
                description="When a Support or Admin user submits a protected retry workflow, it will appear here for independent Admin review."
              />
            ) : (
              <div className="divide-y divide-[#1e293b]">
                {pendingApprovals.map((app) => {
                  const wf = workflowsById[app.workflowId];
                  const step = wf?.steps.find((s) => s.stepId === app.stepId) ?? wf?.steps[0];
                  const txnId = String(
                    (step?.input as { transactionId?: string } | undefined)?.transactionId ?? '—',
                  );
                  const isOwnRequest = user?.id === app.requestedBy;
                  const canDecide = isAdminWithApprovePerm && !isOwnRequest;
                  const isBusy = submittingId === app._id;

                  return (
                    <div key={app._id} className="p-5 space-y-4">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-sm font-semibold text-teal-300">
                              {step?.action ?? 'retry_payment_simulated'}
                            </span>
                            <Badge tone="cyan" mono>
                              {txnId}
                            </Badge>
                            <Badge tone="amber">AWAITING_APPROVAL</Badge>
                          </div>
                          <p className="text-sm text-slate-200">
                            {wf?.interpretedIntent.intentSummary ?? 'Protected workflow approval request'}
                          </p>
                          <p className="text-xs text-slate-400">
                            Requested:{' '}
                            {new Date(app.createdAt).toLocaleString('en-IN', {
                              timeZone: 'Asia/Kolkata',
                            })}{' '}
                            IST
                          </p>
                        </div>

                        <Badge tone="slate" mono>
                          Risk: PROTECTED_WRITE
                        </Badge>
                      </div>

                      {canDecide ? (
                        <div className="flex flex-col sm:flex-row gap-3 pt-2">
                          <input
                            type="text"
                            aria-label="Approval or rejection comment"
                            value={comments[app._id] ?? ''}
                            onChange={(e) =>
                              setComments((prev) => ({ ...prev, [app._id]: e.target.value }))
                            }
                            placeholder="Optional decision comment..."
                            className="flex-1 rounded-lg bg-[#080d1a] border border-[#1e293b] px-3.5 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-teal-500"
                          />
                          <div className="flex items-center gap-2 shrink-0">
                            <Button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleDecision(app._id, 'APPROVED')}
                              className="py-2 px-4 text-xs"
                            >
                              <Check className="w-3.5 h-3.5" />
                              {isBusy ? 'Processing...' : 'Approve & Execute'}
                            </Button>
                            <Button
                              type="button"
                              variant="danger"
                              disabled={isBusy}
                              onClick={() => void handleDecision(app._id, 'REJECTED')}
                              className="py-2 px-4 text-xs"
                            >
                              <X className="w-3.5 h-3.5" />
                              Reject
                            </Button>
                          </div>
                        </div>
                      ) : (
                        <div className="rounded-lg bg-[#080d1a] border border-[#1e293b] px-3.5 py-2.5 text-xs text-slate-400 flex items-center gap-2">
                          <ShieldCheck className="w-4 h-4 text-amber-400 shrink-0" />
                          {isOwnRequest ? (
                            <span>
                              Self-approval blocked by Two-Person Rule — another Admin must decide this request.
                            </span>
                          ) : (
                            <span>
                              Read-only view — Admin privileges required to approve or reject requests.
                            </span>
                          )}
                        </div>
                      )}

                      <details className="text-[11px] text-slate-500 font-mono">
                        <summary className="cursor-pointer inline-flex items-center gap-1 hover:text-slate-300">
                          <ChevronDown className="w-3 h-3" />
                          Technical Identifiers
                        </summary>
                        <div className="mt-1.5 space-y-0.5">
                          <div>approvalId: {app._id}</div>
                          <div>workflowId: {app.workflowId}</div>
                          <div>requestedBy: {app.requestedBy}</div>
                        </div>
                      </details>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>

          {/* Decision History */}
          <Card>
            <CardHeader
              title="Recent Approval Decisions"
              subtitle="Workflow status is tracked independently of the simulated payment outcome"
            />
            {historicalApprovals.length === 0 ? (
              <EmptyState
                title="No historical decisions yet"
                description="Completed, rejected, and cancelled approval decisions will appear here."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-[#1e293b] text-[11px] uppercase tracking-wider text-slate-400">
                      <th className="py-3 px-5 font-medium">Transaction</th>
                      <th className="py-3 px-4 font-medium">Approval</th>
                      <th className="py-3 px-4 font-medium">Workflow Status</th>
                      <th className="py-3 px-4 font-medium">Payment Outcome</th>
                      <th className="py-3 px-4 font-medium">Comment</th>
                      <th className="py-3 px-5 font-medium">Decided (IST)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1e293b]">
                    {historicalApprovals.map((app) => {
                      const wf = workflowsById[app.workflowId];
                      const step = wf?.steps.find((s) => s.stepId === app.stepId) ?? wf?.steps[0];
                      const txnId = String(
                        (step?.input as { transactionId?: string } | undefined)?.transactionId ?? '—',
                      );
                      const paymentOutcome = (
                        step?.output as { paymentOutcome?: string } | undefined
                      )?.paymentOutcome;

                      return (
                        <tr key={app._id} className="hover:bg-[#162033]/50">
                          <td className="py-3 px-5 font-mono text-teal-300 font-medium">
                            {txnId}
                          </td>
                          <td className="py-3 px-4">
                            <Badge tone={statusToTone(app.decision)}>{app.decision}</Badge>
                          </td>
                          <td className="py-3 px-4">
                            {wf ? (
                              <Badge tone={statusToTone(wf.status)}>{wf.status}</Badge>
                            ) : (
                              <span className="text-xs text-slate-500">—</span>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            {paymentOutcome ? (
                              <Badge tone={statusToTone(paymentOutcome)}>{paymentOutcome}</Badge>
                            ) : app.decision === 'REJECTED' ||
                              app.decision === 'CANCELLED' ||
                              wf?.errorCode === 'APPROVAL_REJECTED' ? (
                              <Badge tone="slate" mono>
                                NOT_EXECUTED
                              </Badge>
                            ) : (
                              <span className="text-xs text-slate-500">—</span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-300 max-w-xs truncate">
                            {app.comment ?? '—'}
                          </td>
                          <td className="py-3 px-5 text-xs text-slate-400 whitespace-nowrap">
                            {app.decidedAt
                              ? new Date(app.decidedAt).toLocaleString('en-IN', {
                                  timeZone: 'Asia/Kolkata',
                                })
                              : '—'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
