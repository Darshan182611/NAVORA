process.env.NODE_ENV = 'test';
process.env.PORT = '4002';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/navora-test-m4';
process.env.CORS_ORIGIN = 'http://localhost:5173';
process.env.JWT_SECRET = 'test_jwt_secret_at_least_32_characters_long';
process.env.JWT_EXPIRES_IN = '1h';
process.env.AUTH_COOKIE_NAME = 'navora_auth';
process.env.CSRF_COOKIE_NAME = 'navora_csrf';
process.env.AI_PROVIDER = 'mock';

import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';
import { createApp } from '../../src/app';
import {
  executeWorkflow,
  resumeOrReconcileWorkflow,
  runWorkflowSteps,
} from '../../src/engine/workflowExecutor';
import { createWorkflowPlan } from '../../src/engine/workflowPlanner';
import { ApprovalModel } from '../../src/models/Approval.model';
import { AuditLogModel } from '../../src/models/AuditLog.model';
import { ProductModel } from '../../src/models/Product.model';
import { TransactionModel } from '../../src/models/Transaction.model';
import { UserModel } from '../../src/models/User.model';
import { WorkflowRunModel } from '../../src/models/WorkflowRun.model';
import {
  executeSimulatedRetry,
  getTransactionDetails,
} from '../../src/modules/transactions/transactions.service';
import { decideApproval } from '../../src/modules/workflows/workflows.service';
import { runSeed } from '../../src/seeds/seed';

let mongoServer: MongoMemoryServer;
const app = createApp();

let viewerId: string;
let supportId: string;
let admin1Id: string;
let admin2Id: string;

function extractCookieValue(setCookieHeaders: string[] | undefined, cookieName: string): string | null {
  if (!setCookieHeaders) return null;
  for (const header of setCookieHeaders) {
    if (header.startsWith(`${cookieName}=`)) {
      return header.split(';')[0].slice(cookieName.length + 1);
    }
  }
  return null;
}

async function loginAs(email: string, password: string) {
  const csrfRes = await request(app).get('/api/v1/auth/csrf');
  const initialCsrf = csrfRes.body.data.csrfToken as string;
  const res = await request(app)
    .post('/api/v1/auth/login')
    .set('Cookie', [`navora_csrf=${initialCsrf}`])
    .set('X-CSRF-Token', initialCsrf)
    .send({ email, password });

  const cookies = res.headers['set-cookie'] as unknown as string[] | undefined;
  return {
    authCookie: extractCookieValue(cookies, 'navora_auth')!,
    csrfCookie: extractCookieValue(cookies, 'navora_csrf')!,
  };
}

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
  await runSeed();

  const [viewer, support, admin1, admin2] = await Promise.all([
    UserModel.findOne({ email: 'viewer@navora.dev' }).lean(),
    UserModel.findOne({ email: 'support@navora.dev' }).lean(),
    UserModel.findOne({ email: 'admin1@navora.dev' }).lean(),
    UserModel.findOne({ email: 'admin2@navora.dev' }).lean(),
  ]);

  viewerId = String(viewer!._id);
  supportId = String(support!._id);
  admin1Id = String(admin1!._id);
  admin2Id = String(admin2!._id);
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) {
    await mongoServer.stop();
  }
});

