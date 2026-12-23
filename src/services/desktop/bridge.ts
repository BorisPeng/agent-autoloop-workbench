export interface DesktopBridge {
  chooseDirectory: () => Promise<string | null>;
  chooseFile: () => Promise<string | null>;
}

declare global {
  interface Window {
    workbench?: DesktopBridge;
  }
}

export const desktop = {
  available: () => Boolean(window.workbench?.chooseDirectory),
  chooseDirectory: () => window.workbench?.chooseDirectory() ?? Promise.resolve(null),
  chooseFile: () => window.workbench?.chooseFile() ?? Promise.resolve(null),
};
