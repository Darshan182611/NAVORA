import { connectDatabase, disconnectDatabase, getDatabaseStatus } from '../config/db';
import { ApprovalModel } from '../models/Approval.model';
import { AuditLogModel } from '../models/AuditLog.model';
import { ProductModel } from '../models/Product.model';
import { TransactionModel } from '../models/Transaction.model';
import { UserModel } from '../models/User.model';
import { WorkflowRunModel } from '../models/WorkflowRun.model';
import { SEED_PRODUCTS } from './data/products.seed';
import { buildSeedTransactions } from './data/transactions.seed';
import { SEED_USERS } from './data/users.seed';
import { hashPasswordScrypt } from './seedUtils';

export interface SeedSummary {
  users: number;
  products: number;
  transactions: number;
}

export async function syncAllIndexes(): Promise<void> {
  await Promise.all([
    UserModel.syncIndexes(),
    ProductModel.syncIndexes(),
    TransactionModel.syncIndexes(),
    WorkflowRunModel.syncIndexes(),
    ApprovalModel.syncIndexes(),
    AuditLogModel.syncIndexes(),
  ]);
}

export async function runSeed(): Promise<SeedSummary> {
  await syncAllIndexes();

  for (const user of SEED_USERS) {
    await UserModel.updateOne(
      { email: user.email.toLowerCase() },
      {
        $setOnInsert: {
          name: user.name,
          email: user.email.toLowerCase(),
          passwordHash: hashPasswordScrypt(user.plainPassword),
          role: user.role,
          status: user.status,
        },
      },
      { upsert: true },
    );
  }

  for (const product of SEED_PRODUCTS) {
    await ProductModel.updateOne(
      { sku: product.sku },
      {
        $set: {
          name: product.name,
          brand: product.brand,
          category: product.category,
          price: product.price,
          currency: product.currency,
          specifications: product.specifications,
        },
        $setOnInsert: {
          sku: product.sku,
        },
      },
      { upsert: true },
    );
  }

  const transactions = buildSeedTransactions();
  for (const txn of transactions) {
    await TransactionModel.updateOne(
      { transactionId: txn.transactionId },
      {
        $setOnInsert: {
          transactionId: txn.transactionId,
          amount: txn.amount,
          currency: txn.currency,
          status: txn.status,
          failureCode: txn.failureCode,
          failureReason: txn.failureReason,
          retryCount: txn.retryCount,
          lastAttemptOutcome: null,
          simulatedRetryOutcome: txn.simulatedRetryOutcome,
          processedOperationKeys: [],
          lastAttempt: null,
          createdAt: txn.createdAt,
        },
      },
      { upsert: true },
    );
  }

  const [usersCount, productsCount, transactionsCount] = await Promise.all([
    UserModel.countDocuments(),
    ProductModel.countDocuments(),
    TransactionModel.countDocuments(),
  ]);

  return {
    users: usersCount,
    products: productsCount,
    transactions: transactionsCount,
  };
}

async function main() {
  await connectDatabase();

  if (getDatabaseStatus() !== 'connected') {
    console.error('[seed] Cannot run seed: MongoDB is not connected.');
    process.exit(1);
  }

  try {
    const summary = await runSeed();
    console.log('[seed] Idempotent seed completed:', summary);
  } finally {
    await disconnectDatabase();
  }
}

if (require.main === module) {
  void main().catch((err) => {
    console.error('[seed] Failed:', err);
    process.exit(1);
  });
}
