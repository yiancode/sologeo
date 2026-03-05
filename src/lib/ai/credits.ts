import { and, asc, eq, gt, isNull, or } from "drizzle-orm";
import { nanoid } from "nanoid";
import { db } from "@/db";
import { creditAccount, creditBatch, creditTransaction } from "@/db/schema/credits";

/**
 * Deduct credits from a user's account using FIFO batch ordering.
 * Batches are consumed in order of (expiresAt ASC, createdAt ASC).
 * Earlier-expiring credits are consumed first.
 *
 * @throws Error if insufficient credits
 */
export async function deductCredits(
  userId: string,
  amount: number,
  description: string
): Promise<void> {
  if (amount <= 0) return;

  await db.transaction(async (tx) => {
    // 1. Check current balance
    const [account] = await tx.select().from(creditAccount).where(eq(creditAccount.userId, userId));

    if (!account || account.balance < amount) {
      throw new Error(`Insufficient credits: balance ${account?.balance ?? 0}, required ${amount}`);
    }

    // 2. FIFO: Get batches ordered by (expiresAt ASC NULLS LAST, createdAt ASC)
    const batches = await tx
      .select()
      .from(creditBatch)
      .where(
        and(
          eq(creditBatch.userId, userId),
          gt(creditBatch.remaining, 0),
          or(isNull(creditBatch.expiresAt), gt(creditBatch.expiresAt, new Date()))
        )
      )
      .orderBy(asc(creditBatch.expiresAt), asc(creditBatch.createdAt));

    // 3. Consume batches
    let remaining = amount;
    for (const batch of batches) {
      if (remaining <= 0) break;

      const deduct = Math.min(batch.remaining, remaining);
      remaining -= deduct;

      await tx
        .update(creditBatch)
        .set({ remaining: batch.remaining - deduct })
        .where(eq(creditBatch.id, batch.id));
    }

    if (remaining > 0) {
      throw new Error("Insufficient credits in batches (data inconsistency)");
    }

    // 4. Update account balance
    const newBalance = account.balance - amount;
    await tx
      .update(creditAccount)
      .set({
        balance: newBalance,
        lifetimeSpent: account.lifetimeSpent + amount,
        updatedAt: new Date(),
      })
      .where(eq(creditAccount.userId, userId));

    // 5. Record transaction
    await tx.insert(creditTransaction).values({
      id: nanoid(),
      userId,
      type: "ai_usage",
      amount: -amount,
      balance: newBalance,
      description,
    });
  });
}

/**
 * Add credits to a user's account.
 * Creates a new credit batch.
 */
export async function addCredits(
  userId: string,
  amount: number,
  source: "purchase" | "subscription_grant" | "register_gift" | "admin_adjust",
  description: string,
  expiryDays?: number
): Promise<void> {
  if (amount <= 0) return;

  await db.transaction(async (tx) => {
    const expiresAt = expiryDays ? new Date(Date.now() + expiryDays * 24 * 60 * 60 * 1000) : null;

    const batchId = nanoid();

    // Create batch
    await tx.insert(creditBatch).values({
      id: batchId,
      userId,
      originalAmount: amount,
      remaining: amount,
      source,
      expiresAt,
    });

    // Update or create account
    const [existing] = await tx
      .select()
      .from(creditAccount)
      .where(eq(creditAccount.userId, userId));

    if (existing) {
      const newBalance = existing.balance + amount;
      await tx
        .update(creditAccount)
        .set({
          balance: newBalance,
          lifetimeEarned: existing.lifetimeEarned + amount,
          updatedAt: new Date(),
        })
        .where(eq(creditAccount.userId, userId));

      await tx.insert(creditTransaction).values({
        id: nanoid(),
        userId,
        type:
          source === "purchase"
            ? "purchase"
            : source === "subscription_grant"
              ? "subscription_grant"
              : source === "admin_adjust"
                ? "admin_adjust"
                : "register_gift",
        amount,
        balance: newBalance,
        batchId,
        description,
      });
    } else {
      await tx.insert(creditAccount).values({
        id: nanoid(),
        userId,
        balance: amount,
        lifetimeEarned: amount,
        lifetimeSpent: 0,
      });

      await tx.insert(creditTransaction).values({
        id: nanoid(),
        userId,
        type: source,
        amount,
        balance: amount,
        batchId,
        description,
      });
    }
  });
}

/**
 * Get user's current credit balance.
 */
export async function getBalance(userId: string): Promise<number> {
  const [account] = await db
    .select({ balance: creditAccount.balance })
    .from(creditAccount)
    .where(eq(creditAccount.userId, userId));

  return account?.balance ?? 0;
}
