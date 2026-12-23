import { NextResponse } from 'next/server';
import { getAdminEmailFromCookie } from '../../../../../lib/adminSession';
import { hasSameOrigin } from '../../../../../lib/editorialAdmin';
import { getSupabaseAdmin, getSupabaseStorageBucket } from '../../../../../lib/supabaseAdmin';
import { sendFundraiserApproved } from '../../../../../lib/fundraiserNotifications';

export const runtime = 'nodejs';

const NO_STORE = { 'Cache-Control': 'no-store' };
const ALLOWED_STATUSES = new Set(['active', 'pending', 'archived', 'rejected', 'completed']);
const ALLOWED_CATEGORIES = new Set(['medical', 'education', 'housing', 'emergency', 'community']);
const ALLOWED_CAMPAIGN_TYPES = new Set(['organisation', 'programme']);

type RouteContext = { params: Promise<{ id: string }> };

function isSafeImageUrl(value: string) {
  if (!value) return true;
  if (value.startsWith('/') && !value.startsWith('//')) return true;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

async function getExistingFundraiser(admin: NonNullable<ReturnType<typeof getSupabaseAdmin>>, id: string) {
  const { data, error } = await admin
    .from('fundraisers')
    .select('id,image_path,image_url')
    .eq('id', id)
    .maybeSingle();
  if (error) throw error;
  return data;
}

async function permanentlyDeleteFundraiser(admin: NonNullable<ReturnType<typeof getSupabaseAdmin>>, id: string) {
  const existing = await getExistingFundraiser(admin, id);
  if (!existing) return false;

  if (existing.image_path) {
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
    return NextResponse.json({ error: 'Admin authentication required.' }, { status: 401, headers: NO_STORE });
  }
  if (!hasSameOrigin(request)) {
    return NextResponse.json({ error: 'Cross-site fundraiser updates are not allowed.' }, { status: 403, headers: NO_STORE });
  }

  const admin = getSupabaseAdmin();
  if (!admin) return NextResponse.json({ error: 'Supabase is not configured on the server.' }, { status: 503, headers: NO_STORE });

  try {
    const { id } = await params;
    const body = await request.json().catch(() => ({}));
    const existingForNotification = body.status === 'active' ? await admin.from('fundraisers').select('id,title,target_amount,status,contact_email').eq('id', id).maybeSingle() : null;
    const status = body.status === undefined ? undefined : String(body.status).toLowerCase();

    if (status && !ALLOWED_STATUSES.has(status)) {
      return NextResponse.json({ error: 'Invalid fundraiser status.' }, { status: 400, headers: NO_STORE });
    }

    if (status === 'rejected') {
      const deleted = await permanentlyDeleteFundraiser(admin, id);
      if (!deleted) return NextResponse.json({ error: 'Fundraiser record was not found.' }, { status: 404, headers: NO_STORE });
      return NextResponse.json({ deleted: true, id, message: 'Fundraiser and uploaded image permanently deleted.' }, { headers: NO_STORE });
    }

    const updates: Record<string, unknown> = {};
    if (status) updates.status = status;

    if (Object.prototype.hasOwnProperty.call(body, 'title')) {
      const title = typeof body.title === 'string' ? body.title.trim() : '';
      if (title.length < 3 || title.length > 160) return NextResponse.json({ error: 'Title must be between 3 and 160 characters.' }, { status: 400, headers: NO_STORE });
      updates.title = title;
    }
    if (Object.prototype.hasOwnProperty.call(body, 'description')) {
      const description = typeof body.description === 'string' ? body.description.trim() : '';
      if (description.length < 20) return NextResponse.json({ error: 'Description must be at least 20 characters.' }, { status: 400, headers: NO_STORE });
      updates.description = description;
    }
    if (Object.prototype.hasOwnProperty.call(body, 'category')) {
      const category = typeof body.category === 'string' ? body.category.trim().toLowerCase() : '';
      if (!ALLOWED_CATEGORIES.has(category)) return NextResponse.json({ error: 'Choose a valid fundraiser category.' }, { status: 400, headers: NO_STORE });
      updates.category = category;
    }
    if (Object.prototype.hasOwnProperty.call(body, 'targetAmount')) {
      const targetAmount = Number(body.targetAmount);
      if (!Number.isFinite(targetAmount) || targetAmount <= 0) return NextResponse.json({ error: 'Target amount must be greater than zero.' }, { status: 400, headers: NO_STORE });
      updates.target_amount = targetAmount;
    }
    if (Object.prototype.hasOwnProperty.call(body, 'raisedAmount')) {
      const raisedAmount = Number(body.raisedAmount);
      if (!Number.isFinite(raisedAmount) || raisedAmount < 0) return NextResponse.json({ error: 'Raised amount cannot be negative.' }, { status: 400, headers: NO_STORE });
      updates.raised_amount = raisedAmount;
      console.warn('[Admin] Manual fundraiser raised_amount override:', { fundraiserId: id });
    }
    if (Object.prototype.hasOwnProperty.call(body, 'campaignType')) {
      const campaignType = typeof body.campaignType === 'string' ? body.campaignType.trim().toLowerCase() : '';
      const programmeName = typeof body.programmeName === 'string' ? body.programmeName.trim() : '';
      if (!ALLOWED_CAMPAIGN_TYPES.has(campaignType)) return NextResponse.json({ error: 'Choose organisation-wide or programme campaign.' }, { status: 400, headers: NO_STORE });
      if (campaignType === 'programme' && programmeName.length < 2) return NextResponse.json({ error: 'Add the programme name for a programme campaign.' }, { status: 400, headers: NO_STORE });
      if (programmeName.length > 160) return NextResponse.json({ error: 'Programme name is too long.' }, { status: 400, headers: NO_STORE });
      updates.campaign_type = campaignType;
      updates.programme_name = campaignType === 'programme' ? programmeName : null;
    }
    if (Object.prototype.hasOwnProperty.call(body, 'imageUrl')) {
      const imageUrl = typeof body.imageUrl === 'string' ? body.imageUrl.trim() : '';
      const imagePath = typeof body.imagePath === 'string' ? body.imagePath.trim() : '';
      if (imageUrl.length > 1000 || !isSafeImageUrl(imageUrl)) return NextResponse.json({ error: 'Enter a valid image URL (https, http, or a site-relative path).' }, { status: 400, headers: NO_STORE });
      if (imagePath && !imagePath.startsWith('publisher-images/')) return NextResponse.json({ error: 'The uploaded image reference is invalid.' }, { status: 400, headers: NO_STORE });
      const existing = await getExistingFundraiser(admin, id);
      if (!existing) return NextResponse.json({ error: 'Fundraiser record was not found.' }, { status: 404, headers: NO_STORE });
      const nextImageUrl = imageUrl || '/images/outreach-1.png';
      const nextImagePath = imagePath || null;
      if (existing.image_path && existing.image_path !== nextImagePath) {
        const { error: storageError } = await admin.storage.from(getSupabaseStorageBucket()).remove([existing.image_path]);
        if (storageError) throw storageError;
      }
      updates.image_url = nextImageUrl;
      updates.image_path = nextImagePath;
    }

    if (Object.keys(updates).length === 0) return NextResponse.json({ error: 'Add at least one fundraiser change.' }, { status: 400, headers: NO_STORE });

    const { data, error } = await admin
      .from('fundraisers')
      .update(updates)
      .eq('id', id)
      .select('id,title,description,category,target_amount,raised_amount,image_url,image_path,status,campaign_type,programme_name,created_at,updated_at')
      .maybeSingle();

    if (error) throw error;
    if (!data) return NextResponse.json({ error: 'Fundraiser record was not found.' }, { status: 404, headers: NO_STORE });
    if (status === 'active' && existingForNotification?.data?.status === 'pending' && existingForNotification.data.contact_email) {
      try {
        await sendFundraiserApproved({ fundraiserId: id, title: String(existingForNotification.data.title || data.title), targetAmount: Number(existingForNotification.data.target_amount || data.target_amount), recipientEmail: String(existingForNotification.data.contact_email) });
      } catch (notificationError) {
        console.warn('[Admin] Fundraiser approval email dispatch failed:', notificationError instanceof Error ? notificationError.message : 'unknown');
      }
    }
    return NextResponse.json({ fundraiser: data }, { headers: NO_STORE });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown database error';
    console.error('[Admin] Failed to update fundraiser:', message);
    return NextResponse.json({ error: 'We could not update this fundraiser right now. Please try again.' }, { status: 500, headers: NO_STORE });
  }
}

export async function DELETE(request: Request, { params }: RouteContext) {
  if (!getAdminEmailFromCookie(request.headers.get('cookie'))) {
    return NextResponse.json({ error: 'Admin authentication required.' }, { status: 401, headers: NO_STORE });
  }
  if (!hasSameOrigin(request)) {
    return NextResponse.json({ error: 'Cross-site fundraiser deletion is not allowed.' }, { status: 403, headers: NO_STORE });
  }

  const admin = getSupabaseAdmin();
  if (!admin) return NextResponse.json({ error: 'Supabase is not configured on the server.' }, { status: 503, headers: NO_STORE });

  try {
    const { id } = await params;
    const deleted = await permanentlyDeleteFundraiser(admin, id);
    if (!deleted) return NextResponse.json({ error: 'Fundraiser record was not found.' }, { status: 404, headers: NO_STORE });
    return NextResponse.json({ deleted: true, id, message: 'Fundraiser and uploaded image permanently deleted.' }, { headers: NO_STORE });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown database error';
    console.error('[Admin] Failed to delete fundraiser:', message);
    return NextResponse.json({ error: 'We could not delete this fundraiser right now. Please try again.' }, { status: 500, headers: NO_STORE });
  }
}
