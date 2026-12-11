import type { Buyer } from './pages/checkout.page';

/**
 * Dados dos testes do Swag Labs. Os specs só têm passos: os valores ficam aqui e as credenciais no
 * .env do cliente (.environments/.env.saucelabs.qld).
 */

export const catalogue = { products: 6, backpack: 'Sauce Labs Backpack' };

export const buyer: Buyer = { firstName: 'Ana', lastName: 'Automation', postalCode: '1000' };

export type Profile = 'STANDARD' | 'LOCKED_OUT';

/**
 * Logins recusados. Cada linha é um dataset: o `cenario` vai para a anotação testDataset, que o
 * reporter do AIO usa para ligar o resultado à linha certa do caso.
 */
export const refusedLogins: {
  cenario: string;
  profile: Profile;
  user?: string;
  password?: string;
  message: string;
}[] = [
  {
    cenario: 'utilizador bloqueado',
    profile: 'LOCKED_OUT',
    message: 'Epic sadface: Sorry, this user has been locked out.',
  },
  {
    cenario: 'palavra-passe errada',
    profile: 'STANDARD',
    password: 'palavra-passe-errada',
    message: 'Epic sadface: Username and password do not match any user in this service',
  },
  {
    cenario: 'sem utilizador',
    profile: 'STANDARD',
    user: '',
    message: 'Epic sadface: Username is required',
  },
];
