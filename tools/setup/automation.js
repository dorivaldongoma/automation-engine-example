#!/usr/bin/env node
/**
 * Instalação da automação: `npm run automation install`.
 *
 * Corre numa máquina acabada de clonar, por isso só usa módulos nativos do Node e sintaxe que as
 * versões antigas do Node também lêem (para conseguir dizer que a versão é demasiado antiga).
 *
 * Comandos:
 *   install   Node e npm, token, dependências, Playwright, pastas e ficheiros de ambiente.
 *   token     Só o token do GitHub Packages: valida-o e grava-o para as próximas sessões.
 *   env       Cria a pasta .environments/ e os ficheiros .env que faltam (nunca altera os que existem).
 *   help      Ajuda.
 *
 * Documentação: tools/setup/README.md.
 */
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const https = require('https');
const readline = require('readline');
const childProcess = require('child_process');

const ROOT = path.resolve(__dirname, '..', '..');
const SCRIPT = __filename;
const IS_WIN = process.platform === 'win32';
const TOKEN_VARIABLE = 'AUTOMATION_ENGINE_TOKEN';
const RELAUNCHED_VARIABLE = 'AUTOMATION_SETUP_RELAUNCHED';
/** Passa o token ao PowerShell que o grava, para não aparecer na linha de comandos. */
const SECRET_VARIABLE = 'AUTOMATION_SETUP_SECRET';
/** Testes: grava e lê o token neste ficheiro em vez das variáveis do utilizador ou da shell. */
const TOKEN_FILE_VARIABLE = 'AUTOMATION_SETUP_TOKEN_FILE';
const TOKEN_ATTEMPTS = 3;
const BROWSERS = ['chromium', 'firefox', 'webkit'];
const warnings = [];

// ---------------------------------------------------------------------------------------------
// Saída para o terminal
// ---------------------------------------------------------------------------------------------

const useColor = Boolean(process.stdout.isTTY) && !process.env.NO_COLOR;
const unicode = !IS_WIN || Boolean(process.env.WT_SESSION || process.env.TERM_PROGRAM);
const paint = (code) => (text) => (useColor ? `\x1b[${code}m${text}\x1b[0m` : text);
const color = {
  green: paint(32),
  red: paint(31),
  yellow: paint(33),
  cyan: paint(36),
  dim: paint(2),
  bold: paint(1),
};
const symbol = {
  ok: unicode ? '✔' : '+',
  warn: unicode ? '⚠' : '!',
  fail: unicode ? '✖' : 'x',
  dot: unicode ? '•' : '-',
};

let stepNumber = 0;
let stepTotal = 0;

function step(title) {
  stepNumber += 1;
  console.log(`\n${color.bold(color.cyan(`[${stepNumber}/${stepTotal}]`))} ${color.bold(title)}`);
}
const ok = (message) => console.log(`  ${color.green(symbol.ok)} ${message}`);
const info = (message) => console.log(`  ${color.dim(symbol.dot)} ${message}`);
const dry = (message) => console.log(`  ${color.cyan('[dry-run]')} ${message}`);
function warn(message) {
  warnings.push(message);
  console.log(`  ${color.yellow(symbol.warn)} ${message}`);
}

/** Falha esperada: mensagem para a pessoa e, opcionalmente, o que fazer a seguir. */
class SetupError extends Error {
  constructor(message, hints) {
    super(message);
    this.hints = hints || [];
  }
}

// ---------------------------------------------------------------------------------------------
// Argumentos
// ---------------------------------------------------------------------------------------------

const FLAGS = {
  yes: 'Não pergunta nada (aceita actualizar o Node).',
  force: 'Reinstala as dependências mesmo que pareçam actualizadas.',
  'dry-run': 'Mostra o que faria sem alterar nada.',
  'skip-node-upgrade': 'Só verifica o Node e o npm: se estiverem abaixo do mínimo, falha.',
  'skip-browsers': 'Não instala os browsers do Playwright.',
  'skip-system-deps': 'Linux: não instala as bibliotecas do sistema dos browsers (--with-deps).',
  'skip-env': 'Não cria a pasta .environments/ nem os ficheiros .env.',
};

function parseArguments(argv) {
  const options = { command: null, browsers: null, token: null, tokenFromNpm: false, help: false };
  Object.keys(FLAGS).forEach((flag) => {
    options[flag] = false;
  });
  const positional = [];
  argv.forEach((argument) => {
    if (argument === '-h' || argument === '--help') {
      options.help = true;
    } else if (argument === '-y') {
      options.yes = true;
    } else if (argument.indexOf('--browsers=') === 0) {
      options.browsers = argument.slice('--browsers='.length);
    } else if (argument === '--token') {
      throw new SetupError('Falta o valor de --token.', [
        'Indicar o token: npm run automation install <token>  ou  npm run automation install -- --token=<token>',
      ]);
    } else if (argument.indexOf('--token=') === 0) {
      options.token = argument.slice('--token='.length);
    } else if (
      argument.slice(0, 2) === '--' &&
      Object.prototype.hasOwnProperty.call(FLAGS, argument.slice(2))
    ) {
      options[argument.slice(2)] = true;
    } else if (argument.charAt(0) === '-') {
      throw new SetupError(`Opção desconhecida: ${argument}`, [
        'Ver as opções: npm run automation help',
      ]);
    } else {
      positional.push(argument);
    }
  });
  // `npm run automation install --yes` (sem `--`) é consumido pelo próprio npm e chega por aqui.
  const fromNpm = (name) => process.env[`npm_config_${name.replace(/-/g, '_')}`];
  Object.keys(FLAGS).forEach((flag) => {
    if (!options[flag] && fromNpm(flag) === 'true') {
      options[flag] = true;
    }
  });
  if (!options.browsers && fromNpm('browsers')) {
    options.browsers = fromNpm('browsers');
  }
  // `npm run automation install --token=x` (sem `--`): o npm expande-o para --token-description.
  if (!options.token && fromNpm('token-description')) {
    options.token = fromNpm('token-description');
    options.tokenFromNpm = true;
  }
  options.command = positional[0] || null;
  const takesToken = options.command === 'install' || options.command === 'token';
  if (takesToken && positional.length === 2 && !options.token) {
    options.token = positional[1];
  } else if (positional.length > 1) {
    // Nunca repetir os argumentos: um deles pode ser um token.
    throw new SetupError(`Argumentos a mais depois de "${options.command}".`, [
      'Só install e token aceitam um argumento (o token): npm run automation install <token>',
    ]);
  }
  if (options.browsers) {
    const chosen = options.browsers.split(',').map((item) => item.trim().toLowerCase());
    const unknown = chosen.filter((item) => BROWSERS.indexOf(item) === -1);
    if (unknown.length > 0) {
      throw new SetupError(`Browser desconhecido: ${unknown.join(', ')}`, [
        `Valores aceites em --browsers: ${BROWSERS.join(', ')}`,
      ]);
    }
    options.browsers = chosen;
  }
  return options;
}

