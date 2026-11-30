import { describe, expect, it } from 'vitest';
import { DIRECTORY_KINDS, authorPath, directoryPath, isDirectoryKind, publisherPath } from './directory';

describe('directory helpers', () => {
  it('knows the two hub kinds and rejects anything else', () => {
    expect(isDirectoryKind('author')).toBe(true);
    expect(isDirectoryKind('publisher')).toBe(true);
    expect(isDirectoryKind('category')).toBe(false);
    expect(DIRECTORY_KINDS.author.field).toBe('author_ar');
    expect(DIRECTORY_KINDS.publisher.field).toBe('publisher_ar');
  });

  it('builds encoded, shareable hub paths', () => {
    expect(authorPath('ابن قيم الجوزية')).toBe(`/author/${encodeURIComponent('ابن قيم الجوزية')}`);
    expect(publisherPath('دار ابن حزم')).toBe(`/publisher/${encodeURIComponent('دار ابن حزم')}`);
    expect(authorPath('  مالك بن أنس  ')).toBe(`/author/${encodeURIComponent('مالك بن أنس')}`);
  });

  it('falls back to the bare hub path for a blank name', () => {
    expect(directoryPath('author', '')).toBe('/author');
    expect(directoryPath('publisher', '   ')).toBe('/publisher');
  });

  it('produces a path that round-trips back to the stored name', () => {
    const name = 'عبد الرحمن بن ناصر السعدي';
    const path = authorPath(name);
    expect(decodeURIComponent(path.split('/').pop())).toBe(name);
  });
});
