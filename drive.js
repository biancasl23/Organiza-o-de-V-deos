// ============================================================
// Google Drive via API, com o token OAuth do usuário logado.
// Escopo drive.file: o site só enxerga arquivos/pastas que ele
// mesmo criou (ou que foram compartilhados com ele pelo app).
// Cada pessoa (Bia e sócio) conecta o próprio Drive.
// ============================================================

const SCOPE = "https://www.googleapis.com/auth/drive.file";
const API = "https://www.googleapis.com/drive/v3";
const UPLOAD_API = "https://www.googleapis.com/upload/drive/v3";
const CHUNK = 8 * 1024 * 1024; // 8 MB por pedaço (múltiplo de 256 KB)

export class DriveClient {
  constructor(clientId) {
    this.clientId = clientId;
    this.token = null;
    this.tokenClient = null;
  }

  // Pede autorização ao Google (abre a janelinha de consentimento).
  // Reaproveita o token enquanto ele estiver válido.
  getToken() {
    if (this.token && this.token.expiresAt > Date.now() + 60_000) {
      return Promise.resolve(this.token.value);
    }
    return new Promise((resolve, reject) => {
      if (!window.google?.accounts?.oauth2) {
        reject(new Error("O login do Google ainda não carregou. Recarregue a página e tente de novo."));
        return;
      }
      if (!this.tokenClient) {
        this.tokenClient = window.google.accounts.oauth2.initTokenClient({
          client_id: this.clientId,
          scope: SCOPE,
          callback: () => {},
        });
      }
      this.tokenClient.callback = (resp) => {
        if (resp.error) {
          reject(new Error("Autorização do Drive não concluída: " + resp.error));
          return;
        }
        this.token = {
          value: resp.access_token,
          expiresAt: Date.now() + (resp.expires_in || 3600) * 1000,
        };
        resolve(this.token.value);
      };
      this.tokenClient.error_callback = (err) => {
        reject(new Error("Janela de autorização fechada ou bloqueada. Tente de novo."));
      };
      this.tokenClient.requestAccessToken();
    });
  }

  async api(path, options = {}) {
    const token = await this.getToken();
    const resp = await fetch(API + path, {
      ...options,
      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
        ...(options.headers || {}),
      },
    });
    if (!resp.ok) {
      const text = await resp.text().catch(() => "");
      throw new Error(`Erro do Drive (${resp.status}): ${text.slice(0, 200)}`);
    }
    return resp.json();
  }

  async findFolder(name, parentId = null) {
    const safe = name.replace(/'/g, "\\'");
    let q = `name='${safe}' and mimeType='application/vnd.google-apps.folder' and trashed=false`;
    if (parentId) q += ` and '${parentId}' in parents`;
    const data = await this.api(
      `/files?q=${encodeURIComponent(q)}&fields=files(id,name,webViewLink)&pageSize=10`
    );
    return data.files?.[0] || null;
  }

  async createFolder(name, parentId = null) {
    const body = { name, mimeType: "application/vnd.google-apps.folder" };
    if (parentId) body.parents = [parentId];
    return this.api("/files?fields=id,name,webViewLink", {
      method: "POST",
      body: JSON.stringify(body),
    });
  }

  async ensureFolder(name, parentId = null) {
    return (await this.findFolder(name, parentId)) || this.createFolder(name, parentId);
  }

  // Garante: pasta principal + subpastas Non-Shop e TikTok Shop.
  // Se já existirem IDs salvos (settings), usa eles; senão procura/cria.
  async ensureStructure(mainFolderName, saved = {}) {
    let main = null;
    if (saved.folderId) {
      try {
        main = await this.api(`/files/${saved.folderId}?fields=id,name,webViewLink`);
      } catch {
        main = null; // sem acesso a essa pasta com esta conta: cria/procure a própria
      }
    }
    if (!main) main = await this.ensureFolder(mainFolderName);

    const sub = {};
    for (const [key, label] of [["non_shop", "Non-Shop"], ["tiktok_shop", "TikTok Shop"]]) {
      let folder = null;
      const savedId = saved.subfolders?.[key];
      if (savedId && main.id === saved.folderId) {
        try {
          folder = await this.api(`/files/${savedId}?fields=id,name,webViewLink`);
        } catch {
          folder = null;
        }
      }
      if (!folder) folder = await this.ensureFolder(label, main.id);
      sub[key] = folder;
    }
    return { main, sub };
  }

  // Upload resumível em pedaços, com progresso (0–100).
  async uploadFile(file, folderId, fileName, onProgress = () => {}) {
    const token = await this.getToken();

    const start = await fetch(`${UPLOAD_API}/files?uploadType=resumable`, {
      method: "POST",
      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
        "X-Upload-Content-Type": file.type || "application/octet-stream",
        "X-Upload-Content-Length": String(file.size),
      },
      body: JSON.stringify({ name: fileName, parents: [folderId] }),
    });
    if (!start.ok) {
      throw new Error(`Não consegui iniciar o envio (${start.status}).`);
    }
    const sessionUrl = start.headers.get("Location");
    if (!sessionUrl) throw new Error("O Drive não retornou a sessão de envio.");

    let offset = 0;
    while (offset < file.size) {
      const end = Math.min(offset + CHUNK, file.size);
      const chunk = file.slice(offset, end);
      const resp = await fetch(sessionUrl, {
        method: "PUT",
        headers: {
          "Content-Length": String(chunk.size),
          "Content-Range": `bytes ${offset}-${end - 1}/${file.size}`,
        },
        body: chunk,
      });
      if (resp.status === 308) {
        // Continua: o Drive informa até onde recebeu.
        const range = resp.headers.get("Range");
        offset = range ? parseInt(range.split("-")[1], 10) + 1 : end;
      } else if (resp.ok) {
        onProgress(100);
        return resp.json(); // arquivo criado
      } else {
        throw new Error(`Falha no envio (${resp.status}). Tente de novo.`);
      }
      onProgress(Math.round((offset / file.size) * 100));
    }
    // Arquivo de tamanho 0 ou término sem corpo: busca pelo nome na pasta.
    throw new Error("Envio terminou sem confirmação do Drive. Confira a pasta antes de reenviar.");
  }

  async getFile(fileId) {
    return this.api(`/files/${fileId}?fields=id,name,size,webViewLink,createdTime`);
  }
}