function printHelp() {
  const flags = Object.keys(FLAGS)
    .map((flag) => `  --${flag.padEnd(18)} ${FLAGS[flag]}`)
    .join('\n');
  console.log(`
Instalação da automação

Utilização:
  npm run automation install [<token>] [-- opções]
  npm run automation token [<token>]
  npm run automation env [-- opções]
  node tools/setup/automation.js install [<token>] [opções]     (sem passar pelo npm)

Comandos:
  install   Verifica e actualiza o Node e o npm, valida o token, instala as dependências e o
            Playwright completo (todos os browsers) e cria em .environments/ o ficheiro .env de
            cada cliente e ambiente do playwright.config.ts que ainda não exista.
  token     Só o token: valida-o no GitHub Packages e grava ${TOKEN_VARIABLE} para as próximas
            sessões (para renovar um token expirado sem repetir a instalação).
  env       Só a pasta .environments/ (sempre criada) e os ficheiros .env que faltam. Nunca altera um
            ficheiro que já existe; se o playwright.config.ts não puder ser lido, só a criação dos
            ficheiros é ignorada.

Opções:
${flags}
  --browsers=<lista>     Browsers a instalar (${BROWSERS.join(', ')}). Por omissão, todos.
  --token=<token>        O token do GitHub Packages (o mesmo que o argumento <token>).
  -y                     O mesmo que --yes.

Token (${TOKEN_VARIABLE}, token GitHub classic com read:packages):
  - Sem token no comando, uso o da variável ou o que está gravado; se faltar ou o GitHub o recusar,
    peço-o no terminal sem o mostrar.
  - Valido-o no GitHub Packages antes de o gravar: Windows nas variáveis do utilizador; Linux e
    macOS no ficheiro de arranque da shell (~/.bashrc, ~/.zshrc, …). Esta execução já o usa.
  - No comando fica no histórico do terminal e o npm repete-o na linha "> node …" (só
    \`npm run --silent\` a esconde): preferir escrevê-lo quando o script o pedir.
  - Sem o \`--\`, o npm não deixa passar --token=… ao script: usar o argumento ou \`-- --token=…\`.
`);
}

// ---------------------------------------------------------------------------------------------
// Versões
// ---------------------------------------------------------------------------------------------

function parseVersion(text) {
  const match = /(\d+)\.(\d+)\.(\d+)/.exec(String(text));
  return match ? [Number(match[1]), Number(match[2]), Number(match[3])] : null;
}

function compareVersions(left, right) {
  for (let index = 0; index < 3; index += 1) {
    if (left[index] !== right[index]) {
      return left[index] < right[index] ? -1 : 1;
    }
  }
  return 0;
}

/** Versão mínima de um intervalo simples do package.json (">=24.11.0", "^11.7.0", "24.11.0"). */
function minimumOf(range) {
  if (!range || String(range).indexOf('||') !== -1) {
    return null;
  }
  const tokens = String(range).trim().split(/\s+/);
  for (let index = 0; index < tokens.length; index += 1) {
    const match = /^(>=|\^|~|=)?v?(\d+)(?:\.(\d+))?(?:\.(\d+))?$/.exec(tokens[index]);
    if (match) {
      return [Number(match[2]), Number(match[3] || 0), Number(match[4] || 0)];
    }
  }
  return null;
}

const formatVersion = (version) => version.join('.');

// ---------------------------------------------------------------------------------------------
// Processos
// ---------------------------------------------------------------------------------------------

function quoteForShell(argument) {
  return /^[\w@%+=:,./\\-]+$/.test(argument) ? argument : `"${argument.replace(/"/g, '\\"')}"`;
}

/**
 * Argumentos para o spawn. Os .cmd/.bat do Windows precisam de shell, que recebe a linha de
 * comandos inteira (com lista de argumentos, o Node avisa de que não os escapa).
 */
function spawnArguments(command, args, settings) {
  const shell = IS_WIN && /\.(cmd|bat)$/i.test(command);
  const line = [command].concat(args).map(quoteForShell).join(' ');
  return {
    command: shell ? line : command,
    args: shell ? [] : args,
    options: {
      cwd: settings.cwd || ROOT,
      env: settings.env || process.env,
      shell,
      windowsHide: true,
    },
  };
}

/** Corre um comando e espera. `capture` devolve a saída em vez de a mostrar. */
function run(command, args, options) {
  const settings = options || {};
  const spawnSettings = spawnArguments(command, args, settings);
  const result = childProcess.spawnSync(
    spawnSettings.command,
    spawnSettings.args,
    Object.assign(spawnSettings.options, {
      stdio: settings.capture ? ['ignore', 'pipe', 'pipe'] : 'inherit',
      encoding: 'utf8',
      maxBuffer: 512 * 1024 * 1024,
    }),
  );
  return {
    status: result.status === null ? 1 : result.status,
    stdout: result.stdout || '',
    stderr: result.stderr || '',
    error: result.error,
  };
}

/** Corre um comando mostrando a saída e guardando o fim do erro para explicar a falha. */
function runStreaming(command, args, options) {
  const spawnSettings = spawnArguments(command, args, options || {});
  return new Promise((resolve) => {
    const child = childProcess.spawn(
      spawnSettings.command,
      spawnSettings.args,
      Object.assign(spawnSettings.options, { stdio: ['inherit', 'inherit', 'pipe'] }),
    );
    let tail = '';
    child.stderr.on('data', (chunk) => {
      process.stderr.write(chunk);
      tail = (tail + chunk.toString()).slice(-8000);
    });
    child.on('error', (error) => resolve({ status: 1, tail: String(error.message) }));
    child.on('close', (status) => resolve({ status: status === null ? 1 : status, tail }));
  });
}

function findOnPath(name, pathValue) {
  const searched = pathValue || process.env.PATH || process.env.Path || '';
  const extensions = IS_WIN ? (process.env.PATHEXT || '.EXE;.CMD;.BAT').split(';') : [''];
  const directories = searched.split(path.delimiter).filter(Boolean);
  for (let index = 0; index < directories.length; index += 1) {
    for (let extension = 0; extension < extensions.length; extension += 1) {
      const candidate = path.join(directories[index], name + extensions[extension]);
      try {
        // lstat: os aliases de aplicações do Windows (ex.: winget.exe) recusam o stat
        const entry = fs.lstatSync(candidate);
        if (entry.isFile() || entry.isSymbolicLink()) {
          return candidate;
        }
      } catch (error) {
        // não existe nesta pasta
      }
    }
  }
  return null;
}

/**
 * Como o npm é invocado: pelo npm-cli.js que nos lançou (npm run), senão pelo `npm` do PATH (o
 * activo: o shim do instalador do Node escolhe o npm global mais novo) e, sem PATH, pelo que vem
 * com este Node.
 */
function npmCommand() {
  const cli = process.env.npm_execpath;
  if (cli && /npm-cli\.[cm]?js$/.test(cli) && fs.existsSync(cli)) {
    return { command: process.execPath, prefix: [cli] };
  }
  const onPath = findOnPath('npm');
  if (onPath) {
    return { command: onPath, prefix: [] };
  }
  const nodeDirectory = path.dirname(process.execPath);
  const bundled = [
    path.join(nodeDirectory, 'node_modules', 'npm', 'bin', 'npm-cli.js'),
    path.join(nodeDirectory, '..', 'lib', 'node_modules', 'npm', 'bin', 'npm-cli.js'),
  ].filter((file) => fs.existsSync(file))[0];
  return bundled
    ? { command: process.execPath, prefix: [bundled] }
    : { command: IS_WIN ? 'npm.cmd' : 'npm', prefix: [] };
}

const npmRun = (args, options) => {
  const npm = npmCommand();
  return run(npm.command, npm.prefix.concat(args), options);
};

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
}

function httpsRequest(options, timeoutMs, client) {
  return new Promise((resolve, reject) => {
    const request = (client || https).request(options, (response) => {
      let body = '';
      response.setEncoding('utf8');
      response.on('data', (chunk) => {
        body += chunk;
      });
      response.on('end', () => resolve({ status: response.statusCode, body }));
    });
    request.setTimeout(timeoutMs, () => request.destroy(new Error('sem resposta')));
    request.on('error', reject);
    request.end();
  });
}

