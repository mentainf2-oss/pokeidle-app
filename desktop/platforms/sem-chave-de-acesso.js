// Login da Twitch e da Kick sem a janela "Segurança do Windows — Escolher uma chave de acesso".
// A Twitch pede a chave de acesso (passkey) sozinha quando a pessoa digita o usuário. Dentro do app ela não funciona
// e a janela só atrapalha (relato com vídeo, 03/12/2026). Sem ela, o site cai no login normal: senha, Google, Apple…
// Roda só nas sessões da Twitch e da Kick (registerPreloadScript em platforms/).
const { contextBridge } = require('electron');

try {
  contextBridge.executeInMainWorld({
    func: () => {
      try {
        const recusar = () => Promise.reject(new DOMException('Chave de acesso não disponível no app', 'NotAllowedError'));
        if (navigator.credentials) {
          navigator.credentials.get = recusar;
          navigator.credentials.create = recusar;
        }
        Object.defineProperty(window, 'PublicKeyCredential', { value: undefined, configurable: true });
      } catch {}
    },
  });
} catch {}
