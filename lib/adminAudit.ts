import type { SupabaseClient } from '@supabase/supabase-js';

export type AdminAuditEntity =
  | 'opportunity'
  | 'opportunity_application'
  | 'volunteer_application'
  | 'sponsorship_request';

export type AdminAuditAction =
  | 'created'
  | 'approved'
  | 'rejected'
  | 'status_changed'
  | 'activated'
  | 'expired'
  | 'deleted';

const RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

export function isMissingColumnError(error: { code?: string; message?: string } | null | undefined) {
  if (!error) return false;
  return error.code === '42703' || error.code === 'PGRST204';
}

export async function recordAdminAction(
  admin: SupabaseClient,
  input: {
    actorEmail: string;
    entityType: AdminAuditEntity;
    entityId: string;
    action: AdminAuditAction;
    previousStatus?: string | null;
    nextStatus?: string | null;
    note?: string | null;
    metadata?: Record<string, unknown> | null;
  },
) {
  try {
    const { error } = await admin.from('admin_action_events').insert({
      actor_email: input.actorEmail,
      entity_type: input.entityType,
      entity_id: input.entityId,
      action: input.action,
      previous_status: input.previousStatus ?? null,
      next_status: input.nextStatus ?? null,
      note: input.note ? input.note.slice(0, 1000) : null,
      metadata: input.metadata ?? null,
    });
    if (error && error.code !== '42P01') {
      console.warn('[Admin audit] Event was not recorded:', error.code || 'unknown');
    }
  } catch {
    console.warn('[Admin audit] Event recording failed.');
  }
}

/** Returns false when a rejected record has no saved archive copy, in which case it must not be deleted. */
export async function archiveRejectedBeforeDelete(
  admin: SupabaseClient,
  sourceTable: 'opportunity_applications' | 'volunteer_applications',
  record: Record<string, unknown> & { id: string; status?: string },
): Promise<boolean> {
  if (record.status !== 'rejected') return true;
  try {
    const now = new Date();
    const { error } = await admin.from('archived_applications').upsert(
      {
        source_table: sourceTable,
        source_id: record.id,
        status_at_archive: 'rejected',
        snapshot: record,
        archived_at: now.toISOString(),
        purge_after: new Date(now.getTime() + RETENTION_MS).toISOString(),
      },
      { onConflict: 'source_table,source_id' },
    );
    if (!error) return true;
    console.error('[Admin retention] Rejected archive snapshot failed:', error.code || 'unknown');
  } catch {
    console.error('[Admin retention] Rejected archive snapshot threw.');
  }
  return false;
}
