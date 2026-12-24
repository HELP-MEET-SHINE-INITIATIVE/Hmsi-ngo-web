import { cache } from 'react';
import { getSupabaseAdmin } from './supabaseAdmin';
import { SECURITY_BRIEFING_CATEGORY_FILTER } from './securityBriefing';

/**
 * Published content read on the server, so search engines and link previews get the text in the page itself.
 * Every function throws when the database fails and returns null or [] when there is nothing to show.
 * Only list columns that anonymous visitors may see: pages send these records to the browser.
 */

export type GalleryImage = { id: string; image_url: string; caption: string | null; sort_order: number };

export type PublicStory = {
  id: string;
  title: string;
  excerpt: string;
  body: string;
  category: string;
  image_url: string | null;
  author_name: string;
  published_at: string | null;
  created_at: string;
  updated_at?: string | null;
  gallery_images?: GalleryImage[];
};

export type PublicNewsArticle = {
  id: string;
  headline: string;
  summary: string;
  body: string;
  body_format?: string;
  category: string;
  image_url: string | null;
  author_name: string;
  published_at: string | null;
  created_at: string;
  updated_at?: string | null;
};

export type PublicOpportunity = {
  id: string;
  title: string;
  description: string;
  audience: string;
  location: string;
  image_url?: string | null;
  starts_at: string;
  category?: string;
  eligibility_note?: string | null;
  requires_hmsi_certificate?: boolean;
  work_mode?: 'remote' | 'hybrid' | 'on_site' | null;
};

const STORY_COLUMNS = 'id,title,excerpt,body,category,image_url,author_name,published_at,created_at,updated_at';
const NEWS_COLUMNS = 'id,headline,summary,body,body_format,category,image_url,author_name,published_at,created_at,updated_at';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function getPublishedStories(limit = 20): Promise<PublicStory[]> {
  const admin = getSupabaseAdmin();
  if (!admin) return [];
  const { data, error } = await admin
    .from('featured_story_drafts')
    .select(STORY_COLUMNS)
    .in('status', ['published', 'approved'])
    .order('published_at', { ascending: false, nullsFirst: false })
    .limit(limit);
  if (error) throw new Error(`Stories could not be loaded: ${error.message}`);
  return (data || []) as PublicStory[];
}

export const getPublishedStory = cache(async (id: string): Promise<PublicStory | null> => {
  const admin = getSupabaseAdmin();
  if (!admin || !UUID.test(id)) return null;
  const { data, error } = await admin.from('featured_story_drafts').select(STORY_COLUMNS).eq('id', id).in('status', ['published', 'approved']).maybeSingle();
  if (error) throw new Error(`Story could not be loaded: ${error.message}`);
  if (!data) return null;

  // The gallery is optional. A story without its extra photos is still worth showing.
  const gallery = await admin.from('outreach_gallery_images').select('id,image_url,caption,sort_order').eq('story_id', id).eq('is_deleted', false).order('sort_order').order('created_at');
  if (gallery.error) console.error('[Stories] Failed to load outreach gallery:', gallery.error.message);
  return { ...(data as PublicStory), gallery_images: (gallery.data || []) as GalleryImage[] };
});

/** Up to three other stories, with the same category first. */
export async function getRelatedStories(story: PublicStory): Promise<PublicStory[]> {
  const others = (await getPublishedStories()).filter((candidate) => candidate.id !== story.id);
  return [...others.filter((other) => other.category === story.category), ...others.filter((other) => other.category !== story.category)].slice(0, 3);
}

export async function getPublishedNews(limit = 100): Promise<PublicNewsArticle[]> {
  const admin = getSupabaseAdmin();
  if (!admin) return [];
  const { data, error } = await admin
    .from('news_articles')
    .select(NEWS_COLUMNS)
    .eq('status', 'published')
    .order('published_at', { ascending: false, nullsFirst: false })
    .limit(limit);
  if (error) throw new Error(`News could not be loaded: ${error.message}`);
  return (data || []) as PublicNewsArticle[];
}

export async function getPublishedSecurityBriefings(limit = 20): Promise<PublicNewsArticle[]> {
  const admin = getSupabaseAdmin();
  if (!admin) return [];
  const { data, error } = await admin
    .from('news_articles')
    .select(NEWS_COLUMNS)
    .eq('status', 'published')
    .or(SECURITY_BRIEFING_CATEGORY_FILTER)
    .order('published_at', { ascending: false, nullsFirst: false })
    .limit(Number.isInteger(limit) && limit > 0 ? Math.min(limit, 100) : 20);
  if (error) throw new Error(`Security briefings could not be loaded: ${error.message}`);
  return (data || []) as PublicNewsArticle[];
}

export const getPublishedNewsArticle = cache(async (id: string): Promise<PublicNewsArticle | null> => {
  const admin = getSupabaseAdmin();
  if (!admin || !UUID.test(id)) return null;
  const { data, error } = await admin.from('news_articles').select(NEWS_COLUMNS).eq('id', id).eq('status', 'published').maybeSingle();
  if (error) throw new Error(`News article could not be loaded: ${error.message}`);
  return data as PublicNewsArticle | null;
});

export async function getOpenOpportunities(): Promise<PublicOpportunity[]> {
  const admin = getSupabaseAdmin();
  if (!admin) return [];
  const { data, error } = await admin
    .from('opportunities')
    .select('id,title,description,audience,location,image_url,image_path,starts_at,ends_at,status,category,eligibility_note,requires_hmsi_certificate,member_visible,work_mode,created_at')
    .eq('status', 'open')
    .order('starts_at', { ascending: true });
  if (error) throw new Error(`Opportunities could not be loaded: ${error.message}`);
  return (data || []) as PublicOpportunity[];
}

/**
 * The page's data, or undefined when the database is down. Pages use undefined to let the browser retry,
 * which keeps a short outage from telling Google that the page no longer exists.
 */
export async function orUndefined<T>(load: Promise<T>): Promise<T | undefined> {
  try {
    return await load;
  } catch (error) {
    console.error('[PublicContent]', error instanceof Error ? error.message : error);
    return undefined;
  }
}