async function confirm(question, options) {
  if (options.yes) {
    return true;
  }
  if (!process.stdin.isTTY) {
    throw new SetupError(`${question} (sem terminal interactivo para perguntar)`, [
      'Repetir com --yes para aceitar sem perguntar: npm run automation install -- --yes',
    ]);
  }
  const answer = await new Promise((resolve) => {
    const prompt = readline.createInterface({ input: process.stdin, output: process.stdout });
    prompt.question(`  ? ${question} [S/n] `, (text) => {
      prompt.close();
      resolve(text.trim().toLowerCase());
    });
  });
  return ['', 's', 'sim', 'y', 'yes'].indexOf(answer) !== -1;
}

// ---------------------------------------------------------------------------------------------
// 1. Node e npm
// ---------------------------------------------------------------------------------------------

function windowsPathFromRegistry() {
  const keys = [
    'HKLM\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Environment',
    'HKCU\\Environment',
  ];
  const parts = keys.map((key) => {
    const result = run('reg', ['query', key, '/v', 'Path'], { capture: true });
    const match = /REG_(?:EXPAND_)?SZ\s+(.*)/.exec(result.stdout);
    return match ? match[1].trim() : '';
  });
  return parts
    .join(';')
    .replace(/%([^%]+)%/g, (whole, name) => process.env[name] || whole)
    .replace(/;;+/g, ';');
}

/** Última versão da linha do Node pedida (ex.: 24.x) que cumpre o mínimo. */
async function resolveNodeTarget(minimum) {
  try {
    const response = await httpsRequest(
      {
        hostname: 'nodejs.org',
        path: '/dist/index.json',
        headers: { 'User-Agent': 'automation-setup' },
      },
      8000,
    );
    const releases = JSON.parse(response.body);
    for (let index = 0; index < releases.length; index += 1) {
      const version = parseVersion(releases[index].version);
      if (version && version[0] === minimum[0] && compareVersions(version, minimum) >= 0) {
        return version;
      }
    }
  } catch (error) {
    // sem rede para o índice: usa-se o próprio mínimo, que existe sempre
  }
  return minimum;
}

/** Gestor de versões do Node disponíveis, o que gere o Node actual primeiro. */
function availableNodeManagers() {
  const executable = process.execPath.replace(/\\/g, '/').toLowerCase();
  const symlink = (process.env.NVM_SYMLINK || '').replace(/\\/g, '/').toLowerCase();
  const nvmDirectory = process.env.NVM_DIR || path.join(os.homedir(), '.nvm');
  const nvmScript = path.join(nvmDirectory, 'nvm.sh');
  const found = {
    volta: Boolean(findOnPath('volta')),
    fnm: Boolean(findOnPath('fnm')),
    nvm: !IS_WIN && fs.existsSync(nvmScript),
    'nvm-windows': IS_WIN && Boolean(findOnPath('nvm')),
    brew: !IS_WIN && Boolean(findOnPath('brew')),
    winget: IS_WIN && Boolean(findOnPath('winget')),
  };
  let owner = null;
  if (executable.indexOf('/.volta/') !== -1) {
    owner = 'volta';
  } else if (/\/fnm[_/]|fnm_multishells/.test(executable)) {
    owner = 'fnm';
  } else if (executable.indexOf('/.nvm/') !== -1) {
    owner = 'nvm';
  } else if (symlink && executable.indexOf(symlink) === 0) {
    owner = 'nvm-windows';
  } else if (/\/(homebrew|cellar|linuxbrew)\//.test(executable)) {
    owner = 'brew';
  } else if (IS_WIN && executable.indexOf('/program files/nodejs/') !== -1) {
    owner = 'winget';
  }
  const order = ['volta', 'fnm', 'nvm', 'nvm-windows', 'brew', 'winget'];
  const available = order.filter((id) => found[id]);
  return owner && available.indexOf(owner) !== -1
    ? [owner].concat(available.filter((id) => id !== owner))
    : available;
}

/**
 * Como relançar este script com o Node novo (command + prefix + script + argumentos) e como lhe
 * perguntar a versão (command + prefix + --version).
 */
function makeSpecification(command, prefix, extraEnv) {
  const env = Object.assign({}, process.env, extraEnv || {}, { [RELAUNCHED_VARIABLE]: '1' });
  delete env.npm_execpath;
  delete env.npm_node_execpath;
  return {
    command,
    args: prefix.concat([SCRIPT], process.argv.slice(2)),
    versionArgs: prefix.concat(['--version']),
    env,
  };
}

/**
 * Instala o Node com um gestor e devolve como relançar este script com ele. As terminais já
 * abertas continuam com o Node antigo até serem reabertas.
 */
function installNodeWith(manager, versionText) {
  const must = (command, args, what) => {
    const result = run(command, args);
    if (result.status !== 0) {
      throw new Error(`${what} terminou com o código ${result.status}`);
    }
  };
  const currentPath = process.env.PATH || process.env.Path || '';
  if (manager === 'volta') {
    must('volta', ['install', `node@${versionText}`], 'volta install');
    return makeSpecification('volta', ['run', '--node', versionText, 'node']);
  }
  if (manager === 'fnm') {
    must('fnm', ['install', versionText], 'fnm install');
    run('fnm', ['default', versionText]);
    return makeSpecification('fnm', ['exec', `--using=${versionText}`, 'node']);
  }
  if (manager === 'nvm') {
    const nvmScript = path.join(process.env.NVM_DIR || path.join(os.homedir(), '.nvm'), 'nvm.sh');
    must(
      'bash',
      [
        '-c',
        `. "$1" && nvm install ${versionText} && nvm alias default ${versionText}`,
        'automation-setup',
        nvmScript,
      ],
      'nvm install',
    );
    return makeSpecification('bash', [
      '-c',
      `. "$1" && shift && nvm exec ${versionText} node "$@"`,
      'automation-setup',
      nvmScript,
    ]);
  }
  if (manager === 'nvm-windows') {
    must('nvm', ['install', versionText], 'nvm install');
    if (run('nvm', ['use', versionText]).status !== 0) {
      warn(
        `Para usar o Node ${versionText} nos terminais, abrir um terminal como administrador e correr: nvm use ${versionText}`,
      );
    }
    const root = process.env.NVM_HOME || run('nvm', ['root'], { capture: true }).stdout.trim();
    const directory = path.join(root.replace(/^Current Root:\s*/i, ''), `v${versionText}`);
    return makeSpecification(path.join(directory, 'node.exe'), [], {
      PATH: `${directory}${path.delimiter}${currentPath}`,
    });
  }
  if (manager === 'brew') {
    if (run('brew', ['upgrade', 'node']).status !== 0) {
      must('brew', ['install', 'node'], 'brew install');
    }
    const prefix = run('brew', ['--prefix'], { capture: true }).stdout.trim();
    return makeSpecification(path.join(prefix, 'bin', 'node'), [], {
      PATH: `${path.join(prefix, 'bin')}${path.delimiter}${currentPath}`,
    });
  }
  if (manager === 'winget') {
    const flags = [
      '-e',
      '--id',
      'OpenJS.NodeJS.LTS',
      '--silent',
      '--accept-source-agreements',
      '--accept-package-agreements',
    ];
    if (run('winget', ['install'].concat(flags)).status !== 0) {
      must('winget', ['upgrade'].concat(flags), 'winget upgrade');
    }
    const binary = path.join(process.env.ProgramFiles || 'C:\\Program Files', 'nodejs', 'node.exe');
    return makeSpecification(binary, [], {
      PATH: `${path.dirname(binary)};${windowsPathFromRegistry()}`,
    });
  }
  throw new Error(`gestor desconhecido: ${manager}`);
}

