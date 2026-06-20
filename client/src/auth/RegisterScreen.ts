import type { App } from './AuthManager';
import { api } from '../net/api';

const USERNAME_RE = /^[a-zA-Z0-9_]{3,20}$/;

function validateRegisterInput(username: string, password: string, displayName: string): string | null {
  if (!USERNAME_RE.test(username)) {
    return 'Usuário: 3–20 caracteres (letras, números ou _)';
  }
  if (password.length < 6) {
    return 'Senha: mínimo 6 caracteres';
  }
  if (displayName.length < 2 || displayName.length > 16) {
    return 'Nome de exibição: 2–16 caracteres';
  }
  return null;
}

export function renderRegisterScreen(app: App) {
  const el = document.createElement('div');
  el.className = 'screen';
  el.innerHTML = `
    <div class="panel">
      <h1>Criar Conta</h1>
      <p class="subtitle">Escolha seu nome de operador neon</p>
      <div class="form-group">
        <label>Usuário</label>
        <input id="username" type="text" autocomplete="username" placeholder="ex: neon_player" />
      </div>
      <div class="form-group">
        <label>Nome de exibição</label>
        <input id="displayName" type="text" placeholder="Seu nome no jogo" />
      </div>
      <div class="form-group">
        <label>Senha</label>
        <input id="password" type="password" autocomplete="new-password" placeholder="Mínimo 6 caracteres" />
      </div>
      <div class="form-actions">
        <button class="primary" id="register-btn">Registrar</button>
        <button class="link-btn" id="login-link">Já tenho conta</button>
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

  el.querySelector('#login-link')!.addEventListener('click', () => app.navigate('login'));

  el.querySelector('#register-btn')!.addEventListener('click', async () => {
    const username = (el.querySelector('#username') as HTMLInputElement).value.trim();
    const displayName = (el.querySelector('#displayName') as HTMLInputElement).value.trim();
    const password = (el.querySelector('#password') as HTMLInputElement).value.trim();

    if (!username || !displayName || !password) {
      showError('Preencha todos os campos');
      return;
    }

    const clientErr = validateRegisterInput(username, password, displayName);
    if (clientErr) {
      showError(clientErr);
      return;
    }

    try {
      const res = await api.register(username, password, displayName);
      app.setUser(res.token, res.user);
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Erro ao registrar';
      showError(msg);
    }
  });
}
