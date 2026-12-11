import { expect, test as base } from '@dorivaldongoma/automation-engine/base-fixtures';
import { readEnvFile, validateEnvVariable } from '@dorivaldongoma/automation-engine/environment';
import type { Profile } from './data-set';
import { CheckoutPage } from './pages/checkout.page';
import { InventoryPage } from './pages/inventory.page';
import { LoginPage, type Credentials } from './pages/login.page';

type CredentialsFor = (param: {
  profile: Profile;
  user?: string;
  password?: string;
}) => Credentials;

/**
 * O Swag Labs guarda a sessão num cookie opaco (session-username), sem JWT. O STORAGE_STATE do motor
 * só reutiliza sessões com JWT, por isso o canal é `auth: 'NONE'` e cada teste entra pelo ecrã de
 * login, que o motor já abriu (baseURL = SWAGLABS_URL).
 */
export const test = base.extend<{
  credentials: CredentialsFor;
  loginPage: LoginPage;
  inventoryPage: InventoryPage;
  checkoutPage: CheckoutPage;
}>({
  /** Credenciais do perfil (SWAGLABS_<PERFIL>_USER e _PASSWORD); user e password substituem-nas. */
  credentials: async ({}, use, testInfo) => {
    const context = testInfo.project.use.channelContext;
    if (!context) {
      throw new Error('channelContext em falta na configuração.');
    }
    const vars = readEnvFile({ client: context.client, environment: context.environment });
    await use(({ profile, user, password }) => ({
      user: user ?? validateEnvVariable({ vars, key: `SWAGLABS_${profile}_USER` }),
      password: password ?? validateEnvVariable({ vars, key: `SWAGLABS_${profile}_PASSWORD` }),
    }));
  },

  loginPage: async ({ page }, use) => await use(new LoginPage({ page })),
  inventoryPage: async ({ page }, use) => await use(new InventoryPage({ page })),
  checkoutPage: async ({ page }, use) => await use(new CheckoutPage({ page })),
});

export { expect };