/** Volta, fnm e nvm instalam a versão pedida; winget e Homebrew instalam a mais recente deles. */
const PINNING_MANAGERS = ['volta', 'fnm', 'nvm', 'nvm-windows'];
const nodeLabel = (manager, target) =>
  PINNING_MANAGERS.indexOf(manager) !== -1 ? `Node ${target}` : 'o Node LTS mais recente';

const MANAGER_LABELS = {
  volta: 'Volta',
  fnm: 'fnm',
  nvm: 'nvm',
  'nvm-windows': 'nvm-windows',
  brew: 'Homebrew',
  winget: 'winget',
};

function manualNodeInstructions(minimum) {
  return IS_WIN
    ? [
        `Instalar o Node ${formatVersion(minimum)} ou superior: winget install OpenJS.NodeJS.LTS`,
        'ou o instalador de https://nodejs.org/en/download, ou nvm-windows / Volta.',
        'Depois, fechar e reabrir o terminal e repetir: npm run automation install',
      ]
    : [
        `Instalar o Node ${formatVersion(minimum)} ou superior com nvm (https://github.com/nvm-sh/nvm):`,
        `  nvm install ${minimum[0]} && nvm alias default ${minimum[0]}`,
        'ou o Node de https://nodejs.org/en/download. Depois repetir: npm run automation install',
      ];
}

/** Devolve a especificação de relançamento se o Node foi actualizado; senão, undefined. */
async function ensureNode(minimum, options) {
  const fake = options['dry-run']
    ? parseVersion(process.env.AUTOMATION_SETUP_FAKE_NODE || '')
    : null;
  const current = fake || parseVersion(process.versions.node);
  if (!minimum) {
    warn('O package.json não indica uma versão mínima do Node que eu perceba; não verifiquei.');
    return undefined;
  }
  if (compareVersions(current, minimum) >= 0) {
    ok(`Node ${formatVersion(current)} (mínimo ${formatVersion(minimum)})`);
    return undefined;
  }
  const message = `Node ${formatVersion(current)} está abaixo do mínimo ${formatVersion(minimum)}.`;
  if (process.env[RELAUNCHED_VARIABLE] === '1') {
    throw new SetupError(`${message} A actualização não ficou activa neste terminal.`, [
      'Fechar e reabrir o terminal e repetir: npm run automation install',
    ]);
  }
  if (options['skip-node-upgrade']) {
    throw new SetupError(message, manualNodeInstructions(minimum));
  }
  console.log(`  ${color.yellow(symbol.warn)} ${message}`);
  const managers = availableNodeManagers();
  if (managers.length === 0) {
    throw new SetupError(
      `${message} Não encontrei nenhum gestor de versões do Node.`,
      manualNodeInstructions(minimum),
    );
  }
  const target = formatVersion(await resolveNodeTarget(minimum));
  const accepted =
    options['dry-run'] ||
    (await confirm(
      `Instalar ${nodeLabel(managers[0], target)} com ${MANAGER_LABELS[managers[0]]}?`,
      options,
    ));
  if (!accepted) {
    throw new SetupError(message, manualNodeInstructions(minimum));
  }
  const failures = [];
  for (let index = 0; index < managers.length; index += 1) {
    const manager = managers[index];
    if (options['dry-run']) {
      dry(
        `instalaria ${nodeLabel(manager, target)} com ${MANAGER_LABELS[manager]} e relançaria o install com ele`,
      );
      return undefined;
    }
    try {
      info(`A instalar ${nodeLabel(manager, target)} com ${MANAGER_LABELS[manager]}…`);
      const spec = installNodeWith(manager, target);
      const installed = parseVersion(
        run(spec.command, spec.versionArgs, { env: spec.env, capture: true }).stdout,
      );
      if (!installed || compareVersions(installed, minimum) < 0) {
        throw new Error(
          `ficou o Node ${installed ? formatVersion(installed) : 'não identificado'}`,
        );
      }
      ok(`Node ${formatVersion(installed)} instalado; a continuar com ele`);
      return spec;
    } catch (error) {
      failures.push(`${MANAGER_LABELS[manager]}: ${error.message}`);
      warn(`A instalação com ${MANAGER_LABELS[manager]} falhou (${error.message}).`);
    }
  }
  throw new SetupError(
    `${message} Não consegui actualizar.`,
    failures.concat(manualNodeInstructions(minimum)),
  );
}

function ensureNpm(minimum, options) {
  const fake = options['dry-run']
    ? parseVersion(process.env.AUTOMATION_SETUP_FAKE_NPM || '')
    : null;
  const result = npmRun(['--version'], { capture: true });
  const current = fake || parseVersion(result.stdout);
  if (result.status !== 0 || !current) {
    throw new SetupError('Não consegui executar o npm.', [
      'O npm vem com o Node: reinstalar o Node resolve.',
      (result.stderr || '').trim().split('\n').slice(-3).join('\n'),
    ]);
  }
  if (!minimum) {
    return;
  }
  if (compareVersions(current, minimum) >= 0) {
    ok(`npm ${formatVersion(current)} (mínimo ${formatVersion(minimum)})`);
    return;
  }
  const message = `npm ${formatVersion(current)} está abaixo do mínimo ${formatVersion(minimum)}.`;
  const target = `npm@${minimum[0]}`;
  if (options['skip-node-upgrade']) {
    throw new SetupError(message, [`Actualizar: npm install -g ${target}`]);
  }
  warn(`${message} A actualizar para ${target}…`);
  if (options['dry-run']) {
    dry(`npm install -g ${target}`);
    return;
  }
  const upgrade = npmRun(['install', '-g', target]);
  const after = parseVersion(npmRun(['--version'], { capture: true }).stdout);
  if (upgrade.status !== 0 || !after || compareVersions(after, minimum) < 0) {
    throw new SetupError(
      `Não consegui actualizar o npm (continua em ${after ? formatVersion(after) : '?'}).`,
      [
        `Correr manualmente: npm install -g ${target}`,
        'Em Windows/Linux sem gestor de versões pode ser preciso um terminal com permissões de administrador.',
      ],
    );
  }
  ok(`npm actualizado para ${formatVersion(after)}`);
}

async function stepNodeAndNpm(options) {
  step('Node e npm');
  const engines = readJson(path.join(ROOT, 'package.json')).engines || {};
  const relaunch = await ensureNode(minimumOf(engines.node), options);
  if (relaunch) {
    return relaunch;
  }
  ensureNpm(minimumOf(engines.npm), options);
  return undefined;
}

// ---------------------------------------------------------------------------------------------
// 2. Token do GitHub Packages
// ---------------------------------------------------------------------------------------------

const TOKEN_LINE = new RegExp(
  `^[ \\t]*(?:export[ \\t]+${TOKEN_VARIABLE}=|set[ \\t]+-gx[ \\t]+${TOKEN_VARIABLE}[ \\t]+)(.*)$`,
  'gm',
);

function tokenFromWindowsRegistry() {
  const result = run('reg', ['query', 'HKCU\\Environment', '/v', TOKEN_VARIABLE], {
    capture: true,
  });
  const match = /REG_(?:EXPAND_)?SZ\s+(\S.*)/.exec(result.stdout);
  return match ? match[1].trim() : '';
}

