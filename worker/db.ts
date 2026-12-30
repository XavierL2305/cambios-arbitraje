export interface HistoryItemBase {
  id: string;
  createdAt: string;
  flow: 'cop-to-usdt' | 'usdt-to-usd';
  note: string;
  headline: string;
  subline: string;
  profitUsd: number;
  profitCop: number | null;
  profitPercent: number;
  verdict: 'profit' | 'breakeven' | 'loss';
  copAmount?: number;
  vesAmount?: number;
  usdtAmount?: number;
  usdCashAmount?: number;
  streetRate?: number;
  deliveryRate?: number;
  refRate?: number;
  refLabel?: string;
  binanceRate?: number;
  editedAt?: string;
}

export interface HistoryItemRecord extends HistoryItemBase {
  previousSnapshot?: HistoryItemBase;
}

export interface OperationRow {
  id: string;
  owner_email: string;
  created_at: string;
  edited_at: string | null;
  flow: string;
  note: string;
  headline: string;
  subline: string;
  profit_usd: number;
  profit_cop: number | null;
  profit_percent: number;
  verdict: string;
  cop_amount: number | null;
  ves_amount: number | null;
  usdt_amount: number | null;
  usd_cash_amount: number | null;
  street_rate: number | null;
  delivery_rate: number | null;
  ref_rate: number | null;
  ref_label: string | null;
  binance_rate: number | null;
  previous_snapshot_json: string | null;
}

export interface UserSettingsRecord {
  streetCopPerVes: number;
  p2pFee: { mode: 'fixed' | 'none' | 'percent'; fixedUsdt: number; percent: number };
  bankFee: { enabled: boolean; percent: number };
  updatedAt: string;
}

interface UserSettingsRow {
  owner_email: string;
  street_cop_per_ves: number;
  p2p_fee_json: string;
  bank_fee_json: string;
  updated_at: string;
}

function toNullableNumber(val: unknown): number | null {
  return typeof val === 'number' && Number.isFinite(val) ? val : null;
}

function toOptionalNumber(val: number | null): number | undefined {
  return typeof val === 'number' && Number.isFinite(val) ? val : undefined;
}

function normalizeFlow(val: unknown): 'cop-to-usdt' | 'usdt-to-usd' {
  return val === 'usdt-to-usd' ? 'usdt-to-usd' : 'cop-to-usdt';
}

function normalizeVerdict(val: unknown): 'profit' | 'breakeven' | 'loss' {
  if (val === 'profit' || val === 'loss') return val;
  return 'breakeven';
}

function rowToItem(row: OperationRow): HistoryItemRecord {
  let previousSnapshot: HistoryItemBase | undefined;
  if (row.previous_snapshot_json) {
    try {
      previousSnapshot = JSON.parse(row.previous_snapshot_json) as HistoryItemBase;
    } catch {
      previousSnapshot = undefined;
    }
  }

  return {
    id: row.id,
    createdAt: row.created_at,
    editedAt: row.edited_at ?? undefined,
    flow: normalizeFlow(row.flow),
    note: row.note ?? '',
    headline: row.headline,
    subline: row.subline,
    profitUsd: row.profit_usd,
    profitCop: row.profit_cop,
    profitPercent: row.profit_percent,
    verdict: normalizeVerdict(row.verdict),
    copAmount: toOptionalNumber(row.cop_amount),
    vesAmount: toOptionalNumber(row.ves_amount),
    usdtAmount: toOptionalNumber(row.usdt_amount),
    usdCashAmount: toOptionalNumber(row.usd_cash_amount),
    streetRate: toOptionalNumber(row.street_rate),
    deliveryRate: toOptionalNumber(row.delivery_rate),
    refRate: toOptionalNumber(row.ref_rate),
    refLabel: row.ref_label ?? undefined,
    binanceRate: toOptionalNumber(row.binance_rate),
    previousSnapshot,
  };
}

