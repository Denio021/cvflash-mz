const { getAdminUser } = require('../../lib/admin-auth');
module.exports = async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
  const result = await getAdminUser(req);
  if (!result.ok) return res.status(result.status).json({ error: result.error });
  return res.status(200).json({ authorized: true, email: result.user.email });
};