/** Ficheiro de arranque da shell de quem corre o script (Linux e macOS). */
function shellProfile() {
  const home = os.homedir();
  const shell = path.basename(process.env.SHELL || '');
  if (shell === 'zsh') {
    return { file: path.join(process.env.ZDOTDIR || home, '.zshrc'), fish: false };
  }
  if (shell === 'fish') {
    return { file: path.join(home, '.config', 'fish', 'config.fish'), fish: true };
  }
  if (shell === 'bash') {
    const name = process.platform === 'darwin' ? '.bash_profile' : '.bashrc';
    return { file: path.join(home, name), fish: false };
  }
  return { file: path.join(home, '.profile'), fish: false };
}

/** Onde o token fica gravado para as próximas sessões. */
function tokenStore() {
  if (process.env[TOKEN_FILE_VARIABLE]) {
    const file = process.env[TOKEN_FILE_VARIABLE];
    return { kind: 'file', file, label: file };
  }
  if (IS_WIN) {
    return { kind: 'windows', label: 'variáveis de ambiente do utilizador do Windows' };
  }
  const profile = shellProfile();
  return { kind: 'profile', file: profile.file, fish: profile.fish, label: profile.file };
}

function readText(file) {
  try {
    return fs.readFileSync(file, 'utf8');
  } catch (error) {
    return '';
  }
}

function unquote(text) {
  const value = text.trim();
  const quoted = /^(['"])(.*)\1$/.exec(value);
  return quoted ? quoted[2] : value;
}

function savedToken(store) {
  if (store.kind === 'file') {
    return readText(store.file).trim();
  }
  if (store.kind === 'windows') {
    return tokenFromWindowsRegistry();
  }
  let value = '';
  const content = readText(store.file);
  TOKEN_LINE.lastIndex = 0;
  let match = TOKEN_LINE.exec(content);
  while (match) {
    value = unquote(match[1]);
    match = TOKEN_LINE.exec(content);
  }
  return value;
}

function saveToken(store, token) {
  if (store.kind === 'file') {
    fs.writeFileSync(store.file, `${token}\n`);
    return;
  }
  if (store.kind === 'windows') {
    // O valor vai pelo ambiente do PowerShell, nunca pela linha de comandos.
    const env = Object.assign({}, process.env, { [SECRET_VARIABLE]: token });
    const command = `[Environment]::SetEnvironmentVariable('${TOKEN_VARIABLE}', $env:${SECRET_VARIABLE}, 'User')`;
    const result = run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', command], {
      capture: true,
      env,
    });
    if (result.status !== 0 || result.error) {
      throw new SetupError(`Não consegui gravar ${TOKEN_VARIABLE} nas variáveis do utilizador.`, [
        `Gravar à mão (PowerShell): [Environment]::SetEnvironmentVariable('${TOKEN_VARIABLE}', '<token>', 'User')`,
      ]);
    }
    return;
  }
  const line = store.fish
    ? `set -gx ${TOKEN_VARIABLE} '${token}'`
    : `export ${TOKEN_VARIABLE}='${token}'`;
  const content = readText(store.file);
  TOKEN_LINE.lastIndex = 0;
  let next;
  if (TOKEN_LINE.test(content)) {
    next = content.replace(TOKEN_LINE, line);
  } else {
    const separator = content && !/\n$/.test(content) ? '\n' : '';
    next = `${content}${separator}${line}\n`;
  }
  fs.mkdirSync(path.dirname(store.file), { recursive: true });
  fs.writeFileSync(store.file, next);
}

/** Tira espaços, aspas e o prefixo "Bearer " e confirma que parece um token. */
function normalizeToken(text) {
  const value = unquote(String(text || '')).replace(/^Bearer\s+/i, '');
  if (value && !/^[A-Za-z0-9_.-]+$/.test(value)) {
    throw new SetupError('O valor indicado não parece um token do GitHub.', [
      'Um token GitHub classic começa por ghp_ e só tem letras, números e _.',
    ]);
  }
  return value;
}

/** Primeiro pacote do package.json cujo scope tem um registo privado no .npmrc. */
function privatePackage() {
  const npmrcPath = path.join(ROOT, '.npmrc');
  if (!fs.existsSync(npmrcPath)) {
    return null;
  }
  const registries = {};
  fs.readFileSync(npmrcPath, 'utf8')
    .split(/\r?\n/)
    .forEach((line) => {
      const match = /^(@[^:]+):registry=(\S+)/.exec(line.trim());
      if (match) {
        registries[match[1]] = match[2];
      }
    });
  const pkg = readJson(path.join(ROOT, 'package.json'));
  const names = Object.keys(Object.assign({}, pkg.dependencies, pkg.devDependencies));
  for (let index = 0; index < names.length; index += 1) {
    const scope = names[index].split('/')[0];
    if (registries[scope]) {
      return { name: names[index], registry: registries[scope] };
    }
  }
  return null;
}

/**
 * Pergunta ao registo se o token dá acesso ao pacote privado.
 * Estados: ok, rejected (401), forbidden (403/404), unknown (sem resposta conclusiva).
 */
async function checkToken(token, target) {
  if (!target) {
    return { state: 'unknown', message: 'Sem registo privado no .npmrc: não validei o token.' };
  }
  try {
    const registry = new URL(target.registry);
    const response = await httpsRequest(
      {
        hostname: registry.hostname,
        port: registry.port || undefined,
        path: `${registry.pathname.replace(/\/$/, '')}/${target.name.replace('/', '%2f')}`,
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/vnd.npm.install-v1+json',
          'User-Agent': 'automation-setup',
        },
      },
      10000,
      registry.protocol === 'http:' ? http : https,
    );
    if (response.status === 200) {
      return { state: 'ok', message: `O token dá acesso a ${target.name}` };
    }
    if (response.status === 401) {
      return {
        state: 'rejected',
        message: 'O GitHub recusou o token (401): inválido ou expirado.',
      };
    }
    if (response.status === 403 || response.status === 404) {
      return {
        state: 'forbidden',
        message: `O token não dá acesso a ${target.name} (${response.status}): falta a permissão read:packages ou o acesso ao pacote.`,
      };
    }
    return {
      state: 'unknown',
      message: `${registry.hostname} respondeu ${response.status}; não consegui validar o token.`,
    };
  } catch (error) {
    return {
      state: 'unknown',
      message: `Não consegui validar o token (${error.message}); o npm dirá se for recusado.`,
    };
  }
}

/** Lê um valor do terminal sem o mostrar. */
function askSecret(question) {
  return new Promise((resolve, reject) => {
    const prompt = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
      terminal: true,
    });
    process.stdout.write(`  ? ${question} `);
    prompt._writeToOutput = () => {};
    prompt.on('SIGINT', () => {
      prompt.close();
      process.stdout.write('\n');
      reject(new SetupError('Cancelado.'));
    });
    prompt.question('', (text) => {
      prompt.close();
      process.stdout.write('\n');
      resolve(text);
    });
  });
}

