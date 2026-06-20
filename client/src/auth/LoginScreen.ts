import type { App } from './AuthManager';
import { api } from '../net/api';

export function renderLoginScreen(app: App) {
  const el = document.createElement('div');
  el.className = 'screen';
  el.innerHTML = `
    <div class="panel">
      <h1>Boop Shoot</h1>
      <p class="subtitle">Cyberpunk Deathmatch Multiplayer</p>
      <div class="form-group">
        <label>Usuário</label>
        <input id="username" type="text" autocomplete="username" />
      </div>
      <div class="form-group">
        <label>Senha</label>
        <input id="password" type="password" autocomplete="current-password" />
      </div>
      <div class="form-actions">
        <button class="primary" id="login-btn">Entrar</button>
        <button class="link-btn" id="register-link">Criar conta</button>
      </div>
      <p class="error-msg hidden" id="error"></p>
    </div>
  `;
  app.container.appendChild(el);

  const errorEl = el.querySelector('#error') as HTMLElement;
  const showError = (msg: string) => {
    errorEl.textContent = msg;
    errorEl.classList.remove('hidden');
  };

  el.querySelector('#register-link')!.addEventListener('click', () => app.navigate('register'));

  el.querySelector('#login-btn')!.addEventListener('click', async () => {
    const username = (el.querySelector('#username') as HTMLInputElement).value.trim();
    const password = (el.querySelector('#password') as HTMLInputElement).value;
    if (!username || !password) {
      showError('Preencha usuário e senha');
      return;
    }
    try {
      const res = await api.login(username, password);
      app.setUser(res.token, res.user);
    } catch (e) {
      showError(e instanceof Error ? e.message : 'Erro ao entrar');
    }
  });

  (el.querySelector('#password') as HTMLInputElement).addEventListener('keydown', (e) => {
    if (e.key === 'Enter') (el.querySelector('#login-btn') as HTMLButtonElement).click();
  });
}
