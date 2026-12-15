const path = require('node:path');

/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    path.join(__dirname, 'index.html'),
    path.join(__dirname, 'src/**/*.{ts,tsx}')
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['var(--vscode-font-family)', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['var(--vscode-editor-font-family)', 'ui-monospace', 'monospace']
      },
      colors: {
        vsc: {
          bg: 'var(--vscode-editor-background)',
          sidebar: 'var(--vscode-sideBar-background)',
          card: 'var(--vscode-editorWidget-background)',
          cardHover: 'var(--vscode-list-hoverBackground)',
          fg: 'var(--vscode-foreground)',
          muted: 'var(--vscode-descriptionForeground)',
          border: 'var(--vscode-panel-border)',
          input: 'var(--vscode-input-background)',
          inputFg: 'var(--vscode-input-foreground)',
          inputBorder: 'var(--vscode-input-border)',
          button: 'var(--vscode-button-background)',
          buttonFg: 'var(--vscode-button-foreground)',
          buttonHover: 'var(--vscode-button-hoverBackground)',
          focus: 'var(--vscode-focusBorder)'
        }
      }
    }
  },
  plugins: []
};
