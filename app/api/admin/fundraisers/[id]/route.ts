import { NextResponse } from 'next/server';
import { getAdminEmailFromCookie } from '../../../../../lib/adminSession';
import { hasSameOrigin } from '../../../../../lib/editorialAdmin';
import { getSupabaseAdmin, getSupabaseStorageBucket } from '../../../../../lib/supabaseAdmin';
import { sendFundraiserApproved } from '../../../../../lib/fundraiserNotifications';
import { isUuid } from '../../../../../lib/volunteerAssignments';

export const runtime = 'nodejs';

const ALLOWED_STATUSES = new Set(['active', 'pending', 'archived', 'rejected', 'completed']);
const ALLOWED_CATEGORIES = new Set(['medical', 'education', 'housing', 'emergency', 'community']);
const ALLOWED_CAMPAIGN_TYPES = new Set(['organisation', 'programme']);

type RouteContext = { params: Promise<{ id: string }> };

async function getExistingFundraiser(admin: NonNullable<ReturnType<typeof getSupabaseAdmin>>, id: string) {
  const { data, error } = await admin
    .from('fundraisers')
    .select('id,image_path,image_url,raised_amount')
    .eq('id', id)
    .maybeSingle();
  if (error) throw error;
  return data;
}

async function permanentlyDeleteFundraiser(admin: NonNullable<ReturnType<typeof getSupabaseAdmin>>, id: string) {
  const existing = await getExistingFundraiser(admin, id);
  if (!existing) return false;

  if (Number(existing.raised_amount || 0) > 0) throw new Error('FUNDS_RECORDED');

  const { data: donationReferences, error: donationError } = await admin
    .from('donations')
    .select('id')
    .eq('fundraiser_id', id)
    .limit(1);
  if (donationError) throw donationError;
  if (donationReferences && donationReferences.length > 0) throw new Error('PAYMENT_HISTORY_RETAINED');

  if (existing.image_path) {
    if (!existing.image_path.startsWith('publisher-images/')) throw new Error('MEDIA_OWNERSHIP_UNVERIFIED');
    const { error: storageError } = await admin.storage
      .from(getSupabaseStorageBucket())
      .remove([existing.image_path]);
    if (storageError) throw storageError;
  }

  const { data: deleted, error: deleteError } = await admin
    .from('fundraisers')
    .delete()
    .eq('id', id)
    .select('id')
    .maybeSingle();
  if (deleteError) throw deleteError;
  return Boolean(deleted);
}