function toSnapshot(item: HistoryItemRecord): HistoryItemBase {
  const { previousSnapshot: _ignored, ...rest } = item;
  return rest;
}

export async function listOperations(db: D1Database, ownerEmail: string): Promise<HistoryItemRecord[]> {
  const { results } = await db
    .prepare(
      `SELECT id, owner_email, created_at, edited_at, flow, note, headline, subline,
              profit_usd, profit_cop, profit_percent, verdict,
              cop_amount, ves_amount, usdt_amount, usd_cash_amount,
              street_rate, delivery_rate, ref_rate, ref_label, binance_rate,
              previous_snapshot_json
       FROM operations
       WHERE owner_email = ?
       ORDER BY created_at DESC
       LIMIT 200`,
    )
    .bind(ownerEmail)
    .all<OperationRow>();

  return results.map(rowToItem);
}

export async function insertOperation(
  db: D1Database,
  ownerEmail: string,
  item: HistoryItemRecord,
): Promise<HistoryItemRecord> {
  const previousJson = item.previousSnapshot ? JSON.stringify(item.previousSnapshot) : null;

  await db
    .prepare(
      `INSERT INTO operations (
         id, owner_email, created_at, edited_at, flow, note, headline, subline,
         profit_usd, profit_cop, profit_percent, verdict,
         cop_amount, ves_amount, usdt_amount, usd_cash_amount,
         street_rate, delivery_rate, ref_rate, ref_label, binance_rate,
         previous_snapshot_json
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      item.id,
      ownerEmail,
      item.createdAt,
      item.editedAt ?? null,
      normalizeFlow(item.flow),
      item.note ?? '',
      item.headline,
      item.subline,
      item.profitUsd,
      toNullableNumber(item.profitCop),
      item.profitPercent,
      normalizeVerdict(item.verdict),
      toNullableNumber(item.copAmount),
      toNullableNumber(item.vesAmount),
      toNullableNumber(item.usdtAmount),
      toNullableNumber(item.usdCashAmount),
      toNullableNumber(item.streetRate),
      toNullableNumber(item.deliveryRate),
      toNullableNumber(item.refRate),
      item.refLabel ?? null,
      toNullableNumber(item.binanceRate),
      previousJson,
    )
    .run();

  return item;
}

export async function importOperations(
  db: D1Database,
  ownerEmail: string,
  items: HistoryItemRecord[],
): Promise<{ importedCount: number; items: HistoryItemRecord[] }> {
  const limited = items.slice(0, 200).filter((it) => typeof it.id === 'string' && it.id.length > 0);
  if (limited.length > 0) {
    const stmt = db.prepare(
      `INSERT OR IGNORE INTO operations (
         id, owner_email, created_at, edited_at, flow, note, headline, subline,
         profit_usd, profit_cop, profit_percent, verdict,
         cop_amount, ves_amount, usdt_amount, usd_cash_amount,
         street_rate, delivery_rate, ref_rate, ref_label, binance_rate,
         previous_snapshot_json
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );

    const batchStmts = limited.map((item) =>
      stmt.bind(
        item.id,
        ownerEmail,
        typeof item.createdAt === 'string' && item.createdAt ? item.createdAt : new Date().toISOString(),
        item.editedAt ?? null,
        normalizeFlow(item.flow),
        typeof item.note === 'string' ? item.note : '',
        String(item.headline ?? ''),
        String(item.subline ?? ''),
        Number.isFinite(item.profitUsd) ? item.profitUsd : 0,
        toNullableNumber(item.profitCop),
        Number.isFinite(item.profitPercent) ? item.profitPercent : 0,
        normalizeVerdict(item.verdict),
        toNullableNumber(item.copAmount),
        toNullableNumber(item.vesAmount),
        toNullableNumber(item.usdtAmount),
        toNullableNumber(item.usdCashAmount),
        toNullableNumber(item.streetRate),
        toNullableNumber(item.deliveryRate),
        toNullableNumber(item.refRate),
        item.refLabel ?? null,
        toNullableNumber(item.binanceRate),
        item.previousSnapshot ? JSON.stringify(item.previousSnapshot) : null,
      ),
    );

    const batchResults = await db.batch(batchStmts);
    const importedCount = batchResults.reduce((acc, r) => acc + (r.meta?.changes ?? 0), 0);
    const freshItems = await listOperations(db, ownerEmail);
    return { importedCount, items: freshItems };
  }

  return { importedCount: 0, items: await listOperations(db, ownerEmail) };
}

