import { NextResponse } from 'next/server';
import { getAssistantAdminEmail, getAssistantSupabase } from '../../../../../../lib/hmsiAssistant';

export const runtime = 'nodejs';
function error(message: string, status = 400) { return NextResponse.json({ error: message }, { status }); }

// Operator proposals are written to Supabase by the POST route and read back here.
// Legacy Manus polling is disabled, so records still marked `running` from the old flow
// are closed with an error instead of calling the removed upstream service (which caused 502s).
export async function GET(request: Request, context: { params: Promise<{ taskId: string }> }) {
  try {
    const adminEmail = getAssistantAdminEmail(request);
    if (!adminEmail) return error('Admin authentication is required.', 401);
    const { taskId } = await context.params;
    const admin = getAssistantSupabase();
    if (!admin) return error('HMSI Assistant storage is not configured.', 503);
    const action = await admin.from('hmsi_operator_actions').select('id,manus_task_id,requested_by,action_type,status,prompt,preview,result,error_message,created_at,updated_at,expires_at,confirmed_at,executed_at').eq('manus_task_id', taskId).eq('requested_by', adminEmail).maybeSingle();
    if (action.error || !action.data) return error('Operator task not found.', 404);

    const expired = new Date(action.data.expires_at).getTime() < Date.now();
    if (expired && ['running', 'pending_confirmation'].includes(action.data.status)) {
      const message = 'This operator preview expired before confirmation.';
      await admin.from('hmsi_operator_actions').update({ status: 'error', error_message: message, updated_at: new Date().toISOString() }).eq('id', action.data.id);
      return NextResponse.json({ action: { ...action.data, status: 'error', error_message: message } });
    }
    if (action.data.status === 'running') {
      const message = 'This operator request was started by an older version and can no longer be checked. Please submit it again.';
      await admin.from('hmsi_operator_actions').update({ status: 'error', error_message: message, updated_at: new Date().toISOString() }).eq('id', action.data.id);
      return NextResponse.json({ action: { ...action.data, status: 'error', error_message: message } });
    }
    return NextResponse.json({ action: action.data });
  } catch (caught) {
    console.error('[hmsi-operator] GET task failed', caught instanceof Error ? caught.message : 'unknown');
    return error('The operator task could not be loaded.', 500);
  }
}
