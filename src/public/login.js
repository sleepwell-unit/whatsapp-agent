document.querySelector('#login-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const errorBox = document.querySelector('#login-error');
  errorBox.classList.add('hidden');
  const form = new FormData(event.currentTarget);
  try {
    const response = await fetch('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login: form.get('login'), password: form.get('password') }) });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Login gagal.');
    location.assign(result.redirect || '/');
  } catch (error) { errorBox.textContent = error.message; errorBox.classList.remove('hidden'); }
});