async function stepToken(options) {
  step(`Token do GitHub Packages (${TOKEN_VARIABLE})`);
  const instructions = [
    'Criar um token GitHub "classic" com a permissão read:packages (pedir acesso ao responsável da plataforma).',
    'Passá-lo na instalação: npm run automation install <token>',
    'Ou correr num terminal interactivo, sem --yes, e escrevê-lo quando for pedido (não fica no histórico).',
  ];
  if (options.tokenFromNpm) {
    warn(
      'O npm passou o --token como --token-description e deixará de o fazer: usar npm run automation install <token>.',
    );
  } else if (options.token) {
    warn(
      'O token do comando fica no histórico do terminal e o npm mostra-o na linha "> node …". Para não deixar rasto, correr sem token e escrevê-lo quando for pedido.',
    );
  }
  const target = privatePackage();
  const store = tokenStore();
  const saved = savedToken(store);
  const fromEnvironment = process.env[TOKEN_VARIABLE] || '';
  const interactive = Boolean(process.stdin.isTTY) && !options.yes;

  const candidates = [];
  if (options.token) {
    candidates.push({ token: normalizeToken(options.token), origin: 'indicado no comando' });
  } else {
    if (fromEnvironment) {
      candidates.push({ token: fromEnvironment, origin: 'da variável de ambiente' });
    }
    if (saved && saved !== fromEnvironment) {
      candidates.push({ token: saved, origin: `gravado em ${store.label}` });
    }
  }

  let accepted = null;
  for (let index = 0; index < candidates.length && !accepted; index += 1) {
    const candidate = candidates[index];
    if (!candidate.token) {
      continue;
    }
    const check = await checkToken(candidate.token, target);
    if (check.state === 'ok' || check.state === 'unknown') {
      accepted = Object.assign({ check }, candidate);
    } else if (options.token) {
      throw new SetupError(`${check.message} Não gravei o token.`, instructions);
    } else {
      warn(`Token ${candidate.origin}: ${check.message}`);
    }
  }

  let attempts = 0;
  while (!accepted) {
    if (!interactive) {
      throw new SetupError(
        candidates.length > 0
          ? 'O GitHub recusou o token que encontrei e não há terminal interactivo para pedir outro.'
          : `${TOKEN_VARIABLE} não está definida e não há terminal interactivo para a pedir.`,
        instructions,
      );
    }
    if (attempts === TOKEN_ATTEMPTS) {
      throw new SetupError(
        `Não recebi um token válido em ${TOKEN_ATTEMPTS} tentativas.`,
        instructions,
      );
    }
    attempts += 1;
    const typed = normalizeToken(
      await askSecret(`Token do GitHub Packages (${TOKEN_VARIABLE}; não aparece no ecrã):`),
    );
    if (!typed) {
      warn('Não foi escrito nada: o token é obrigatório para instalar o motor.');
      continue;
    }
    const check = await checkToken(typed, target);
    if (check.state === 'ok' || check.state === 'unknown') {
      accepted = { token: typed, origin: 'escrito no terminal', check };
    } else {
      warn(check.message);
    }
  }

  if (accepted.check.state === 'ok') {
    ok(`${accepted.check.message} (token ${accepted.origin})`);
  } else {
    warn(accepted.check.message);
  }
  process.env[TOKEN_VARIABLE] = accepted.token;

  if (accepted.token === saved) {
    ok(`${TOKEN_VARIABLE} gravada em ${store.label}`);
    if (fromEnvironment !== saved) {
      warn(
        `Este terminal tinha outro valor de ${TOKEN_VARIABLE} (foi aberto antes). Usei o gravado; reabrir o terminal e o IDE.`,
      );
    }
    return;
  }
  if (process.env.CI) {
    info(`CI: uso o token nesta execução e não o gravo em ${store.label}.`);
    return;
  }
  if (options['dry-run']) {
    dry(
      `Gravaria ${TOKEN_VARIABLE} em ${store.label}${saved ? ' (no lugar do valor anterior)' : ''}`,
    );
    return;
  }
  saveToken(store, accepted.token);
  ok(`${TOKEN_VARIABLE} gravada em ${store.label}${saved ? ' (substituí o valor anterior)' : ''}`);
  info('Esta execução já a usa; os terminais e o IDE abertos antes só a vêem depois de reabertos.');
}

// ---------------------------------------------------------------------------------------------
// 3. Dependências
// ---------------------------------------------------------------------------------------------

function modifiedTime(file) {
  try {
    return fs.statSync(file).mtimeMs;
  } catch (error) {
    return 0;
  }
}

function dependenciesUpToDate() {
  const installed = path.join(ROOT, 'node_modules', '.package-lock.json');
  const engine = path.join(
    ROOT,
    'node_modules',
    '@dorivaldongoma',
    'automation-engine',
    'package.json',
  );
  const reference = Math.max(
    modifiedTime(path.join(ROOT, 'package-lock.json')),
    modifiedTime(path.join(ROOT, 'package.json')),
  );
  return (
    fs.existsSync(engine) && modifiedTime(installed) >= reference && modifiedTime(installed) > 0
  );
}

async function stepDependencies(options) {
  step('Dependências (npm ci)');
  if (!options.force && dependenciesUpToDate()) {
    ok('Já instaladas e iguais ao package-lock.json (--force para reinstalar)');
    return;
  }
  const hasLock = fs.existsSync(path.join(ROOT, 'package-lock.json'));
  const args = [hasLock ? 'ci' : 'install', '--no-fund'];
  if (options['dry-run']) {
    dry(`npm ${args.join(' ')}`);
    return;
  }
  info(`npm ${args.join(' ')} (pode demorar alguns minutos)`);
  const npm = npmCommand();
  const result = await runStreaming(npm.command, npm.prefix.concat(args));
  if (result.status !== 0) {
    const hints = [];
    if (/E401|E403|Unauthorized|authentication/i.test(result.tail)) {
      hints.push(
        `O registo recusou o token: confirmar o valor de ${TOKEN_VARIABLE} e a permissão read:packages.`,
      );
    }
    if (/EBUSY|EPERM|EACCES/i.test(result.tail)) {
      hints.push(
        'Há ficheiros de node_modules em uso: fechar o IDE, browsers do Playwright e processos node, e repetir.',
      );
    }
    if (/EBADENGINE|engine/i.test(result.tail)) {
      hints.push('A versão do Node ou do npm não cumpre o que o projecto pede (ver o passo 1).');
    }
    hints.push('Depois de resolver, repetir: npm run automation install');
    throw new SetupError(`O npm ${args[0]} falhou (código ${result.status}).`, hints);
  }
  ok('Dependências instaladas');
}

function checkEngineRequirements() {
  const file = path.join(
    ROOT,
    'node_modules',
    '@dorivaldongoma',
    'automation-engine',
    'package.json',
  );
  if (!fs.existsSync(file)) {
    return;
  }
  const engineNode = minimumOf((readJson(file).engines || {}).node);
  const own = minimumOf((readJson(path.join(ROOT, 'package.json')).engines || {}).node);
  if (engineNode && own && compareVersions(engineNode, own) > 0) {
    warn(
      `O motor pede Node ${formatVersion(engineNode)} e o package.json só ${formatVersion(own)}: actualizar "engines" no package.json.`,
    );
  }
}

// ---------------------------------------------------------------------------------------------
// 4. Playwright
// ---------------------------------------------------------------------------------------------

function playwrightCli() {
  const candidates = [
    path.join(ROOT, 'node_modules', 'playwright', 'cli.js'),
    path.join(ROOT, 'node_modules', '@playwright', 'test', 'cli.js'),
  ];
  return candidates.filter((file) => fs.existsSync(file))[0] || null;
}