export async function updateOperation(
  db: D1Database,
  ownerEmail: string,
  id: string,
  updatedFields: Omit<HistoryItemBase, 'id' | 'createdAt' | 'editedAt'>,
): Promise<HistoryItemRecord | null> {
  const existingRow = await db
    .prepare(
      `SELECT id, owner_email, created_at, edited_at, flow, note, headline, subline,
              profit_usd, profit_cop, profit_percent, verdict,
              cop_amount, ves_amount, usdt_amount, usd_cash_amount,
              street_rate, delivery_rate, ref_rate, ref_label, binance_rate,
              previous_snapshot_json
       FROM operations
       WHERE id = ? AND owner_email = ?`,
    )
    .bind(id, ownerEmail)
    .first<OperationRow>();

  if (!existingRow) return null;

  const currentItem = rowToItem(existingRow);
  const snapshot = toSnapshot(currentItem);
  const editedAt = new Date().toISOString();

  await db
    .prepare(
      `UPDATE operations
       SET edited_at = ?, flow = ?, note = ?, headline = ?, subline = ?,
           profit_usd = ?, profit_cop = ?, profit_percent = ?, verdict = ?,
           cop_amount = ?, ves_amount = ?, usdt_amount = ?, usd_cash_amount = ?,
           street_rate = ?, delivery_rate = ?, ref_rate = ?, ref_label = ?, binance_rate = ?,
           previous_snapshot_json = ?
       WHERE id = ? AND owner_email = ?`,
    )
    .bind(
      editedAt,
      normalizeFlow(updatedFields.flow),
      updatedFields.note ?? '',
      updatedFields.headline,
      updatedFields.subline,
      updatedFields.profitUsd,
      toNullableNumber(updatedFields.profitCop),
      updatedFields.profitPercent,
      normalizeVerdict(updatedFields.verdict),
      toNullableNumber(updatedFields.copAmount),
      toNullableNumber(updatedFields.vesAmount),
      toNullableNumber(updatedFields.usdtAmount),
      toNullableNumber(updatedFields.usdCashAmount),
      toNullableNumber(updatedFields.streetRate),
      toNullableNumber(updatedFields.deliveryRate),
      toNullableNumber(updatedFields.refRate),
      updatedFields.refLabel ?? null,
      toNullableNumber(updatedFields.binanceRate),
      JSON.stringify(snapshot),
      id,
      ownerEmail,
    )
    .run();

  return {
    ...updatedFields,
    id: currentItem.id,
    createdAt: currentItem.createdAt,
    editedAt,
    previousSnapshot: snapshot,
  };
}

