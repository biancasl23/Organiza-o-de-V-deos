// ============================================================
// CONFIGURAÇÃO — cole aqui os dados do SEU projeto no Firebase
// (passo a passo no README.md). Enquanto os valores abaixo
// estiverem com "COLE_AQUI", o site mostra a tela de configuração.
// ============================================================

export const firebaseConfig = {
  apiKey: "AIzaSyB0byrQPTI0HwVnN82D3wRBC9-T77aXjGE",
  authDomain: "projeto-shop-45396.firebaseapp.com",
  projectId: "projeto-shop-45396",
  storageBucket: "projeto-shop-45396.firebasestorage.app",
  messagingSenderId: "528899980870",
  appId: "1:528899980870:web:24b28268d54b3aa1189447",
  measurementId: "G-FZF2EF5DCD",
};

// Client ID OAuth (para conectar o Google Drive).
// Fica em: Google Cloud Console → APIs e serviços → Credenciais.
// Veja o passo a passo no README.md, parte "Conectar o Drive".
export const googleClientId = "528899980870-55s26g1tufldqn373cdrom3clbh42o6l.apps.googleusercontent.com";

// E-mails que podem entrar no sistema (o seu e o do seu sócio).
// Só quem estiver nesta lista consegue acessar, mesmo logando com Google.
// Lembre de colocar os MESMOS e-mails no arquivo firestore.rules.
export const authorizedEmails = [
  "biancasousaleandro@gmail.com", // Bia
  "helitonsousashop@gmail.com", // Heliton (sócio)
];

// Nome da pasta principal no Drive (pode deixar assim).
export const driveFolderName = "Organização de Vídeos — Prontos";

export const isConfigured =
  !firebaseConfig.apiKey.includes("COLE_AQUI") &&
  !firebaseConfig.projectId.includes("COLE_AQUI");
