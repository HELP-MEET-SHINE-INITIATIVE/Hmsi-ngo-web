import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { getAdminEmailFromCookie } from '../../../../../lib/adminSession';
import { hasSameOrigin } from '../../../../../lib/editorialAdmin';
import { getSupabaseAdmin, getSupabaseStorageBucket } from '../../../../../lib/supabaseAdmin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const EVIDENCE = 'hmsi-private-help-evidence';
const CATEGORIES = new Set(['medical', 'education', 'housing', 'emergency']);

export async function POST(request: Request) {
  const email = getAdminEmailFromCookie(request.headers.get('cookie'));
  if (!email) return NextResponse.json({ error: 'Admin authentication required.' }, { status: 401 });
  if (!hasSameOrigin(request)) return NextResponse.json({ error: 'This request could not be accepted.' }, { status: 403 });
  const admin = getSupabaseAdmin();
  if (!admin) return NextResponse.json({ error: 'Supabase is not configured.' }, { status: 503 });
  const body = await request.json().catch(() => ({}));
  const requestId = typeof body.requestId === 'string' ? body.requestId : '';
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  const description = typeof body.description === 'string' ? body.description.trim() : '';
  const category = typeof body.category === 'string' ? body.category.trim() : '';
  const targetAmount = Number(body.targetAmount);
  if (!/^[0-9a-f-]{36}$/i.test(requestId) || title.length < 3 || title.length > 160 || description.length < 20 || description.length > 10000 || !CATEGORIES.has(category) || !Number.isFinite(targetAmount) || targetAmount <= 0) return NextResponse.json({ error: 'Add a valid request, public-safe title and description, category, and target amount.' }, { status: 400 });

  const loaded = await admin.from('private_help_requests').select('id,public_image_path,public_photo_consent,public_media_status,linked_fundraiser_id').eq('id', requestId).maybeSingle();
  if (loaded.error) return NextResponse.json({ error: 'The private request could not be loaded.' }, { status: 503 });
  const item = loaded.data;
  if (!item) return NextResponse.json({ error: 'Private request not found.' }, { status: 404 });
  if (!item.public_image_path || !item.public_photo_consent || item.public_media_status !== 'approved_for_campaign') return NextResponse.json({ error: 'A separately consented public photo must first be approved by HMSI.' }, { status: 409 });
  if (item.linked_fundraiser_id) return NextResponse.json({ error: 'A campaign draft is already linked to this request.' }, { status: 409 });

  const privateStorage = admin.storage.from(EVIDENCE);
  const downloaded = await privateStorage.download(item.public_image_path);
  if (downloaded.error || !downloaded.data) return NextResponse.json({ error: 'The approved candidate photo could not be retrieved.' }, { status: 503 });
  const extension = item.public_image_path.split('.').pop()?.toLowerCase() || 'jpg';
  const contentType = extension === 'png' ? 'image/png' : extension === 'webp' ? 'image/webp' : 'image/jpeg';
  const campaignId = randomUUID();
  const imagePath = `campaign-drafts/${campaignId}.${extension}`;
  const draftUpload = await privateStorage.upload(imagePath, downloaded.data, { contentType, cacheControl: '0', upsert: false });
  if (draftUpload.error) return NextResponse.json({ error: 'The private campaign draft image could not be prepared.' }, { status: 503 });
  const inserted = await admin.from('fundraisers').insert({ id: campaignId, title, description, category, target_amount: targetAmount, raised_amount: 0, image_url: '/images/outreach-1.png', image_path: null, status: 'pending' }).select('id,title,status').single();
  if (inserted.error || !inserted.data) {
    await privateStorage.remove([imagePath]);
    return NextResponse.json({ error: 'The campaign draft could not be saved.' }, { status: 503 });
  }
  const linked = await admin.from('private_help_requests').update({ linked_fundraiser_id: campaignId, public_media_status: 'draft_created', campaign_draft_created_by: email, campaign_draft_created_at: new Date().toISOString() }).eq('id', requestId).is('linked_fundraiser_id', null).eq('public_media_status', 'approved_for_campaign').select('id').maybeSingle();
  if (linked.error || !linked.data) {
    await admin.from('fundraisers').delete().eq('id', campaignId);
    await privateStorage.remove([imagePath]);
    return NextResponse.json({ error: 'The request changed while creating the draft. No campaign draft was retained.' }, { status: 409 });
  }
  return NextResponse.json({ campaign: inserted.data, message: 'Private campaign draft created. It is not visible to donors; complete the separate publication approval step when ready.' }, { status: 201, headers: { 'Cache-Control': 'no-store' } });
}

