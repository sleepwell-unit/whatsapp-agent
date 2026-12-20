const form = document.querySelector('#password-form');
const message = document.querySelector('#password-message');

form?.addEventListener('submit', async event => {
  event.preventDefault();
  const button = form.querySelector('button[type="submit"]');
  button.disabled = true;
  message.textContent = '';
  message.className = 'settings-message';
  try {
    const body = Object.fromEntries(new FormData(form));
    const response = await fetch('/api/auth/password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Password gagal diperbarui.');
    form.reset();
    message.textContent = result.message;
    message.classList.add('success');
  } catch (error) {
    message.textContent = error.message || 'Password gagal diperbarui.';
    message.classList.add('error');
  } finally {
    button.disabled = false;
  }
});