describe('M4 Integration: Workflow Engine, Approval, Leases, Idempotency & Audit', () => {
  it('1. Executes read-only Workflow A (compare_products under ₹30,000) and Workflow B (analyze_failure_reasons)', async () => {
    const planA = await createWorkflowPlan({
      userId: viewerId,
      rawPrompt: 'Compare 3 smartphones under 30000',
      interpretedIntent: {
        workflowType: 'PRODUCT_COMPARISON',
        intentSummary: 'Compare 3 smartphones under ₹30,000',
        needsClarification: false,
        clarificationQuestion: null,
      },
      proposedSteps: [
        {
          action: 'compare_products',
          parameters: {
            category: 'smartphone',
            maxPriceInr: 30000,
            count: 3,
            criteria: ['price', 'battery', 'camera'],
          },
        },
      ],
    });

    const resultA = await executeWorkflow(String(planA._id), viewerId);
    expect(resultA.status).toBe('COMPLETED');
    expect(resultA.steps[0].verified).toBe(true);
    const outA = resultA.steps[0].output as { products: Array<{ price: number }> };
    expect(outA.products).toHaveLength(3);
    expect(outA.products.every((p) => p.price <= 30000)).toBe(true);

    const planB = await createWorkflowPlan({
      userId: viewerId,
      rawPrompt: 'Show top 3 failure reasons today',
      interpretedIntent: {
        workflowType: 'PAYMENT_INVESTIGATION',
        intentSummary: 'Analyze top 3 payment failure reasons today',
        needsClarification: false,
        clarificationQuestion: null,
      },
      proposedSteps: [
        {
          action: 'analyze_failure_reasons',
          parameters: { relativeDate: 'TODAY', topN: 3 },
        },
      ],
    });

    const resultB = await executeWorkflow(String(planB._id), viewerId);
    expect(resultB.status).toBe('COMPLETED');
    expect(resultB.steps[0].verified).toBe(true);
    const outB = resultB.steps[0].output as { topReasons: Array<{ failureCode: string }> };
    expect(outB.topReasons.length).toBeGreaterThanOrEqual(1);
    expect(outB.topReasons.length).toBeLessThanOrEqual(3);
  });

  it('2. Blocks execution when needsClarification is true and preserves terminal immutability', async () => {
    const clarifyPlan = await createWorkflowPlan({
      userId: viewerId,
      rawPrompt: 'Compare phones',
      interpretedIntent: {
        workflowType: 'PRODUCT_COMPARISON',
        intentSummary: 'Unclear budget',
        needsClarification: true,
        clarificationQuestion: 'What is your maximum budget?',
      },
      proposedSteps: [],
    });

    await expect(executeWorkflow(String(clarifyPlan._id), viewerId)).rejects.toMatchObject({
      code: 'CLARIFICATION_REQUIRED',
    });

    // Terminal COMPLETED workflow cannot be re-executed
    const completed = await WorkflowRunModel.findOne({ status: 'COMPLETED' }).lean();
    await expect(executeWorkflow(String(completed!._id), viewerId)).rejects.toMatchObject({
      code: 'WORKFLOW_TERMINAL',
    });
  });

  it('3. Enforces RBAC: Viewer denied retry_payment_simulated; Support denied approval; Admin denied self-approval', async () => {
    const viewerRetryPlan = await createWorkflowPlan({
      userId: viewerId,
      rawPrompt: 'Retry TXN-1042',
      interpretedIntent: {
        workflowType: 'PAYMENT_RETRY',
        intentSummary: 'Retry TXN-1042',
        needsClarification: false,
        clarificationQuestion: null,
      },
      proposedSteps: [{ action: 'retry_payment_simulated', parameters: { transactionId: 'TXN-1042' } }],
    });

    const deniedWorkflow = await executeWorkflow(String(viewerRetryPlan._id), viewerId);
    expect(deniedWorkflow.status).toBe('FAILED');
    expect(deniedWorkflow.errorCode).toBe('PERMISSION_DENIED');

    // Admin1 creates a retry request -> AWAITING_APPROVAL -> Admin1 cannot self-approve
    const admin1Plan = await createWorkflowPlan({
      userId: admin1Id,
      rawPrompt: 'Retry TXN-1042',
      interpretedIntent: {
        workflowType: 'PAYMENT_RETRY',
        intentSummary: 'Retry TXN-1042',
        needsClarification: false,
        clarificationQuestion: null,
      },
      proposedSteps: [{ action: 'retry_payment_simulated', parameters: { transactionId: 'TXN-1042' } }],
    });

    const awaiting = await executeWorkflow(String(admin1Plan._id), admin1Id);
    expect(awaiting.status).toBe('AWAITING_APPROVAL');
    const approval = await ApprovalModel.findOne({ workflowId: admin1Plan._id }).lean();

    // Support HTTP endpoint blocked by RBAC
    const supportSession = await loginAs('support@navora.dev', 'NavoraSupport#2026');
    const supportDecideRes = await request(app)
      .post(`/api/v1/approvals/${approval!._id}/decide`)
      .set('Cookie', [
        `navora_auth=${supportSession.authCookie}`,
        `navora_csrf=${supportSession.csrfCookie}`,
      ])
      .set('X-CSRF-Token', supportSession.csrfCookie)
      .send({ decision: 'APPROVED' });
    expect(supportDecideRes.status).toBe(403);

    // Admin1 self-approval blocked by two-person rule
    const admin1Session = await loginAs('admin1@navora.dev', 'NavoraAdmin1#2026');
    const selfApproveRes = await request(app)
      .post(`/api/v1/approvals/${approval!._id}/decide`)
      .set('Cookie', [
        `navora_auth=${admin1Session.authCookie}`,
        `navora_csrf=${admin1Session.csrfCookie}`,
      ])
      .set('X-CSRF-Token', admin1Session.csrfCookie)
      .send({ decision: 'APPROVED' });
    expect(selfApproveRes.status).toBe(403);
    expect(selfApproveRes.body.error.code).toBe('SELF_APPROVAL_FORBIDDEN');

    // Clean up by cancelling via Admin1
    await request(app)
      .post(`/api/v1/workflows/${admin1Plan._id}/cancel`)
      .set('Cookie', [
        `navora_auth=${admin1Session.authCookie}`,
        `navora_csrf=${admin1Session.csrfCookie}`,
      ])
      .set('X-CSRF-Token', admin1Session.csrfCookie);
  });

  it('4. Rejects SUCCESS transaction TXN-1043 as ineligible for retry', async () => {
    const plan = await createWorkflowPlan({
      userId: supportId,
      rawPrompt: 'Retry TXN-1043',
      interpretedIntent: {
        workflowType: 'PAYMENT_RETRY',
        intentSummary: 'Retry TXN-1043',
        needsClarification: false,
        clarificationQuestion: null,
      },
      proposedSteps: [{ action: 'retry_payment_simulated', parameters: { transactionId: 'TXN-1043' } }],
    });

    const result = await executeWorkflow(String(plan._id), supportId);
    expect(result.status).toBe('FAILED');
    expect(result.errorCode).toBe('TRANSACTION_INELIGIBLE');
  });

  it('5. Successful simulated retry (TXN-1042): Admin2 approves -> Workflow COMPLETED, Transaction SUCCESS, DTO omits simulatedRetryOutcome', async () => {
    const plan = await createWorkflowPlan({
      userId: supportId,
      rawPrompt: 'Retry TXN-1042',
      interpretedIntent: {
        workflowType: 'PAYMENT_RETRY',
        intentSummary: 'Retry TXN-1042',
        needsClarification: false,
        clarificationQuestion: null,
      },
      proposedSteps: [{ action: 'retry_payment_simulated', parameters: { transactionId: 'TXN-1042' } }],
    });

    const awaiting = await executeWorkflow(String(plan._id), supportId);
    expect(awaiting.status).toBe('AWAITING_APPROVAL');

    const approval = await ApprovalModel.findOne({ workflowId: plan._id }).lean();
    const { approval: decided, workflow } = await decideApproval({
      approvalId: String(approval!._id),
      approverId: admin2Id,
      decision: 'APPROVED',
      comment: 'Verified gateway recovery',
    });

    expect(decided.decision).toBe('APPROVED');
    expect(workflow.status).toBe('COMPLETED');
    expect(workflow.steps[0].verified).toBe(true);

    const out = workflow.steps[0].output as { paymentOutcome: string; retryCount: number };
    expect(out.paymentOutcome).toBe('SUCCESS');
    expect(out.retryCount).toBe(1);
    expect(JSON.stringify(workflow)).not.toContain('simulatedRetryOutcome');

    const dto = await getTransactionDetails('TXN-1042');
    expect(dto?.status).toBe('SUCCESS');
    expect(dto?.retryCount).toBe(1);
    expect((dto as unknown as Record<string, unknown>).simulatedRetryOutcome).toBeUndefined();
  });

  it('6. Failed simulated retry (TXN-1044): Workflow COMPLETED with paymentOutcome FAILED', async () => {
    const plan = await createWorkflowPlan({
      userId: supportId,
      rawPrompt: 'Retry TXN-1044',
      interpretedIntent: {
        workflowType: 'PAYMENT_RETRY',
        intentSummary: 'Retry TXN-1044',
        needsClarification: false,
        clarificationQuestion: null,
      },
      proposedSteps: [{ action: 'retry_payment_simulated', parameters: { transactionId: 'TXN-1044' } }],
    });

    await executeWorkflow(String(plan._id), supportId);
    const approval = await ApprovalModel.findOne({ workflowId: plan._id }).lean();

    const { workflow } = await decideApproval({
      approvalId: String(approval!._id),
      approverId: admin1Id,
      decision: 'APPROVED',
    });

    expect(workflow.status).toBe('COMPLETED');
    expect(workflow.steps[0].verified).toBe(true);
    const out = workflow.steps[0].output as { paymentOutcome: string; retryCount: number };
    expect(out.paymentOutcome).toBe('FAILED');
    expect(out.retryCount).toBe(1);

    const txn = await TransactionModel.findOne({ transactionId: 'TXN-1044' }).lean();
    expect(txn?.status).toBe('FAILED');
    expect(txn?.retryCount).toBe(1);
  });

  it('7. Concurrent approval race and duplicate operationKey prevention', async () => {
    const plan = await createWorkflowPlan({
      userId: supportId,
      rawPrompt: 'Retry TXN-1046',
      interpretedIntent: {
        workflowType: 'PAYMENT_RETRY',
        intentSummary: 'Retry TXN-1046',
        needsClarification: false,
        clarificationQuestion: null,
      },
      proposedSteps: [{ action: 'retry_payment_simulated', parameters: { transactionId: 'TXN-1046' } }],
    });

    await executeWorkflow(String(plan._id), supportId);
    const approval = await ApprovalModel.findOne({ workflowId: plan._id }).lean();

    const results = await Promise.allSettled([
      decideApproval({ approvalId: String(approval!._id), approverId: admin1Id, decision: 'APPROVED' }),
      decideApproval({ approvalId: String(approval!._id), approverId: admin2Id, decision: 'APPROVED' }),
    ]);

    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);

    const opKey = `${String(plan._id)}:step-1`;
    await expect(executeSimulatedRetry('TXN-1046', opKey)).rejects.toThrow(/DUPLICATE_OPERATION/);
  });

  it('8. Concurrent step execution race and expired CLAIMED/RUNNING lease recovery + stale worker fencing', async () => {
    // 8a. Concurrent workers on RUNNING workflow with TXN-1049
    const plan = await createWorkflowPlan({
      userId: supportId,
      rawPrompt: 'Retry TXN-1049',
      interpretedIntent: {
        workflowType: 'PAYMENT_RETRY',
        intentSummary: 'Retry TXN-1049',
        needsClarification: false,
        clarificationQuestion: null,
      },
      proposedSteps: [{ action: 'retry_payment_simulated', parameters: { transactionId: 'TXN-1049' } }],
    });

    await WorkflowRunModel.updateOne({ _id: plan._id }, { $set: { status: 'RUNNING' } });
    await Promise.allSettled([
      runWorkflowSteps(String(plan._id), supportId),
      runWorkflowSteps(String(plan._id), supportId),
    ]);

    const txn1049 = await TransactionModel.findOne({ transactionId: 'TXN-1049' }).lean();
    expect(txn1049?.retryCount).toBe(1);

    // 8b. Expired CLAIMED lease recovery (TXN-1050)
    const claimedPlan = await createWorkflowPlan({
      userId: supportId,
      rawPrompt: 'Retry TXN-1050',
      interpretedIntent: {
        workflowType: 'PAYMENT_RETRY',
        intentSummary: 'Retry TXN-1050',
        needsClarification: false,
        clarificationQuestion: null,
      },
      proposedSteps: [{ action: 'retry_payment_simulated', parameters: { transactionId: 'TXN-1050' } }],
    });
    await WorkflowRunModel.updateOne(
      { _id: claimedPlan._id, 'steps.stepId': 'step-1' },
      {
        $set: {
          status: 'RUNNING',
          'steps.$.status': 'CLAIMED',
          'steps.$.executionClaimId': 'stale-claim-id',
          'steps.$.leaseExpiresAt': new Date(Date.now() - 10_000),
        },
      },
    );

    const recoveredClaimed = await resumeOrReconcileWorkflow(String(claimedPlan._id), supportId);
    expect(recoveredClaimed.status).toBe('COMPLETED');
    expect(recoveredClaimed.steps[0].executionClaimId).not.toBe('stale-claim-id');

    // 8c. Expired RUNNING lease recovery where Transaction already wrote (TXN-1054) -> reconciles without double-increment
    const runningPlan = await createWorkflowPlan({
      userId: supportId,
      rawPrompt: 'Retry TXN-1054',
      interpretedIntent: {
        workflowType: 'PAYMENT_RETRY',
        intentSummary: 'Retry TXN-1054',
        needsClarification: false,
        clarificationQuestion: null,
      },
      proposedSteps: [{ action: 'retry_payment_simulated', parameters: { transactionId: 'TXN-1054' } }],
    });
    const opKey1054 = `${String(runningPlan._id)}:step-1`;
    await executeSimulatedRetry('TXN-1054', opKey1054); // retryCount was 1 -> now 2

    await WorkflowRunModel.updateOne(
      { _id: runningPlan._id, 'steps.stepId': 'step-1' },
      {
        $set: {
          status: 'RUNNING',
          'steps.$.status': 'RUNNING',
          'steps.$.executionClaimId': 'crashed-running-claim',
          'steps.$.leaseExpiresAt': new Date(Date.now() - 10_000),
        },
      },
    );

    const recoveredRunning = await resumeOrReconcileWorkflow(String(runningPlan._id), supportId);
    expect(recoveredRunning.status).toBe('COMPLETED');
    const txn1054 = await TransactionModel.findOne({ transactionId: 'TXN-1054' }).lean();
    expect(txn1054?.retryCount).toBe(2); // did NOT increment again!
  });

  it('9. Crash after APPROVED requires durable audit intent to resume', async () => {
    const plan = await createWorkflowPlan({
      userId: supportId,
      rawPrompt: 'Retry TXN-1056',
      interpretedIntent: {
        workflowType: 'PAYMENT_RETRY',
        intentSummary: 'Retry TXN-1056',
        needsClarification: false,
        clarificationQuestion: null,
      },
      proposedSteps: [{ action: 'retry_payment_simulated', parameters: { transactionId: 'TXN-1056' } }],
    });
    await executeWorkflow(String(plan._id), supportId);
    // Simulate Approval saved APPROVED without durable audit intent
    await ApprovalModel.updateOne(
      { workflowId: plan._id },
      { $set: { decision: 'APPROVED', approverId: new mongoose.Types.ObjectId(admin1Id) } },
    );

    await expect(resumeOrReconcileWorkflow(String(plan._id), admin1Id)).rejects.toMatchObject({
      code: 'MISSING_AUDIT_INTENT',
    });

    // Now add the durable audit intent -> recovery succeeds
    await AuditLogModel.create({
      eventId: 'intent-recovery-test',
      workflowId: plan._id,
      userId: new mongoose.Types.ObjectId(admin1Id),
      action: 'APPROVAL_DECIDE',
      permission: 'payments:retry:approve',
      decision: 'APPROVED',
      result: 'PENDING',
      metadata: { phase: 'INTENT' },
      timestamp: new Date(),
    });

    const resumed = await resumeOrReconcileWorkflow(String(plan._id), admin1Id);
    expect(resumed.status).toBe('COMPLETED');
  });

  it('10. Durable audit-intent fail-closed & final audit-outcome reconciliation', async () => {
    const plan = await createWorkflowPlan({
      userId: supportId,
      rawPrompt: 'Retry TXN-1047',
      interpretedIntent: {
        workflowType: 'PAYMENT_RETRY',
        intentSummary: 'Retry TXN-1047',
        needsClarification: false,
        clarificationQuestion: null,
      },
      proposedSteps: [{ action: 'retry_payment_simulated', parameters: { transactionId: 'TXN-1047' } }],
    });
    await executeWorkflow(String(plan._id), supportId);
    const approval = await ApprovalModel.findOne({ workflowId: plan._id }).lean();

    // 10a. Audit intent failure aborts decideApproval without mutating Approval
    const spy = jest.spyOn(AuditLogModel, 'create').mockRejectedValueOnce(new Error('Audit DB down'));
    await expect(
      decideApproval({ approvalId: String(approval!._id), approverId: admin2Id, decision: 'APPROVED' }),
    ).rejects.toThrow('Audit DB down');
    spy.mockRestore();

    const unchangedApproval = await ApprovalModel.findById(approval!._id).lean();
    expect(unchangedApproval?.decision).toBe('PENDING');

    // 10b. Final audit outcome failure during retry preserves Transaction result and reconciles without re-executing
    const spyOutcome = jest
      .spyOn(AuditLogModel, 'create')
      .mockResolvedValueOnce({} as never) // APPROVAL_DECIDE intent
      .mockResolvedValueOnce({} as never) // APPROVAL_DECIDE outcome
      .mockResolvedValueOnce({} as never) // retry_payment_simulated intent
      .mockRejectedValueOnce(new Error('Audit outcome write failed')); // retry_payment_simulated outcome

    const partialRes = await decideApproval({
      approvalId: String(approval!._id),
      approverId: admin2Id,
      decision: 'APPROVED',
    });
    spyOutcome.mockRestore();

    expect(partialRes.workflow.status).toBe('VERIFYING');
    expect(partialRes.workflow.errorCode).toBe('AUDIT_OUTCOME_PENDING');
    expect(partialRes.workflow.steps[0].pendingAuditReconciliation).toBeTruthy();

    const txnBeforeReconcile = await TransactionModel.findOne({ transactionId: 'TXN-1047' }).lean();
    expect(txnBeforeReconcile?.status).toBe('SUCCESS');
    expect(txnBeforeReconcile?.retryCount).toBe(2); // was 1 -> 2

    const reconciled = await resumeOrReconcileWorkflow(String(plan._id), admin2Id);
    expect(reconciled.status).toBe('COMPLETED');
    expect(reconciled.steps[0].pendingAuditReconciliation).toBeNull();

    const txnAfterReconcile = await TransactionModel.findOne({ transactionId: 'TXN-1047' }).lean();
    expect(txnAfterReconcile?.retryCount).toBe(2); // NOT repeated!
  });

  it('11. Approval rejection produces FAILED (APPROVAL_REJECTED) and is irreversible; user cancel produces CANCELLED', async () => {
    const rejectPlan = await createWorkflowPlan({
      userId: supportId,
      rawPrompt: 'Retry TXN-1048',
      interpretedIntent: {
        workflowType: 'PAYMENT_RETRY',
        intentSummary: 'Retry TXN-1048',
        needsClarification: false,
        clarificationQuestion: null,
      },
      proposedSteps: [{ action: 'retry_payment_simulated', parameters: { transactionId: 'TXN-1048' } }],
    });
    await executeWorkflow(String(rejectPlan._id), supportId);
    const approval = await ApprovalModel.findOne({ workflowId: rejectPlan._id }).lean();

    const { approval: rejectedApp, workflow: rejectedWf } = await decideApproval({
      approvalId: String(approval!._id),
      approverId: admin1Id,
      decision: 'REJECTED',
      comment: 'High risk customer account',
    });

    expect(rejectedApp.decision).toBe('REJECTED');
    expect(rejectedWf.status).toBe('FAILED');
    expect(rejectedWf.errorCode).toBe('APPROVAL_REJECTED');

    // Cannot reverse a rejected approval
    await expect(
      decideApproval({ approvalId: String(approval!._id), approverId: admin2Id, decision: 'APPROVED' }),
    ).rejects.toMatchObject({ code: 'APPROVAL_ALREADY_DECIDED' });

    // User cancellation produces CANCELLED
    const cancelPlan = await createWorkflowPlan({
      userId: supportId,
      rawPrompt: 'Retry TXN-1048',
      interpretedIntent: {
        workflowType: 'PAYMENT_RETRY',
        intentSummary: 'Retry TXN-1048',
        needsClarification: false,
        clarificationQuestion: null,
      },
      proposedSteps: [{ action: 'retry_payment_simulated', parameters: { transactionId: 'TXN-1048' } }],
    });
    const supportSession = await loginAs('support@navora.dev', 'NavoraSupport#2026');
    const cancelRes = await request(app)
      .post(`/api/v1/workflows/${cancelPlan._id}/cancel`)
      .set('Cookie', [
        `navora_auth=${supportSession.authCookie}`,
        `navora_csrf=${supportSession.csrfCookie}`,
      ])
      .set('X-CSRF-Token', supportSession.csrfCookie);

    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.data.workflow.status).toBe('CANCELLED');
  });
});
