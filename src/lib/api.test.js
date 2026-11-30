import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = { tables: {}, calls: [] };

function builder(table) {
  const b = {
    table,
    _calls: [],
    _push(op, args) {
      b._calls.push(op);
      state.calls.push([table, op, args]);
      return b;
    },
    select(...a) {
      return b._push('select', a);
    },
    eq(...a) {
      return b._push('eq', a);
    },
    order(...a) {
      return b._push('order', a);
    },
    limit(...a) {
      return b._push('limit', a);
    },
    ilike(...a) {
      return b._push('ilike', a);
    },
    or(...a) {
      return b._push('or', a);
    },
    in(...a) {
      return b._push('in', a);
    },
    contains(...a) {
      return b._push('contains', a);
    },
    overlaps(...a) {
      return b._push('overlaps', a);
    },
    insert(...a) {
      return b._push('insert', a);
    },
    maybeSingle() {
      const t = state.tables[table];
      if (t instanceof Error) return Promise.resolve({ data: null, error: t });
      const rows = t || [];
      return Promise.resolve({ data: rows[0] ?? null, error: null });
    },
    then(resolve, reject) {
      const t = state.tables[table];
      const result = t instanceof Error ? { data: null, error: t } : { data: t ?? [], error: null };
      return Promise.resolve(result).then(resolve, reject);
    },
  };
  return b;
}

const mockClient = {
  from: (table) => builder(table),
  rpc: (...a) => {
    state.calls.push(['rpc', 'rpc', a]);
    return Promise.resolve({ data: 0, error: null });
  },
};

vi.mock('./supabase', () => ({
  supabase: mockClient,
  SUPABASE_ENABLED: true,
}));

const {
  createOrder,
  getBook,
  getBundle,
  getBookSearchIndex,
  getBooks,
  getCategories,
  getHiddenEditionSpecs,
  getBookPageSettings,
  getDirectoryProfile,
  getRelatedBooks,
  getWorkEditionCounts,
  getWorkEditions,
  invalidate,
} = await import('./api');

const ROWS = [
  {
    id: '1',
    title_ar: 'الداء والدواء',
    category: 'الرقائق والأخلاق',
    categories: ['الرقائق والأخلاق'],
    price: '70.00',
    old_price: '85.00',
    stock_qty: 10,
    is_active: true,
    created_at: '2026-01-02',
  },
  {
    id: '2',
    title_ar: 'حصن المسلم',
    category: 'الأذكار والأدعية',
    categories: ['الأذكار والأدعية'],
    price: '15.00',
    old_price: null,
    stock_qty: 10,
    is_active: true,
    created_at: '2026-01-03',
  },
];

beforeEach(() => {
  state.tables = {
    books: [...ROWS],
    orders: [],
    order_items: [],
    categories: [
      { id: 'c1', name_ar: 'الرقائق والأخلاق', parent_id: null, sort: 10 },
      { id: 'c2', name_ar: 'الأذكار والأدعية', parent_id: null, sort: 20 },
      { id: 'c3', name_ar: 'الأذكار اليومية', parent_id: 'c2', sort: 10 },
    ],
    book_images: [],
    app_settings: [],
  };
  state.calls = [];
  // Categories/bundles are TTL-cached; each case must start from a cold cache.
  invalidate();
  // Route /api/catalog/* to the fake tables above.
  state.catalogCalls = [];
  globalThis.fetch = vi.fn(async (url) => {
    state.catalogCalls.push(String(url));
    const body = catalogFetch(String(url));
    if (body === null) return { ok: false, status: 502, json: async () => ({}) };
    return { ok: true, status: 200, json: async () => body };
  });
});

/**
 * Categories, bundles, settings, pages, content and edition reads now go through
 * `/api/catalog/*` (the Worker's edge cache) instead of hitting Supabase directly. Serve them
 * from the same `state.tables` so the existing assertions about shape still mean something.
 */
