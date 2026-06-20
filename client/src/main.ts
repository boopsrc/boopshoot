import { App } from './auth/AuthManager';
import './style.css';

const app = new App(document.getElementById('app')!);
app.init();