export async function PATCH(request: Request, { params }: RouteContext) {
  if (!getAdminEmailFromCookie(request.headers.get('cookie'))) {
    return NextResponse.json({ error: 'Admin authentication required.' }, { status: 401 });
  }
  if (!hasSameOrigin(request)) return NextResponse.json({ error: 'Cross-site fundraiser updates are not allowed.' }, { status: 403 });

  const admin = getSupabaseAdmin();
  if (!admin) return NextResponse.json({ error: 'Supabase is not configured on the server.' }, { status: 503 });

  try {
    const { id } = await params;
    if (!isUuid(id)) return NextResponse.json({ error: 'A valid fundraiser ID is required.' }, { status: 400 });
    const body = await request.json().catch(() => ({}));
    const existingForNotification = body.status === 'active' ? await admin.from('fundraisers').select('id,title,target_amount,status,contact_email').eq('id', id).maybeSingle() : null;
    const status = body.status === undefined ? undefined : String(body.status).toLowerCase();

    if (status && !ALLOWED_STATUSES.has(status)) {
      return NextResponse.json({ error: 'Invalid fundraiser status.' }, { status: 400 });
    }

    if (status === 'rejected') {
      const deleted = await permanentlyDeleteFundraiser(admin, id);
      if (!deleted) return NextResponse.json({ error: 'Fundraiser record was not found.' }, { status: 404 });
      return NextResponse.json({ deleted: true, id, message: 'Fundraiser and uploaded image permanently deleted.' });
    }

    const updates: Record<string, unknown> = {};
    if (status) updates.status = status;

    if (Object.prototype.hasOwnProperty.call(body, 'title')) {
      const title = typeof body.title === 'string' ? body.title.trim() : '';
      if (title.length < 3 || title.length > 160) return NextResponse.json({ error: 'Title must be between 3 and 160 characters.' }, { status: 400 });
      updates.title = title;
    }
    if (Object.prototype.hasOwnProperty.call(body, 'description')) {
      const description = typeof body.description === 'string' ? body.description.trim() : '';
      if (description.length < 20) return NextResponse.json({ error: 'Description must be at least 20 characters.' }, { status: 400 });
      updates.description = description;
    }
    if (Object.prototype.hasOwnProperty.call(body, 'category')) {
      const category = typeof body.category === 'string' ? body.category.trim().toLowerCase() : '';
      if (!ALLOWED_CATEGORIES.has(category)) return NextResponse.json({ error: 'Choose a valid fundraiser category.' }, { status: 400 });
      updates.category = category;
    }
    if (Object.prototype.hasOwnProperty.call(body, 'targetAmount')) {
      const targetAmount = Number(body.targetAmount);
      if (!Number.isFinite(targetAmount) || targetAmount <= 0) return NextResponse.json({ error: 'Target amount must be greater than zero.' }, { status: 400 });
      updates.target_amount = targetAmount;
    }
    if (Object.prototype.hasOwnProperty.call(body, 'raisedAmount')) {
      const raisedAmount = Number(body.raisedAmount);
      if (!Number.isFinite(raisedAmount) || raisedAmount < 0) return NextResponse.json({ error: 'Raised amount cannot be negative.' }, { status: 400 });
      updates.raised_amount = raisedAmount;
    }
    if (Object.prototype.hasOwnProperty.call(body, 'campaignType')) {
      const campaignType = typeof body.campaignType === 'string' ? body.campaignType.trim().toLowerCase() : '';
      const programmeName = typeof body.programmeName === 'string' ? body.programmeName.trim() : '';
      if (!ALLOWED_CAMPAIGN_TYPES.has(campaignType)) return NextResponse.json({ error: 'Choose organisation-wide or programme campaign.' }, { status: 400 });
      if (campaignType === 'programme' && programmeName.length < 2) return NextResponse.json({ error: 'Add the programme name for a programme campaign.' }, { status: 400 });
      if (programmeName.length > 160) return NextResponse.json({ error: 'Programme name is too long.' }, { status: 400 });
      updates.campaign_type = campaignType;
      updates.programme_name = campaignType === 'programme' ? programmeName : null;
    }
    if (Object.prototype.hasOwnProperty.call(body, 'imageUrl')) {
      const imageUrl = typeof body.imageUrl === 'string' ? body.imageUrl.trim() : '';
      const imagePath = typeof body.imagePath === 'string' ? body.imagePath.trim() : '';
      if (imageUrl.length > 1000) return NextResponse.json({ error: 'Image URL is too long.' }, { status: 400 });
      if (imagePath && !imagePath.startsWith('publisher-images/')) return NextResponse.json({ error: 'The uploaded image reference is invalid.' }, { status: 400 });
      const existing = await getExistingFundraiser(admin, id);
      if (!existing) return NextResponse.json({ error: 'Fundraiser record was not found.' }, { status: 404 });
      const nextImageUrl = imageUrl || '/images/outreach-1.png';
      const nextImagePath = imagePath || null;
      if (existing.image_path && existing.image_path !== nextImagePath) {
        const { error: storageError } = await admin.storage.from(getSupabaseStorageBucket()).remove([existing.image_path]);
        if (storageError) throw storageError;
      }
      updates.image_url = nextImageUrl;
      updates.image_path = nextImagePath;
    }

    if (Object.keys(updates).length === 0) return NextResponse.json({ error: 'Add at least one fundraiser change.' }, { status: 400 });

    const { data, error } = await admin
      .from('fundraisers')
      .update(updates)
      .eq('id', id)
      .select('id,title,description,category,target_amount,raised_amount,image_url,image_path,status,campaign_type,programme_name,created_at,updated_at')
      .maybeSingle();

    if (error) throw error;
    if (!data) return NextResponse.json({ error: 'Fundraiser record was not found.' }, { status: 404 });
    if (status === 'active' && existingForNotification?.data?.status === 'pending' && existingForNotification.data.contact_email) {
      void sendFundraiserApproved({ fundraiserId: id, title: String(existingForNotification.data.title || data.title), targetAmount: Number(existingForNotification.data.target_amount || data.target_amount), recipientEmail: String(existingForNotification.data.contact_email) }).catch((notificationError) => {
        console.warn('[Admin] Fundraiser approval email dispatch failed:', notificationError instanceof Error ? notificationError.message : 'unknown');
      });
    }
    return NextResponse.json({ fundraiser: data });
  } catch (error) {
    const code = error instanceof Error ? error.message : 'unknown';
    console.error('[Admin] Failed to update fundraiser:', code);
    if (code === 'FUNDS_RECORDED' || code === 'PAYMENT_HISTORY_RETAINED') return NextResponse.json({ error: 'This fundraiser has payment or aggregate history and cannot be permanently deleted.' }, { status: 409 });
    if (code === 'MEDIA_OWNERSHIP_UNVERIFIED') return NextResponse.json({ error: 'This fundraiser has media whose HMSI storage ownership could not be verified, so deletion was stopped safely.' }, { status: 409 });
    return NextResponse.json({ error: 'We could not update this fundraiser right now. Please try again.' }, { status: 500 });
  }
}

export async function DELETE(request: Request, { params }: RouteContext) {
  if (!getAdminEmailFromCookie(request.headers.get('cookie'))) {
    return NextResponse.json({ error: 'Admin authentication required.' }, { status: 401 });
  }
  if (!hasSameOrigin(request)) return NextResponse.json({ error: 'Cross-site fundraiser deletion is not allowed.' }, { status: 403 });

  const admin = getSupabaseAdmin();
  if (!admin) return NextResponse.json({ error: 'Supabase is not configured on the server.' }, { status: 503 });

  try {
    const { id } = await params;
    if (!isUuid(id)) return NextResponse.json({ error: 'A valid fundraiser ID is required.' }, { status: 400 });
    const deleted = await permanentlyDeleteFundraiser(admin, id);
    if (!deleted) return NextResponse.json({ error: 'Fundraiser record was not found.' }, { status: 404 });
    return NextResponse.json({ deleted: true, id, message: 'Fundraiser and uploaded image permanently deleted.' });
  } catch (error) {
    const code = error instanceof Error ? error.message : 'unknown';
    console.error('[Admin] Failed to delete fundraiser:', code);
    if (code === 'FUNDS_RECORDED' || code === 'PAYMENT_HISTORY_RETAINED') return NextResponse.json({ error: 'This fundraiser has payment or aggregate history and cannot be permanently deleted.' }, { status: 409 });
    if (code === 'MEDIA_OWNERSHIP_UNVERIFIED') return NextResponse.json({ error: 'This fundraiser has media whose HMSI storage ownership could not be verified, so deletion was stopped safely.' }, { status: 409 });
    return NextResponse.json({ error: 'We could not permanently delete this fundraiser right now. Please try again.' }, { status: 500 });
  }
}
