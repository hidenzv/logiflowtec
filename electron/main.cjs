const { app, BrowserWindow, Menu, globalShortcut } = require("electron");
const path = require("path");

function createWindow() {
  const win = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1024,
    minHeight: 700,
    backgroundColor: "#ffffff",
    title: "Sistema de Entregas",
    icon: path.join(__dirname, "icon.ico"),
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  Menu.setApplicationMenu(null);
  const indexPath = path.join(__dirname, "..", "dist-electron-renderer", "index.html");
  win.loadFile(indexPath);

  // F12 toggles DevTools so users can diagnose issues
  win.webContents.on("before-input-event", (_event, input) => {
    if (input.key === "F12") win.webContents.toggleDevTools();
  });

  // Show a fallback message if the renderer fails to load
  win.webContents.on("did-fail-load", (_e, code, desc) => {
    win.webContents.executeJavaScript(`document.body.innerText = 'Falha ao carregar (${code}): ${desc.replace(/'/g, "")}'`);
  });
}

app.whenReady().then(() => {
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  globalShortcut.unregisterAll();
  if (process.platform !== "darwin") app.quit();
});
