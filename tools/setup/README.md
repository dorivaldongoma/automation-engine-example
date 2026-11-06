# Instalação da automação (`npm run automation`)

Prepara a máquina de quem acabou de clonar o repositório: uma só execução deixa a automação pronta a
correr, a faltar apenas os valores dos ficheiros de ambiente.

```bash
# 1. definir AUTOMATION_ENGINE_TOKEN (ver abaixo), fechar e reabrir o terminal e o IDE
npm run automation install
```

O script é `tools/setup/automation.js`, mantido pelo `@dorivaldongoma/automation-engine`. Só usa módulos
nativos do Node, por isso corre antes de existir `node_modules`. Para o actualizar para a versão do
motor instalada: `npx automation-init . --update-setup`. Se o npm se queixar do `.npmrc` (o token ainda não
está definido) antes de chegar ao script, corre-se sem o npm: `node tools/setup/automation.js install`.

## Quem faz o quê

| Situação                                          | Já existe                                                                                                    | O que se faz                                                                                                                                                                                                 |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Repositório novo                                  | Nada: `npx automation-init <pasta> …` cria `tools/setup/` e o script `automation` (`--no-setup` não os cria) | Definir o token e correr `npm run automation install`.                                                                                                                                                       |
| Repositório que já existe e passa a usar o motor  | O repositório, sem `tools/setup/`                                                                            | Instalar o motor (`npm install --save-exact @dorivaldongoma/automation-engine`, com o token), correr `npx automation-init . --update-setup` e versionar o que criou; a seguir, `npm run automation install`. |
| Clone de um repositório que já tem `tools/setup/` | `tools/setup/` e o script `automation`, versionados                                                          | Definir o token e correr `npm run automation install`; nada se instala no repositório.                                                                                                                       |

Mais tarde, quando o motor subir de versão, repete-se só o `npx automation-init . --update-setup`: troca o
`automation.js` (o README e o resto são do repositório).

## O que `install` faz

| #   | Passo                | O que acontece                                                                                                                                                                                                                                                                                                                                                                                                            |
| --- | -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Node e npm           | Lê o mínimo em `engines` do `package.json`. Se o Node for mais antigo, instala-o com o gestor que já o gere (Volta, fnm, nvm, nvm-windows, Homebrew, winget) e continua com ele. Idem o npm.                                                                                                                                                                                                                              |
| 2   | Token                | Confirma que `AUTOMATION_ENGINE_TOKEN` existe e pergunta ao GitHub Packages se dá acesso ao motor.                                                                                                                                                                                                                                                                                                                        |
| 3   | Dependências         | `npm ci` (ou `npm install` sem lock). Salta se `node_modules` já corresponde ao `package-lock.json`; `--force` obriga.                                                                                                                                                                                                                                                                                                    |
| 4   | Playwright           | `playwright install` com todos os browsers. Em Linux acrescenta `--with-deps` (pede `sudo`).                                                                                                                                                                                                                                                                                                                              |
| 5   | Ambientes            | Cria `.environments/` e `.auth/` e, para cada cliente e ambiente dos projectos activos do `playwright.config.ts`, o ficheiro `.environments/.env.<cliente>.<ambiente>` se ainda não existir. A pasta e o `.env` genérico (sem cliente, só com o cabeçalho) criam-se sempre; se o config não puder ser lido ou não tiver a estrutura esperada, só a criação dos ficheiros por cliente é ignorada e o resto corre na mesma. |
| 6   | Verificação e resumo | Confirma o orquestrador e avisa de pré-requisitos mobile e de caminhos longos no Windows.                                                                                                                                                                                                                                                                                                                                 |

Pode repetir-se sempre: cada passo vê o que já está feito. `npm run automation env` faz só o passo 5 e
`npm run automation help` lista as opções (`--yes`, `--dry-run`, `--force`, `--skip-node-upgrade`,
`--browsers=<lista>`, `--skip-browsers`, `--skip-system-deps`, `--skip-env`).

## Token

Token GitHub _classic_ com `read:packages`.

```powershell
# Windows (PowerShell)
[Environment]::SetEnvironmentVariable('AUTOMATION_ENGINE_TOKEN', 'ghp_xxx', 'User')
```

```bash
# Linux / macOS
echo 'export AUTOMATION_ENGINE_TOKEN=ghp_xxx' >> ~/.bashrc && source ~/.bashrc
```

## Ficheiros de ambiente

- Um ficheiro por cliente e ambiente: `.environments/.env.<cliente em minúsculas, _ → ->.<ambiente em minúsculas>`,
  lidos do que o Playwright lista do `playwright.config.ts`. Não há catálogo a manter.
- Um ficheiro novo traz só as chaves que o motor exige aos seus projectos (`<PRODUTO>_URL`,
  `<PRODUTO>_API_HOST`, chaves mobile), com o valor vazio; as restantes acrescentam-se à mão.
- Um ficheiro que já existe nunca é alterado.
- Valores com `#` vão entre aspas (o dotenv corta no `#`).

## No Windows

Os nomes dos specs podem ser longos: clonar com `git clone -c core.longpaths=true …` e activar
`LongPathsEnabled` no registo. O passo 6 avisa se faltar, com o comando.
