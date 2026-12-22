// A small stand-in for the Supabase client: the calls data.js makes, kept in memory.
export function fakeClient(seed = {}) {
  const tables = { enquiries: [], history: [], members: [], ...structuredClone(seed) };
  const calls = [];
  let n = 0;
  let failing = false;

  function builder(table) {
    const q = { table, op: 'select', filters: [], payload: null };
    const run = () => {
      calls.push({ table, op: q.op, payload: q.payload, filters: q.filters });
      if (failing) return { data: null, error: { message: 'network down' } };
      const rows = tables[table];
      const match = (r) => q.filters.every(([k, v]) => r[k] === v);
      if (q.op === 'select') return { data: structuredClone(rows), error: null };
      if (q.op === 'insert') {
        const added = [].concat(q.payload).map((r) => ({ id: `id${++n}`, created_at: new Date(Date.UTC(2026, 11, 22, 0, n)).toISOString(), at: new Date(Date.UTC(2026, 11, 22, 0, n)).toISOString(), ...r }));
        rows.push(...added);
        return { data: structuredClone(added), error: null };
      }
      if (q.op === 'update') {
        const hit = rows.filter(match);
        hit.forEach((r) => Object.assign(r, q.payload));
        return { data: structuredClone(hit), error: null };
      }
      return { data: null, error: { message: 'unsupported' } };
    };
    const api = {
      select() { return api; },
      insert(payload) { q.op = 'insert'; q.payload = payload; return api; },
      update(payload) { q.op = 'update'; q.payload = payload; return api; },
      eq(k, v) { q.filters.push([k, v]); return api; },
      order() { return api; },
      then(resolve, reject) { return Promise.resolve(run()).then(resolve, reject); },
    };
    return api;
  }

  return {
    from: builder,
    calls,
    tables,
    fail(on = true) { failing = on; },
  };
}