async function stepPlaywright(options) {
  step('Playwright (browsers)');
  const cli = playwrightCli();
  if (!cli) {
    throw new SetupError('Não encontrei o Playwright em node_modules.', [
      'Repetir com --force para reinstalar as dependências.',
    ]);
  }
  const version = run(process.execPath, [cli, '--version'], { capture: true }).stdout.trim();
  ok(version || 'Playwright instalado');
  if (options['skip-browsers']) {
    info('Browsers ignorados (--skip-browsers)');
    return;
  }
  const browsers = options.browsers || [];
  const withDeps = process.platform === 'linux' && !options['skip-system-deps'];
  const label = browsers.length > 0 ? browsers.join(', ') : 'todos (chromium, firefox, webkit)';
  const args = [cli, 'install'].concat(withDeps ? ['--with-deps'] : [], browsers);
  if (options['dry-run']) {
    dry(`node ${path.relative(ROOT, cli)} ${args.slice(1).join(' ')}`);
    return;
  }
  info(`A instalar os browsers: ${label}${withDeps ? ' e as bibliotecas do sistema' : ''}`);
  let result = await runStreaming(process.execPath, args);
  if (result.status !== 0 && withDeps) {
    warn(
      'Falhou com as bibliotecas do sistema (precisam de root/sudo). A instalar só os browsers…',
    );
    result = await runStreaming(
      process.execPath,
      args.filter((item) => item !== '--with-deps'),
    );
    if (result.status === 0) {
      warn(
        `Falta instalar as bibliotecas do sistema: sudo node ${path.relative(ROOT, cli)} install-deps`,
      );
    }
  }
  if (result.status !== 0) {
    throw new SetupError(`A instalação dos browsers falhou (código ${result.status}).`, [
      'Verificar a ligação à internet/proxy (os browsers vêm de cdn.playwright.dev) e repetir.',
    ]);
  }
  ok(`Browsers instalados: ${label}`);
}

// ---------------------------------------------------------------------------------------------
// 5. Ambientes (.environments/)
// ---------------------------------------------------------------------------------------------

const ENV_DIRECTORY = '.environments';

/** Projectos activos do playwright.config.ts: o que o Playwright lista, não o que está no texto. */
function discoverProjects() {
  const cli = playwrightCli();
  if (!cli) {
    throw new Error('não encontrei o Playwright em node_modules');
  }
  const result = run(process.execPath, [cli, 'test', '--list', '--reporter=json'], {
    capture: true,
  });
  const start = result.stdout.indexOf('{');
  let report = null;
  try {
    report = JSON.parse(result.stdout.slice(start));
  } catch (error) {
    report = null;
  }
  if (!report || !report.config || !report.config.projects) {
    throw new Error(
      `o Playwright não listou os projectos (${(result.stderr || result.stdout).trim().split('\n').slice(-1)[0] || 'sem saída'})`,
    );
  }
  return report.config.projects
    .map((project) => project.metadata || {})
    .filter((metadata) => metadata.client && metadata.project && metadata.environment);
}

function loadEngineEnvironment() {
  try {
    return require(
      require.resolve('@dorivaldongoma/automation-engine/environment', { paths: [ROOT] }),
    );
  } catch (error) {
    return null;
  }
}

function envFileName(context) {
  return `.env.${context.client.replace(/_/g, '-').toLowerCase()}.${context.environment.toLowerCase()}`;
}

/** Chaves que o motor exige a um projecto pelo canal (vazio se o motor não as expuser). */
function engineRequiredKeys(context, engine) {
  if (!engine || !engine.channelEnvKeys) {
    return [];
  }
  const platforms = context.kind === 'MOBILE' ? ['android', 'ios'] : [undefined];
  const keys = [];
  platforms.forEach((platform) => {
    let found = null;
    try {
      found = engine.channelEnvKeys({ context, platform });
    } catch (error) {
      found = null;
    }
    (found || []).forEach((key) => {
      if (keys.indexOf(key) === -1) {
        keys.push(key);
      }
    });
  });
  return keys;
}

/** Um ficheiro por cliente e ambiente, com as chaves que o motor exige aos seus projectos. */
function planEnvironmentFiles(projects, engine) {
  const files = new Map();
  projects.forEach((context) => {
    const name = envFileName(context);
    if (!files.has(name)) {
      files.set(name, { name, keys: [] });
    }
    engineRequiredKeys(context, engine).forEach((key) => {
      if (files.get(name).keys.indexOf(key) === -1) {
        files.get(name).keys.push(key);
      }
    });
  });
  return Array.from(files.values());
}

function ensureDirectory(directory, options) {
  if (fs.existsSync(directory)) {
    return false;
  }
  if (options['dry-run']) {
    dry(`criaria ${path.relative(ROOT, directory)}${path.sep}`);
    return true;
  }
  fs.mkdirSync(directory, { recursive: true });
  return true;
}

function writeNewFile(file, content, options) {
  if (options['dry-run']) {
    return;
  }
  fs.writeFileSync(file, content, { mode: 0o600 });
  if (!IS_WIN) {
    fs.chmodSync(file, 0o600);
  }
}

/** Cria .environments/<name> se não existir, com o cabeçalho e as chaves dadas (valores vazios). */
function createEnvironmentFile(directory, name, keys, options, result) {
  const relative = `${ENV_DIRECTORY}/${name}`;
  if (fs.existsSync(path.join(directory, name))) {
    result.existing.push(relative);
    ok(`${relative} já existe (não é alterado)`);
    return;
  }
  const lines = [
    '# Gerado por "npm run automation install". Preencher os valores; este ficheiro não é versionado.',
    '# Valores com "#" vão entre aspas.',
    '',
  ].concat(
    keys.map((key) => `${key}=`),
    [''],
  );
  writeNewFile(path.join(directory, name), lines.join('\n'), options);
  result.created.push({ relative, keys });
  ok(`${options['dry-run'] ? 'Criaria' : 'Criado'} ${relative}`);
}

/**
 * Cria sempre .environments/, .auth/ e o .env genérico (sem cliente) e, depois, um .env.<cliente>.<ambiente> por cada cliente e
 * ambiente do playwright.config.ts que ainda não tenha ficheiro. Nunca toca num ficheiro que já existe.
 * Se o config não puder ser lido ou não tiver a estrutura esperada, só a criação dos ficheiros é
 * ignorada (o resto da instalação não depende dela).
 */
function stepEnvironments(options) {
  step('Ambientes (.environments/)');
  const directory = path.join(ROOT, ENV_DIRECTORY);
  if (ensureDirectory(directory, options)) {
    ok(`Pasta ${ENV_DIRECTORY}/ criada`);
  } else {
    ok(`Pasta ${ENV_DIRECTORY}/ já existe`);
  }
  if (ensureDirectory(path.join(ROOT, '.auth'), options)) {
    ok('Pasta .auth/ criada (sessões dos testes)');
  }
  const result = { created: [], existing: [], projects: [] };
  createEnvironmentFile(directory, '.env', [], options, result);
  let projects = [];
  try {
    projects = discoverProjects();
  } catch (error) {
    warn(
      `Não consegui ler os projectos do playwright.config.ts (${error.message}); ficheiros .env por cliente não criados.`,
    );
    return result;
  }
  if (projects.length === 0) {
    info(
      'O playwright.config.ts não tem projectos com cliente, projecto e ambiente; nada a criar.',
    );
    return result;
  }
  info(
    `${projects.length} projecto(s) activos no playwright.config.ts: ${projects
      .map(
        (project) =>
          `${project.client}/${project.project}/${project.channel}/${project.environment}`,
      )
      .join(', ')}`,
  );

  result.projects = projects;
  planEnvironmentFiles(projects, loadEngineEnvironment()).forEach((plan) => {
    createEnvironmentFile(directory, plan.name, plan.keys, options, result);
  });
  return result;
}

