# Organização de Vídeos — site em link

Sistema para a Bia e o Heliton acessarem pelo mesmo link, no celular ou no
computador: demandas **Non-Shop** e **TikTok Shop**, etapas
**Para editar → Editado → Entregue → Postado**, contadores de 7 dias,
15 dias, 1 mês e total, e aba **Drive** para enviar os vídeos prontos.

- **Entregue é automático**: só acontece quando o vídeo é enviado pro Drive
  e o envio confirma. Não tem botão manual.
- **Postado é manual** (trabalho do Heliton).
- Só entram os e-mails autorizados:
  `biancasousaleandro@gmail.com` e `helitonsousashop@gmail.com`
  (já estão no código; se um dia trocar, mude em `js/firebase-config.js`
  **e** em `firestore.rules`, nos dois lugares).

O site usa serviços gratuitos do Google: **Firebase** (login, dados em tempo
real e hospedagem do link) e **Google Drive** (onde os vídeos ficam).

---

## Passo a passo (só precisa fazer uma vez)

### 1. Criar o projeto no Firebase

1. Entre em <https://console.firebase.google.com> com a sua conta Google.
2. Clique em **Adicionar projeto**, dê um nome (ex.: `organizacao-de-videos`)
   e conclua a criação (pode desativar o Google Analytics, não precisa).

### 2. Ativar o login com Google

1. No menu do projeto: **Criação → Authentication → Vamos começar**.
2. Na aba **Método de login**, clique em **Google**, ative, escolha seu
   e-mail de suporte e salve.

### 3. Criar o banco de dados (Firestore)

1. No menu: **Criação → Firestore Database → Criar banco de dados**.
2. Escolha **Iniciar no modo de produção** e a região mais perto
   (ex.: `southamerica-east1` — São Paulo). Conclua.
3. Na aba **Regras** do Firestore, apague o que estiver lá, cole todo o
   conteúdo do arquivo **`firestore.rules`** desta pasta e clique em
   **Publicar**. (Essas regras garantem que só vocês dois acessam os dados.)

### 4. Pegar a configuração e colar no código

1. No Firebase, clique na engrenagem ⚙️ → **Configurações do projeto**.
2. Em **Seus apps**, clique no ícone **`</>`** (Web), dê um apelido
   (ex.: `site`) e registre o app.
3. Vai aparecer um bloco `firebaseConfig` com `apiKey`, `authDomain` etc.
4. Abra o arquivo **`js/firebase-config.js`** desta pasta e troque cada
   `COLE_AQUI...` pelo valor correspondente. Salve.

### 5. Conectar o Drive (Client ID)

Isso permite que o site envie vídeos pro Drive de cada um de vocês.

1. Entre em <https://console.cloud.google.com> e selecione o **mesmo
   projeto** que você criou no Firebase (no topo da página).
2. Menu **APIs e serviços → Biblioteca**: procure **Google Drive API**
   e clique em **Ativar**.
3. Menu **APIs e serviços → Tela de consentimento OAuth**:
   - Tipo de usuário: **Externo**. Preencha nome do app
     (ex.: `Organização de Vídeos`) e seu e-mail. Salve e continue.
   - Em **Usuários de teste**, adicione os dois e-mails:
     `biancasousaleandro@gmail.com` e `helitonsousashop@gmail.com`.
     (Como o app é só pra vocês, ele fica em modo de teste mesmo — é normal
     o Google mostrar um aviso de "app não verificado" na primeira
     autorização; clique em **Avançado → Acessar mesmo assim**.)
4. Menu **APIs e serviços → Credenciais → Criar credenciais →
   ID do cliente OAuth**:
   - Tipo: **Aplicativo da Web**.
   - Em **Origens JavaScript autorizadas**, adicione o endereço do site
     (você vai ter esse endereço no passo 6; ex.:
     `https://organizacao-de-videos.web.app`). Se ainda não tiver, crie a
     credencial e volte aqui depois para adicionar.
   - Crie e copie o **ID do cliente** (termina com
     `.apps.googleusercontent.com`).
5. Cole esse ID em `js/firebase-config.js`, no lugar de
   `COLE_AQUI_O_CLIENT_ID.apps.googleusercontent.com`. Salve.

### 6. Publicar o site (gerar o link)

No computador, dentro desta pasta (`sistema-videos-link`):

```bash
npm install -g firebase-tools   # só na primeira vez
firebase login                  # entra com a sua conta Google
firebase use --add              # escolha o projeto criado no passo 1
firebase deploy                 # publica o site e as regras
```

No final aparece o link, algo como
`https://organizacao-de-videos.web.app` — esse é o link pra você e o
Heliton usarem. 🎉

> Não esqueça de voltar no passo 5.4 e adicionar esse link em
> **Origens JavaScript autorizadas**, senão o envio pro Drive não funciona.

Para publicar uma alteração futura no código, é só rodar `firebase deploy`
de novo dentro da pasta.

---

## Como usar no dia a dia

1. Abra o link e clique em **Entrar com Google** (cada um com seu e-mail).
   O que um faz aparece na hora na tela do outro.
2. **+ Nova demanda**: cadastre uma ou várias de uma vez (quantidade cria
   vídeos numerados em leva, separados por categoria).
3. Terminou de editar? Clique em **Marcar editado** e depois em
   **📁 Enviar pelo Drive**: escolha o arquivo e envie. Na primeira vez o
   Google pede autorização do Drive (cada um autoriza o próprio).
   O vídeo vai renomeado — ex.: `TikTok Shop — Vídeo 001 — Podcast.mp4` —
   para a pasta **Organização de Vídeos — Prontos**, na subpasta da
   categoria, e a demanda vira **Entregue** sozinha.
4. O Heliton baixa os vídeos pela aba **Drive** (ou direto na pasta) e,
   depois de postar, clica em **Marcar postado** na aba **Entregues**.

### Compartilhar a pasta do Drive entre vocês

No primeiro envio, a pasta **Organização de Vídeos — Prontos** é criada no
Drive de quem enviou. Para os dois verem os mesmos arquivos dentro do
Google Drive, quem criou a pasta deve compartilhá-la com o outro como
**Editor** (botão direito na pasta → Compartilhar). A lista de vídeos
prontos dentro do site já é compartilhada automaticamente entre vocês.

---

## Arquivos desta pasta

| Arquivo | O que é |
| --- | --- |
| `index.html` | A página do site |
| `css/styles.css` | Visual (responsivo: celular e computador) |
| `js/app.js` | O sistema: login, demandas, contadores, abas |
| `js/drive.js` | Envio de vídeos para o Google Drive |
| `js/firebase-config.js` | **Onde você cola a configuração** e os e-mails autorizados |
| `firestore.rules` | Regras de segurança (só os e-mails autorizados) |
| `firebase.json` | Configuração da publicação |
| `README.md` | Este guia |

## Problemas comuns

- **Aparece a tela "Falta só colar a configuração"** → o passo 4 não foi
  feito ou o site não foi republicado depois (`firebase deploy`).
- **"E-mail não autorizado"** → entrou com outra conta Google, ou o e-mail
  não está na lista em `js/firebase-config.js` e `firestore.rules`.
- **Erro ao enviar pro Drive** → confira se o link do site foi adicionado
  em **Origens JavaScript autorizadas** (passo 5.4) e se os dois e-mails
  estão como **Usuários de teste** (passo 5.3).
- **Aviso "app não verificado"** → normal para app privado em teste;
  clique em **Avançado → Acessar Organização de Vídeos (não seguro)**.
