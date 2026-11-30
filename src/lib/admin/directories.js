import { supabase } from '../supabase';
import { invalidate } from '../queryCache';

const AUTHOR_TITLES = /^(?:(?:الشيخ|شيخ|الإمام|امام|العالم|العلامة|علامة|الدكتور|الأستاذ|استاذ)\s+)+/;

function cleanName(value) {
  return String(value || '')
    .normalize('NFKC')
    .replace(/\s+/g, ' ')
    .trim();
}

export function canonicalAuthorName(value) {
  return cleanName(value).replace(AUTHOR_TITLES, '').trim();
}

export function canonicalPublisherName(value) {
  return cleanName(value);
}

export function directoryKey(value) {
  return cleanName(value)
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

async function getDirectoryNames(table) {
  const { data, error } = await supabase.from(table).select('name_ar').order('name_ar', { ascending: true });
  if (error) return [];
  return (data || []).map((row) => row.name_ar);
}

async function ensureDirectoryName(table, rawName, canonicalize) {
  const name_ar = canonicalize(rawName);
  if (!name_ar) return '';
  const normalized_name = directoryKey(name_ar);
  const { data: existing, error: existingError } = await supabase
    .from(table)
    .select('name_ar')
    .eq('normalized_name', normalized_name)
    .maybeSingle();
  if (existingError) throw new Error(existingError.message);
  if (existing) return existing.name_ar;

  const { data, error } = await supabase
    .from(table)
    .insert({ name_ar, normalized_name })
    .select('name_ar')
    .single();
  if (error) {
    // A concurrent admin may have added the same normalized name.
    const { data: concurrent, error: concurrentError } = await supabase
      .from(table)
      .select('name_ar')
      .eq('normalized_name', normalized_name)
      .maybeSingle();
    if (!concurrentError && concurrent) return concurrent.name_ar;
    throw new Error(error.message);
  }
  return data.name_ar;
}

export const getAuthorsForForm = () => getDirectoryNames('authors');
export const getPublishersForForm = () => getDirectoryNames('publishers');
export const ensureAuthor = (name) => ensureDirectoryName('authors', name, canonicalAuthorName);
export const ensurePublisher = (name) => ensureDirectoryName('publishers', name, canonicalPublisherName);

const directoryTable = (kind) => (kind === 'publisher' ? 'publishers' : 'authors');

/**
 * Admin directory rows with their live book counts.
 *
 * Counts come from one aggregate RPC (`directory_book_counts`) instead of scanning every
 * book row here. A missing RPC (un-migrated DB) degrades to zero counts rather than an
 * error — the editor must stay usable.
 */
export async function adminGetDirectory(kind) {
  const table = directoryTable(kind);
  const [rowsRes, countsRes] = await Promise.all([
    supabase.from(table).select('id, name_ar, normalized_name, bio').order('name_ar', { ascending: true }),
    supabase.rpc('directory_book_counts'),
  ]);
  if (rowsRes.error) throw new Error(rowsRes.error.message);
  const wanted = kind === 'publisher' ? 'publisher' : 'author';
  const counts = {};
  if (!countsRes.error && Array.isArray(countsRes.data)) {
    for (const row of countsRes.data) {
      if (row?.kind === wanted) counts[row.name] = Number(row.book_count) || 0;
    }
  }
  return (rowsRes.data || []).map((row) => ({ ...row, book_count: counts[row.name_ar] || 0 }));
}

/** Save the intro blurb on one directory row. Clears the public profile cache. */
export async function adminUpdateDirectoryBio(kind, id, bio) {
  const table = directoryTable(kind);
  const value = String(bio || '').trim();
  const { error } = await supabase
    .from(table)
    .update({ bio: value || null })
    .eq('id', id);
  if (error) throw new Error(error.message);
  invalidate(`directory-profile:${kind === 'publisher' ? 'publisher' : 'author'}`);
}
