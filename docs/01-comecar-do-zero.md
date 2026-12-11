# Começar do zero

Para um projecto sem testes, o caminho mais curto é o `automation-init`. Cria o repositório com configuração, lint, um spec de exemplo, a instalação e o CI do fornecedor escolhido.

## 1. Preparar a máquina

- Node 24.11 ou superior.
- Token do GitHub com `read:packages` e acesso ao pacote, na variável `AUTOMATION_ENGINE_TOKEN`.

O passo 2 instala o motor antes de existir o `npm run automation install`, por isso precisa da variável. Em Windows, para ficar permanente:

```powershell
[Environment]::SetEnvironmentVariable('AUTOMATION_ENGINE_TOKEN', '<token>', 'User')
```

Depois, fechar e reabrir o terminal. No repositório gerado, o `npm run automation install` trata do token: usa o da variável, pede-o se faltar ou se o GitHub o recusar, valida-o e grava-o conforme o sistema (ver [`tools/setup/README.md`](../tools/setup/README.md)).

## 2. Gerar o repositório

O comando vem no próprio motor. Numa pasta temporária (em bash; em PowerShell, veja o bloco seguinte):

```bash
npm init -y
echo "@dorivaldongoma:registry=https://npm.pkg.github.com" > .npmrc
echo "//npm.pkg.github.com/:_authToken=\${AUTOMATION_ENGINE_TOKEN}" >> .npmrc
npm install @dorivaldongoma/automation-engine

npx automation-init ../o-meu-projecto \
  --client ACME --project PORTAL --environment QLD \
  --url https://qld.acme.example \
  --ci github --branch main
```

Em PowerShell, o `.npmrc` escreve-se assim (o `\# Começar do zero

Para um projecto sem testes, o caminho mais curto é o `automation-init`. Cria o repositório com configuração, lint, um spec de exemplo, a instalação e o CI do fornecedor escolhido.

## 1. Preparar a máquina

- Node 24.11 ou superior.
- Token do GitHub com `read:packages` e acesso ao pacote, na variável `AUTOMATION_ENGINE_TOKEN`.

O passo 2 instala o motor antes de existir o `npm run automation install`, por isso precisa da variável. Em Windows, para ficar permanente:

```powershell
[Environment]::SetEnvironmentVariable('AUTOMATION_ENGINE_TOKEN', '<token>', 'User')
```

Depois, fechar e reabrir o terminal. No repositório gerado, o `npm run automation install` trata do token: usa o da variável, pede-o se faltar ou se o GitHub o recusar, valida-o e grava-o conforme o sistema (ver [`tools/setup/README.md`](../tools/setup/README.md)).

## 2. Gerar o repositório

O comando vem no próprio motor. Numa pasta temporária (em bash; em PowerShell, veja o bloco seguinte):

```bash
npm init -y
echo "@dorivaldongoma:registry=https://npm.pkg.github.com" > .npmrc
echo "//npm.pkg.github.com/:_authToken=\${AUTOMATION_ENGINE_TOKEN}" >> .npmrc
npm install @dorivaldongoma/automation-engine

npx automation-init ../o-meu-projecto \
  --client ACME --project PORTAL --environment QLD \
  --url https://qld.acme.example \
  --ci github --branch main
```

do bash não funciona aqui):

```powershell
@(
  '@dorivaldongoma:registry=https://npm.pkg.github.com',
  '//npm.pkg.github.com/:_authToken=${AUTOMATION_ENGINE_TOKEN}'
) | Set-Content -Encoding ascii .npmrc
```

Corra o `npx automation-init` só depois de instalar o motor na pasta. Sem ele instalado, o `npx` procura um pacote público com esse nome.

Em `--ci` indique um ou vários fornecedores, separados por vírgula: `github`, `gitlab`, `azure`, `jenkins`.

## 3. Instalar e confirmar

```bash
cd ../o-meu-projecto
npm run automation install
npm run check
npm run test -- --project=ACME_PORTAL_WEB_QLD --viewport=desktop
```

O `npm run automation install` valida o Node e o token (`npm run automation token` renova só o token), instala as dependências e os browsers e cria `.environments/` com as chaves em falta. Um ficheiro que já existe nunca é alterado.

Faça commit do `package-lock.json` que esta instalação cria: os pipelines usam `npm ci` e falham sem ele.

## 4. Criar a primeira camada

1. Crie `src/<cliente>/<projecto>/core/pages/` e escreva o primeiro page object.
2. Crie `core/fixtures.ts` a estender as fixtures do motor. Use como modelo [`src/acme/loja/core/fixtures.ts`](../src/acme/loja/core/fixtures.ts), se o login guardar um JWT, ou [`src/saucelabs/swaglabs/core/fixtures.ts`](../src/saucelabs/swaglabs/core/fixtures.ts), se não guardar. Importe sempre o `test` deste ficheiro, nunca o de `@playwright/test`: sem as fixtures do motor, o teste falha com `channelContext em falta`.
3. Escreva os specs em `tests/web/` ou `tests/api/`, só com passos.

Nomes de pastas em minúsculas, com `-` no lugar de `_`. Os specs Web levam a etiqueta do viewport, por exemplo `@desktop`. Sem ela, o teste não corre (ver [Regras de selecção](../README.md#regras-de-selecção)).

O motor abre a `baseURL` (`<PROJECTO>_URL` do `.env`) antes de cada teste Web. Os testes começam já nesse ecrã.

## 5. Regras que o `npm run check` aplica

- Identificadores em inglês: `openAccount`, nunca `abrirConta`. Títulos de testes e passos podem ser em português.
- Sem warnings: o ESLint corre com `--max-warnings=0`.
- Prettier em todos os ficheiros.

## 6. Próximos passos

| Para ter                    | Ver                                   |
| --------------------------- | ------------------------------------- |
| Login e perfis              | [Escalar](03-escalar.md#autenticação) |
| Mais projectos ou ambientes | [Escalar](03-escalar.md)              |
| Execução em PR e nightly    | [CI](04-ci.md)                        |
| Publicação no AIO Tests     | [CI](04-ci.md#publicação)             |