function printEnvironmentSummary(result) {
  const withKeys = result.created.filter((entry) => entry.keys.length > 0);
  if (withKeys.length === 0) {
    return;
  }
  console.log(
    `\n${color.bold('Por preencher')} (só os nomes das chaves que o motor exige; acrescentar as restantes)`,
  );
  withKeys.forEach((entry) => {
    console.log(`  ${color.dim(symbol.dot)} ${entry.relative}: ${entry.keys.join(', ')}`);
  });
}

// ---------------------------------------------------------------------------------------------
// 6. Verificação e mobile
// ---------------------------------------------------------------------------------------------

/** Windows: os nomes dos specs são longos e o checkout/npm falham sem caminhos longos. */
function checkLongPaths() {
  if (!IS_WIN) {
    return;
  }
  const git = run('git', ['config', '--get', 'core.longpaths'], { capture: true });
  if (git.stdout.trim() !== 'true') {
    warn(
      'Git sem core.longpaths: o checkout falha em nomes longos ("Filename too long"). Correr: git config --global core.longpaths true',
    );
  }
  const fileSystemKey = 'HKLM\\SYSTEM\\CurrentControlSet\\Control\\FileSystem';
  const registry = run('reg', ['query', fileSystemKey, '/v', 'LongPathsEnabled'], {
    capture: true,
  });
  if (!/LongPathsEnabled\s+REG_DWORD\s+0x1/i.test(registry.stdout)) {
    warn(
      'Caminhos longos do Windows desactivados (LongPathsEnabled). Activar, como administrador: Set-ItemProperty HKLM:\\SYSTEM\\CurrentControlSet\\Control\\FileSystem LongPathsEnabled 1',
    );
  }
  const missing = run('git', ['ls-files', '--deleted'], { capture: true })
    .stdout.split('\n')
    .filter(Boolean);
  if (missing.length > 0) {
    warn(
      `${missing.length} ficheiro(s) versionados em falta no disco (checkout incompleto). Depois de resolver o aviso acima: git restore .`,
    );
  }
}

function stepVerification(options, environments) {
  step('Verificação');
  const binary = path.join(
    ROOT,
    'node_modules',
    '.bin',
    IS_WIN ? 'automation-run-tests.cmd' : 'automation-run-tests',
  );
  if (fs.existsSync(binary)) {
    ok('Orquestrador automation-run-tests disponível (npm run test)');
  } else if (options['dry-run']) {
    dry('verificaria o orquestrador automation-run-tests');
  } else {
    warn('O comando automation-run-tests não está em node_modules/.bin; repetir com --force.');
  }
  checkEngineRequirements();
  checkLongPaths();
  if (environments && environments.projects.some((project) => project.kind === 'MOBILE')) {
    const home = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT;
    if (!home) {
      warn('Mobile: ANDROID_HOME não está definida (Android Studio → SDK Manager).');
    } else if (!findOnPath('adb') && !fs.existsSync(path.join(home, 'platform-tools'))) {
      warn('Mobile: o adb não está no PATH nem em ANDROID_HOME/platform-tools.');
    } else {
      ok('Mobile (Android): SDK encontrado');
    }
    if (process.platform === 'darwin' && !findOnPath('xcrun')) {
      warn('Mobile (iOS): xcrun não encontrado; instalar o Xcode.');
    }
  }
}

function printNextSteps(environments, options) {
  console.log(`\n${color.bold('Próximos passos')}`);
  const names = (environments ? environments.projects : []).map(
    (project) => `${project.client}_${project.project}_${project.channel}_${project.environment}`,
  );
  let counter = 1;
  if (environments && environments.created.length > 0) {
    console.log(
      `  ${counter}. Preencher os valores em ${ENV_DIRECTORY}/ (pedir os valores à equipa).`,
    );
    counter += 1;
  }
  console.log(`  ${counter}. Confirmar a base: npm run check`);
  counter += 1;
  if (names.length > 0) {
    console.log(`  ${counter}. Executar: npm run test -- --project=${names[0]} --viewport=desktop`);
  }
  if (options['dry-run']) {
    console.log(
      `\n${color.cyan('Foi uma simulação (--dry-run): nada foi instalado nem escrito.')}`,
    );
  }
}

// ---------------------------------------------------------------------------------------------
// Comandos
// ---------------------------------------------------------------------------------------------

async function relaunch(spec) {
  console.log(`\n${color.dim('A continuar com o Node novo…')}`);
  const result = childProcess.spawnSync(spec.command, spec.args, {
    cwd: ROOT,
    env: spec.env,
    stdio: 'inherit',
    windowsHide: true,
  });
  if (result.error) {
    throw new SetupError(`Não consegui relançar com o Node novo (${result.error.message}).`, [
      'Fechar e reabrir o terminal e repetir: npm run automation install',
    ]);
  }
  return result.status === null ? 1 : result.status;
}

async function install(options) {
  stepTotal = 6;
  console.log(
    `${color.bold('Instalação da automação')} ${color.dim(`(${process.platform} ${os.arch()}, Node ${process.versions.node})`)}`,
  );
  console.log(color.dim(`Repositório: ${ROOT}`));
  const spec = await stepNodeAndNpm(options);
  if (spec) {
    return relaunch(spec);
  }
  await stepToken(options);
  await stepDependencies(options);
  await stepPlaywright(options);
  const environments = options['skip-env'] ? null : stepEnvironments(options);
  if (options['skip-env']) {
    step('Ambientes (.environments/)');
    info('Ignorados (--skip-env)');
  }
  stepVerification(options, environments);
  if (environments) {
    printEnvironmentSummary(environments);
  }
  printNextSteps(environments, options);
  return 0;
}

async function tokenOnly(options) {
  stepTotal = 1;
  await stepToken(options);
  return 0;
}

async function environmentsOnly(options) {
  stepTotal = 1;
  const environments = stepEnvironments(options);
  printEnvironmentSummary(environments);
  printNextSteps(environments, options);
  return 0;
}

async function main() {
  const options = parseArguments(process.argv.slice(2));
  if (options.help || !options.command || options.command === 'help') {
    printHelp();
    return 0;
  }
  if (options.command === 'install') {
    return install(options);
  }
  if (options.command === 'token') {
    return tokenOnly(options);
  }
  if (options.command === 'env') {
    return environmentsOnly(options);
  }
  throw new SetupError(`Comando desconhecido: ${options.command}`, [
    'Comandos: install, token, env, help',
  ]);
}

main().then(
  (code) => {
    if (code === 0 && warnings.length > 0) {
      console.log(
        `\n${color.yellow(`${warnings.length} aviso(s) acima: ver as linhas com ${symbol.warn}.`)}`,
      );
    }
    if (code === 0 && stepNumber > 0) {
      console.log(`\n${color.green(color.bold('Concluído.'))}`);
    }
    process.exit(code);
  },
  (error) => {
    if (error instanceof SetupError) {
      console.error(`\n${color.red(`${symbol.fail} ${error.message}`)}`);
      error.hints
        .filter(Boolean)
        .forEach((hint) => console.error(`  ${color.dim(symbol.dot)} ${hint}`));
    } else {
      console.error(`\n${color.red(`${symbol.fail} Erro inesperado:`)}`);
      console.error(error && error.stack ? error.stack : error);
    }
    process.exit(1);
  },
);
