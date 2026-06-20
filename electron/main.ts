import { app, BrowserWindow, ipcMain } from 'electron';
import * as path from 'path';
import Store from 'electron-store';

const store = new Store();
const isDev = !app.isPackaged;
const API_URL = process.env.VITE_API_URL || 'http://localhost:9001';

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 720,
    title: 'Boop Shoot',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  if (isDev) {
    win.loadURL('http://localhost:5173');
    win.webContents.openDevTools();
  } else {
    win.loadFile(path.join(__dirname, '../../client/dist/index.html'));
  }
}

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});

ipcMain.handle('get-version', () => app.getVersion());
ipcMain.handle('get-platform', () => process.platform);
ipcMain.handle('get-api-url', () => API_URL);
ipcMain.handle('get-token', () => store.get('boop_token'));
ipcMain.handle('set-token', (_e, token: string) => store.set('boop_token', token));
ipcMain.handle('clear-token', () => store.delete('boop_token'));