function catalogFetch(url) {
  const parsed = new URL(url, 'http://localhost');
  const kind = parsed.pathname.replace('/api/catalog/', '');
  const list = (table) => (state.tables[table] instanceof Error ? null : state.tables[table] || []);

  if (kind === 'categories') {
    // The Worker returns categories AND the aggregate counts in one payload.
    const rows = list('categories');
    if (rows === null) return null;
    const map = new Map();
    for (const book of list('books') || []) {
      for (const name of book.categories || []) map.set(name, (map.get(name) || 0) + 1);
    }
    return {
      categories: rows,
      counts: [...map.entries()].map(([name, book_count]) => ({ name, book_count })),
    };
  }
  if (kind === 'pages') return list('store_pages');
  if (kind === 'content') return list('storefront_content');
  if (kind === 'bundles') return list('bundle_offers');
  if (kind === 'counts') return [];
  if (kind === 'settings') {
    const wanted = String(parsed.searchParams.get('keys') || '').split(',');
    return (list('app_settings') || []).filter((row) => wanted.includes(row.key));
  }
  if (kind === 'editions') return [];
  return null;
}

function callsFor(table, op) {
  return state.calls.filter(([t, o]) => t === table && o === op).map(([, , a]) => a);
}

describe('getBooks (live)', () => {
  it('returns normalized books and always filters active', async () => {
    const books = await getBooks();
    expect(books).toHaveLength(2);
    expect(books[0].price).toBe(70);
    expect(books[0].old_price).toBe(85);
    expect(callsFor('books', 'eq')).toContainEqual(['is_active', true]);
  });

  it('applies category filter except for "all"', async () => {
    await getBooks({ category: 'الرقائق والأخلاق' });
    expect(callsFor('books', 'contains')).toContainEqual(['categories', ['الرقائق والأخلاق']]);
    state.calls = [];
    await getBooks({ category: 'all' });
    expect(callsFor('books', 'contains')).toHaveLength(0);
  });

  it('scopes by a whole category subtree with .overlaps', async () => {
    await getBooks({ categories: ['الأذكار والأدعية', 'الأذكار اليومية'] });
    expect(callsFor('books', 'overlaps')).toContainEqual([
      'categories',
      ['الأذكار والأدعية', 'الأذكار اليومية'],
    ]);
    expect(callsFor('books', 'contains')).toHaveLength(0);
  });

  it('searches title OR author with a trimmed needle', async () => {
    await getBooks({ q: '  حصن  ' });
    expect(callsFor('books', 'or')).toContainEqual(['title_ar.ilike.%حصن%,author_ar.ilike.%حصن%']);
    expect(callsFor('books', 'ilike')).toHaveLength(0);
  });

  it('throws when Supabase errors', async () => {
    state.tables.books = new Error('db down');
    await expect(getBooks()).rejects.toThrow('db down');
  });

  it('scopes by an exact author name for the author hub', async () => {
    await getBooks({ author: '  ابن قيم الجوزية  ' });
    expect(callsFor('books', 'eq')).toContainEqual(['author_ar', 'ابن قيم الجوزية']);
    expect(callsFor('books', 'contains')).toHaveLength(0);
    // A filtered read never goes through the unfiltered edge-cached list.
    expect(state.catalogCalls.some((url) => url.includes('/api/catalog/books'))).toBe(false);
  });

  it('scopes by an exact publisher name for the publisher hub', async () => {
    await getBooks({ publisher: 'دار ابن حزم' });
    expect(callsFor('books', 'eq')).toContainEqual(['publisher_ar', 'دار ابن حزم']);
    expect(state.catalogCalls.some((url) => url.includes('/api/catalog/books'))).toBe(false);
  });
});

describe('getBundle (live)', () => {
  it('queries only the requested offer', async () => {
    state.tables.bundle_offers = [
      { id: 'o1', name_ar: 'عرض الكتابين', bundle_price: '50', is_active: true, bundle_offer_books: [] },
    ];
    const bundle = await getBundle('o1');
    expect(bundle.title_ar).toBe('عرض الكتابين');
    expect(callsFor('bundle_offers', 'eq')).toContainEqual(['id', 'o1']);
  });
});

