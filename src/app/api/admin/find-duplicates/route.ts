import { NextRequest, NextResponse } from "next/server";
import { checkAdminAccess } from "@/lib/auth/admin-check";
import { createDrizzleConnection } from "@/db/drizzle/connection";
import { sql } from "drizzle-orm";

export async function GET(request: NextRequest) {
  const adminCheck = await checkAdminAccess();
  if (!adminCheck.isAdmin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const name = searchParams.get("name") || "ingrid";

  const db = createDrizzleConnection();

  const users = await db.execute(sql`
    SELECT
      au.id as user_id,
      au.email,
      p.full_name,
      (SELECT json_agg(json_build_object(
        'account_id', a.id,
        'account_number', a.account_number,
        'capital', a.capital,
        'transaction_date', a.transaction_date,
        'end_date', a.end_date,
        'status', a.status,
        'is_rollover', a.is_rollover,
        'parent_account_id', a.parent_account_id,
        'has_fix_rate', EXISTS(SELECT 1 FROM fix_rate_accounts fr WHERE fr.account_id = a.id),
        'has_floating_rate', EXISTS(SELECT 1 FROM floating_rate_accounts fl WHERE fl.account_id = a.id),
        'has_installment', EXISTS(SELECT 1 FROM installment_accounts ia WHERE ia.account_id = a.id),
        'fix_rate_detail', (SELECT json_build_object('annual_rate', fr.annual_rate, 'admin_fee', fr.admin_fee) FROM fix_rate_accounts fr WHERE fr.account_id = a.id),
        'floating_rate_detail', (SELECT json_build_object('admin_fee', fl.admin_fee) FROM floating_rate_accounts fl WHERE fl.account_id = a.id),
        'mutations_count', (SELECT count(*) FROM mutations m WHERE m.account_id = a.id)
      ) ORDER BY a.account_number)
      FROM accounts a WHERE a.user_id = au.id) as accounts
    FROM auth.users au
    JOIN profiles p ON p.id = au.id
    WHERE p.full_name ILIKE ${'%' + name + '%'} OR au.email ILIKE ${'%' + name + '%'}
    ORDER BY au.email
  `);

  return NextResponse.json({ query: name, users });
}

export async function POST(request: NextRequest) {
  const adminCheck = await checkAdminAccess();
  if (!adminCheck.isAdmin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();
  const { action, source_user_id, target_user_id, account_ids } = body;

  if (!action || !source_user_id) {
    return NextResponse.json({ error: "action, source_user_id required" }, { status: 400 });
  }

  const db = createDrizzleConnection();

  if (action === "reassign" && target_user_id && account_ids?.length) {
    const result = await db.execute(sql`
      UPDATE accounts
      SET user_id = ${target_user_id}, updated_at = NOW()
      WHERE id = ANY(${account_ids}::int[]) AND user_id = ${source_user_id}
      RETURNING id, account_number
    `);
    return NextResponse.json({ action: "reassigned", affected: result });
  }

  if (action === "delete_accounts" && account_ids?.length) {
    const mutDel = await db.execute(sql`DELETE FROM mutations WHERE account_id = ANY(${account_ids}::int[])`);
    const frDel = await db.execute(sql`DELETE FROM fix_rate_accounts WHERE account_id = ANY(${account_ids}::int[])`);
    const flDel = await db.execute(sql`DELETE FROM floating_rate_accounts WHERE account_id = ANY(${account_ids}::int[])`);
    const iaDel = await db.execute(sql`DELETE FROM installment_accounts WHERE account_id = ANY(${account_ids}::int[])`);
    const accDel = await db.execute(sql`
      DELETE FROM accounts WHERE id = ANY(${account_ids}::int[]) AND user_id = ${source_user_id}
      RETURNING id, account_number
    `);
    return NextResponse.json({ action: "deleted", deleted_accounts: accDel });
  }

  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}
