import { api, clearAuth, loadUser, saveAuth, type UserProfile } from '../net/api';
import { renderLoginScreen } from './LoginScreen';
import { renderRegisterScreen } from './RegisterScreen';
import { renderMainLobby } from '../lobby/MainLobby';

export type Screen = 'login' | 'register' | 'mainLobby' | 'roomLobby' | 'game' | 'offline';

export class App {
  container: HTMLElement;
  user: UserProfile | null = null;
  currentRoomId: string | null = null;
  screen: Screen = 'login';
  onScreenChange: ((screen: Screen) => void) | null = null;

  constructor(container: HTMLElement) {
    this.container = container;
    this.user = loadUser();
  }

  async init() {
    if (this.user) {
      try {
        this.user = await api.me();
        saveAuth(localStorage.getItem('boop_token')!, this.user);
        this.navigate('mainLobby');
        return;
      } catch {
        clearAuth();
        this.user = null;
      }
    }
    this.navigate('login');
  }

  navigate(screen: Screen) {
    this.screen = screen;
    this.onScreenChange?.(screen);
    this.container.innerHTML = '';

    switch (screen) {
      case 'login':
        renderLoginScreen(this);
        break;
      case 'register':
        renderRegisterScreen(this);
        break;
      case 'mainLobby':
        if (this.user) renderMainLobby(this);
        break;
    }
  }

  setUser(token: string, user: UserProfile) {
    saveAuth(token, user);
    this.user = user;
    this.navigate('mainLobby');
  }

  logout() {
    clearAuth();
    this.user = null;
    this.currentRoomId = null;
    this.navigate('login');
  }
}