describe('getBook (live)', () => {
  it('reads only the gallery columns it uses', async () => {
    state.tables.books = [ROWS[0]];
    await getBook('1');
    expect(callsFor('book_images', 'select')[0][0]).toBe('book_id, url, position');
  });

  it('returns the normalized row', async () => {
    state.tables.books = [ROWS[0]];
    const b = await getBook('1');
    expect(b.title_ar).toBe('الداء والدواء');
    expect(b.price).toBe(70);
  });

  it('returns null when missing', async () => {
    state.tables.books = [];
    expect(await getBook('nope')).toBeNull();
  });
});

describe('getCategories (live)', () => {
  it('coalesces the concurrent Header/Footer/page reads into one query', async () => {
    const [a, b] = await Promise.all([getCategories(), getCategories()]);
    expect(a).toBe(b);
    // One edge-cached request for categories + counts…
    expect(state.catalogCalls).toHaveLength(1);
    // …and no book-table scan at all: the aggregate counts now come from the same payload.
    expect(callsFor('books', 'select')).toHaveLength(0);
  });

  it('returns a depth-first list with direct and subtree counts', async () => {
    const cats = await getCategories();
    expect(cats.map((c) => [c.name, c.depth, c.count, c.totalCount])).toEqual([
      ['الرقائق والأخلاق', 0, 1, 1],
      ['الأذكار والأدعية', 0, 1, 1],
      ['الأذكار اليومية', 1, 0, 0],
    ]);
    expect(cats[1]).toMatchObject({ id: 'c2', parentId: null, childCount: 1 });
    expect(cats[2]).toMatchObject({ id: 'c3', parentId: 'c2', childCount: 0 });
  });

  it('rolls child counts into the parent total', async () => {
    state.tables.books = [
      ...ROWS,
      { ...ROWS[1], id: '3', category: 'الأذكار اليومية', categories: ['الأذكار اليومية'] },
    ];
    const cats = await getCategories();
    const parent = cats.find((c) => c.name === 'الأذكار والأدعية');
    expect(parent).toMatchObject({ count: 1, totalCount: 2, childCount: 1 });
  });

  it('throws on error instead of masking it', async () => {
    state.tables.categories = new Error('db down');
    await expect(getCategories()).rejects.toThrow();
  });
});

describe('getHiddenEditionSpecs (live)', () => {
  it('parses the stored array', async () => {
    state.tables.app_settings = [{ key: 'hidden_edition_specs', value: '["paper"]' }];
    await expect(getHiddenEditionSpecs()).resolves.toEqual(['paper']);
  });

  it('returns [] when unset and throws when the read fails', async () => {
    expect(await getHiddenEditionSpecs()).toEqual([]);
    // The successful read is cached; clear it so the failure path is actually exercised
    // instead of being masked by the cached result.
    invalidate('book-page-settings');
    globalThis.fetch = vi.fn(async () => ({ ok: false, status: 502, json: async () => ({}) }));
    await expect(getHiddenEditionSpecs()).rejects.toThrow();
  });
});

describe('getBookPageSettings (live)', () => {
  it('reads both settings in one request', async () => {
    state.tables.app_settings = [
      { key: 'hidden_edition_specs', value: '["paper","size"]' },
      { key: 'show_quantity_default', value: 'show' },
    ];
    const settings = await getBookPageSettings();
    expect(settings).toEqual({ showQtyDefault: 'show', hiddenSpecs: ['size', 'paper'] });
    // One edge-cached request carries both settings — not two, which is what BookDetail did.
    expect(state.catalogCalls).toHaveLength(1);
  });

  it('defaults the quantity to hide when the row is absent', async () => {
    state.tables.app_settings = [];
    await expect(getBookPageSettings()).resolves.toEqual({ showQtyDefault: 'hide', hiddenSpecs: [] });
  });

  it('serves the second call from the cache', async () => {
    state.tables.app_settings = [{ key: 'show_quantity_default', value: 'show' }];
    await getBookPageSettings();
    const before = state.calls.length;
    await getBookPageSettings();
    expect(state.calls.length).toBe(before);
  });
});