export async function PATCH(request: Request) {
  const email = getAdminEmailFromCookie(request.headers.get('cookie'));
  if (!email) return NextResponse.json({ error: 'Admin authentication required.' }, { status: 401 });
  if (!hasSameOrigin(request)) return NextResponse.json({ error: 'This request could not be accepted.' }, { status: 403 });
  const admin = getSupabaseAdmin();
  if (!admin) return NextResponse.json({ error: 'Supabase is not configured.' }, { status: 503 });
  const body = await request.json().catch(() => ({}));
  const requestId = typeof body.requestId === 'string' ? body.requestId : '';
  if (!/^[0-9a-f-]{36}$/i.test(requestId)) return NextResponse.json({ error: 'Choose a valid request.' }, { status: 400 });
  const loaded = await admin.from('private_help_requests').select('id,public_image_path,linked_fundraiser_id,public_media_status,campaign_draft_created_by').eq('id', requestId).maybeSingle();
  if (loaded.error) return NextResponse.json({ error: 'Campaign review could not be loaded.' }, { status: 503 });
  const item = loaded.data;
  if (!item || !item.linked_fundraiser_id || item.public_media_status !== 'draft_created') return NextResponse.json({ error: 'No unpublished campaign draft is awaiting review.' }, { status: 409 });
  const fundraiser = await admin.from('fundraisers').select('id,title,status').eq('id', item.linked_fundraiser_id).maybeSingle();
  if (fundraiser.error || !fundraiser.data) return NextResponse.json({ error: 'The campaign draft could not be loaded.' }, { status: 503 });
  if (fundraiser.data.status !== 'pending') return NextResponse.json({ error: 'The campaign is not a pending draft. Reload and review its status.' }, { status: 409 });
  const privateStorage = admin.storage.from(EVIDENCE);
  const sourceExtension = item.public_image_path?.split('.').pop()?.toLowerCase() || 'jpg';
  const draftPath = `campaign-drafts/${item.linked_fundraiser_id}.${sourceExtension}`;
  const draftImage = await privateStorage.download(draftPath);
  if (draftImage.error || !draftImage.data) return NextResponse.json({ error: 'The private draft photo is unavailable.' }, { status: 503 });
  const publicStorage = admin.storage.from(getSupabaseStorageBucket());
  const imagePath = `publisher-images/help-campaign-${item.linked_fundraiser_id}.${sourceExtension}`;
  const contentType = sourceExtension === 'png' ? 'image/png' : sourceExtension === 'webp' ? 'image/webp' : 'image/jpeg';
  const publicUpload = await publicStorage.upload(imagePath, draftImage.data, { contentType, cacheControl: '3600', upsert: false });
  if (publicUpload.error) return NextResponse.json({ error: 'The reviewed campaign photo could not be published.' }, { status: 503 });
  const { data: publicUrl } = publicStorage.getPublicUrl(imagePath);
  const activated = await admin.from('fundraisers').update({ status: 'active', image_url: publicUrl.publicUrl, image_path: imagePath }).eq('id', item.linked_fundraiser_id).eq('status', 'pending').select('id,title,status').maybeSingle();
  if (activated.error || !activated.data) {
    await publicStorage.remove([imagePath]);
    return NextResponse.json({ error: 'Campaign publication could not be approved; the draft remains unpublished.' }, { status: activated.error ? 503 : 409 });
  }
  const now = new Date().toISOString();
  const recorded = await admin.from('private_help_requests').update({ public_media_status: 'published', campaign_published_by: email, campaign_published_at: now }).eq('id', requestId).eq('public_media_status', 'draft_created').select('id').maybeSingle();
  if (recorded.error || !recorded.data) {
    await admin.from('fundraisers').update({ status: 'pending', image_url: '/images/outreach-1.png', image_path: null }).eq('id', item.linked_fundraiser_id).eq('status', 'active');
    await publicStorage.remove([imagePath]);
    return NextResponse.json({ error: 'Publication review could not be recorded; campaign was returned to draft.' }, { status: 503 });
  }
  return NextResponse.json({ campaign: activated.data, message: 'Campaign published after separate administrator approval.' }, { headers: { 'Cache-Control': 'no-store' } });
}
