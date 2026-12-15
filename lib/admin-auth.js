const ADMIN_EMAIL = 'denionhantumbo01@gmail.com';

async function getAdminUser(req) {
  const auth = req.headers.authorization || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  if (!token) return { ok: false, status: 401, error: 'Sessão não encontrada.' };
  const url = process.env.SUPABASE_URL;
  const anon = process.env.SUPABASE_ANON_KEY;
  if (!url || !anon) return { ok: false, status: 503, error: 'Autenticação ainda não configurada.' };
  try {
    const response = await fetch(`${url.replace(/\/$/, '')}/auth/v1/user`, {
      headers: { apikey: anon, Authorization: `Bearer ${token}` }
    });
    if (!response.ok) return { ok: false, status: 401, error: 'Sessão inválida ou expirada.' };
    const user = await response.json();
    const email = String(user.email || '').toLowerCase();
    if (email !== ADMIN_EMAIL) return { ok: false, status: 403, error: 'Esta conta Google não tem autorização administrativa.' };
    return { ok: true, user: { email, id: user.id } };
  } catch (_) {
    return { ok: false, status: 503, error: 'Não foi possível validar a sessão.' };
  }
}

module.exports = { getAdminUser, ADMIN_EMAIL };
