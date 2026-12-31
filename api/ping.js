// Runs once a day from Vercel Cron. A free Supabase project pauses after a week with no requests, and this keeps it awake.
const URL_ = 'https://bnldmfvruojybvxczauj.supabase.co/rest/v1/catalog_items?select=id&limit=1';
const KEY = 'sb_publishable_DGn_NtoW3ywzmQ06R6F88g_6O9QjHz0';
module.exports = async (req, res) => {
  try {
    const r = await fetch(URL_, { headers: { apikey: KEY } });
    res.status(200).json({ ok: r.ok, status: r.status, at: new Date().toISOString() });
  } catch (e) {
    res.status(200).json({ ok: false, error: String(e) });
  }
};
