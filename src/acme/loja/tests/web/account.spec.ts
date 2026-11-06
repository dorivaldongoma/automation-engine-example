import { test } from '../../core/fixtures';

test.describe('Perfil CUSTOMER', () => {
  test.use({ profile: 'CUSTOMER' });

  test(
    'abre a área de cliente já autenticado',
    { tag: ['@desktop', '@ci'] },
    async ({ accountPage }) => {
      await test.step('Quando abro a área de cliente', async () => {
        await accountPage.openCustomerArea();
      });
      await test.step('Então vejo a minha conta', async () => {
        await accountPage.expectTitle({ title: 'My account' });
      });
    },
  );
});

test.describe('Perfil ADMIN', () => {
  test.use({ profile: 'ADMIN' });

  test(
    'abre a área de administração já autenticado',
    { tag: ['@desktop'] },
    async ({ accountPage }) => {
      await test.step('Quando abro a área de administração', async () => {
        await accountPage.openAdminArea();
      });
      await test.step('Então vejo o painel de vendas', async () => {
        await accountPage.expectTitle({ title: 'Sales over the years' });
      });
    },
  );
});
