# Documentação de Software — VetCare

## 1. Identificação
**Sistema:** VetCare — Gestão Veterinária  
**Objetivo:** organizar o cadastro de tutores, pets e agendamentos de uma clínica veterinária.  
**Tecnologias:** JavaScript, HTML, CSS, Vite e Supabase.

## 2. Problema
O controle manual de agendamentos e informações de tutores e animais pode provocar duplicidade, perda de consultas e falhas de armazenamento. O VetCare centraliza esses registros em um banco de dados, com autenticação e regras de acesso.

## 3. Requisitos funcionais
- RF01 — Permitir criação de conta e login por e-mail e senha.
- RF02 — Exibir o nome do usuário autenticado e permitir sair do sistema.
- RF03 — Cadastrar, listar, pesquisar, editar e excluir tutores.
- RF04 — Armazenar o CPF do tutor criptografado no banco de dados.
- RF05 — Cadastrar, listar, editar e excluir pets.
- RF06 — Exigir a associação de cada pet a um tutor existente.
- RF07 — Cadastrar, listar, editar e excluir agendamentos.
- RF08 — Exibir agendamentos ordenados por data e horário.
- RF09 — Exibir, em cada agendamento, os dados relacionados ao tutor e ao pet.
- RF10 — Atualizar os dados no banco de dados após cada alteração.

## 4. Requisitos não funcionais
- RNF01 — Interface responsiva para computador e dispositivos móveis.
- RNF02 — Autenticação gerenciada pelo Supabase Auth.
- RNF03 — Controle de acesso por Row Level Security.
- RNF04 — CPF criptografado com pgcrypto e chave protegida no Supabase Vault.
- RNF05 — Persistência dos dados em PostgreSQL.
- RNF06 — Separação dos registros por usuário autenticado.

## 5. Regras de negócio
1. O acesso às funcionalidades internas exige autenticação.
2. O CPF deve possuir onze dígitos e é armazenado criptografado.
3. Um pet deve estar associado a um tutor cadastrado pelo mesmo usuário.
4. Um agendamento deve estar associado a um pet e ao tutor responsável por esse pet.
5. A listagem de agendamentos deve ser ordenada por data e horário.
6. O usuário só pode visualizar e modificar seus próprios registros.
7. Um tutor que possua pets vinculados não pode ser excluído até que os vínculos sejam resolvidos.
8. O status do agendamento deve ser Agendado, Concluído ou Cancelado.

## 6. Modelo de dados
### Tutor
- id (UUID, chave primária)
- user_id (UUID, chave estrangeira para auth.users)
- name (nome)
- cpf_encrypted (CPF criptografado)
- phone (telefone)
- email (e-mail)
- created_at e updated_at (datas de controle)

### Pet
- id (UUID, chave primária)
- user_id (UUID, chave estrangeira para auth.users)
- tutor_id (UUID, chave estrangeira para Tutor)
- name (nome)
- species (espécie)
- breed (raça)
- sex (sexo)
- birth_date (nascimento)
- created_at e updated_at

### Agendamento
- id (UUID, chave primária)
- user_id (UUID, chave estrangeira para auth.users)
- tutor_id (UUID, chave estrangeira para Tutor)
- pet_id (UUID, chave estrangeira para Pet)
- title (tipo de atendimento)
- appointment_date (data)
- appointment_time (horário)
- status (situação)
- notes (observações)
- created_at e updated_at

## 7. Segurança
O Supabase Auth gerencia a autenticação. As tabelas possuem RLS habilitado e políticas que comparam `user_id` com `auth.uid()`. O CPF é cifrado no banco usando pgcrypto. A chave simétrica é armazenada no Supabase Vault e utilizada por funções SQL; ela não é enviada ao navegador.

## 8. Fluxo de utilização
1. O usuário cria sua conta ou realiza login.
2. O sistema carrega os registros autorizados.
3. O usuário cadastra tutores.
4. O usuário cadastra pets e seleciona o tutor responsável.
5. O usuário registra os atendimentos e define data, horário e status.
6. O usuário pode pesquisar, editar e excluir registros conforme as regras de relacionamento.
7. Ao sair, a sessão é encerrada pelo Supabase Auth.

## 9. Instalação e execução
Instalar dependências com `npm install` e iniciar com `npm run dev`. Antes do primeiro acesso, configurar URL e chave pública do Supabase em `src/supabase-config.js`, executar `supabase/saep_db.sql` no SQL Editor e cadastrar a chave no Vault conforme o README.

## 10. Conclusão
O VetCare propõe uma solução centralizada para a rotina da clínica veterinária. A aplicação contempla autenticação, gerenciamento de tutores, pets e agendamentos, persistência relacional e mecanismos de proteção dos dados.
