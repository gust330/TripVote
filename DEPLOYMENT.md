# Publicar o TripVote

## Supabase

1. Cria ou seleciona o projeto Supabase da aplicação.
2. Aplica as migrações por ordem pelo SQL Editor ou pelo fluxo de migrações do Supabase. Numa instalação existente, aplica apenas as migrações em falta.
   - [Planeamento e arquivo de salas antigas](supabase/migrations/202611230001_trip_planner.sql)
   - [Preferências primeiro e ideias sem data](supabase/migrations/202612020001_preferences_first.sql)
   - [Contas verificadas por email](supabase/migrations/202612030001_verified_accounts.sql)
3. Copia o URL do projeto e a chave publicável do projeto. A chave legada `anon` também funciona. Mantém a chave `service_role` fora do frontend.

Coloca estas variáveis em `.env.local` para desenvolvimento e nas definições do serviço de alojamento para a build publicada.

```dotenv
VITE_SUPABASE_URL=https://<projeto>.supabase.co
VITE_SUPABASE_ANON_KEY=<chave-publicavel-ou-anon>
```

## Login por código

1. Em **Authentication**, ativa o fornecedor de email e mantém a confirmação de email ativa.
2. Nos modelos **Magic Link** e **Confirm signup**, usa `{{ .Token }}` para mostrar o código no corpo do email. Configura o URL do site para o domínio público da aplicação. [Modelos de email do Supabase](https://supabase.com/docs/guides/auth/auth-email-templates)
3. Configura SMTP para enviar códigos aos amigos fora da equipa do Supabase. O serviço de email predefinido do Supabase destina-se a testes com a equipa do projeto. Guarda as credenciais de SMTP nas definições de Auth do Supabase. [Configuração de SMTP](https://supabase.com/docs/guides/auth/auth-smtp)

Cada conta com email verificado tem uma participação por grupo. O email fica no serviço de autenticação. Um membro de um grupo partilhado criado antes do login pode abrir o convite no navegador original e associar o acesso à sua conta verificada. Os links antigos de seis caracteres abrem o arquivo de resultados agregados após o login.

## Alojamento

Usa HTTPS e serve `dist/` como site estático. Corre `npm ci`, define as duas variáveis e corre `npm run build`. As rotas de viagem usam fragmentos de URL e funcionam sem regras de reescrita. Em Vercel, usa o preset Vite, o comando de build `npm run build` e a pasta de saída `dist`.

Depois de publicar, cria uma viagem de verificação e abre o convite numa janela privada. Confirma que as duas contas recebem códigos, que a segunda pessoa consegue enviar preferências e que o plano aparece depois de o organizador registar o destino. Se atualizaste uma instalação existente, abre também um link antigo e verifica o arquivo.
