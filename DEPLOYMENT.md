# Publicar o TripVote

## Supabase

1. Cria ou seleciona o projeto Supabase da aplicação.
2. Aplica as migrações por ordem pelo SQL Editor ou pelo fluxo de migrações do Supabase. Numa instalação que já tenha a primeira, aplica só a segunda.
   - [Planeamento e arquivo de salas antigas](supabase/migrations/202611230001_trip_planner.sql)
   - [Preferências primeiro e ideias sem data](supabase/migrations/202612020001_preferences_first.sql)
3. Copia o URL do projeto e a chave publicável do projeto. A chave legada `anon` também funciona. Mantém a chave `service_role` fora do frontend.

Coloca estas variáveis em `.env.local` para desenvolvimento e nas definições do serviço de alojamento para a build publicada.

```dotenv
VITE_SUPABASE_URL=https://<projeto>.supabase.co
VITE_SUPABASE_ANON_KEY=<chave-publicavel-ou-anon>
```

As tabelas novas ficam num esquema privado. A API valida a credencial do participante e as permissões do organizador. A aplicação usa consultas periódicas para sincronizar o plano. Uma viagem admite até 32 participantes e 240 registos de planeamento.

Em instalações existentes, prepara primeiro a build nova. A primeira migração retira o acesso direto às tabelas antigas. Coordena a mudança com a publicação da build. Os links de seis caracteres abrem um arquivo de resultados agregados na versão nova. Os votos antigos ficam guardados, e os grupos podem abrir uma nova viagem para colaborar no planeamento.

## Alojamento

Usa HTTPS e serve `dist/` como site estático. Corre `npm ci`, define as duas variáveis e corre `npm run build`. As rotas de viagem usam fragmentos de URL e funcionam sem regras de reescrita. Em Vercel, usa o preset Vite, o comando de build `npm run build` e a pasta de saída `dist`.

Depois de publicar, cria uma viagem de verificação e abre o convite numa janela privada. Confirma que a segunda pessoa consegue enviar preferências e que o plano aparece depois de o organizador registar o destino. Se atualizaste uma instalação existente, abre também um link antigo e verifica o arquivo.
