# VetCare — Sistema de Gestão Veterinária

Projeto desenvolvido para a avaliação prática do SENAI. Aplicação web em JavaScript com Supabase (PostgreSQL + Auth), voltada ao gerenciamento de tutores, pets e agendamentos.

## 1. Requisitos atendidos

- Login e criação de conta com Supabase Auth.
- Tela principal com identificação do usuário, resumo e opção de sair.
- Cadastro, consulta, pesquisa, edição e exclusão de tutores.
- CPF armazenado criptografado no PostgreSQL por `pgcrypto`; chave guardada no Supabase Vault.
- Cadastro, consulta, edição e exclusão de pets, sempre associados a um tutor.
- Cadastro, consulta, edição e exclusão de agendamentos.
- Agendamentos ordenados por data e horário, exibindo pet e tutor.
- RLS (Row Level Security) para separar os dados de cada usuário.
- Diagrama entidade-relacionamento em `docs/der.png`.

## 2. Tecnologias

- JavaScript (ES Modules)
- HTML5 e CSS3
- Vite
- Supabase JavaScript Client
- Supabase Auth
- PostgreSQL, Row Level Security, pgcrypto e Supabase Vault

## 3. Configuração do Supabase

1. Acesse https://supabase.com e crie um projeto.
2. Abra **Project Settings > API**.
3. Copie a **Project URL** e a chave **anon/public**.
4. Abra `sistema/src/supabase-config.js` e substitua os valores de exemplo:

```js
export const SUPABASE_URL = 'https://SEU-PROJETO.supabase.co';
export const SUPABASE_ANON_KEY = 'SUA_CHAVE_ANON_PUBLIC';
```

Use somente a chave `anon`/`publishable` no navegador. **Nunca use `service_role` no frontend ou no GitHub.**

5. No painel do Supabase, abra **SQL Editor > New query**.
6. Copie e execute o conteúdo de `saep_db.sql` (também disponível em `supabase/saep_db.sql`).
7. No SQL Editor, gere uma chave longa e aleatória e execute uma única vez (substitua o exemplo):

```sql
select vault.create_secret(
  'COLOQUE_AQUI_UMA_CHAVE_LONGA_E_ALEATORIA_COM_PELO_MENOS_32_CARACTERES',
  'vetcare_cpf_key',
  'Chave de criptografia do CPF VetCare'
);
```

A chave fica no Vault do banco, não no código JavaScript. Não publique essa chave.

8. Em **Authentication > URL Configuration**, para desenvolvimento local, adicione `http://localhost:5173` aos Redirect URLs se necessário.
9. Em **Authentication > Providers > Email**, mantenha o provedor Email habilitado. Se a confirmação de e-mail estiver ligada, confirme o endereço antes de entrar.

## 4. Executar no computador (Windows)

Instale o Node.js LTS: https://nodejs.org/

Abra o PowerShell dentro da pasta `sistema` (dentro da pasta extraída) e execute:

```powershell
npm install
npm run dev
```

Abra o endereço apresentado no terminal, normalmente `http://localhost:5173`.

Para verificar a versão de produção:

```powershell
npm run build
npm run preview
```

## 5. Teste funcional sugerido

1. Crie uma conta na tela inicial e entre no sistema.
2. Cadastre três tutores com dados fictícios.
3. Cadastre pelo menos três pets, vinculando cada um a um tutor.
4. Cadastre pelo menos três agendamentos.
5. Pesquise um tutor, edite um telefone e confira a alteração.
6. Edite a data de um agendamento e confira a ordenação.
7. Saia e entre novamente para verificar a persistência dos dados.

### Inserção de dados de teste pelo SQL

O final de `supabase/saep_db.sql` contém um bloco opcional comentado para criar três tutores, três pets e três agendamentos. Depois de criar sua conta e configurar a chave do Vault:

- Abra **Authentication > Users** e copie o UUID da sua conta.
- No bloco de teste, substitua `COLE_AQUI_O_UUID_DO_USUARIO` pelo UUID.
- Remova os marcadores `/*` e `*/` que envolvem o bloco.
- Execute o bloco uma única vez no SQL Editor.

Os CPFs do exemplo são fictícios e não devem ser usados como dados reais.