describe('getDirectoryProfile (live)', () => {
  it('reads the bio for one directory row, and caches it', async () => {
    state.tables.authors = [{ name_ar: 'ابن قيم الجوزية', bio: 'فقيه حنبلي.' }];
    await expect(getDirectoryProfile('author', 'ابن قيم الجوزية')).resolves.toEqual({
      name_ar: 'ابن قيم الجوزية',
      bio: 'فقيه حنبلي.',
    });
    const before = state.calls.length;
    await getDirectoryProfile('author', 'ابن قيم الجوزية');
    expect(state.calls.length).toBe(before);
  });

  it('returns null for an unknown name or a missing column instead of throwing', async () => {
    state.tables.authors = [];
    await expect(getDirectoryProfile('author', 'لا أحد')).resolves.toBeNull();
    state.tables.authors = new Error('column authors.bio does not exist');
    await expect(getDirectoryProfile('author', 'ابن قيم الجوزية')).resolves.toBeNull();
  });

  it('rejects a blank name or unknown kind without a query', async () => {
    await expect(getDirectoryProfile('author', '   ')).resolves.toBeNull();
    await expect(getDirectoryProfile('category', 'x')).resolves.toBeNull();
  });
});

describe('getRelatedBooks (live)', () => {
  it('excludes the current book and respects the limit', async () => {
    const rel = await getRelatedBooks({ id: '1', category: 'x' }, 1);
    expect(rel.map((b) => b.id)).not.toContain('1');
    expect(rel.length).toBeLessThanOrEqual(1);
  });
});

describe('getBookSearchIndex (live)', () => {
  it('loads only active slim rows and caches them', async () => {
    state.calls.length = 0;
    const first = await getBookSearchIndex();

    const selectCall = state.calls.find(([table, op]) => table === 'books' && op === 'select');
    expect(selectCall[2][0]).toContain('title_ar');
    expect(selectCall[2][0]).toContain('cover_image');
    expect(selectCall[2][0]).not.toContain('description_ar');
    expect(state.calls).toContainEqual(['books', 'eq', ['is_active', true]]);
    expect(state.calls).toContainEqual(['books', 'limit', [1000]]);
    expect(first.find((book) => book.id === '1').price).toBe(70);

    const callsAfterFirst = state.calls.length;
    const second = await getBookSearchIndex();
    expect(second).toBe(first);
    expect(state.calls.length).toBe(callsAfterFirst);
  });
});

