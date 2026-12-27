const supabase = require('../supabaseClient');

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** { id, status } of a candidate of this person, or null. */
async function ownsCandidate(ownerUid, id) {
  if (!UUID.test(String(id))) return null;
  const { data, error } = await supabase.from('candidates').select('id,status').eq('id', id).eq('user_id', ownerUid).maybeSingle();
  if (error) throw error;
  return data;
}

module.exports = ownsCandidate;