## 6. Estrutura de pastas

```text
VetCare_Lorena_Fontana_Souza/
├── README.md
├── documentacao.pdf
├── saep_db.sql
├── sistema/
│   ├── index.html
│   ├── package.json
│   └── src/
│   ├── main.js
│   ├── style.css
│   └── supabase-config.js
├── supabase/
│   └── saep_db.sql
└── docs/
    ├── der.png
    └── documentacao.md
```

## 7. Segurança e observações

- O Supabase Auth controla a identidade do usuário.
- As políticas RLS restringem consultas e alterações aos registros do usuário autenticado.
- O CPF é criptografado no banco com `pgcrypto`; a chave de criptografia é armazenada no Supabase Vault.
- A aplicação não utiliza nem deve receber a chave `service_role`.
- A função `list_tutors` retorna o CPF descriptografado somente para a sessão autenticada que é proprietária do registro.
- Para uma implantação real, configure políticas de senha, confirmação de e-mail, backup e monitoramento no Supabase.

## 8. Entregas

- `documentacao.pdf`: documentação técnica incluída no pacote.
- `der.png`: diagrama entidade-relacionamento.
- `saep_db.sql`: script de criação e população do banco.
- `sistema/`: código-fonte da aplicação (nesta estrutura, os arquivos do sistema ficam na raiz e em `src/`).

**Desenvolvimento:** Lorena Fontana Souza  
**Projeto:** VetCare — Gestão Veterinária  
**Instituição:** SENAI


## Atualização visual — VetCare Premium

A interface foi refinada com uma identidade visual mais profissional:
- Paleta verde-petróleo, verde sálvia, branco e cinzas suaves.
- Navegação lateral, cartões de indicadores e agenda com hierarquia visual aprimorada.
- Ícones vetoriais Lucide, sem emojis nos componentes da interface.
- Painel de destaque com fotografia de cachorro fornecida como referência.
- Layout responsivo para desktop, tablet e celular.
- Ícone da aba do navegador com patinha (🐾), em `sistema/public/paw.svg`.

### Personalizações rápidas

- **Foto do cachorro:** altere o endereço `src` da imagem em `sistema/src/main.js`, dentro de `renderDashboard()`.
- **Ícone da aba:** substitua `sistema/public/paw.svg` por outro SVG e mantenha o nome `paw.svg`, ou altere o caminho no `sistema/index.html`.
- **Cores e aparência:** edite `sistema/src/style.css`.
- **Supabase:** mantenha a URL e a chave pública em `sistema/src/supabase-config.js`. Nunca use a chave `service_role` no navegador.

### Executar

Abra o terminal dentro da pasta `sistema`:

```bash
npm install
npm run dev
```

A biblioteca de ícones Lucide é carregada por CDN com versão fixada no `sistema/index.html`. A fotografia é carregada pelo endereço de imagem informado; ambos precisam de conexão com a internet.


## 9. Recursos avançados — Fotos, ficha clínica e calendário

A versão aprimorada inclui cartões com foto dos pets, ficha individual, histórico de consultas, registro de vacinas, acompanhamento de peso com gráfico, filtros de status e calendário mensal.

### Atualização do banco

Depois de atualizar os arquivos do projeto, execute no Supabase SQL Editor o arquivo `supabase/vetcare_recursos_avancados.sql`. A migração é aditiva e não apaga as tabelas existentes. Ela cria as tabelas de vacinação e pesagem, adiciona `photo_path` aos pets e configura o bucket privado `pet-photos` com políticas por usuário.

### Fotos privadas

As fotos têm limite de 5 MB e são armazenadas no bucket privado `pet-photos`. O caminho começa pelo UUID da conta autenticada e as políticas do Storage impedem que outra conta consulte os arquivos. A interface usa URLs assinadas temporárias para exibir as imagens.

### Importante sobre a configuração

Antes de substituir os arquivos locais, mantenha sua URL e chave pública do Supabase em `sistema/src/supabase-config.js` (e na cópia `src/supabase-config.js`, se usar a raiz). O ZIP de origem enviado continha valores de exemplo nesse arquivo. Use apenas a chave `anon`/`publishable`; nunca publique a chave `service_role`.
