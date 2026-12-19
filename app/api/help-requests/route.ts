import { randomBytes, randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { hasSameOrigin } from '../../../lib/editorialAdmin';
import { optimizeUploadedImage } from '../../../lib/optimizeImage';
import { getSupabaseAdmin } from '../../../lib/supabaseAdmin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CATEGORIES = new Set(['medical', 'education', 'housing', 'food', 'emergency', 'other']);
const CONTACT_METHODS = new Set(['email', 'phone', 'whatsapp']);
const IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const MAX_BODY_BYTES = 18 * 1024 * 1024;
const EVIDENCE_BUCKET = 'hmsi-private-help-evidence';

function text(value: FormDataEntryValue | null, max: number) {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

function checkedImage(value: FormDataEntryValue | null, required: boolean) {
  if (!(value instanceof File) || value.size === 0) return required ? { error: 'A private verification photo is required.' } : { file: null };
  if (!IMAGE_TYPES.has(value.type)) return { error: 'Photos must be JPG, PNG, or WEBP.' };
  if (value.size > MAX_IMAGE_BYTES) return { error: 'Each photo must be 8 MB or smaller.' };
  return { file: value };
}

export async function POST(request: Request) {
  if (!hasSameOrigin(request)) return NextResponse.json({ error: 'This request could not be accepted.' }, { status: 403 });
  const declaredLength = Number(request.headers.get('content-length') || 0);
  if (declaredLength > MAX_BODY_BYTES) return NextResponse.json({ error: 'The request is too large.' }, { status: 413 });

  let form: FormData;
  try { form = await request.formData(); } catch { return NextResponse.json({ error: 'Please submit a valid support request.' }, { status: 400 }); }
  if (text(form.get('website'), 200)) return NextResponse.json({ received: true, reference: null }, { status: 202 });

  const requesterName = text(form.get('name'), 120);
  const email = text(form.get('email'), 320).toLowerCase();
  const phone = text(form.get('phone'), 40);
  const preferredContact = text(form.get('preferred_contact'), 20);
  const safeToLeaveMessage = form.get('safe_to_leave_message') === 'true';
  const location = text(form.get('location'), 160);
  const category = text(form.get('category'), 20).toLowerCase();
  const summary = text(form.get('summary'), 4000);
  const consented = form.get('privacy_consent') === 'true';
  const publicPhotoConsent = form.get('public_photo_consent') === 'true';
  const proof = checkedImage(form.get('proof_photo'), true);
  const publicCandidate = checkedImage(form.get('public_photo'), false);

  if (requesterName.length < 2) return NextResponse.json({ error: 'Please enter your name.' }, { status: 400 });
  if (!EMAIL_PATTERN.test(email)) return NextResponse.json({ error: 'Please enter a valid email address.' }, { status: 400 });
  if (!CONTACT_METHODS.has(preferredContact)) return NextResponse.json({ error: 'Choose a safe way for HMSI to contact you.' }, { status: 400 });
  if (preferredContact !== 'email' && phone.length < 7) return NextResponse.json({ error: 'Add a phone number for your selected contact method.' }, { status: 400 });
  if (phone && !/^[+0-9().\s-]{7,40}$/.test(phone)) return NextResponse.json({ error: 'Please check the phone number.' }, { status: 400 });
  if (location.length < 2) return NextResponse.json({ error: 'Please enter your city, state, or community.' }, { status: 400 });
  if (!CATEGORIES.has(category)) return NextResponse.json({ error: 'Choose a support category.' }, { status: 400 });
  if (summary.length < 20) return NextResponse.json({ error: 'Please describe the support you are seeking in at least 20 characters.' }, { status: 400 });
  if (!consented) return NextResponse.json({ error: 'Please acknowledge the privacy notice before submitting.' }, { status: 400 });
  if ('error' in proof) return NextResponse.json({ error: proof.error }, { status: 400 });
  if ('error' in publicCandidate) return NextResponse.json({ error: publicCandidate.error }, { status: 400 });
  if (publicCandidate.file && !publicPhotoConsent) return NextResponse.json({ error: 'Confirm separate consent before submitting a public-photo candidate.' }, { status: 400 });
  if (!publicCandidate.file && publicPhotoConsent) return NextResponse.json({ error: 'Select a public-safe photo or clear the separate public-photo consent.' }, { status: 400 });

  const admin = getSupabaseAdmin();
  if (!admin) return NextResponse.json({ error: 'The support request service is temporarily unavailable. Please use the contact page instead.' }, { status: 503 });
  const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const recent = await admin.from('private_help_requests').select('id', { count: 'exact', head: true }).eq('contact_email', email).gte('created_at', since);
  if (recent.error) return NextResponse.json({ error: 'The support request service is temporarily unavailable.' }, { status: 503 });
  if ((recent.count || 0) >= 3) return NextResponse.json({ error: 'We have received several requests from this email recently. Please wait before trying again, or contact HMSI directly.' }, { status: 429 });

  const id = randomUUID();
  const reference = `HMSI-HELP-${randomBytes(6).toString('hex').toUpperCase()}`;
  const uploadedPaths: string[] = [];
  const storage = admin.storage.from(EVIDENCE_BUCKET);
  try {
    const proofImage = await optimizeUploadedImage(proof.file);
    const proofPath = `${id}/verification.${proofImage.extension}`;
    const proofUpload = await storage.upload(proofPath, proofImage.buffer, { contentType: proofImage.contentType, cacheControl: '0', upsert: false });
    if (proofUpload.error) throw new Error('The private verification photo could not be stored.');
    uploadedPaths.push(proofPath);

    let publicPath: string | null = null;
    if (publicCandidate.file) {
      const publicImage = await optimizeUploadedImage(publicCandidate.file);
      publicPath = `${id}/public-candidate.${publicImage.extension}`;
      const publicUpload = await storage.upload(publicPath, publicImage.buffer, { contentType: publicImage.contentType, cacheControl: '0', upsert: false });
      if (publicUpload.error) throw new Error('The separate public-safe photo could not be stored.');
      uploadedPaths.push(publicPath);
    }

    const inserted = await admin.from('private_help_requests').insert({
      id,
      reference_code: reference,
      requester_name: requesterName,
      contact_email: email,
      contact_phone: phone || null,
      preferred_contact: preferredContact,
      safe_to_leave_message: safeToLeaveMessage,
      location,
      category,
      request_summary: summary,
      proof_image_path: proofPath,
      public_image_path: publicPath,
      public_photo_consent: publicPhotoConsent,
      public_media_status: publicPath ? 'pending_review' : 'not_submitted',
      consented_at: new Date().toISOString(),
      triage_status: 'submitted',
    }).select('reference_code').single();
    if (inserted.error || !inserted.data) throw new Error('The request record could not be saved.');
    return NextResponse.json({ received: true, reference: inserted.data.reference_code }, { status: 201, headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    if (uploadedPaths.length) await storage.remove(uploadedPaths).catch(() => undefined);
    const detail = error instanceof Error ? error.message : 'unknown';
    console.error('[Private help request] Submission failed:', detail);
    return NextResponse.json({ error: 'Your request could not be saved. Please try again or use the contact page.' }, { status: 503 });
  }
}