describe('createOrder (live, server-priced RPC)', () => {
  const payload = {
    name: 'اختبار',
    phone: '0600000000',
    address: 'شارع الاختبار رقم 1',
    city: 'الرباط',
    notes: '',
    items: [{ id: '1', title: 'الداء والدواء', price: 70, qty: 2 }],
  };

  beforeEach(() => {
    mockClient.__rpcImpl = null;
  });

  function mockRpc(data, error = null) {
    mockClient.rpc = (...a) => {
      state.calls.push(['rpc', 'rpc', a]);
      return Promise.resolve({ data, error });
    };
  }

  it('sends only id+qty and returns the server total (never trusts cart price)', async () => {
    mockRpc({ id: 'order-1', total: '140.00' });
    const res = await createOrder({ ...payload, items: [{ id: '1', title: 'X', price: 1, qty: 2 }] });
    expect(res).toEqual({
      id: 'order-1',
      total: 140,
      adjusted: [],
      discountTotal: 0,
      bundleDiscountTotal: 0,
    });

    const rpcCalls = state.calls.filter(([t]) => t === 'rpc');
    expect(rpcCalls).toHaveLength(1);
    expect(rpcCalls[0][2]).toEqual([
      'create_order_with_offers',
      {
        p_name: 'اختبار',
        p_phone: '0600000000',
        p_address: 'شارع الاختبار رقم 1',
        p_city: 'الرباط',
        p_notes: null,
        p_items: [{ book_id: '1', qty: 2 }],
        p_coupon_code: null,
      },
    ]);
    // Privacy + integrity: no direct table inserts/reads from the browser.
    expect(callsFor('orders', 'insert')).toHaveLength(0);
    expect(callsFor('order_items', 'insert')).toHaveLength(0);
    expect(callsFor('orders', 'select')).toHaveLength(0);
  });

  it('maps server errors to Arabic (rate limit)', async () => {
    mockRpc(null, { message: 'rate limited' });
    await expect(createOrder(payload)).rejects.toThrow('عدد المحاولات');
  });

  it('maps out-of-stock with the book name', async () => {
    mockRpc(null, { message: 'out of stock: الداء والدواء' });
    await expect(createOrder(payload)).rejects.toThrow('نفدت كمية «الداء والدواء»');
  });

  it('maps over-stock with available quantity', async () => {
    mockRpc(null, { message: 'over stock: الداء والدواء asked 2 have 1' });
    await expect(createOrder(payload)).rejects.toThrow('هي 1 فقط');
  });

  it('maps bad phone to the MA hint', async () => {
    mockRpc(null, { message: 'bad phone' });
    await expect(createOrder(payload)).rejects.toThrow('مغربي');
  });
});

describe('getBooks without the works migration', () => {
  it('retries without work_id instead of failing the catalogue', async () => {
    // Simulate a database where the column does not exist yet: the first select errors,
    // the retry must succeed and still return books.
    const realFrom = mockClient.from;
    let selectCount = 0;
    mockClient.from = (table) => {
      const b = realFrom(table);
      if (table !== 'books') return b;
      const realSelect = b.select;
      b.select = (fields) => {
        selectCount += 1;
        if (String(fields).includes('work_id')) {
          return {
            eq: () => ({
              order: () => ({
                limit: () =>
                  Promise.resolve({ data: null, error: { message: 'column books.work_id does not exist' } }),
              }),
            }),
          };
        }
        return realSelect.call(b, fields);
      };
      return b;
    };
    try {
      const books = await getBooks();
      expect(books.length).toBeGreaterThan(0);
      expect(selectCount).toBeGreaterThan(1);
    } finally {
      mockClient.from = realFrom;
    }
  });
});

describe('getWorkEditions (live)', () => {
  it('returns no editions and no request for a book with no work', async () => {
    const editions = await getWorkEditions(null);
    expect(editions).toEqual([]);
    expect(state.calls.filter(([t]) => t === 'books')).toHaveLength(0);
  });

  it('reads one work through the edge cache', async () => {
    await getWorkEditions('w1');
    expect(state.catalogCalls.some((url) => url.includes('/api/catalog/editions?work=w1'))).toBe(true);
  });

  it('caches per work so switching editions does not refetch', async () => {
    await getWorkEditions('w2');
    const before = state.calls.filter(([t]) => t === 'books').length;
    await getWorkEditions('w2');
    expect(state.calls.filter(([t]) => t === 'books')).toHaveLength(before);
  });
});

describe('getWorkEditionCounts (live)', () => {
  /** Counts now arrive from the edge-cached /api/catalog/counts route. */
  const setCounts = (rows) => {
    state.tables.__counts = rows;
  };

  it('returns a work_id → count map', async () => {
    setCounts([{ work_id: 'w1', edition_count: 3 }]);
    globalThis.fetch = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => [{ work_id: 'w1', edition_count: 3 }],
    }));
    const counts = await getWorkEditionCounts();
    expect(counts.w1).toBe(3);
  });

  it('degrades to an empty map when the route fails (un-migrated DB)', async () => {
    globalThis.fetch = vi.fn(async () => ({ ok: false, status: 502, json: async () => ({}) }));
    await expect(getWorkEditionCounts()).resolves.toEqual({});
  });
});
