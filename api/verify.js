// Confirms a Paystack payment on the server, where the secret key stays private.
// Set PAYSTACK_SECRET_KEY in Vercel: Project → Settings → Environment Variables.
const PLANS = { basic: 1900, standard: 2900, premium: 3900 }; // US cents

module.exports = async (req, res) => {
  const reference = String((req.query && req.query.reference) || '').trim();
  const plan = String((req.query && req.query.plan) || '').trim().toLowerCase();
  if (!/^[A-Za-z0-9_.=-]{6,100}$/.test(reference) || !PLANS[plan]) {
    return res.status(400).json({ ok: false, error: 'bad_request' });
  }
  const secret = process.env.PAYSTACK_SECRET_KEY;
  if (!secret) return res.status(503).json({ ok: false, error: 'not_configured' });
  try {
    const r = await fetch('https://api.paystack.co/transaction/verify/' + encodeURIComponent(reference), {
      headers: { Authorization: 'Bearer ' + secret }
    });
    const body = await r.json();
    const d = body && body.data;
    // With 'pass transaction fees to customers' on, the charged amount includes
    // Paystack's fee, so compare the price that was asked for (requested_amount).
    const asked = d ? Number(d.requested_amount != null ? d.requested_amount : d.amount) : 0;
    const paid = r.ok && body.status && d && d.status === 'success' &&
      d.currency === 'USD' && asked === PLANS[plan] && Number(d.amount) >= PLANS[plan];
    if (!paid) return res.status(402).json({ ok: false, error: 'not_paid' });
    return res.status(200).json({ ok: true, plan, reference: d.reference, email: d.customer && d.customer.email });
  } catch (e) {
    return res.status(502).json({ ok: false, error: 'paystack_unreachable' });
  }
};
