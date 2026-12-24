const PAGE = 1000; // Supabase sends at most this many rows per request

/** Every row of a query. `query()` makes a new one each time and must have a fixed order. */
module.exports = async function allRows(query) {
  const rows = [];
  for (;;) {
    const { data, error } = await query().range(rows.length, rows.length + PAGE - 1);
    if (error) throw error;
    rows.push(...(data || []));
    if ((data || []).length < PAGE) return rows;
  }
};
