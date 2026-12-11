import {
  createAutomationConfig,
  isCI,
  type DefinedClients,
} from '@dorivaldongoma/automation-engine/playwright.config';

/**
 * Clientes, projectos, canais e ambientes deste repositório: cada combinação é um projecto do
 * Playwright chamado CLIENTE_PROJECTO_CANAL_AMBIENTE (ex.: ACME_PORTAL_WEB_QLD).
 */
export const definedClients: DefinedClients = [
  {
    name: 'ACME',
    projects: [
      {
        name: 'PORTAL',
        channels: [{ name: 'WEB', auth: 'NONE' }],
        environments: ['QLD'],
      },
      {
        name: 'LOJA',
        channels: [
          { name: 'WEB', auth: 'STORAGE_STATE' },
          { name: 'API', auth: 'TOKEN_INJECTION' },
        ],
        environments: ['QLD'],
      },
    ],
  },
  {
    // Swag Labs (https://www.saucedemo.com): sessão em cookie opaco, sem JWT, por isso auth NONE.
    name: 'SAUCELABS',
    projects: [
      {
        name: 'SWAGLABS',
        channels: [{ name: 'WEB', auth: 'NONE' }],
        environments: ['QLD'],
      },
    ],
  },
];

export default createAutomationConfig(definedClients, {
  retries: isCI ? 1 : 0,
  workers: isCI ? 2 : 1,
  use: {
    trace: isCI ? 'on-first-retry' : 'on',
    screenshot: isCI ? 'only-on-failure' : 'on',
    video: 'off',
    headless: true,
  },
  defaults: { environment: 'QLD' },
});