export async function revertOperation(
  db: D1Database,
  ownerEmail: string,
  id: string,
): Promise<HistoryItemRecord | null> {
  const existingRow = await db
    .prepare(
      `SELECT id, owner_email, created_at, edited_at, flow, note, headline, subline,
              profit_usd, profit_cop, profit_percent, verdict,
              cop_amount, ves_amount, usdt_amount, usd_cash_amount,
              street_rate, delivery_rate, ref_rate, ref_label, binance_rate,
              previous_snapshot_json
       FROM operations
       WHERE id = ? AND owner_email = ?`,
    )
    .bind(id, ownerEmail)
    .first<OperationRow>();

  if (!existingRow || !existingRow.previous_snapshot_json) return null;

  const snap = JSON.parse(existingRow.previous_snapshot_json) as HistoryItemBase;

  await db
    .prepare(
      `UPDATE operations
       SET edited_at = ?, flow = ?, note = ?, headline = ?, subline = ?,
           profit_usd = ?, profit_cop = ?, profit_percent = ?, verdict = ?,
           cop_amount = ?, ves_amount = ?, usdt_amount = ?, usd_cash_amount = ?,
           street_rate = ?, delivery_rate = ?, ref_rate = ?, ref_label = ?, binance_rate = ?,
           previous_snapshot_json = NULL
       WHERE id = ? AND owner_email = ?`,
    )
    .bind(
      snap.editedAt ?? null,
      normalizeFlow(snap.flow),
      snap.note ?? '',
      snap.headline,
      snap.subline,
      snap.profitUsd,
      toNullableNumber(snap.profitCop),
      snap.profitPercent,
      normalizeVerdict(snap.verdict),
      toNullableNumber(snap.copAmount),
      toNullableNumber(snap.vesAmount),
      toNullableNumber(snap.usdtAmount),
      toNullableNumber(snap.usdCashAmount),
      toNullableNumber(snap.streetRate),
      toNullableNumber(snap.deliveryRate),
      toNullableNumber(snap.refRate),
      snap.refLabel ?? null,
      toNullableNumber(snap.binanceRate),
      id,
      ownerEmail,
    )
    .run();

  return {
    ...snap,
    id: existingRow.id,
    createdAt: existingRow.created_at,
  };
}

export async function deleteOperation(db: D1Database, ownerEmail: string, id: string): Promise<boolean> {
  const res = await db
    .prepare(`DELETE FROM operations WHERE id = ? AND owner_email = ?`)
    .bind(id, ownerEmail)
    .run();
  return (res.meta?.changes ?? 0) > 0;
}

export async function clearOperations(db: D1Database, ownerEmail: string): Promise<void> {
  await db.prepare(`DELETE FROM operations WHERE owner_email = ?`).bind(ownerEmail).run();
}

export async function getSettings(
  db: D1Database,
  ownerEmail: string,
): Promise<UserSettingsRecord | null> {
  const row = await db
    .prepare(
      `SELECT owner_email, street_cop_per_ves, p2p_fee_json, bank_fee_json, updated_at
       FROM user_settings
       WHERE owner_email = ?`,
    )
    .bind(ownerEmail)
    .first<UserSettingsRow>();

  if (!row) return null;

  try {
    const p2pFee = JSON.parse(row.p2p_fee_json) as UserSettingsRecord['p2pFee'];
    const bankFee = JSON.parse(row.bank_fee_json) as UserSettingsRecord['bankFee'];
    return {
      streetCopPerVes: row.street_cop_per_ves,
      p2pFee,
      bankFee,
      updatedAt: row.updated_at,
    };
  } catch {
    return null;
  }
}

export async function saveSettings(
  db: D1Database,
  ownerEmail: string,
  input: Omit<UserSettingsRecord, 'updatedAt'>,
): Promise<UserSettingsRecord> {
  const updatedAt = new Date().toISOString();
  await db
    .prepare(
      `INSERT INTO user_settings (owner_email, street_cop_per_ves, p2p_fee_json, bank_fee_json, updated_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(owner_email) DO UPDATE SET
         street_cop_per_ves = excluded.street_cop_per_ves,
         p2p_fee_json = excluded.p2p_fee_json,
         bank_fee_json = excluded.bank_fee_json,
         updated_at = excluded.updated_at`,
    )
    .bind(
      ownerEmail,
      input.streetCopPerVes,
      JSON.stringify(input.p2pFee),
      JSON.stringify(input.bankFee),
      updatedAt,
    )
    .run();

  return { ...input, updatedAt };
}
